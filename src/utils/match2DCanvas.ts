import { Club, Player } from '../types/game';
import {
  computeTargetPositions,
  LiveTeamState,
  TacticalMatchState,
} from './matchEngine25D';
import { getPlayerPersonality } from './tacticsCoach';

export interface InspectedPlayerInfo {
  player: Player;
  energy: number;
  yellows: number;
  teamName: string;
}

export interface PenaltyStageUiState {
  active: boolean;
  isUserKicking: boolean;
  kickerName: string;
  gkName: string;
  pressure01: number;
  aimXNorm: number; // -1..1
  aimYNorm: number; // -1..1
  gkReadHint?: string;
  gkBluffActive?: boolean;
  shotHeight?: 'LOW' | 'MID' | 'TOP';
  shotResult?: {
    outcome: 'GOAL' | 'SAVED' | 'MISS';
    kickerCorner: 'LEFT' | 'CENTER' | 'RIGHT';
    gkDive: 'LEFT' | 'CENTER' | 'RIGHT';
    height?: 'LOW' | 'MID' | 'TOP';
    progress: number; // 0..1
  } | null;
}

const WORLD_W = 1000;
const WORLD_H = 600;
const BUTTON_RADIUS = 17;

type AnimMode = 'LOCOMOTION' | 'KICK' | 'TACKLE' | 'HEADER' | 'GK_DIVE' | 'STUMBLE' | 'FALLEN';

interface ReplayActorSnap {
  isHome: boolean;
  slotIdx: number;
  number: number;
  name: string;
  px: number;
  pz: number;
  yaw: number;
  yellows: number;
  energy: number;
  injured: boolean;
  animMode: AnimMode;
  kickerShake: number;
}

interface ReplayFrameSnap {
  bx: number;
  by: number;
  bz: number;
  motionKind: string;
  netLeft: number;
  netRight: number;
  actors: ReplayActorSnap[];
}

interface ButtonActor {
  key: string;
  playerId: string;
  isHome: boolean;
  slotIdx: number;
  player: Player;
  px: number;
  pz: number; // corresponds to engine Y (0..600)
  vx: number;
  vz: number;
  yaw: number;
  runCycle: number;
  animMode: AnimMode;
  animTimer: number;
  animDuration: number;
  diveDir: number;
  diveReach: number;
  kickerShakeTimer: number;
}

interface TrailPoint {
  x: number;
  y: number;
  age: number;
}

interface ClashPulse {
  x: number;
  y: number;
  color: string;
  age: number;
}

interface ConfettiParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  rot: number;
  vrot: number;
  age: number;
  life: number;
}

interface TurfDustParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  age: number;
  life: number;
}

interface CrowdSpectator {
  x: number;
  y: number;
  color: string;
  phase: number;
  size: number;
  hasFlag: boolean;
  hasScarf: boolean;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function getContrastText(hex: string): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return lum > 0.66 ? '#0f172a' : '#ffffff';
}

export class Match2DController {
  private container: HTMLElement;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private turfOffscreen: HTMLCanvasElement;
  private turfBuiltW = 0;
  private turfBuiltH = 0;
  private turfBuiltDpr = 0;
  private turfBuiltFutsal = false;
  private isFutsal: boolean;

  private homeClub: Club;
  private awayClub: Club;
  private actors = new Map<string, ButtonActor>();

  private bx = 500;
  private by = 300;
  private bzHeight = 0;
  private ballSpin = 0;
  private segStartX = 500;
  private segStartY = 300;
  private ballTrail: TrailPoint[] = [];
  private clashPulses: ClashPulse[] = [];
  private confetti: ConfettiParticle[] = [];
  private dustParticles: TurfDustParticle[] = [];
  private woodworkBanner: { x: number; y: number; age: number } | null = null;
  private saveBanner: { x: number; y: number; label: string; color: string; age: number } | null = null;

  private topLinesmanX = 740;
  private botLinesmanX = 260;
  private refX = 500;
  private refY = 235;
  private whistlePulseAge = 99;

  // Câmera cinemática, slow-motion no chute, rede balançando, protestos e replay 60fps real
  private camX = 500;
  private camY = 300;
  private camZoom = 1;
  private shotSlowMoTimer = 0;
  private shotImpactFired = false;
  private netRippleLeft = 0;
  private netRippleRight = 0;
  private lastClashId = 0;
  private lastControversyId = 0;
  private protestBanner: { x: number; y: number; label: string; isControversial: boolean; age: number } | null = null;

  private replayBuffer: ReplayFrameSnap[] = [];
  private replayRecordAccum = 0;
  private replayActive = false;
  private replayLabel: string | null = null;
  private replayCursor = 0;
  private replaySpeed = 0.5;
  private pendingReplayTimer = 0;
  private pendingReplayLabel: string | null = null;
  private penaltyUi: PenaltyStageUiState | null = null;
  private crowdFans: CrowdSpectator[] = [];
  private crowdWaveTimer = 0;

  private actionElapsedSec = 0;
  private shootoutElapsedSec = 0;
  private timeSec = 0;
  private lastNow = performance.now();
  private frameId = 0;
  private disposed = false;
  private inspectedPlayerId: string | null = null;

  private cssW = 900;
  private cssH = 540;
  private dpr = 1;
  private resizeObserver: ResizeObserver;

  private callbacks: {
    getState: () => TacticalMatchState;
    isPaused: () => boolean;
    getSpeed: () => 1 | 2;
    getDurationMinutes: () => number;
    onStepMatch: (syncedState: TacticalMatchState, matchDelta: number) => void;
    onStepShootout: (next: TacticalMatchState) => void;
    onInspectPlayer: (info: InspectedPlayerInfo | null) => void;
    onReplayStateChange?: (active: boolean, label: string | null) => void;
    onVisualImpact?: (kind: 'GOAL' | 'SAVE' | 'WOODWORK', st: TacticalMatchState) => void;
  };

  constructor(
    container: HTMLElement,
    homeClub: Club,
    awayClub: Club,
    initialState: TacticalMatchState,
    callbacks: {
      getState: () => TacticalMatchState;
      isPaused: () => boolean;
      getSpeed: () => 1 | 2;
      getDurationMinutes: () => number;
      onStepMatch: (syncedState: TacticalMatchState, matchDelta: number) => void;
      onStepShootout: (next: TacticalMatchState) => void;
      onInspectPlayer: (info: InspectedPlayerInfo | null) => void;
      onReplayStateChange?: (active: boolean, label: string | null) => void;
      onVisualImpact?: (kind: 'GOAL' | 'SAVE' | 'WOODWORK', st: TacticalMatchState) => void;
    }
  ) {
    this.container = container;
    this.homeClub = homeClub;
    this.awayClub = awayClub;
    this.isFutsal = Boolean(initialState.isFutsal);
    this.callbacks = callbacks;

    this.canvas = document.createElement('canvas');
    this.canvas.style.display = 'block';
    this.canvas.style.width = '100%';
    this.canvas.style.height = '100%';
    this.canvas.style.cursor = 'pointer';
    container.appendChild(this.canvas);

    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D indisponível');
    this.ctx = ctx;

    this.turfOffscreen = document.createElement('canvas');

    this.syncSize();
    this.initCrowdSpectators();
    this.syncActorsWithState(initialState, true);
    this.bx = initialState.targetBallX;
    this.by = initialState.targetBallY;
    this.segStartX = this.bx;
    this.segStartY = this.by;

    this.bindPointerEvents();
    this.resizeObserver = new ResizeObserver(() => this.syncSize());
    this.resizeObserver.observe(container);

    this.lastNow = performance.now();
    this.tick();
  }

  private initCrowdSpectators() {
    const homeCol = this.homeClub.identity.homeKit.shirtPrimary || '#10b981';
    const homeSec = this.homeClub.identity.homeKit.shirtSecondary || '#ffffff';
    const awayCol = this.awayClub.identity.awayKit.shirtPrimary || '#f8fafc';
    const fans: CrowdSpectator[] = [];
    let s = hashString(this.homeClub.id + this.awayClub.id);
    const rnd = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
    const pickColor = (homeBias: number) => {
      const r = rnd();
      if (r < homeBias * 0.72) return homeCol;
      if (r < homeBias) return homeSec === homeCol ? '#facc15' : homeSec;
      if (r < 0.9) return awayCol;
      return '#facc15';
    };

    // North & South stands
    for (let i = 0; i < 52; i++) {
      const x = 18 + (i / 51) * (WORLD_W - 36) + (rnd() - 0.5) * 10;
      const topY = -8 - rnd() * 34;
      fans.push({
        x,
        y: topY,
        color: pickColor(x < 680 ? 0.78 : 0.35),
        phase: rnd() * Math.PI * 2,
        size: 3.1 + rnd() * 1.4,
        hasFlag: i % 8 === 0,
        hasScarf: i % 4 === 1,
      });
      const botY = WORLD_H + 8 + rnd() * 34;
      fans.push({
        x,
        y: botY,
        color: pickColor(x < 680 ? 0.78 : 0.35),
        phase: rnd() * Math.PI * 2,
        size: 3.1 + rnd() * 1.4,
        hasFlag: i % 9 === 2,
        hasScarf: i % 4 === 0,
      });
    }
    // Behind goals (East & West stands)
    for (let i = 0; i < 16; i++) {
      const y = 36 + (i / 15) * (WORLD_H - 72);
      fans.push({
        x: -16 - rnd() * 44,
        y,
        color: pickColor(0.92),
        phase: rnd() * Math.PI * 2,
        size: 3.2 + rnd() * 1.3,
        hasFlag: i % 4 === 0,
        hasScarf: i % 2 === 0,
      });
      fans.push({
        x: WORLD_W + 16 + rnd() * 44,
        y,
        color: pickColor(0.18),
        phase: rnd() * Math.PI * 2,
        size: 3.2 + rnd() * 1.3,
        hasFlag: i % 4 === 1,
        hasScarf: i % 2 === 1,
      });
    }
    this.crowdFans = fans;
  }

  public triggerCrowdWave(durationSec = 6.0) {
    this.crowdWaveTimer = Math.max(this.crowdWaveTimer, durationSec);
  }

  private syncSize() {
    if (this.disposed) return;
    const rect = this.container.getBoundingClientRect();
    this.cssW = Math.max(320, Math.round(rect.width || this.container.clientWidth || 720));
    this.cssH = Math.max(220, Math.round(rect.height || this.container.clientHeight || 440));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.canvas.width = Math.round(this.cssW * this.dpr);
    this.canvas.height = Math.round(this.cssH * this.dpr);
  }

  private getViewportTransform(): { scale: number; offX: number; offY: number } {
    // Escala uniforme mantendo círculos perfeitos e ocupando ~97% do eixo limitante
    const scale = Math.min(this.cssW / 958, this.cssH / 570);
    const offX = (this.cssW - WORLD_W * scale) / 2;
    const offY = (this.cssH - WORLD_H * scale) / 2;
    return { scale, offX, offY };
  }

  private ensureTurfCache() {
    if (
      this.turfBuiltW === this.cssW &&
      this.turfBuiltH === this.cssH &&
      this.turfBuiltDpr === this.dpr &&
      this.turfBuiltFutsal === this.isFutsal
    ) {
      return;
    }
    this.turfBuiltW = this.cssW;
    this.turfBuiltH = this.cssH;
    this.turfBuiltDpr = this.dpr;
    this.turfBuiltFutsal = this.isFutsal;

    const pw = Math.round(this.cssW * this.dpr);
    const ph = Math.round(this.cssH * this.dpr);
    this.turfOffscreen.width = pw;
    this.turfOffscreen.height = ph;

    const tctx = this.turfOffscreen.getContext('2d');
    if (!tctx) return;

    const { scale, offX, offY } = this.getViewportTransform();

    // Fundo contínuo edge-to-edge (zero faixas pretas na tela cheia)
    tctx.save();
    tctx.scale(this.dpr, this.dpr);
    if (this.isFutsal) {
      const bgGrad = tctx.createRadialGradient(
        this.cssW / 2,
        this.cssH / 2,
        Math.min(this.cssW, this.cssH) * 0.25,
        this.cssW / 2,
        this.cssH / 2,
        Math.max(this.cssW, this.cssH) * 0.72
      );
      bgGrad.addColorStop(0, '#0f172a');
      bgGrad.addColorStop(1, '#020617');
      tctx.fillStyle = bgGrad;
      tctx.fillRect(0, 0, this.cssW, this.cssH);
    } else {
      const turfEdgeGrad = tctx.createRadialGradient(
        this.cssW / 2,
        this.cssH / 2,
        Math.min(this.cssW, this.cssH) * 0.28,
        this.cssW / 2,
        this.cssH / 2,
        Math.max(this.cssW, this.cssH) * 0.78
      );
      turfEdgeGrad.addColorStop(0, '#0f512a');
      turfEdgeGrad.addColorStop(0.7, '#0a3a1e');
      turfEdgeGrad.addColorStop(1, '#051f10');
      tctx.fillStyle = turfEdgeGrad;
      tctx.fillRect(0, 0, this.cssW, this.cssH);
    }
    tctx.restore();

    tctx.save();
    tctx.scale(this.dpr, this.dpr);
    tctx.translate(offX, offY);
    tctx.scale(scale, scale);

    // Playable area (42..958 x 32..568)
    const fx = 42;
    const fy = 32;
    const fw = 916;
    const fh = 536;

    if (this.isFutsal) {
      // Indoor Futsal Arena surround + tiered crowd bleachers + court apron
      tctx.fillStyle = '#070b14';
      tctx.fillRect(-120, -80, WORLD_W + 240, WORLD_H + 160);

      // Spectator seating rows on top & bottom behind arena perimeter
      const seatColors = ['#1e293b', '#334155', '#38bdf8', '#facc15', '#ef4444', '#e2e8f0'];
      let fSeed = 9001;
      const fRand = () => {
        fSeed = (fSeed * 1664525 + 1013904223) >>> 0;
        return fSeed / 4294967296;
      };
      for (let sy = -58; sy <= 2; sy += 7) {
        for (let sx = -70; sx < WORLD_W + 70; sx += 7) {
          if (fRand() > 0.22) {
            tctx.fillStyle = seatColors[Math.floor(fRand() * seatColors.length)];
            tctx.globalAlpha = 0.28 + fRand() * 0.25;
            tctx.fillRect(sx, sy, 4, 4);
          }
        }
      }
      for (let sy = WORLD_H + 2; sy <= WORLD_H + 60; sy += 7) {
        for (let sx = -70; sx < WORLD_W + 70; sx += 7) {
          if (fRand() > 0.22) {
            tctx.fillStyle = seatColors[Math.floor(fRand() * seatColors.length)];
            tctx.globalAlpha = 0.28 + fRand() * 0.25;
            tctx.fillRect(sx, sy, 4, 4);
          }
        }
      }
      tctx.globalAlpha = 1;

      tctx.fillStyle = '#172554';
      tctx.fillRect(fx - 18, fy - 14, fw + 36, fh + 28);

      // Royal blue taraflex / indoor court bands
      const bands = 10;
      const bh = fh / bands;
      for (let i = 0; i < bands; i++) {
        tctx.fillStyle = i % 2 === 0 ? '#1d4ed8' : '#1e40af';
        tctx.fillRect(fx, fy + i * bh, fw, bh + 0.6);
      }

      // Arena overhead spotlight vignette + glossy court sheen
      const vig = tctx.createRadialGradient(500, 300, 140, 500, 300, 590);
      vig.addColorStop(0, 'rgba(255,255,255,0.09)');
      vig.addColorStop(1, 'rgba(2, 6, 23, 0.36)');
      tctx.fillStyle = vig;
      tctx.fillRect(0, 0, WORLD_W, WORLD_H);

      // Subtle arena perimeter LED boards (top & bottom touchlines)
      const boardColors = ['#0f172a', '#1e3a8a', '#065f46', '#1e293b'];
      const boardLabels = ['COPAMANAGER', 'FUTSAL 4+1', 'ARENA AO VIVO', 'TEMPORADA'];
      for (let b = 0; b < 4; b++) {
        const bx = fx + 12 + b * 226;
        tctx.fillStyle = boardColors[b % boardColors.length];
        tctx.fillRect(bx, 6, 210, 11);
        tctx.fillRect(bx, WORLD_H - 17, 210, 11);
        tctx.fillStyle = 'rgba(254, 240, 138, 0.65)';
        tctx.font = '800 7.5px "Plus Jakarta Sans", system-ui, sans-serif';
        tctx.textAlign = 'center';
        tctx.textBaseline = 'middle';
        tctx.fillText(boardLabels[b], bx + 105, 11.5);
        tctx.fillText(boardLabels[(b + 2) % 4], bx + 105, WORLD_H - 11.5);
      }

      // Crisp white Futsal court boundary
      tctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      tctx.lineWidth = 2.6;
      tctx.strokeRect(fx, fy, fw, fh);

      // Halfway line
      tctx.beginPath();
      tctx.moveTo(500, fy);
      tctx.lineTo(500, fy + fh);
      tctx.stroke();

      // Smaller Futsal center circle (3m radius) & spot
      tctx.beginPath();
      tctx.arc(500, 300, 48, 0, Math.PI * 2);
      tctx.stroke();

      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.arc(500, 300, 4.2, 0, Math.PI * 2);
      tctx.fill();

      // 6m semicircular penalty D-arcs
      const r6 = 128;
      tctx.beginPath();
      tctx.arc(fx, 300, r6, -Math.PI / 2, Math.PI / 2);
      tctx.stroke();

      tctx.beginPath();
      tctx.arc(fx + fw, 300, r6, Math.PI / 2, Math.PI * 1.5);
      tctx.stroke();

      // 6m Penalty spots
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.arc(fx + r6, 300, 4.0, 0, Math.PI * 2);
      tctx.arc(fx + fw - r6, 300, 4.0, 0, Math.PI * 2);
      tctx.fill();

      // 10m Direct Free Kick spots (second penalty mark) + crisp crosshairs
      const draw10mMark = (mx: number, my: number) => {
        tctx.fillStyle = '#fef08a';
        tctx.beginPath();
        tctx.arc(mx, my, 3.6, 0, Math.PI * 2);
        tctx.fill();
        tctx.strokeStyle = 'rgba(254, 240, 138, 0.85)';
        tctx.lineWidth = 1.6;
        tctx.beginPath();
        tctx.moveTo(mx - 6, my);
        tctx.lineTo(mx + 6, my);
        tctx.moveTo(mx, my - 6);
        tctx.lineTo(mx, my + 6);
        tctx.stroke();
      };
      draw10mMark(fx + 229, 300);
      draw10mMark(fx + fw - 229, 300);

      // Corner arcs (r = 12) + 5m substitution zone ticks along top & bottom touchlines
      tctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      tctx.lineWidth = 2.4;
      const cR = 12;
      tctx.beginPath();
      tctx.arc(fx, fy, cR, 0, Math.PI / 2);
      tctx.stroke();
      tctx.beginPath();
      tctx.arc(fx + fw, fy, cR, Math.PI / 2, Math.PI);
      tctx.stroke();
      tctx.beginPath();
      tctx.arc(fx, fy + fh, cR, -Math.PI / 2, 0);
      tctx.stroke();
      tctx.beginPath();
      tctx.arc(fx + fw, fy + fh, cR, Math.PI, Math.PI * 1.5);
      tctx.stroke();

      // 5m Substitution zone hash marks (each team has 5m zone on own half)
      tctx.lineWidth = 2.2;
      for (const sx of [408, 468, 532, 592]) {
        tctx.beginPath();
        tctx.moveTo(sx, fy - 6);
        tctx.lineTo(sx, fy + 6);
        tctx.moveTo(sx, fy + fh - 6);
        tctx.lineTo(sx, fy + fh + 6);
        tctx.stroke();
      }

      // Smaller Futsal Goals (3m x 2m scaled)
      const drawFutsalGoal = (left: boolean) => {
        const gw = 20;
        const gh = 68;
        const gx = left ? fx - gw : fx + fw;
        const gy = 300 - gh / 2;

        tctx.fillStyle = 'rgba(15, 23, 42, 0.42)';
        tctx.fillRect(gx, gy, gw, gh);

        tctx.strokeStyle = 'rgba(248, 250, 252, 0.28)';
        tctx.lineWidth = 1;
        for (let x = gx + 5; x < gx + gw; x += 5) {
          tctx.beginPath();
          tctx.moveTo(x, gy);
          tctx.lineTo(x, gy + gh);
          tctx.stroke();
        }
        for (let y = gy + 7; y < gy + gh; y += 7) {
          tctx.beginPath();
          tctx.moveTo(gx, y);
          tctx.lineTo(gx + gw, y);
          tctx.stroke();
        }

        tctx.strokeStyle = '#f8fafc';
        tctx.lineWidth = 3;
        tctx.strokeRect(gx, gy, gw, gh);

        tctx.fillStyle = '#ef4444';
        tctx.beginPath();
        tctx.arc(left ? fx : fx + fw, gy, 3.6, 0, Math.PI * 2);
        tctx.arc(left ? fx : fx + fw, gy + gh, 3.6, 0, Math.PI * 2);
        tctx.fill();
      };
      drawFutsalGoal(true);
      drawFutsalGoal(false);

      tctx.restore();
      return;
    }

    // Outer stadium apron (11v11) + arquibancada com torcida cacheada
    tctx.fillStyle = '#072b16';
    tctx.fillRect(-120, -80, WORLD_W + 240, WORLD_H + 160);

    const homeCol = this.homeClub.identity.homeKit.shirtPrimary || '#10b981';
    const awayCol = this.awayClub.identity.awayKit.shirtPrimary || '#f8fafc';
    const crowdPalette = [homeCol, homeCol, awayCol, '#f8fafc', '#facc15', '#334155', '#1e293b'];
    let cSeed = 4242;
    const cRand = () => {
      cSeed = (cSeed * 1664525 + 1013904223) >>> 0;
      return cSeed / 4294967296;
    };
    // Arquibancadas norte/sul (fora da placa LED) e leste/oeste (atrás dos gols)
    for (let sy = -64; sy <= -4; sy += 6) {
      for (let sx = -95; sx < WORLD_W + 95; sx += 7) {
        if (cRand() > 0.16) {
          tctx.fillStyle = crowdPalette[Math.floor(cRand() * crowdPalette.length)];
          tctx.globalAlpha = 0.25 + cRand() * 0.25;
          tctx.fillRect(sx, sy, 4, 3.6);
        }
      }
    }
    for (let sy = WORLD_H + 4; sy <= WORLD_H + 64; sy += 6) {
      for (let sx = -95; sx < WORLD_W + 95; sx += 7) {
        if (cRand() > 0.16) {
          tctx.fillStyle = crowdPalette[Math.floor(cRand() * crowdPalette.length)];
          tctx.globalAlpha = 0.25 + cRand() * 0.25;
          tctx.fillRect(sx, sy, 4, 3.6);
        }
      }
    }
    for (let sy = 14; sy < WORLD_H - 14; sy += 6) {
      for (const sxBase of [-95, WORLD_W + 18]) {
        for (let dx = 0; dx < 72; dx += 7) {
          if (cRand() > 0.18) {
            tctx.fillStyle = sxBase < 0 ? homeCol : awayCol;
            tctx.globalAlpha = 0.24 + cRand() * 0.22;
            tctx.fillRect(sxBase + dx, sy, 4, 3.6);
          }
        }
      }
    }
    tctx.globalAlpha = 1;

    tctx.fillStyle = '#0f572c';
    tctx.fillRect(fx - 20, fy - 16, fw + 40, fh + 32);

    // Faixas verticais de corte profissional + xadrez sutil cruzado
    const stripes = 18;
    const sw = fw / stripes;
    for (let i = 0; i < stripes; i++) {
      tctx.fillStyle = i % 2 === 0 ? '#188841' : '#147236';
      tctx.fillRect(fx + i * sw, fy, sw + 0.6, fh);
    }

    const hBands = 10;
    const hb = fh / hBands;
    for (let j = 0; j < hBands; j++) {
      if (j % 2 === 0) {
        tctx.fillStyle = 'rgba(255, 255, 255, 0.024)';
        tctx.fillRect(fx, fy + j * hb, fw, hb);
      }
    }

    // Textura orgânica determinística de folhas de grama (cacheado 1x = 0 custo por frame)
    let seed = 1337;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let g = 0; g < 920; g++) {
      const gx = fx + nextRand() * fw;
      const gy = fy + nextRand() * fh;
      tctx.fillStyle =
        g % 3 === 0
          ? 'rgba(187, 247, 208, 0.065)'
          : g % 2 === 0
          ? 'rgba(5, 46, 22, 0.11)'
          : 'rgba(134, 239, 172, 0.05)';
      tctx.fillRect(gx, gy, 1.8 + nextRand() * 2.2, 1.2);
    }

    // Desgaste realista leve na pequena área e centro
    const drawWear = (wx: number, wy: number, rx: number, ry: number) => {
      const wg = tctx.createRadialGradient(wx, wy, 4, wx, wy, Math.max(rx, ry));
      wg.addColorStop(0, 'rgba(120, 80, 40, 0.13)');
      wg.addColorStop(1, 'rgba(120, 80, 40, 0)');
      tctx.fillStyle = wg;
      tctx.beginPath();
      tctx.ellipse(wx, wy, rx, ry, 0, 0, Math.PI * 2);
      tctx.fill();
    };
    drawWear(fx + 20, 300, 30, 56);
    drawWear(fx + fw - 20, 300, 30, 56);
    drawWear(500, 300, 26, 26);

    // Subtle stadium floodlight corner flares + center illumination
    for (const [flx, fly] of [
      [fx + 14, fy + 14],
      [fx + fw - 14, fy + 14],
      [fx + 14, fy + fh - 14],
      [fx + fw - 14, fy + fh - 14],
    ]) {
      const cg = tctx.createRadialGradient(flx, fly, 6, flx, fly, 220);
      cg.addColorStop(0, 'rgba(255, 255, 235, 0.08)');
      cg.addColorStop(1, 'rgba(255, 255, 235, 0)');
      tctx.fillStyle = cg;
      tctx.fillRect(0, 0, WORLD_W, WORLD_H);
    }

    const vig = tctx.createRadialGradient(500, 300, 140, 500, 300, 595);
    vig.addColorStop(0, 'rgba(255,255,255,0.06)');
    vig.addColorStop(0.7, 'rgba(255,255,255,0)');
    vig.addColorStop(1, 'rgba(2, 6, 23, 0.30)');
    tctx.fillStyle = vig;
    tctx.fillRect(-100, -60, WORLD_W + 200, WORLD_H + 120);

    // Áreas técnicas dos treinadores na lateral inferior
    tctx.strokeStyle = 'rgba(255,255,255,0.35)';
    tctx.lineWidth = 1.4;
    tctx.setLineDash([4, 3]);
    tctx.strokeRect(380, fy + fh + 3, 62, 11);
    tctx.strokeRect(558, fy + fh + 3, 62, 11);
    tctx.setLineDash([]);

    // Subtle stadium perimeter LED boards (top & bottom sidelines)
    const ledColors = ['#022c22', '#064e3b', '#0f172a', '#065f46'];
    const ledLabels = ['COPAMANAGER', 'ARENA AO VIVO', 'BRASILEIRÃO & LIBERTA', 'ESTÁDIO LOTADO'];
    for (let b = 0; b < 4; b++) {
      const bx = fx + 12 + b * 226;
      tctx.fillStyle = ledColors[b % ledColors.length];
      tctx.fillRect(bx, 4, 210, 11);
      tctx.fillRect(bx, WORLD_H - 15, 210, 11);
      tctx.fillStyle = 'rgba(226, 232, 240, 0.65)';
      tctx.font = '800 7.5px "Plus Jakarta Sans", system-ui, sans-serif';
      tctx.textAlign = 'center';
      tctx.textBaseline = 'middle';
      tctx.fillText(ledLabels[b], bx + 105, 9.5);
      tctx.fillText(ledLabels[(b + 1) % 4], bx + 105, WORLD_H - 9.5);
    }

    // Crisp FIFA pitch lines with soft outer chalk glow
    tctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    tctx.lineWidth = 5;
    tctx.strokeRect(fx, fy, fw, fh);
    tctx.strokeStyle = 'rgba(255, 255, 255, 0.93)';
    tctx.lineWidth = 2.6;
    tctx.strokeRect(fx, fy, fw, fh);

    // Halfway line
    tctx.beginPath();
    tctx.moveTo(500, fy);
    tctx.lineTo(500, fy + fh);
    tctx.stroke();

    // Center circle & spot
    tctx.beginPath();
    tctx.arc(500, 300, 72, 0, Math.PI * 2);
    tctx.stroke();

    tctx.fillStyle = '#ffffff';
    tctx.beginPath();
    tctx.arc(500, 300, 4.2, 0, Math.PI * 2);
    tctx.fill();

    // Left & Right Penalty Boxes
    const boxW = 132;
    const boxH = 264;
    const sixW = 46;
    const sixH = 128;

    tctx.strokeRect(fx, 300 - boxH / 2, boxW, boxH);
    tctx.strokeRect(fx + fw - boxW, 300 - boxH / 2, boxW, boxH);

    tctx.strokeRect(fx, 300 - sixH / 2, sixW, sixH);
    tctx.strokeRect(fx + fw - sixW, 300 - sixH / 2, sixW, sixH);

    // Penalty spots
    tctx.beginPath();
    tctx.arc(fx + 94, 300, 3.6, 0, Math.PI * 2);
    tctx.arc(fx + fw - 94, 300, 3.6, 0, Math.PI * 2);
    tctx.fill();

    // Penalty arcs
    tctx.beginPath();
    tctx.arc(fx + 94, 300, 62, -0.88, 0.88);
    tctx.stroke();

    tctx.beginPath();
    tctx.arc(fx + fw - 94, 300, 62, Math.PI - 0.88, Math.PI + 0.88);
    tctx.stroke();

    // Corner arcs
    const cR = 14;
    tctx.beginPath();
    tctx.arc(fx, fy, cR, 0, Math.PI / 2);
    tctx.stroke();
    tctx.beginPath();
    tctx.arc(fx + fw, fy, cR, Math.PI / 2, Math.PI);
    tctx.stroke();
    tctx.beginPath();
    tctx.arc(fx, fy + fh, cR, -Math.PI / 2, 0);
    tctx.stroke();
    tctx.beginPath();
    tctx.arc(fx + fw, fy + fh, cR, Math.PI, Math.PI * 1.5);
    tctx.stroke();

    // Goals with net pattern (left & right)
    const drawGoal = (left: boolean) => {
      const gx = left ? fx - 24 : fx + fw;
      const gy = 300 - 48;
      const gw = 24;
      const gh = 96;

      tctx.fillStyle = 'rgba(15, 23, 42, 0.36)';
      tctx.fillRect(gx, gy, gw, gh);

      tctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
      tctx.lineWidth = 1;
      for (let x = gx + 6; x < gx + gw; x += 6) {
        tctx.beginPath();
        tctx.moveTo(x, gy);
        tctx.lineTo(x, gy + gh);
        tctx.stroke();
      }
      for (let y = gy + 8; y < gy + gh; y += 8) {
        tctx.beginPath();
        tctx.moveTo(gx, y);
        tctx.lineTo(gx + gw, y);
        tctx.stroke();
      }

      tctx.strokeStyle = '#f8fafc';
      tctx.lineWidth = 3;
      tctx.strokeRect(gx, gy, gw, gh);

      // Goalposts dots
      tctx.fillStyle = '#ffffff';
      tctx.beginPath();
      tctx.arc(left ? fx : fx + fw, gy, 3.8, 0, Math.PI * 2);
      tctx.arc(left ? fx : fx + fw, gy + gh, 3.8, 0, Math.PI * 2);
      tctx.fill();
    };
    drawGoal(true);
    drawGoal(false);

    tctx.restore();
  }

  private unbindPointerEvents = () => {};

  private bindPointerEvents() {
    const onPointerDown = (e: PointerEvent) => {
      const rect = this.canvas.getBoundingClientRect();
      const { scale, offX, offY } = this.getViewportTransform();
      let wx = (e.clientX - rect.left - offX) / Math.max(0.01, scale);
      let wy = (e.clientY - rect.top - offY) / Math.max(0.01, scale);
      if (this.camZoom > 1.005) {
        wx = this.camX + (wx - WORLD_W / 2) / this.camZoom;
        wy = this.camY + (wy - WORLD_H / 2) / this.camZoom;
      }

      let closest: ButtonActor | null = null;
      let bestDist = 30;
      for (const actor of this.actors.values()) {
        const d = Math.hypot(actor.px - wx, actor.pz - wy);
        if (d < bestDist) {
          bestDist = d;
          closest = actor;
        }
      }

      if (closest) {
        const st = this.callbacks.getState();
        const team = closest.isHome ? st.home : st.away;
        this.inspectedPlayerId = closest.playerId;
        this.callbacks.onInspectPlayer({
          player: closest.player,
          energy: Math.round(team.liveEnergy[closest.playerId] ?? 85),
          yellows: team.yellowCards[closest.playerId] ?? 0,
          teamName: team.club.identity.shortName,
        });
      } else {
        this.inspectedPlayerId = null;
        this.callbacks.onInspectPlayer(null);
      }
    };

    this.canvas.addEventListener('pointerdown', onPointerDown);
    this.unbindPointerEvents = () => {
      this.canvas.removeEventListener('pointerdown', onPointerDown);
    };
  }

  public setPenaltyViewState(p: PenaltyStageUiState | null) {
    this.penaltyUi = p;
  }

  private spawnKickDust(x: number, y: number, yaw: number) {
    for (let i = 0; i < 6; i++) {
      const ang = yaw + Math.PI + (Math.random() - 0.5) * 1.1;
      const spd = 25 + Math.random() * 45;
      this.dustParticles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: i % 2 === 0 ? 'rgba(134, 239, 172, 0.7)' : 'rgba(161, 98, 7, 0.55)',
        size: 2.2 + Math.random() * 2.2,
        age: 0,
        life: 0.34 + Math.random() * 0.14,
      });
    }
  }

  public triggerShotImpact(power01 = 0.8, kickerPlayerId?: string | null) {
    // ZERO tremor na tela! Apenas o batedor treme/recua no chute.
    this.shotSlowMoTimer = 0.24;
    this.shotImpactFired = false;
    this.actionElapsedSec = 0;
    this.segStartX = this.bx;
    this.segStartY = this.by;

    const st = this.callbacks.getState();
    const pid = kickerPlayerId ?? st.carrierId;
    if (pid) {
      for (const actor of this.actors.values()) {
        if (actor.playerId === pid) {
          actor.animMode = 'KICK';
          actor.animTimer = 0;
          actor.animDuration = 0.36;
          actor.kickerShakeTimer = 0.22 + power01 * 0.14;
          this.spawnKickDust(actor.px, actor.pz, actor.yaw);
        }
      }
    }

    if (st.motionKind === 'SHOT_FLIGHT') {
      const shotTargetX = st.shotVisualTarget?.x ?? st.targetBallX;
      const defendingIsAway = shotTargetX >= 500;
      const gkTeam = defendingIsAway ? st.away : st.home;
      const gkId = gkTeam.onPitchIds[0];
      if (gkId) {
        const gkActor = this.actors.get(`${defendingIsAway ? 'A' : 'H'}_${gkId}`);
        if (gkActor) {
          gkActor.animMode = 'GK_DIVE';
          gkActor.animTimer = 0;
          gkActor.animDuration = 0.72;
          const aimY = st.shotVisualTarget?.y ?? st.targetBallY;
          const dy = aimY - gkActor.pz;
          gkActor.diveDir = dy >= 0 ? 1 : -1;
          gkActor.diveReach = Math.min(34, Math.max(15, Math.abs(dy) * 0.92));
        }
      }
    }
  }

  public skipReplay() {
    if (this.replayActive) {
      this.replayActive = false;
      this.replayLabel = null;
      this.callbacks.onReplayStateChange?.(false, null);
    }
    this.pendingReplayTimer = 0;
    this.pendingReplayLabel = null;
  }

  private startReplay(label: string, speed = 0.52) {
    if (this.replayBuffer.length < 36) return;
    this.replayActive = true;
    this.replayLabel = label;
    this.replaySpeed = speed;
    this.replayCursor = Math.max(0, this.replayBuffer.length - 165);
    this.callbacks.onReplayStateChange?.(true, label);
  }

  public snapToState(st: TacticalMatchState) {
    this.bx = st.targetBallX;
    this.by = st.targetBallY;
    this.bzHeight = 0;
    this.segStartX = this.bx;
    this.segStartY = this.by;
    this.ballTrail = [];
    this.actionElapsedSec = 0;
    this.syncActorsWithState(st, true);
  }

  private syncActorsWithState(st: TacticalMatchState, snapPositions = false) {
    const activeKeys = new Set<string>();
    const targets = computeTargetPositions(st);

    const processTeam = (
      positions: ({ x: number; y: number; player: Player; slotIdx: number } | null)[],
      isHome: boolean
    ) => {
      positions.forEach((pos) => {
        if (!pos) return;
        const { player, slotIdx } = pos;
        const key = `${isHome ? 'H' : 'A'}_${player.id}`;
        activeKeys.add(key);

        let actor = this.actors.get(key);
        if (!actor) {
          const h = hashString(player.id);
          // Substitutes entering mid-match jog onto the field from the sideline instead of popping in
          const expectedMinActors = Math.max(
            8,
            st.home.onPitchIds.length + st.away.onPitchIds.length - 2
          );
          const isInitialSetup = snapPositions || this.actors.size < expectedMinActors;
          actor = {
            key,
            playerId: player.id,
            isHome,
            slotIdx,
            player,
            px: isInitialSetup ? pos.x : isHome ? 465 : 535,
            pz: isInitialSetup ? pos.y : 548,
            vx: 0,
            vz: 0,
            yaw: isHome ? 0 : Math.PI,
            runCycle: (h % 628) / 100,
            animMode: 'LOCOMOTION',
            animTimer: 0,
            animDuration: 0.4,
            diveDir: 1,
            diveReach: 22,
            kickerShakeTimer: 0,
          };
          this.actors.set(key, actor);
        } else {
          actor.slotIdx = slotIdx;
          actor.player = player;
          if (snapPositions) {
            actor.px = pos.x;
            actor.pz = pos.y;
            actor.vx = 0;
            actor.vz = 0;
          }
        }
      });
    };

    processTeam(targets.homePositions, true);
    processTeam(targets.awayPositions, false);

    for (const key of this.actors.keys()) {
      if (!activeKeys.has(key)) {
        this.actors.delete(key);
      }
    }
  }

  private triggerGoalVisualEffects(st: TacticalMatchState, prevHomeGoals?: number) {
    if (st.targetBallX > 500) this.netRippleRight = 1.9;
    else this.netRippleLeft = 1.9;
    this.crowdWaveTimer = Math.max(this.crowdWaveTimer, 4.5);
    this.pendingReplayTimer = 0.9;
    this.pendingReplayLabel = 'REPLAY · GOOOOL!';
    const goalX = st.targetBallX > 500 ? 950 : 50;
    const dirX = st.targetBallX > 500 ? -1 : 1;
    const scoredByHome =
      prevHomeGoals !== undefined ? st.homeGoals > prevHomeGoals : st.targetBallX > 500;
    const clubKit = scoredByHome
      ? this.homeClub.identity.homeKit
      : this.awayClub.identity.awayKit;
    const palette = [
      clubKit.shirtPrimary,
      clubKit.shirtSecondary,
      '#FACC15',
      '#10B981',
      '#FFFFFF',
    ];
    for (let i = 0; i < 42; i++) {
      const spreadAngle = (Math.random() - 0.5) * 1.9;
      const speedVal = 70 + Math.random() * 190;
      this.confetti.push({
        x: goalX,
        y: 300 + (Math.random() - 0.5) * 76,
        vx: Math.cos(spreadAngle) * speedVal * dirX,
        vy: Math.sin(spreadAngle) * speedVal - Math.random() * 30,
        color: palette[i % palette.length],
        size: 4 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        age: 0,
        life: 1.4 + Math.random() * 0.9,
      });
    }
  }

  private triggerActionAnimations(next: TacticalMatchState, prev: TacticalMatchState) {
    this.shotImpactFired = false;

    const carrierKey = next.carrierId
      ? `${next.possessionSide === 'HOME' ? 'H' : 'A'}_${next.carrierId}`
      : null;
    const prevCarrierKey = prev.carrierId
      ? `${prev.possessionSide === 'HOME' ? 'H' : 'A'}_${prev.carrierId}`
      : null;
    const defKey = next.duelDefenderId
      ? `${next.possessionSide === 'HOME' ? 'A' : 'H'}_${next.duelDefenderId}`
      : null;

    if (
      (next.motionKind === 'PASS_FLIGHT' ||
        next.motionKind === 'CROSS_FLIGHT' ||
        next.motionKind === 'SHOT_FLIGHT') &&
      prevCarrierKey
    ) {
      const kicker = this.actors.get(prevCarrierKey);
      if (kicker) {
        kicker.animMode = 'KICK';
        kicker.animTimer = 0;
        kicker.animDuration = 0.36;
        if (next.motionKind === 'SHOT_FLIGHT') {
          const pwr = next.lastShotPower ?? 0.72;
          // Tremor EXCLUSIVO no jogador que chutou!
          kicker.kickerShakeTimer = 0.22 + pwr * 0.14;
          this.spawnKickDust(kicker.px, kicker.pz, kicker.yaw);
        }
      }
    }

    if (!next.isFutsal && next.motionKind === 'CROSS_FLIGHT' && carrierKey && next.phase === 'SET_PIECE_CORNER') {
      const headerActor = this.actors.get(carrierKey);
      if (headerActor) {
        headerActor.animMode = 'HEADER';
        headerActor.animTimer = 0;
        headerActor.animDuration = 0.5;
      }
    }

    if (next.motionKind === 'SHOT_FLIGHT') {
      const shotTargetX = next.shotVisualTarget?.x ?? next.targetBallX;
      const defendingIsAway = shotTargetX >= 500;
      const gkTeam = defendingIsAway ? next.away : next.home;
      const gkId = gkTeam.onPitchIds[0];
      if (gkId) {
        const gkActor = this.actors.get(`${defendingIsAway ? 'A' : 'H'}_${gkId}`);
        if (gkActor) {
          gkActor.animMode = 'GK_DIVE';
          gkActor.animTimer = 0;
          gkActor.animDuration = 0.72;
          const aimY = next.shotVisualTarget?.y ?? next.targetBallY;
          const dy = aimY - gkActor.pz;
          gkActor.diveDir = dy >= 0 ? 1 : -1;
          gkActor.diveReach = Math.min(34, Math.max(15, Math.abs(dy) * 0.92));
        }
      }
      this.shotSlowMoTimer = Math.max(this.shotSlowMoTimer, 0.22);
    }

    if (next.motionKind === 'TACKLE_CLASH' || next.motionKind === 'INTERCEPT_CUT') {
      if (defKey) {
        const tackler = this.actors.get(defKey);
        if (tackler) {
          tackler.animMode = 'TACKLE';
          tackler.animTimer = 0;
          tackler.animDuration = 0.5;
          this.spawnKickDust(tackler.px, tackler.pz, tackler.yaw);
        }
      }
      if (
        (next.phase === 'SET_PIECE_FREEKICK' ||
          next.phase === 'PENALTY_KICK' ||
          next.phase === 'TEN_METER_KICK') &&
        prevCarrierKey
      ) {
        const fouled = this.actors.get(prevCarrierKey);
        if (fouled) {
          fouled.animMode = 'STUMBLE';
          fouled.animTimer = 0;
          fouled.animDuration = 0.65;
        }
      }

      this.clashPulses.push({
        x: next.targetBallX,
        y: next.targetBallY,
        color: next.motionKind === 'TACKLE_CLASH' ? '#facc15' : '#38bdf8',
        age: 0,
      });
    }

    if (next.lastFoulClash && next.lastFoulClash.id !== this.lastClashId) {
      this.lastClashId = next.lastFoulClash.id;
      const clash = next.lastFoulClash;
      const fouledKey = `${clash.fouledSide === 'HOME' ? 'H' : 'A'}_${clash.fouledPlayerId}`;
      const fouledActor = this.actors.get(fouledKey);
      if (fouledActor) {
        fouledActor.animMode = 'FALLEN';
        fouledActor.animTimer = 0;
        fouledActor.animDuration = 1.65;
      }
      this.protestBanner = {
        x: clash.x,
        y: clash.y,
        label: clash.protestLabel,
        isControversial: clash.isControversial,
        age: 0,
      };
      this.clashPulses.push({
        x: clash.x,
        y: clash.y,
        color: clash.isCard === 'RED' ? '#ef4444' : clash.isControversial ? '#f97316' : '#facc15',
        age: 0,
      });
    }

    if (next.controversialMoment && next.controversialMoment.id !== this.lastControversyId) {
      this.lastControversyId = next.controversialMoment.id;
      if (next.phase !== 'PENALTY_KICK' && next.phase !== 'TEN_METER_KICK') {
        this.pendingReplayTimer = 0.85;
        this.pendingReplayLabel = 'REPLAY · LANCE POLÊMICO!';
      }
    }

    // Se por acaso um gol ou trave veio sem SHOT_FLIGHT (raro), dispara imediato
    if (next.woodworkHitAt && next.motionKind !== 'SHOT_FLIGHT') {
      this.woodworkBanner = { x: next.woodworkHitAt.x, y: next.woodworkHitAt.y, age: 0 };
      if (next.woodworkHitAt.side === 'LEFT') this.netRippleLeft = 0.7;
      else this.netRippleRight = 0.7;
    }

    if (next.phase === 'GOAL_SCORED' && prev.phase !== 'GOAL_SCORED' && next.motionKind !== 'SHOT_FLIGHT') {
      this.shotImpactFired = true;
      this.triggerGoalVisualEffects(next, prev.homeGoals);
      this.callbacks.onVisualImpact?.('GOAL', next);
    }

    if (
      next.phase !== prev.phase &&
      (next.phase === 'OFFSIDE' ||
        next.phase === 'SET_PIECE_FREEKICK' ||
        next.phase === 'PENALTY_KICK' ||
        next.phase === 'TEN_METER_KICK' ||
        next.phase === 'KICKOFF')
    ) {
      this.whistlePulseAge = 0;
    }
  }

  private tick = () => {
    if (this.disposed) return;

    const now = performance.now();
    const rawDt = (now - this.lastNow) / 1000;
    this.lastNow = now;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    const paused = this.callbacks.isPaused();
    const baseSpeed = this.callbacks.getSpeed();
    if (this.shotSlowMoTimer > 0) {
      this.shotSlowMoTimer = Math.max(0, this.shotSlowMoTimer - dt);
    }
    if (this.crowdWaveTimer > 0) {
      this.crowdWaveTimer = Math.max(0, this.crowdWaveTimer - dt);
    }
    const slowMult = this.shotSlowMoTimer > 0 ? 0.56 : 1;
    const speed = baseSpeed * slowMult;
    let st = this.callbacks.getState();

    // Se estiver em modo pênalti 3D interativo, renderiza direto sem avançar ticks
    if (this.penaltyUi?.active) {
      this.timeSec += dt;
      this.renderPenaltyStage(st, this.penaltyUi);
      this.frameId = requestAnimationFrame(this.tick);
      return;
    }

    // Controle de playback do Replay automático cinematográfico a 60fps interpolado
    if (this.replayActive) {
      this.timeSec += dt;
      this.replayCursor += dt * 60 * this.replaySpeed;
      if (this.replayCursor >= this.replayBuffer.length - 1.01) {
        this.skipReplay();
      } else {
        const idxA = Math.floor(this.replayCursor);
        const snapA = this.replayBuffer[idxA];
        const snapB = this.replayBuffer[Math.min(this.replayBuffer.length - 1, idxA + 1)];
        const frac = this.replayCursor - idxA;
        if (snapA && snapB) {
          this.renderReplayFrame(st, snapA, snapB, frac);
          this.frameId = requestAnimationFrame(this.tick);
          return;
        }
      }
    }

    if (this.pendingReplayTimer > 0 && !paused) {
      this.pendingReplayTimer -= dt;
      if (this.pendingReplayTimer <= 0 && this.pendingReplayLabel) {
        const lbl = this.pendingReplayLabel;
        this.pendingReplayLabel = null;
        this.startReplay(lbl, lbl.includes('GOOOOL') ? 0.46 : 0.42);
      }
    }

    if (!paused) {
      this.timeSec += dt * speed;

      if (st.phase === 'PENALTY_SHOOTOUT' && !st.shootout.finished) {
        this.shootoutElapsedSec += dt * speed;
        if (this.shootoutElapsedSec >= 1.15) {
          this.shootoutElapsedSec = 0;
          this.callbacks.onStepShootout(st);
          st = this.callbacks.getState();
        }
      } else if (
        st.phase !== 'FULLTIME' &&
        st.phase !== 'PENALTY_SHOOTOUT' &&
        st.phase !== 'HALFTIME' &&
        st.phase !== 'PENALTY_KICK' &&
        st.phase !== 'TEN_METER_KICK'
      ) {
        this.actionElapsedSec += dt * speed;
        const actionDur = Math.max(0.28, st.motionDurationSec || 0.48);

        if (this.actionElapsedSec >= actionDur) {
          const fullTimeMins = st.fullTimeMinutes || (st.isFutsal ? 40 : 90);
          const matchMinutesPerRealSecAt1x =
            fullTimeMins / Math.max(60, this.callbacks.getDurationMinutes() * 60);
          const matchDelta = this.actionElapsedSec * matchMinutesPerRealSecAt1x;

          const updatedLivePos: Record<string, { x: number; y: number }> = {
            ...st.playerLivePos,
          };
          for (const actor of this.actors.values()) {
            updatedLivePos[actor.playerId] = { x: actor.px, y: actor.pz };
          }
          const syncedCur: TacticalMatchState = {
            ...st,
            playerLivePos: updatedLivePos,
          };

          this.segStartX = this.bx;
          this.segStartY = this.by;
          this.actionElapsedSec = 0;

          const prevPhase = st.phase;
          this.callbacks.onStepMatch(syncedCur, matchDelta);
          st = this.callbacks.getState();

          this.triggerActionAnimations(st, syncedCur);
          this.syncActorsWithState(st, false);
          if (prevPhase === 'GOAL_SCORED' && st.phase === 'KICKOFF') {
            this.ballTrail = [];
            // Place the ball cleanly onto the center spot while players return to their own halves
            this.bx = 500;
            this.by = 300;
            this.bzHeight = 0;
            this.segStartX = 500;
            this.segStartY = 300;
          }
        }
      }
    }

    this.syncActorsWithState(st, false);

    // Smoothly steer Assistant Referees (11v11) or 2nd Futsal Referee (5v5) & Main Referee
    const offsideActive = !st.isFutsal && st.phase === 'OFFSIDE';
    const topTargetLine =
      offsideActive && st.targetBallX >= 500
        ? st.targetBallX
        : st.offsideLineAwayX ?? 745;
    const botTargetLine = st.isFutsal
      ? this.bx * 0.78 + 500 * 0.22
      : offsideActive && st.targetBallX < 500
      ? st.targetBallX
      : st.offsideLineHomeX ?? 255;
    const refLerp = 1 - Math.exp(-7 * dt * speed);
    this.topLinesmanX += (Math.max(46, Math.min(954, topTargetLine)) - this.topLinesmanX) * refLerp;
    this.botLinesmanX += (Math.max(46, Math.min(954, botTargetLine)) - this.botLinesmanX) * refLerp;

    const targetRefX = Math.max(120, Math.min(880, this.bx * 0.62 + 500 * 0.38));
    const targetRefY =
      st.isFutsal
        ? 18
        : this.by > 300
        ? Math.max(82, this.by - 86)
        : Math.min(518, this.by + 86);
    this.refX += (targetRefX - this.refX) * (1 - Math.exp(-4.5 * dt * speed));
    this.refY += (targetRefY - this.refY) * (1 - Math.exp(-4.5 * dt * speed));

    // Continuous 60 FPS Player Steering (zero teleportation)
    const targets = computeTargetPositions(st);
    const actionDur = Math.max(0.28, st.motionDurationSec || 0.48);
    const t = Math.min(1, this.actionElapsedSec / actionDur);

    const stepTeam = (
      positions: ({ x: number; y: number; player: Player; slotIdx: number } | null)[],
      teamState: LiveTeamState,
      isHome: boolean
    ) => {
      positions.forEach((pos) => {
        if (!pos) return;
        const { player, slotIdx } = pos;
        const key = `${isHome ? 'H' : 'A'}_${player.id}`;
        const actor = this.actors.get(key);
        if (!actor) return;

        const isCarrier = st.carrierId === player.id;
        const isDuelDef = st.duelDefenderId === player.id;
        const isSupport = st.triangleReturnId === player.id;
        const pers = getPlayerPersonality(player);

        const waveX =
          isCarrier || isDuelDef || st.phase === 'KICKOFF' || st.phase === 'OFFSIDE'
            ? 0
            : Math.sin(this.timeSec * 1.4 + slotIdx * 2.1 + (isHome ? 0 : 1.1)) * 6.5;
        const waveY =
          isCarrier || isDuelDef || st.phase === 'KICKOFF' || st.phase === 'OFFSIDE'
            ? 0
            : Math.cos(this.timeSec * 1.15 + slotIdx * 1.7 + (isHome ? 0.4 : 1.8)) * 5.2;

        const allowEdge =
          isCarrier &&
          (st.phase === 'SET_PIECE_CORNER' || st.phase === 'SET_PIECE_THROWIN');
        const minX = allowEdge ? 48 : 56;
        const maxX = allowEdge ? 952 : 944;
        const minY = allowEdge ? 46 : 50;
        const maxY = allowEdge ? 554 : 550;

        const tx = Math.max(minX, Math.min(maxX, pos.x + waveX));
        const ty = Math.max(minY, Math.min(maxY, pos.y + waveY));
        const dx = tx - actor.px;
        const dz = ty - actor.pz;
        const dist = Math.hypot(dx, dz);

        const energy = teamState.liveEnergy[player.id] ?? 85;
        const staminaFactor = 0.76 + 0.24 * (energy / 100);
        const pressSpeedBoost =
          teamState.tactics.pressure === 'ALTA'
            ? 1.1
            : teamState.tactics.pressure === 'BAIXA'
            ? 0.93
            : 1.0;
        const styleSpeedBoost =
          teamState.tactics.playStyle === 'CONTRA_ATAQUE_RAPIDO' ||
          teamState.tactics.playStyle === 'TRANSICAO_RAPIDA' ||
          teamState.tactics.playStyle === 'PRESSAO_ALTA' ||
          teamState.tactics.playStyle === 'TUDO_OU_NADA'
            ? 1.08
            : teamState.tactics.playStyle === 'CONTROLE_DE_RITMO'
            ? 0.94
            : 1.0;
        // Scale 0..1000 engine units per second cleanly from speed stat + personality sprint bias + tactics
        const baseMaxUnits =
          (128 + (player.stats.vel / 100) * 78) *
          (0.94 + pers.sprintBias * 0.08) *
          pressSpeedBoost *
          styleSpeedBoost;
        const urgency =
          st.phase === 'KICKOFF' || st.phase === 'GOAL_SCORED'
            ? 1.92
            : st.phase === 'OFFSIDE' && isCarrier
            ? 1.55
            : isCarrier || isDuelDef || isSupport
            ? 1.32
            : st.phase === 'TRANSITION'
            ? 1.16
            : 1.05;
        const maxSpeed = baseMaxUnits * staminaFactor * urgency * speed;

        const desiredSpeed = dist < 1.2 ? 0 : Math.min(maxSpeed, dist * 4.6);
        const dirX = dist > 0.01 ? dx / dist : 0;
        const dirZ = dist > 0.01 ? dz / dist : 0;
        const desiredVx = dirX * desiredSpeed;
        const desiredVz = dirZ * desiredSpeed;

        const accelAlpha = 1 - Math.exp(-11 * dt);
        actor.vx += (desiredVx - actor.vx) * accelAlpha;
        actor.vz += (desiredVz - actor.vz) * accelAlpha;

        actor.px = Math.max(minX, Math.min(maxX, actor.px + actor.vx * dt));
        actor.pz = Math.max(minY, Math.min(maxY, actor.pz + actor.vz * dt));

        const actualSpeed = Math.hypot(actor.vx, actor.vz);
        if (actualSpeed > 4) {
          actor.runCycle += dt * (4 + actualSpeed * 0.14);
        }

        const targetYaw =
          actualSpeed > 6
            ? Math.atan2(actor.vz, actor.vx)
            : Math.atan2(this.by - actor.pz, this.bx - actor.px);
        let yawDiff = targetYaw - actor.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
        actor.yaw += yawDiff * (1 - Math.exp(-13 * dt));

        if (actor.kickerShakeTimer > 0) {
          actor.kickerShakeTimer = Math.max(0, actor.kickerShakeTimer - dt);
        }
        if (actor.animMode !== 'LOCOMOTION') {
          actor.animTimer += dt * speed;
          if (actor.animTimer >= actor.animDuration) {
            actor.animMode = 'LOCOMOTION';
            actor.animTimer = 0;
          }
        }
      });
    };

    stepTeam(targets.homePositions, st.home, true);
    stepTeam(targets.awayPositions, st.away, false);

    // Separação suave entre jogadores de linha para evitar empilhamento dentro da área, mantendo dentro do campo
    const outfieldActors = [...this.actors.values()].filter((a) => a.slotIdx > 0);
    for (let i = 0; i < outfieldActors.length; i++) {
      const a = outfieldActors[i];
      for (let j = i + 1; j < outfieldActors.length; j++) {
        const b = outfieldActors[j];
        const dx = b.px - a.px;
        const dz = b.pz - a.pz;
        const d = Math.hypot(dx, dz);
        if (d > 0.05 && d < 24) {
          const push = (24 - d) * 0.28;
          const nx = dx / d;
          const nz = dz / d;
          a.px = Math.max(56, Math.min(944, a.px - nx * push));
          a.pz = Math.max(50, Math.min(550, a.pz - nz * push));
          b.px = Math.max(56, Math.min(944, b.px + nx * push));
          b.pz = Math.max(50, Math.min(550, b.pz + nz * push));
        }
      }
    }

    // Continuous Ball Interpolation + Arc Height + Spin + Visual Shot Staging
    const carrierKey = st.carrierId
      ? `${st.possessionSide === 'HOME' ? 'H' : 'A'}_${st.carrierId}`
      : null;
    const carrierActor = carrierKey ? this.actors.get(carrierKey) : undefined;
    const prevBx = this.bx;
    const prevBy = this.by;

    if (st.motionKind === 'SHOT_FLIGHT') {
      if (st.phase === 'GOAL_SCORED') {
        // Bola dispara RÁPIDO até a rede nos primeiros 0.40s; rede & confetti disparam no impacto real!
        const ballFlightSec = 0.4;
        const ballT = Math.min(1, this.actionElapsedSec / ballFlightSec);
        const easeBall = 1 - Math.pow(1 - ballT, 1.35);
        this.bx = this.segStartX + (st.targetBallX - this.segStartX) * easeBall;
        this.by = this.segStartY + (st.targetBallY - this.segStartY) * easeBall;
        this.bzHeight =
          ballT < 1 ? Math.sin(ballT * Math.PI) * Math.max(4, st.ballArcHeight) : 0;

        if (ballT >= 0.92 && !this.shotImpactFired) {
          this.shotImpactFired = true;
          this.triggerGoalVisualEffects(st);
          this.callbacks.onVisualImpact?.('GOAL', st);
        }
      } else if (st.shotVisualTarget) {
        // Primeiro a bola vai rápido até o gol / goleiro / trave (0 -> 0.56), depois rebate/defende!
        const vt = st.shotVisualTarget;
        const impactT = 0.56;
        if (t <= impactT) {
          const subT = t / impactT;
          const easeIn = 1 - Math.pow(1 - subT, 1.4);
          this.bx = this.segStartX + (vt.x - this.segStartX) * easeIn;
          this.by = this.segStartY + (vt.y - this.segStartY) * easeIn;
          this.bzHeight = Math.sin(subT * Math.PI * 0.72) * Math.max(5, st.ballArcHeight);
        } else {
          if (!this.shotImpactFired) {
            this.shotImpactFired = true;
            if (vt.outcome === 'WOODWORK' && st.woodworkHitAt) {
              this.woodworkBanner = { x: st.woodworkHitAt.x, y: st.woodworkHitAt.y, age: 0 };
              if (st.woodworkHitAt.side === 'LEFT') this.netRippleLeft = 0.7;
              else this.netRippleRight = 0.7;
              this.clashPulses.push({ x: vt.x, y: vt.y, color: '#f97316', age: 0 });
              this.callbacks.onVisualImpact?.('WOODWORK', st);
            } else {
              this.clashPulses.push({
                x: vt.x,
                y: vt.y,
                color: vt.outcome === 'MISS' ? '#94a3b8' : '#38bdf8',
                age: 0,
              });
              if (vt.outcome === 'SAVE' || vt.outcome === 'CORNER') {
                this.saveBanner = {
                  x: vt.x > 500 ? 912 : 88,
                  y: Math.max(85, Math.min(515, vt.y)),
                  label: vt.outcome === 'CORNER' ? 'ESPALMOU!' : 'DEFENDEU!',
                  color: '#38bdf8',
                  age: 0,
                };
                this.callbacks.onVisualImpact?.('SAVE', st);
              } else if (vt.outcome === 'MISS') {
                this.saveBanner = {
                  x: vt.x > 500 ? 920 : 80,
                  y: Math.max(85, Math.min(515, vt.y)),
                  label: 'PRA FORA!',
                  color: '#cbd5e1',
                  age: 0,
                };
              }
            }
          }
          const rebT = (t - impactT) / (1 - impactT);
          const easeOut = 1 - Math.pow(1 - rebT, 1.85);
          this.bx = vt.x + (st.targetBallX - vt.x) * easeOut;
          this.by = vt.y + (st.targetBallY - vt.y) * easeOut;
          this.bzHeight = Math.sin(rebT * Math.PI) * (vt.outcome === 'CORNER' ? 16 : 9);
        }
      } else {
        const easeT = 1 - Math.pow(1 - t, 1.45);
        this.bx = this.segStartX + (st.targetBallX - this.segStartX) * easeT;
        this.by = this.segStartY + (st.targetBallY - this.segStartY) * easeT;
        this.bzHeight = Math.sin(t * Math.PI) * Math.max(0, st.ballArcHeight);
      }

      if (!paused) {
        this.ballTrail.push({ x: this.bx, y: this.by - this.bzHeight * 0.55, age: 0 });
        if (this.ballTrail.length > 16) this.ballTrail.shift();
      }
    } else if (
      st.motionKind === 'PASS_FLIGHT' ||
      st.motionKind === 'CROSS_FLIGHT' ||
      st.motionKind === 'INTERCEPT_CUT'
    ) {
      const easeT = 1 - Math.pow(1 - t, 1.85);
      this.bx = this.segStartX + (st.targetBallX - this.segStartX) * easeT;
      this.by = this.segStartY + (st.targetBallY - this.segStartY) * easeT;
      const crossLift =
        st.motionKind === 'CROSS_FLIGHT'
          ? Math.max(st.isFutsal ? 8 : 28, st.ballArcHeight)
          : Math.max(0, st.ballArcHeight);
      this.bzHeight = Math.sin(t * Math.PI) * crossLift;

      if (!paused) {
        this.ballTrail.push({ x: this.bx, y: this.by - this.bzHeight * 0.55, age: 0 });
        if (this.ballTrail.length > 14) this.ballTrail.shift();
      }
    } else if (st.motionKind === 'DRIBBLE_RUN' && carrierActor) {
      const fx = Math.cos(carrierActor.yaw);
      const fy = Math.sin(carrierActor.yaw);
      const rx = -fy;
      const ry = fx;
      const tap = Math.sin(t * Math.PI * 4) * 5.2;
      const desiredX = carrierActor.px + fx * (BUTTON_RADIUS + 4) + rx * tap;
      const desiredY = carrierActor.pz + fy * (BUTTON_RADIUS + 4) + ry * tap;
      const alpha = 1 - Math.exp(-20 * dt);
      this.bx += (desiredX - this.bx) * alpha;
      this.by += (desiredY - this.by) * alpha;
      this.bzHeight = Math.abs(Math.sin(t * Math.PI * 4)) * 1.2;
    } else if (st.motionKind === 'TACKLE_CLASH') {
      const clashT = 1 - Math.pow(1 - t, 2.2);
      this.bx = this.segStartX + (st.targetBallX - this.segStartX) * clashT;
      this.by = this.segStartY + (st.targetBallY - this.segStartY) * clashT;
      this.bzHeight = Math.sin(t * Math.PI) * 5;
    } else if (carrierActor && st.motionKind === 'SETTLE_TOUCH') {
      const fx = Math.cos(carrierActor.yaw);
      const fy = Math.sin(carrierActor.yaw);
      const desiredX = carrierActor.px + fx * (BUTTON_RADIUS + 3);
      const desiredY = carrierActor.pz + fy * (BUTTON_RADIUS + 3);
      const alpha = 1 - Math.exp(-15 * dt);
      this.bx += (desiredX - this.bx) * alpha;
      this.by += (desiredY - this.by) * alpha;
      this.bzHeight = Math.max(0, 1 - t * 2) * 2.5;
    } else {
      const alpha = 1 - Math.exp(-10 * dt);
      this.bx += (st.targetBallX - this.bx) * alpha;
      this.by += (st.targetBallY - this.by) * alpha;
      this.bzHeight += (0 - this.bzHeight) * alpha;
    }

    const ballMove = Math.hypot(this.bx - prevBx, this.by - prevBy);
    this.ballSpin += ballMove * 0.14;

    // Age trails, dust, clash ripples, woodwork callout & referee whistle
    for (let i = this.ballTrail.length - 1; i >= 0; i--) {
      this.ballTrail[i].age += dt;
      if (this.ballTrail[i].age > 0.28) this.ballTrail.splice(i, 1);
    }
    for (let i = this.dustParticles.length - 1; i >= 0; i--) {
      const d = this.dustParticles[i];
      d.age += dt;
      if (d.age >= d.life) {
        this.dustParticles.splice(i, 1);
      } else {
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.vx *= 0.92;
        d.vy *= 0.92;
      }
    }
    for (let i = this.clashPulses.length - 1; i >= 0; i--) {
      this.clashPulses[i].age += dt;
      if (this.clashPulses[i].age > 0.48) this.clashPulses.splice(i, 1);
    }
    if (this.woodworkBanner) {
      this.woodworkBanner.age += dt;
      if (this.woodworkBanner.age > 1.1) this.woodworkBanner = null;
    }
    if (this.saveBanner) {
      this.saveBanner.age += dt;
      if (this.saveBanner.age > 1.25) this.saveBanner = null;
    }
    for (let i = this.confetti.length - 1; i >= 0; i--) {
      const p = this.confetti[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.confetti.splice(i, 1);
      } else {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= 0.975;
        p.vy *= 0.975;
        p.rot += p.vrot * dt;
      }
    }
    if (this.whistlePulseAge < 1.2) {
      this.whistlePulseAge += dt;
    }
    if (this.netRippleLeft > 0) this.netRippleLeft = Math.max(0, this.netRippleLeft - dt);
    if (this.netRippleRight > 0) this.netRippleRight = Math.max(0, this.netRippleRight - dt);
    if (this.protestBanner) {
      this.protestBanner.age += dt;
      if (this.protestBanner.age > 1.85) this.protestBanner = null;
    }

    // Interpolação suave da câmera (aproxima levemente em chutes e gols, SEM tremer tela)
    const targetZoom =
      st.phase === 'GOAL_SCORED'
        ? 1.16
        : this.shotSlowMoTimer > 0 || st.motionKind === 'SHOT_FLIGHT'
        ? 1.11
        : 1.0;
    const targetCx =
      targetZoom > 1.01
        ? Math.max(WORLD_W / (2 * targetZoom), Math.min(WORLD_W - WORLD_W / (2 * targetZoom), this.bx * 0.65 + 500 * 0.35))
        : 500;
    const targetCy =
      targetZoom > 1.01
        ? Math.max(WORLD_H / (2 * targetZoom), Math.min(WORLD_H - WORLD_H / (2 * targetZoom), this.by * 0.6 + 300 * 0.4))
        : 300;
    const camLerp = 1 - Math.exp(-7 * dt);
    this.camZoom += (targetZoom - this.camZoom) * camLerp;
    this.camX += (targetCx - this.camX) * camLerp;
    this.camY += (targetCy - this.camY) * camLerp;

    // Grava buffer de replay em 60fps reais (~3.5s = 210 frames)
    if (!paused) {
      this.replayRecordAccum += dt;
      if (this.replayRecordAccum >= 0.015) {
        this.replayRecordAccum = 0;
        const actorsSnap: ReplayActorSnap[] = [];
        for (const actor of this.actors.values()) {
          const teamSt = actor.isHome ? st.home : st.away;
          actorsSnap.push({
            isHome: actor.isHome,
            slotIdx: actor.slotIdx,
            number: actor.player.number || actor.slotIdx + 1,
            name: actor.player.shortName,
            px: actor.px,
            pz: actor.pz,
            yaw: actor.yaw,
            yellows: teamSt.yellowCards[actor.playerId] ?? 0,
            energy: teamSt.liveEnergy[actor.playerId] ?? 85,
            injured: Boolean(teamSt.injuredIds[actor.playerId]),
            animMode: actor.animMode,
            kickerShake: actor.kickerShakeTimer,
          });
        }
        this.replayBuffer.push({
          bx: this.bx,
          by: this.by,
          bz: this.bzHeight,
          motionKind: st.motionKind,
          netLeft: this.netRippleLeft,
          netRight: this.netRippleRight,
          actors: actorsSnap,
        });
        if (this.replayBuffer.length > 210) {
          this.replayBuffer.shift();
        }
      }
    }

    this.renderFrame(st);
    this.frameId = requestAnimationFrame(this.tick);
  };

  private drawLinesman(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    isTop: boolean,
    flagRaised: boolean
  ) {
    ctx.save();
    // Ground shadow
    ctx.fillStyle = 'rgba(2, 6, 23, 0.45)';
    ctx.beginPath();
    ctx.ellipse(x + 1.5, y + 3, 9.5, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();

    if (flagRaised) {
      const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * 14);
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.45 + pulse * 0.5})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(x, y, 16 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Linesman disc (distinct referee kit: bright yellow/charcoal)
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(x, y, 9.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(x, y, 7.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, 3.2, 0, Math.PI * 2);
    ctx.stroke();

    // Flag stick & checkered red/yellow flag!
    const dirY = isTop ? 1 : -1;
    const stickAngle = flagRaised
      ? (isTop ? Math.PI * 0.5 : -Math.PI * 0.5) + Math.sin(this.timeSec * 16) * 0.18
      : isTop
      ? Math.PI * 0.12
      : -Math.PI * 0.12;
    const stickLen = flagRaised ? 21 : 13;
    const tipX = x + Math.cos(stickAngle) * stickLen;
    const tipY = y + Math.sin(stickAngle) * stickLen + (flagRaised ? 0 : dirY * 2);

    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + 4, y);
    ctx.lineTo(tipX, tipY);
    ctx.stroke();

    // Flag cloth (larger & waving when offside is flagged)
    const fw = flagRaised ? 12 : 7;
    const fh = flagRaised ? 8 : 5;
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(tipX, tipY - fh / 2, fw, fh);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(tipX, tipY - fh / 2, fw / 2, fh / 2);
    ctx.fillRect(tipX + fw / 2, tipY, fw / 2, fh / 2);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(tipX, tipY - fh / 2, fw, fh);

    if (flagRaised) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      const badgeW = 94;
      const badgeX = Math.max(54, Math.min(946, x)) - badgeW / 2;
      const badgeY = isTop ? y + 18 : y - 34;
      ctx.beginPath();
      ctx.roundRect(badgeX, badgeY, badgeW, 17, 5);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.font = '800 9.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('BANDEIRINHA!', badgeX + badgeW / 2, badgeY + 8.5);
    }

    ctx.restore();
  }

  private drawLivingCrowdAndLed(ctx: CanvasRenderingContext2D, st: TacticalMatchState) {
    const isGoal = st.phase === 'GOAL_SCORED';
    const isHot =
      isGoal ||
      st.crowdMood === 'ELECTRIC' ||
      st.phase === 'ATTACK_BOX' ||
      Boolean(st.shoutBoost && st.minuteFloat < st.shoutBoost.expiresAtMinute);
    const waveOn = this.crowdWaveTimer > 0;
    const waveCrestX = ((this.timeSec * 440) % 1220) - 110;

    // 1. Torcida animada na arquibancada (pulando, bandeirões, cachecóis e flashes de câmera)
    for (let i = 0; i < this.crowdFans.length; i++) {
      const fan = this.crowdFans[i];
      let hop = Math.sin(this.timeSec * (isHot ? 9.5 : 3.4) + fan.phase) * (isHot ? 2.6 : 0.9);
      let waveLift = 0;
      if (waveOn) {
        const dWave = Math.abs(fan.x - waveCrestX);
        if (dWave < 95) {
          waveLift = (1 - dWave / 95) * 6.5;
        }
      }
      const fy = fan.y - Math.max(0, hop) - waveLift;

      // Cabeça/camisa do torcedor
      ctx.fillStyle = fan.color;
      ctx.beginPath();
      ctx.arc(fan.x, fy, fan.size, 0, Math.PI * 2);
      ctx.fill();

      // Cachecol balançando acima na ola ou no ataque!
      if ((fan.hasScarf && (isHot || waveLift > 1.5)) || waveLift > 2.2) {
        ctx.strokeStyle = i % 2 === 0 ? '#facc15' : '#ffffff';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(fan.x - 4, fy - 4);
        ctx.lineTo(fan.x + 4, fy - 6 - Math.sin(this.timeSec * 14 + fan.phase) * 2.5);
        ctx.stroke();
      }

      // Bandeirões balançando na arquibancada
      if (fan.hasFlag) {
        const flagWave = Math.sin(this.timeSec * (isHot ? 10 : 4.2) + fan.phase) * 3.5;
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(fan.x, fy);
        ctx.lineTo(fan.x + flagWave * 0.4, fy - 12);
        ctx.stroke();
        ctx.fillStyle = fan.color;
        ctx.beginPath();
        ctx.moveTo(fan.x + flagWave * 0.4, fy - 12);
        ctx.lineTo(fan.x + flagWave * 0.4 + 10, fy - 9 + flagWave * 0.35);
        ctx.lineTo(fan.x + flagWave * 0.4, fy - 6);
        ctx.closePath();
        ctx.fill();
      }

      // Flashes de celular / câmera na torcida em lances de perigo ou gol!
      const flashTrig = Math.sin(this.timeSec * 18.7 + i * 11.3);
      if (flashTrig > (isGoal || waveOn ? 0.93 : isHot ? 0.968 : 0.988)) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
        ctx.beginPath();
        ctx.arc(fan.x, fy - 2, 4.4, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 2. Placas de LED reativas ao redor do campo
    const homeSig = this.homeClub.identity.sigla;
    const awaySig = this.awayClub.identity.sigla;
    const ledMessage = isGoal
      ? 'GOOOOL! EXPLODE A ARQUIBANCADA!'
      : waveOn
      ? `OLA NA ARENA · TORCIDA DE ${homeSig} EMPURRA!`
      : st.phase === 'OFFSIDE'
      ? 'IMPEDIMENTO MARCADO PELA ARBITRAGEM!'
      : st.phase === 'PENALTY_KICK' || st.phase === 'TEN_METER_KICK'
      ? 'CORAÇÃO NA BOCA · COBRANÇA DE PÊNALTI!'
      : st.shoutBoost && st.minuteFloat < st.shoutBoost.expiresAtMinute
      ? `${homeSig} NA PRESSÃO! GRITO DA BEIRA DO CAMPO!`
      : `${homeSig} x ${awaySig} · ARENA LOTADA AO VIVO`;
    const ledBg = isGoal
      ? '#b45309'
      : waveOn
      ? '#065f46'
      : st.phase === 'OFFSIDE'
      ? '#991b1b'
      : '#022c22';
    const ledPulse = 0.72 + 0.28 * Math.sin(this.timeSec * (isHot ? 9 : 3.2));
    for (let b = 0; b < 4; b++) {
      const bx = 54 + b * 226;
      ctx.fillStyle = ledBg;
      ctx.fillRect(bx, 4, 210, 11);
      ctx.fillRect(bx, WORLD_H - 15, 210, 11);
      ctx.fillStyle = isGoal
        ? `rgba(254, 240, 138, ${ledPulse})`
        : waveOn
        ? `rgba(110, 231, 183, ${ledPulse})`
        : 'rgba(248, 250, 252, 0.78)';
      ctx.font = '800 7.4px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ledMessage, bx + 105, 9.5, 200);
      ctx.fillText(ledMessage, bx + 105, WORLD_H - 9.5, 200);
    }
  }

  private renderFrame(st: TacticalMatchState) {
    this.isFutsal = Boolean(st.isFutsal);
    this.ensureTurfCache();
    const ctx = this.ctx;
    const { scale, offX, offY } = this.getViewportTransform();

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.isFutsal ? '#020617' : '#051f10';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.save();
    ctx.scale(this.dpr, this.dpr);

    // Zoom cinematográfico aplicado ANTES de desenhar o gramado para manter linhas, gols e botões 100% travados 1:1!
    if (this.camZoom > 1.005) {
      ctx.translate(offX + (WORLD_W / 2) * scale, offY + (WORLD_H / 2) * scale);
      ctx.scale(this.camZoom, this.camZoom);
      ctx.translate(-(offX + this.camX * scale), -(offY + this.camY * scale));
    }

    ctx.drawImage(this.turfOffscreen, 0, 0, this.cssW, this.cssH);

    ctx.translate(offX, offY);
    ctx.scale(scale, scale);

    this.drawLivingCrowdAndLed(ctx, st);

    // Bandeirinhas de escanteio balançando suavemente no gramado 11v11
    if (!st.isFutsal) {
      const wave = Math.sin(this.timeSec * 4.5) * 2.5;
      for (const [cx, cy, dir] of [
        [42, 32, 1],
        [958, 32, -1],
        [42, 568, 1],
        [958, 568, -1],
      ] as [number, number, number][]) {
        ctx.strokeStyle = '#e2e8f0';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx, cy - 11);
        ctx.stroke();
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.moveTo(cx, cy - 11);
        ctx.lineTo(cx + dir * 8, cy - 8.5 + wave * 0.4);
        ctx.lineTo(cx, cy - 5.5);
        ctx.closePath();
        ctx.fill();
      }
    }

    // 0. Rede balançando fisicamente após gol ou bola na trave
    const drawNetRipple = (left: boolean, strength: number) => {
      const gw = st.isFutsal ? 20 : 24;
      const gh = st.isFutsal ? 68 : 96;
      const gx = left ? 42 - gw : 958;
      const gy = 300 - gh / 2;
      const bulge = Math.sin(this.timeSec * 24) * 9 * Math.min(1, strength);
      const dir = left ? -1 : 1;
      ctx.save();
      ctx.fillStyle = `rgba(250, 204, 21, ${0.14 * Math.min(1, strength)})`;
      ctx.fillRect(gx, gy, gw, gh);
      ctx.strokeStyle = `rgba(255, 255, 255, ${0.45 + 0.45 * Math.min(1, strength)})`;
      ctx.lineWidth = 1.6;
      for (let i = 1; i <= 5; i++) {
        const yLine = gy + (gh * i) / 6;
        ctx.beginPath();
        ctx.moveTo(left ? 42 : 958, yLine);
        ctx.quadraticCurveTo(
          (left ? 42 - gw : 958 + gw) + dir * Math.abs(bulge),
          yLine + bulge * 0.35,
          left ? 42 - gw : 958 + gw,
          yLine
        );
        ctx.stroke();
      }
      ctx.restore();
    };
    if (st.phase === 'GOAL_SCORED' || this.netRippleRight > 0.05) {
      const s = st.phase === 'GOAL_SCORED' && st.targetBallX > 500 ? 1 : this.netRippleRight;
      if (s > 0.05) drawNetRipple(false, s);
    }
    if (st.phase === 'GOAL_SCORED' || this.netRippleLeft > 0.05) {
      const s = st.phase === 'GOAL_SCORED' && st.targetBallX <= 500 ? 1 : this.netRippleLeft;
      if (s > 0.05) drawNetRipple(true, s);
    }

    // 0b. Center-circle Kickoff pulse ring
    if (st.phase === 'KICKOFF') {
      const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * 8);
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${0.35 + pulse * 0.4})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(500, 300, 16 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 0c. Futsal 10m Direct Free Kick spotlight (no wall)
    if (st.isFutsal && st.phase === 'TEN_METER_KICK') {
      const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * 11);
      ctx.save();
      ctx.strokeStyle = `rgba(251, 146, 60, ${0.55 + pulse * 0.4})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(st.targetBallX, st.targetBallY, 18 + pulse * 6, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = 'rgba(254, 240, 138, 0.96)';
      ctx.font = '800 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('TIRO DE 10M (SEM BARREIRA)', st.targetBallX, st.targetBallY - 26);
      ctx.restore();
    }

    // 1. Clash ripples on grass/court
    for (const pulse of this.clashPulses) {
      const p = pulse.age / 0.45;
      ctx.save();
      ctx.strokeStyle = pulse.color;
      ctx.globalAlpha = (1 - p) * 0.85;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, 12 + p * 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 1b. "NA TRAVE!" callout when shot hits goalpost
    if (this.woodworkBanner) {
      const p = this.woodworkBanner.age / 1.1;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - p);
      ctx.fillStyle = '#f97316';
      ctx.font = '900 12px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      const wx = Math.max(85, Math.min(915, this.woodworkBanner.x));
      ctx.fillText('NA TRAVE!', wx, this.woodworkBanner.y - 16 - p * 14);
      ctx.restore();
    }

    // 1c. Callout flutuante de defesa do goleiro ou chute pra fora
    if (this.saveBanner) {
      const p = this.saveBanner.age / 1.25;
      const sx = Math.max(92, Math.min(908, this.saveBanner.x));
      const sy = Math.max(66, this.saveBanner.y - 20 - p * 16);
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, p - 0.35) * 1.55);
      ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(sx - 44, sy - 10, 88, 20, 6);
      ctx.fill();
      ctx.strokeStyle = this.saveBanner.color;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = this.saveBanner.color;
      ctx.font = '900 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.saveBanner.label, sx, sy);
      ctx.restore();
    }

    // 2. Subtle pass/shot ball trail
    if (this.ballTrail.length > 1) {
      for (let i = 1; i < this.ballTrail.length; i++) {
        const pt = this.ballTrail[i];
        const prevPt = this.ballTrail[i - 1];
        const alpha = Math.max(0, 1 - pt.age / 0.28) * 0.35;
        ctx.strokeStyle =
          st.motionKind === 'SHOT_FLIGHT'
            ? `rgba(250, 204, 21, ${alpha})`
            : `rgba(255, 255, 255, ${alpha})`;
        ctx.lineWidth = 3.5 * (i / this.ballTrail.length);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(prevPt.x, prevPt.y);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();
      }
    }

    // 2b. Offside line overlay + shaded offside zone + ball fetch guide (11v11 only)
    if (!st.isFutsal && st.phase === 'OFFSIDE') {
      const offsideX = Math.max(46, Math.min(954, st.targetBallX));
      ctx.save();
      // Shade the offside side (whichever goal was being attacked when flagged)
      if (offsideX >= 500) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.11)';
        ctx.fillRect(offsideX, 32, 958 - offsideX, 536);
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.11)';
        ctx.fillRect(42, 32, offsideX - 42, 536);
      }

      ctx.strokeStyle = 'rgba(250, 204, 21, 0.95)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([8, 6]);
      ctx.beginPath();
      ctx.moveTo(offsideX, 32);
      ctx.lineTo(offsideX, 568);
      ctx.stroke();
      ctx.setLineDash([]);

      const badgeX = Math.max(115, Math.min(885, offsideX));
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.beginPath();
      ctx.roundRect(badgeX - 64, 37, 128, 22, 6);
      ctx.fill();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.stroke();

      ctx.fillStyle = '#fde047';
      ctx.font = '900 10.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('IMPEDIMENTO!', badgeX, 48);

      // Show dashed fetch path from the defending taker jogging to pick up the ball
      const takerKey = st.carrierId
        ? `${st.possessionSide === 'HOME' ? 'H' : 'A'}_${st.carrierId}`
        : null;
      const takerActor = takerKey ? this.actors.get(takerKey) : undefined;
      if (takerActor && Math.hypot(takerActor.px - this.bx, takerActor.pz - this.by) > 22) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.78)';
        ctx.lineWidth = 2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(takerActor.px, takerActor.pz);
        ctx.lineTo(this.bx, this.by);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        ctx.beginPath();
        ctx.arc(this.bx, this.by, 15, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 2c. Main Referee figure (patrols midfield in 11v11, top touchline in Futsal) + whistle shockwave
    {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.36)';
      ctx.beginPath();
      ctx.ellipse(this.refX + 1.5, this.refY + 3, 9.5, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      if (this.whistlePulseAge < 0.75) {
        const wp = this.whistlePulseAge / 0.75;
        ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - wp) * 0.85})`;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(this.refX, this.refY, 10 + wp * 24, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(this.refX, this.refY, 9.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.8;
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(this.refX, this.refY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 2d. 11v11 Assistant Referees ("Bandeirinhas") vs Futsal 2nd Sideline Referee (no flags)
    if (st.isFutsal) {
      ctx.save();
      ctx.fillStyle = 'rgba(2, 6, 23, 0.36)';
      ctx.beginPath();
      ctx.ellipse(this.botLinesmanX + 1.5, 585, 9, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(this.botLinesmanX, 582, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.7;
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(this.botLinesmanX, 582, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      const flagTop = st.phase === 'OFFSIDE' && st.targetBallX >= 500;
      const flagBot = st.phase === 'OFFSIDE' && st.targetBallX < 500;
      this.drawLinesman(ctx, this.topLinesmanX, 18, true, flagTop);
      this.drawLinesman(ctx, this.botLinesmanX, 582, false, flagBot);
    }

    // 2e. Visão de jogo tática do portador da bola (cone de visão + opções abertas de passe)
    if (
      st.carrierId &&
      st.phase !== 'GOAL_SCORED' &&
      st.phase !== 'HALFTIME' &&
      st.phase !== 'FULLTIME' &&
      st.phase !== 'KICKOFF'
    ) {
      const carrierActor = this.actors.get(
        `${st.possessionSide === 'HOME' ? 'H' : 'A'}_${st.carrierId}`
      );
      if (carrierActor) {
        // Cone sutil de visão na direção em que o jogador olha
        const coneLen = 135;
        const coneGrad = ctx.createRadialGradient(
          carrierActor.px,
          carrierActor.pz,
          BUTTON_RADIUS,
          carrierActor.px,
          carrierActor.pz,
          coneLen
        );
        coneGrad.addColorStop(0, 'rgba(254, 240, 138, 0.14)');
        coneGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
        ctx.save();
        ctx.fillStyle = coneGrad;
        ctx.beginPath();
        ctx.moveTo(carrierActor.px, carrierActor.pz);
        ctx.arc(
          carrierActor.px,
          carrierActor.pz,
          coneLen,
          carrierActor.yaw - 0.34,
          carrierActor.yaw + 0.34
        );
        ctx.closePath();
        ctx.fill();

        // Linhas sutis para até 2 companheiros livres à frente (visão de passe)
        const isHomeAtk = carrierActor.isHome;
        const mates: { actor: ButtonActor; score: number }[] = [];
        for (const a of this.actors.values()) {
          if (a.isHome !== isHomeAtk || a.playerId === carrierActor.playerId || a.slotIdx === 0) continue;
          const dist = Math.hypot(a.px - carrierActor.px, a.pz - carrierActor.pz);
          if (dist < 42 || dist > 330) continue;
          const forward = isHomeAtk ? a.px > carrierActor.px - 20 : a.px < carrierActor.px + 20;
          if (!forward) continue;
          let minOpp = 999;
          for (const opp of this.actors.values()) {
            if (opp.isHome === isHomeAtk) continue;
            const dOpp = Math.hypot(opp.px - a.px, opp.pz - a.pz);
            if (dOpp < minOpp) minOpp = dOpp;
          }
          if (minOpp > 48) {
            mates.push({ actor: a, score: minOpp - dist * 0.15 });
          }
        }
        mates.sort((a, b) => b.score - a.score);
        for (const m of mates.slice(0, 2)) {
          ctx.strokeStyle = 'rgba(167, 243, 208, 0.28)';
          ctx.lineWidth = 1.4;
          ctx.setLineDash([4, 5]);
          ctx.beginPath();
          ctx.moveTo(carrierActor.px, carrierActor.pz);
          ctx.lineTo(m.actor.px, m.actor.pz);
          ctx.stroke();
          ctx.setLineDash([]);

          ctx.strokeStyle = 'rgba(110, 231, 183, 0.38)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(m.actor.px, m.actor.pz, BUTTON_RADIUS + 5.5, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    // 2f. Poeira de gramado sob as chuteiras em chutes/divididas
    for (const d of this.dustParticles) {
      const a = Math.max(0, 1 - d.age / d.life);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = d.color;
      ctx.beginPath();
      ctx.arc(d.x, d.y, d.size * (1 + d.age), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 3. Draw 22 Futebol de Botão Pieces (sorted by Y for clean overlap)
    const sortedActors = Array.from(this.actors.values()).sort((a, b) => a.pz - b.pz);

    for (const actor of sortedActors) {
      const teamState = actor.isHome ? st.home : st.away;
      const kit = actor.isHome ? this.homeClub.identity.homeKit : this.awayClub.identity.awayKit;
      const isGk = actor.slotIdx === 0;
      const shirtHex = isGk ? '#f59e0b' : kit.shirtPrimary;
      const accentHex = isGk
        ? '#0f172a'
        : kit.shirtSecondary === kit.shirtPrimary
        ? '#ffffff'
        : kit.shirtSecondary;

      const energy = teamState.liveEnergy[actor.playerId] ?? 90;
      const confidence = teamState.liveConfidence[actor.playerId] ?? 75;
      const yellows = teamState.yellowCards[actor.playerId] ?? 0;
      const isCarrier = st.carrierId === actor.playerId;
      const isDuelDef = st.duelDefenderId === actor.playerId;
      const isInspected = this.inspectedPlayerId === actor.playerId;
      const hasShoutBoost =
        Boolean(st.shoutBoost) &&
        st.minuteFloat < (st.shoutBoost?.expiresAtMinute ?? 0) &&
        ((actor.isHome && st.shoutBoost?.side === 'HOME') ||
          (!actor.isHome && st.shoutBoost?.side === 'AWAY'));

      // Compute micro-animation offsets
      let offsetX = 0;
      let offsetY = 0;
      let scale = 1.0;
      let squashY = 1.0;

      if (actor.animMode === 'KICK') {
        const p = Math.min(1, actor.animTimer / actor.animDuration);
        const snap = Math.sin(p * Math.PI);
        offsetX = Math.cos(actor.yaw) * snap * 6.5;
        offsetY = Math.sin(actor.yaw) * snap * 6.5;
      } else if (actor.animMode === 'TACKLE') {
        const p = Math.min(1, actor.animTimer / actor.animDuration);
        const lunge = Math.sin(p * Math.PI);
        offsetX = Math.cos(actor.yaw) * lunge * 9.5;
        offsetY = Math.sin(actor.yaw) * lunge * 9.5;
      } else if (actor.animMode === 'HEADER') {
        const p = Math.min(1, actor.animTimer / actor.animDuration);
        const jump = Math.sin(p * Math.PI);
        scale = 1 + jump * 0.22;
        offsetY = -jump * 6;
      } else if (actor.animMode === 'GK_DIVE') {
        const p = Math.min(1, actor.animTimer / actor.animDuration);
        const dive = Math.sin(p * Math.PI);
        offsetY = actor.diveDir * dive * (actor.diveReach || 24);
        offsetX = (actor.isHome ? 1 : -1) * dive * 7;
        scale = 1 + dive * 0.1;
      } else if (actor.animMode === 'STUMBLE') {
        const p = Math.min(1, actor.animTimer / actor.animDuration);
        const wob = Math.sin(p * Math.PI * 3);
        offsetX = wob * 3.5;
      } else if (actor.animMode === 'FALLEN') {
        squashY = 0.68;
        offsetY = 4;
      } else if (isCarrier && st.motionKind === 'DRIBBLE_RUN') {
        const weave = Math.sin(this.timeSec * 12) * 2.6;
        offsetX = -Math.sin(actor.yaw) * weave;
        offsetY = Math.cos(actor.yaw) * weave;
      }

      // Tremor EXCLUSIVO no jogador que acabou de chutar!
      if (actor.kickerShakeTimer > 0) {
        const kMag = 4.2 * Math.min(1, actor.kickerShakeTimer / 0.28);
        offsetX += Math.sin(this.timeSec * 86 + actor.slotIdx) * kMag;
        offsetY += Math.cos(this.timeSec * 74) * kMag * 0.7;
      }

      const drawX = actor.px + offsetX;
      const drawY = actor.pz + offsetY;
      const r = BUTTON_RADIUS * scale;

      // Ground contact shadow (2.5D depth)
      ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
      ctx.beginPath();
      ctx.ellipse(actor.px + 2, actor.pz + 4.5, r * 1.03, r * 0.94 * squashY, 0, 0, Math.PI * 2);
      ctx.fill();

      // Active sideline shout pulse ring ("Grito da Beira do Campo")
      if (hasShoutBoost) {
        const pulse = 0.5 + 0.5 * Math.sin(this.timeSec * 6.5 + actor.slotIdx * 0.4);
        ctx.save();
        ctx.strokeStyle =
          st.shoutBoost?.kind === 'COUNTER'
            ? '#38bdf8'
            : st.shoutBoost?.kind === 'PRESSURE'
            ? '#f97316'
            : '#34d399';
        ctx.globalAlpha = 0.24 + pulse * 0.28;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(drawX, drawY, r + 6.5 + pulse * 2.5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      if (actor.animMode === 'FALLEN') {
        ctx.save();
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.88)';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.ellipse(drawX, drawY, r + 5, (r + 5) * 0.72, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Luvas do goleiro estendidas no mergulho de defesa
      if (isGk && actor.animMode === 'GK_DIVE') {
        const p = Math.min(1, actor.animTimer / actor.animDuration);
        const ext = Math.sin(p * Math.PI);
        const gloveY = drawY + actor.diveDir * (r + 5 + ext * 6);
        const gloveX = drawX + (actor.isHome ? 5 : -5);
        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.88)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.arc(drawX, drawY, r + 5 + ext * 5, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(gloveX - 4, gloveY, 4.4, 0, Math.PI * 2);
        ctx.arc(gloveX + 4, gloveY, 4.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Status halo ring (inspected, ball carrier, duel defender, or hot confidence >= 85)
      if (isInspected || isCarrier || isDuelDef || confidence >= 85) {
        ctx.save();
        ctx.strokeStyle = isInspected
          ? '#38bdf8'
          : isCarrier
          ? st.motionKind === 'DRIBBLE_RUN'
            ? '#10b981'
            : '#facc15'
          : isDuelDef
          ? '#f87171'
          : '#fbbf24';
        ctx.lineWidth = isInspected ? 3.2 : isCarrier || isDuelDef ? 2.6 : 1.7;
        ctx.globalAlpha = isCarrier || isInspected || isDuelDef ? 0.92 : 0.65;
        ctx.beginPath();
        ctx.arc(drawX, drawY, r + (isCarrier || isInspected || isDuelDef ? 4.5 : 3.2), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // 2.5D acrylic bottom bevel rim
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(drawX, drawY + 2.4, r, 0, Math.PI * 2);
      ctx.fill();

      // Main colored disc clipped for stripe + acrylic sheen
      ctx.save();
      ctx.beginPath();
      ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
      ctx.clip();

      ctx.fillStyle = shirtHex;
      ctx.fillRect(drawX - r, drawY - r, r * 2, r * 2);

      // Center vertical stripe in club secondary color
      ctx.fillStyle = accentHex;
      ctx.globalAlpha = 0.85;
      ctx.fillRect(drawX - r * 0.28, drawY - r, r * 0.56, r * 2);
      ctx.globalAlpha = 1;

      // Glossy top-left highlight arc
      const sheen = ctx.createLinearGradient(drawX - r, drawY - r, drawX + r, drawY + r);
      sheen.addColorStop(0, 'rgba(255,255,255,0.34)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0.03)');
      sheen.addColorStop(1, 'rgba(0,0,0,0.18)');
      ctx.fillStyle = sheen;
      ctx.fillRect(drawX - r, drawY - r, r * 2, r * 2);
      ctx.restore();

      // Crisp outer acrylic ring
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r - 0.5, 0, Math.PI * 2);
      ctx.stroke();

      // Small dark badge medallion behind jersey number so number pops over any stripe
      ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.beginPath();
      ctx.arc(drawX, drawY, r * 0.56, 0, Math.PI * 2);
      ctx.fill();

      // Facing direction pip on rim
      const pipX = drawX + Math.cos(actor.yaw) * (r - 1);
      const pipY = drawY + Math.sin(actor.yaw) * (r - 1);
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(pipX, pipY, 3, 0, Math.PI * 2);
      ctx.fill();

      // Jersey number
      const numStr = String(actor.player.number || actor.slotIdx + 1);
      ctx.fillStyle = getContrastText('#0f172a');
      ctx.font = `900 ${Math.round(12.5 * scale)}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(numStr, drawX, drawY + 0.5);

      // Compact Name + Stamina bar underneath button
      const labelY = drawY + r + 10.5;
      const nameStr = actor.player.shortName;
      ctx.font = '700 10px "Plus Jakarta Sans", system-ui, sans-serif';
      const textW = Math.min(74, ctx.measureText(nameStr).width);
      const pillW = textW + (yellows > 0 ? 18 : 10);

      ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
      ctx.beginPath();
      ctx.roundRect(drawX - pillW / 2, labelY - 7, pillW, 13, 4);
      ctx.fill();

      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nameStr, yellows > 0 ? drawX - 4 : drawX, labelY - 0.2, 68);

      if (yellows > 0) {
        ctx.fillStyle = '#facc15';
        ctx.fillRect(drawX + pillW / 2 - 8, labelY - 5, 4.5, 7);
      }

      // Thin stamina bar below nameplate
      const barW = 28;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
      ctx.fillRect(drawX - barW / 2, labelY + 7, barW, 2.5);
      ctx.fillStyle = energy > 65 ? '#10b981' : energy > 42 ? '#f59e0b' : '#ef4444';
      ctx.fillRect(
        drawX - barW / 2,
        labelY + 7,
        (barW * Math.max(0, Math.min(100, energy))) / 100,
        2.5
      );
    }

    // 4. Ball Ground Shadow + Elevated Ball Sprite
    const arcLift = this.bzHeight * 0.9;
    const ballScale = 1 + Math.min(0.45, this.bzHeight * 0.024);
    const br = 7.2 * ballScale;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
    ctx.beginPath();
    ctx.ellipse(
      this.bx + 2 + arcLift * 0.32,
      this.by + 3 + arcLift * 0.35,
      7.4 * Math.max(0.6, 1 - this.bzHeight * 0.015),
      6.2 * Math.max(0.6, 1 - this.bzHeight * 0.015),
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();

    const drawBallX = this.bx;
    const drawBallY = this.by - arcLift * 0.55;

    ctx.save();
    ctx.translate(drawBallX, drawBallY);
    ctx.rotate(this.ballSpin);

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.3;
    ctx.stroke();

    // Classic pentagon spots
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, br * 0.34, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.arc(Math.cos(a) * br * 0.72, Math.sin(a) * br * 0.72, br * 0.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Goal celebration confetti particles
    if (this.confetti.length > 0) {
      for (const p of this.confetti) {
        const alpha = Math.max(0, 1 - p.age / p.life);
        ctx.save();
        ctx.globalAlpha = alpha;
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rot);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
        ctx.restore();
      }
    }

    // 6. Banner de Reclamação / Falta / Polêmica sobre o lance
    if (this.protestBanner) {
      const p = this.protestBanner.age / 1.85;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - Math.max(0, p - 0.5) * 2);
      const bx = Math.max(110, Math.min(890, this.protestBanner.x));
      const by = Math.max(46, this.protestBanner.y - 32 - p * 10);
      ctx.fillStyle = this.protestBanner.isControversial ? 'rgba(153, 27, 27, 0.94)' : 'rgba(15, 23, 42, 0.9)';
      ctx.beginPath();
      ctx.roundRect(bx - 78, by - 11, 156, 22, 6);
      ctx.fill();
      ctx.strokeStyle = this.protestBanner.isControversial ? '#facc15' : '#f87171';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 10px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(this.protestBanner.label, bx, by);
      ctx.restore();
    }

    ctx.restore();
  }

  private renderReplayFrame(
    st: TacticalMatchState,
    snapA: ReplayFrameSnap,
    snapB: ReplayFrameSnap,
    frac: number
  ) {
    this.isFutsal = Boolean(st.isFutsal);
    this.ensureTurfCache();
    const ctx = this.ctx;
    const f = Math.max(0, Math.min(1, frac));
    const bx = snapA.bx + (snapB.bx - snapA.bx) * f;
    const by = snapA.by + (snapB.by - snapA.by) * f;
    const bz = snapA.bz + (snapB.bz - snapA.bz) * f;

    const { scale, offX, offY } = this.getViewportTransform();
    const zoom = 1.22;
    const cx = Math.max(WORLD_W / (2 * zoom), Math.min(WORLD_W - WORLD_W / (2 * zoom), bx * 0.72 + 500 * 0.28));
    const cy = Math.max(WORLD_H / (2 * zoom), Math.min(WORLD_H - WORLD_H / (2 * zoom), by * 0.65 + 300 * 0.35));

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = this.isFutsal ? '#020617' : '#051f10';
    ctx.fillRect(0, 0, this.canvas.width, this.canvas.height);

    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.translate(offX + (WORLD_W / 2) * scale, offY + (WORLD_H / 2) * scale);
    ctx.scale(zoom, zoom);
    ctx.translate(-(offX + cx * scale), -(offY + cy * scale));
    ctx.drawImage(this.turfOffscreen, 0, 0, this.cssW, this.cssH);

    ctx.translate(offX, offY);
    ctx.scale(scale, scale);
    this.drawLivingCrowdAndLed(ctx, st);

    // Balanço da rede no replay
    const netR = Math.max(snapA.netRight, snapB.netRight);
    const netL = Math.max(snapA.netLeft, snapB.netLeft);
    if (netR > 0.05 || netL > 0.05) {
      const left = netL > netR;
      const str = Math.max(netL, netR);
      const gw = st.isFutsal ? 20 : 24;
      const gh = st.isFutsal ? 68 : 96;
      const gy = 300 - gh / 2;
      const bulge = Math.sin(this.timeSec * 24) * 9 * Math.min(1, str);
      const dir = left ? -1 : 1;
      ctx.strokeStyle = 'rgba(255,255,255,0.75)';
      ctx.lineWidth = 1.6;
      for (let i = 1; i <= 5; i++) {
        const yLine = gy + (gh * i) / 6;
        ctx.beginPath();
        ctx.moveTo(left ? 42 : 958, yLine);
        ctx.quadraticCurveTo(
          (left ? 42 - gw : 958 + gw) + dir * Math.abs(bulge),
          yLine + bulge * 0.35,
          left ? 42 - gw : 958 + gw,
          yLine
        );
        ctx.stroke();
      }
    }

    const sorted = [...snapA.actors].sort((a, b) => a.pz - b.pz);
    for (let idx = 0; idx < sorted.length; idx++) {
      const actor = sorted[idx];
      const nextA = snapB.actors.find(
        (b) => b.isHome === actor.isHome && b.slotIdx === actor.slotIdx
      );
      const px = nextA ? actor.px + (nextA.px - actor.px) * f : actor.px;
      const pz = nextA ? actor.pz + (nextA.pz - actor.pz) * f : actor.pz;
      const kShake = nextA ? Math.max(actor.kickerShake, nextA.kickerShake) : actor.kickerShake;

      const kit = actor.isHome ? this.homeClub.identity.homeKit : this.awayClub.identity.awayKit;
      const isGk = actor.slotIdx === 0;
      const shirtHex = isGk ? '#f59e0b' : kit.shirtPrimary;
      const accentHex = isGk ? '#0f172a' : kit.shirtSecondary === kit.shirtPrimary ? '#ffffff' : kit.shirtSecondary;
      const r = BUTTON_RADIUS;
      const shakeOff = kShake > 0 ? Math.sin(this.timeSec * 82 + actor.slotIdx) * 3.5 : 0;
      const drawX = px + shakeOff;
      const drawY = pz + (actor.animMode === 'FALLEN' ? 4 : 0);

      ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
      ctx.beginPath();
      ctx.ellipse(drawX + 2, drawY + 4, r, r * 0.9, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = shirtHex;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = accentHex;
      ctx.fillRect(drawX - r * 0.25, drawY - r * 0.9, r * 0.5, r * 1.8);

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(drawX, drawY, r - 0.5, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(drawX, drawY, r * 0.52, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11.5px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(actor.number), drawX, drawY);
    }

    // Bola no replay 60fps com altura e sombra 3D
    const br = 7.5 * (1 + Math.min(0.45, bz * 0.022));
    ctx.fillStyle = 'rgba(2,6,23,0.45)';
    ctx.beginPath();
    ctx.ellipse(bx + 2 + bz * 0.28, by + 3 + bz * 0.3, 7, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(bx, by - bz * 0.55, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    ctx.restore();

    // Marca d'água de transmissão no replay (escala 1000x600 sem zoom)
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.translate(offX, offY);
    ctx.scale(scale, scale);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.35)';
    ctx.lineWidth = 5;
    ctx.strokeRect(8, 8, WORLD_W - 16, WORLD_H - 16);
    ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
    ctx.beginPath();
    ctx.roundRect(22, 20, 240, 28, 7);
    ctx.fill();
    ctx.fillStyle = '#ef4444';
    ctx.beginPath();
    ctx.arc(38, 34, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.font = '900 11.5px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(`${this.replayLabel || 'REPLAY'} · 60FPS`, 50, 34);
    ctx.restore();
  }

  private renderPenaltyStage(st: TacticalMatchState, pen: PenaltyStageUiState) {
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.scale(this.dpr, this.dpr);
    ctx.fillStyle = '#020617';
    ctx.fillRect(0, 0, this.cssW, this.cssH);

    const coverScale = Math.max(this.cssW / WORLD_W, this.cssH / WORLD_H);
    const pOffX = (this.cssW - WORLD_W * coverScale) / 2;
    const pOffY = (this.cssH - WORLD_H * coverScale) / 2;
    ctx.translate(pOffX, pOffY);
    ctx.scale(coverScale, coverScale);

    // Céu noturno + holofotes + torcida tensa no fundo
    const sky = ctx.createLinearGradient(0, 0, 0, 265);
    sky.addColorStop(0, '#020617');
    sky.addColorStop(1, '#0f172a');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, WORLD_W, 265);

    // Arquibancada escura sob pressão
    ctx.fillStyle = 'rgba(30, 41, 59, 0.8)';
    ctx.fillRect(0, 145, WORLD_W, 120);
    for (let i = 0; i < 48; i++) {
      const fx = 24 + i * 20;
      const fy = 165 + ((i * 37) % 80);
      ctx.fillStyle = i % 7 === 0 ? 'rgba(250, 204, 21, 0.35)' : 'rgba(148, 163, 184, 0.16)';
      ctx.beginPath();
      ctx.arc(fx, fy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }

    // Gramado em perspectiva atrás do batedor
    const turf = ctx.createLinearGradient(0, 260, 0, WORLD_H);
    turf.addColorStop(0, '#14532d');
    turf.addColorStop(1, '#16a34a');
    ctx.fillStyle = turf;
    ctx.fillRect(0, 260, WORLD_W, WORLD_H - 260);

    // Faixas em perspectiva
    ctx.fillStyle = 'rgba(255,255,255,0.04)';
    ctx.beginPath();
    ctx.moveTo(310, 260);
    ctx.lineTo(690, 260);
    ctx.lineTo(940, WORLD_H);
    ctx.lineTo(60, WORLD_H);
    ctx.closePath();
    ctx.fill();

    // Linha de fundo e grande área
    ctx.strokeStyle = 'rgba(255,255,255,0.75)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(40, 265);
    ctx.lineTo(960, 265);
    ctx.stroke();

    // Gol 3D centralizado (x: 310..690, y: 125..265)
    const gx = 310;
    const gy = 125;
    const gw = 380;
    const gh = 140;

    // Rede traseira com leve balanço se gol!
    const netWave =
      pen.shotResult?.outcome === 'GOAL' && pen.shotResult.progress > 0.55
        ? Math.sin(this.timeSec * 28) * 10
        : 0;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = 'rgba(226, 232, 240, 0.34)';
    ctx.lineWidth = 1.2;
    for (let x = gx + 19; x < gx + gw; x += 19) {
      ctx.beginPath();
      ctx.moveTo(x, gy);
      ctx.quadraticCurveTo(x + netWave * 0.4, gy + gh / 2, x, gy + gh);
      ctx.stroke();
    }
    for (let y = gy + 18; y < gy + gh; y += 18) {
      ctx.beginPath();
      ctx.moveTo(gx, y);
      ctx.quadraticCurveTo(500, y + netWave, gx + gw, y);
      ctx.stroke();
    }

    // Traves brancas 3D
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(gx, gy + gh);
    ctx.lineTo(gx, gy);
    ctx.lineTo(gx + gw, gy);
    ctx.lineTo(gx + gw, gy + gh);
    ctx.stroke();

    // Goleiro (lendo o batedor ou pulando!)
    const swaySpeed = pen.gkBluffActive ? 8.5 : 3.8;
    const swayAmp = pen.gkBluffActive ? 22 : 11;
    const sway = Math.sin(this.timeSec * swaySpeed) * swayAmp;
    let gkCenterX = 500 + sway;
    let gkCenterY = pen.gkBluffActive ? 222 - Math.abs(Math.sin(this.timeSec * 6)) * 6 : 224;
    let gkTilt = pen.gkBluffActive ? Math.sin(this.timeSec * 7.2) * 0.16 : 0;
    if (pen.shotResult) {
      const pr = Math.min(1, pen.shotResult.progress * 1.45);
      const diveTarget =
        pen.shotResult.gkDive === 'LEFT' ? 358 : pen.shotResult.gkDive === 'RIGHT' ? 642 : 500;
      const diveHeightLift =
        pen.shotResult.height === 'TOP' ? 42 : pen.shotResult.height === 'LOW' ? 12 : 28;
      gkCenterX = 500 + (diveTarget - 500) * pr;
      gkCenterY = 224 - Math.sin(pr * Math.PI) * diveHeightLift;
      gkTilt =
        pen.shotResult.gkDive === 'LEFT'
          ? -0.72 * pr
          : pen.shotResult.gkDive === 'RIGHT'
          ? 0.72 * pr
          : 0;
    }

    ctx.save();
    ctx.translate(gkCenterX, gkCenterY);
    ctx.rotate(gkTilt);
    // Corpo + luvas do goleiro
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.roundRect(-18, -32, 36, 48, 10);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    // Cabeça
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -44, 12, 0, Math.PI * 2);
    ctx.fill();
    // Luvas abertas
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(-28, -14, 8, 0, Math.PI * 2);
    ctx.arc(28, -14, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Mira oscilante quando usuário está batendo (oscila mais conforme a pressão!)
    if (pen.isUserKicking && !pen.shotResult) {
      const targetX = 500 + pen.aimXNorm * (gw * 0.43);
      const heightOffset =
        pen.shotHeight === 'TOP' ? -34 : pen.shotHeight === 'LOW' ? 32 : 0;
      const targetY = gy + gh * 0.52 + heightOffset + pen.aimYNorm * (gh * 0.24);
      const oscRadius = 16 + pen.pressure01 * 18;
      ctx.save();
      ctx.strokeStyle = pen.pressure01 > 0.7 ? '#ef4444' : '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(targetX, targetY, oscRadius, 0, Math.PI * 2);
      ctx.stroke();

      ctx.fillStyle = 'rgba(250, 204, 21, 0.9)';
      ctx.beginPath();
      ctx.arc(targetX, targetY, 5, 0, Math.PI * 2);
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(targetX - oscRadius - 8, targetY);
      ctx.lineTo(targetX + oscRadius + 8, targetY);
      ctx.moveTo(targetX, targetY - oscRadius - 8);
      ctx.lineTo(targetX, targetY + oscRadius + 8);
      ctx.stroke();
      ctx.restore();
    }

    // Marca da cal e bola na foreground (ou voando até o gol / defendida / pra fora!)
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.ellipse(500, 470, 14, 6, 0, 0, Math.PI * 2);
    ctx.fill();

    let ballX = 500;
    let ballY = 462;
    let ballScale = 2.4;
    if (pen.shotResult) {
      const p = Math.min(1, pen.shotResult.progress);
      const resHeight = pen.shotResult.height ?? 'MID';
      const baseEndY = resHeight === 'TOP' ? 148 : resHeight === 'LOW' ? 244 : 196;
      const cornerX =
        pen.shotResult.kickerCorner === 'LEFT'
          ? 342
          : pen.shotResult.kickerCorner === 'RIGHT'
          ? 658
          : 500;

      if (pen.shotResult.outcome === 'SAVED') {
        const impactP = 0.68;
        const saveX =
          pen.shotResult.gkDive === 'LEFT' ? 358 : pen.shotResult.gkDive === 'RIGHT' ? 642 : 500;
        const saveY = baseEndY;
        if (p <= impactP) {
          const sp = p / impactP;
          ballX = 500 + (saveX - 500) * sp;
          ballY = 462 + (saveY - 462) * sp - Math.sin(sp * Math.PI) * 28;
          ballScale = 2.4 - sp * 1.45;
        } else {
          const rp = (p - impactP) / (1 - impactP);
          const deflectDir =
            pen.shotResult.gkDive === 'LEFT' ? -1 : pen.shotResult.gkDive === 'RIGHT' ? 1 : 0.6;
          ballX = saveX + deflectDir * 95 * rp;
          ballY = saveY + 48 * rp - Math.sin(rp * Math.PI) * 18;
          ballScale = 0.95 + rp * 0.25;

          // Anel visual da defesa nas luvas!
          ctx.save();
          ctx.strokeStyle = `rgba(255, 255, 255, ${1 - rp})`;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(saveX, saveY, 12 + rp * 34, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      } else if (pen.shotResult.outcome === 'MISS') {
        const missX =
          pen.shotResult.kickerCorner === 'LEFT'
            ? 258
            : pen.shotResult.kickerCorner === 'RIGHT'
            ? 742
            : 518;
        const missY = resHeight === 'TOP' ? 62 : 76;
        ballX = 500 + (missX - 500) * p;
        ballY = 462 + (missY - 462) * p - Math.sin(p * Math.PI) * 44;
        ballScale = 2.4 - p * 1.55;
      } else {
        ballX = 500 + (cornerX - 500) * p;
        ballY = 462 + (baseEndY - 462) * p - Math.sin(p * Math.PI) * 32;
        ballScale = 2.4 - p * 1.45;
      }
    }

    // Batedor atrás da bola (silhueta dramática!)
    const kickerSideHome = st.possessionSide === 'HOME';
    const kickerKit = kickerSideHome ? this.homeClub.identity.homeKit : this.awayClub.identity.awayKit;
    ctx.save();
    ctx.fillStyle = 'rgba(2,6,23,0.45)';
    ctx.beginPath();
    ctx.ellipse(455, 555, 28, 12, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = kickerKit.shirtPrimary;
    ctx.beginPath();
    ctx.roundRect(435, 455, 42, 85, 14);
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(456, 438, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Bola em 3D
    ctx.save();
    ctx.translate(ballX, ballY);
    const br = 8 * ballScale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, br, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, 0, br * 0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Vinheta escura de medo / pressão ao redor da tela
    const vig = ctx.createRadialGradient(500, 300, 210 - pen.pressure01 * 70, 500, 300, 560);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, `rgba(2, 6, 23, ${0.42 + pen.pressure01 * 0.42})`);
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    this.resizeObserver.disconnect();
    this.unbindPointerEvents();
    if (this.canvas.parentNode === this.container) {
      this.container.removeChild(this.canvas);
    }
  }
}
