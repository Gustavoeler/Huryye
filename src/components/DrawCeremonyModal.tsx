import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Pause,
  Play,
  Radio,
  RotateCcw,
  SkipForward,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import drawStageImg from '../assets/images/libertadores_draw_stage_1797539380005.jpg';
import { ClubIdentity, DrawCeremonyState, DrawMatchPair } from '../types/game';
import {
  playDrawBallOpenFx,
  playDrawDrumrollFx,
  playDrawMatchLockFx,
} from '../utils/sound';
import { ClubCrest } from './ClubCrest';

interface DrawCeremonyModalProps {
  ceremony: DrawCeremonyState | null;
  userClubId: string;
  onClose: () => void;
}

type DrawBeat =
  | 'HOME_REACH'
  | 'HOME_LIFT'
  | 'HOME_OPEN'
  | 'HOME_PAPER'
  | 'AWAY_REACH'
  | 'AWAY_LIFT'
  | 'AWAY_OPEN'
  | 'AWAY_PAPER'
  | 'FINISHED';

const GLOBAL_DRAW_TTS_CACHE = new Map<string, string>();
const GLOBAL_DRAW_TTS_INFLIGHT = new Map<string, Promise<string | null>>();

function buildPairSpeechText(
  ceremony: DrawCeremonyState,
  pair: DrawMatchPair,
  idx: number
): string {
  const homeLabel = pair.homeShortName || pair.homeName;
  const awayLabel = pair.awayShortName || pair.awayName;
  if (idx === 0) {
    return `Atenção torcedor! Começa o sorteio oficial da Copa Libertadora! ${ceremony.competitionLabel}! Primeira bolinha aberta: ${homeLabel}! E o adversário será: ${awayLabel}!`;
  }
  return `Próxima chave! ${pair.stageLabel}: ${homeLabel}! Enfrenta ${awayLabel}!`;
}

async function fetchDrawClipUrl(
  ceremony: DrawCeremonyState,
  pair: DrawMatchPair,
  idx: number
): Promise<string | null> {
  const text = buildPairSpeechText(ceremony, pair, idx);
  const key = `draw-lib-v2:${ceremony.id}:${pair.id}:${text}`;
  const cached = GLOBAL_DRAW_TTS_CACHE.get(key);
  if (cached) return cached;

  const inflight = GLOBAL_DRAW_TTS_INFLIGHT.get(key);
  if (inflight) return inflight;

  const req = (async () => {
    try {
      const resp = await fetch('/api/draw-tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clipId: `${ceremony.id}-${idx}`,
          text,
        }),
      });
      if (!resp.ok) return null;
      const blob = await resp.blob();
      if (!blob || blob.size < 200) return null;
      const url = URL.createObjectURL(blob);
      GLOBAL_DRAW_TTS_CACHE.set(key, url);
      return url;
    } catch {
      return null;
    } finally {
      GLOBAL_DRAW_TTS_INFLIGHT.delete(key);
    }
  })();

  GLOBAL_DRAW_TTS_INFLIGHT.set(key, req);
  return req;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function easeInOutQuad(t: number): number {
  const c = clamp01(t);
  return c < 0.5 ? 2 * c * c : 1 - Math.pow(-2 * c + 2, 2) / 2;
}

function drawMiniCrestOnCanvas(
  ctx: CanvasRenderingContext2D,
  identity: ClubIdentity,
  cx: number,
  cy: number,
  size: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  const r = size * 0.48;

  // Shield silhouette
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(r * 0.88, -r * 0.68);
  ctx.quadraticCurveTo(r * 0.92, r * 0.25, 0, r);
  ctx.quadraticCurveTo(-r * 0.92, r * 0.25, -r * 0.88, -r * 0.68);
  ctx.closePath();

  const grad = ctx.createLinearGradient(-r, -r, r, r);
  grad.addColorStop(0, identity.crest.primaryColor || '#059669');
  grad.addColorStop(1, identity.crest.secondaryColor || '#0F172A');
  ctx.fillStyle = grad;
  ctx.fill();

  ctx.lineWidth = Math.max(1.8, size * 0.065);
  ctx.strokeStyle = identity.crest.accentColor || '#FBBF24';
  ctx.stroke();

  // Inner stripe
  ctx.save();
  ctx.clip();
  ctx.fillStyle = identity.crest.secondaryColor || '#0F172A';
  ctx.globalAlpha = 0.28;
  ctx.fillRect(0, -r, r, r * 2);
  ctx.restore();

  // Sigla
  ctx.fillStyle = identity.crest.siglaColor || '#FFFFFF';
  ctx.font = `900 ${Math.round(size * 0.27)}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((identity.sigla || 'CLB').slice(0, 3), 0, 1);
  ctx.restore();
}

function drawCapsuleSphere(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  variant: 'GOLD' | 'EMERALD',
  split01: number
) {
  const splitGap = easeOutCubic(split01) * radius * 1.15;
  const topRot = -easeOutCubic(split01) * 0.28;
  const botRot = easeOutCubic(split01) * 0.14;

  // Paper scroll tucked inside when split begins
  if (split01 > 0.05) {
    ctx.save();
    ctx.translate(cx, cy);
    const scrollW = radius * 1.25;
    const scrollH = radius * 0.42;
    const pGrad = ctx.createLinearGradient(-scrollW / 2, 0, scrollW / 2, 0);
    pGrad.addColorStop(0, '#E2E8F0');
    pGrad.addColorStop(0.5, '#FFFFFF');
    pGrad.addColorStop(1, '#CBD5E1');
    ctx.fillStyle = pGrad;
    ctx.beginPath();
    ctx.roundRect(-scrollW / 2, -scrollH / 2, scrollW, scrollH, scrollH / 2);
    ctx.fill();
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  }

  const paintHalf = (isTop: boolean) => {
    ctx.save();
    ctx.translate(
      cx,
      cy + (isTop ? -splitGap : splitGap * 0.65)
    );
    ctx.rotate(isTop ? topRot : botRot);
    if (isTop && split01 > 0.5) {
      ctx.globalAlpha = Math.max(0, 1 - (split01 - 0.5) * 1.9);
    }

    ctx.beginPath();
    if (isTop) {
      ctx.arc(0, 0, radius, Math.PI, 0, false);
      ctx.closePath();
    } else {
      ctx.arc(0, 0, radius, 0, Math.PI, false);
      ctx.closePath();
    }

    const grad = ctx.createRadialGradient(
      -radius * 0.35,
      -radius * 0.35,
      radius * 0.1,
      0,
      0,
      radius * 1.1
    );
    if (variant === 'GOLD') {
      grad.addColorStop(0, '#FEF9C3');
      grad.addColorStop(0.35, '#FACC15');
      grad.addColorStop(0.8, '#CA8A04');
      grad.addColorStop(1, '#713F12');
    } else {
      grad.addColorStop(0, '#A7F3D0');
      grad.addColorStop(0.35, '#10B981');
      grad.addColorStop(0.8, '#047857');
      grad.addColorStop(1, '#022C22');
    }
    ctx.fillStyle = grad;
    ctx.fill();

    // Specular rim
    ctx.strokeStyle = variant === 'GOLD' ? 'rgba(254, 240, 138, 0.7)' : 'rgba(167, 243, 208, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.stroke();

    // Seam band
    ctx.fillStyle = 'rgba(255,255,255,0.45)';
    ctx.fillRect(-radius, isTop ? -2.5 : 0, radius * 2, 2.5);
    ctx.restore();
  };

  paintHalf(false);
  paintHalf(true);
}

function drawGlassBowl(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  variant: 'GOLD' | 'EMERALD',
  stirPhase: number,
  isStirring: boolean
) {
  ctx.save();
  // Brass pedestal ring
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.88, rx * 0.62, ry * 0.16, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(180, 132, 42, 0.85)';
  ctx.fill();

  // Glass back wall
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(8, 22, 18, 0.58)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Clipped balls inside bowl
  ctx.save();
  ctx.beginPath();
  ctx.ellipse(cx, cy + ry * 0.08, rx * 0.94, ry * 0.88, 0, 0, Math.PI * 2);
  ctx.clip();

  const ballCount = 8;
  for (let i = 0; i < ballCount; i++) {
    const orbit = stirPhase * (isStirring ? 3.2 : 0.45) + i * 0.95;
    const bx = cx + Math.sin(orbit + i * 1.3) * (rx * 0.54);
    const by = cy + ry * 0.34 + Math.cos(orbit * 1.15 + i) * (ry * 0.24);
    const br = rx * 0.175;
    drawCapsuleSphere(ctx, bx, by, br, variant, 0);
  }
  ctx.restore();

  // Front glass reflection highlight
  ctx.beginPath();
  ctx.ellipse(cx, cy - ry * 0.72, rx * 0.92, ry * 0.2, 0, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(cx - rx * 0.42, cy - ry * 0.1, rx * 0.45, Math.PI * 0.75, Math.PI * 1.18);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

function drawPresenterArmAndHand(
  ctx: CanvasRenderingContext2D,
  opts: {
    wristX: number;
    wristY: number;
    shoulderX: number;
    shoulderY: number;
    gripOpen01: number; // 0 = pinched closed, 1 = wide open
    side: 'RIGHT' | 'LEFT';
    holdingSlip?: boolean;
  }
) {
  const { wristX, wristY, shoulderX, shoulderY, gripOpen01, side, holdingSlip } = opts;
  const angle = Math.atan2(wristY - shoulderY, wristX - shoulderX);
  const armLen = Math.hypot(wristX - shoulderX, wristY - shoulderY);

  ctx.save();
  ctx.translate(shoulderX, shoulderY);
  ctx.rotate(angle);

  // Tailored dark charcoal suit sleeve
  const sleeveGrad = ctx.createLinearGradient(0, -34, 0, 34);
  sleeveGrad.addColorStop(0, '#1E293B');
  sleeveGrad.addColorStop(0.5, '#0F172A');
  sleeveGrad.addColorStop(1, '#020617');
  ctx.fillStyle = sleeveGrad;
  ctx.beginPath();
  ctx.roundRect(-20, -32, Math.max(40, armLen - 18), 64, 18);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.12)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Crisp white dress shirt cuff
  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.roundRect(armLen - 28, -24, 18, 48, 5);
  ctx.fill();
  // Gold cufflink glint
  ctx.fillStyle = '#FBBF24';
  ctx.beginPath();
  ctx.arc(armLen - 19, side === 'RIGHT' ? 14 : -14, 3.5, 0, Math.PI * 2);
  ctx.fill();

  // Hand palm + articulated fingers extending forward from wrist
  ctx.translate(armLen - 8, 0);

  const skinGrad = ctx.createLinearGradient(-4, -22, 48, 22);
  skinGrad.addColorStop(0, '#E8B89A');
  skinGrad.addColorStop(0.6, '#DCA382');
  skinGrad.addColorStop(1, '#C48868');

  // Palm
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.roundRect(-4, -18, 34, 36, 12);
  ctx.fill();

  const spread = gripOpen01 * 12;
  const fingerCurl = holdingSlip ? 0.1 : (1 - gripOpen01) * 0.45;

  // Four fingers
  const offsets = [-13, -5, 4, 12];
  const lengths = [30, 34, 31, 24];
  offsets.forEach((oy, idx) => {
    ctx.save();
    ctx.translate(24, oy - spread * (idx < 2 ? 0.35 : -0.15));
    ctx.rotate((idx - 1.5) * 0.08 + fingerCurl * (side === 'RIGHT' ? 0.35 : -0.35));
    ctx.fillStyle = skinGrad;
    ctx.beginPath();
    ctx.roundRect(0, -4.2, lengths[idx], 8.4, 4.2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(120, 62, 34, 0.32)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  });

  // Opposable thumb
  ctx.save();
  const thumbDir = side === 'RIGHT' ? -1 : 1;
  ctx.translate(14, thumbDir * (14 + spread * 0.45));
  ctx.rotate(thumbDir * (0.55 - fingerCurl * 0.35));
  ctx.fillStyle = skinGrad;
  ctx.beginPath();
  ctx.roundRect(0, -5, 25, 10, 5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(120, 62, 34, 0.32)';
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawUnrolledPaperSlip(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  unroll01: number,
  clubName: string,
  sigla: string,
  identity: ClubIdentity,
  roleLabel: string
) {
  const ease = easeOutCubic(unroll01);
  const fullW = 470;
  const fullH = 126;
  const curW = Math.max(36, fullW * ease);

  ctx.save();
  ctx.translate(cx, cy);

  // Drop shadow behind paper slip
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 10;

  // Main unrolled white cardstock slip
  const paperGrad = ctx.createLinearGradient(-curW / 2, 0, curW / 2, 0);
  paperGrad.addColorStop(0, '#E2E8F0');
  paperGrad.addColorStop(0.08, '#FFFFFF');
  paperGrad.addColorStop(0.92, '#FFFFFF');
  paperGrad.addColorStop(1, '#E2E8F0');

  ctx.fillStyle = paperGrad;
  ctx.beginPath();
  ctx.roundRect(-curW / 2, -fullH / 2, curW, fullH, 8);
  ctx.fill();

  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;

  // Gold & emerald official framing rule on paper
  ctx.strokeStyle = '#D97706';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(-curW / 2 + 8, -fullH / 2 + 8, Math.max(8, curW - 16), fullH - 16);

  // Rolled curls at left & right edges while unrolling
  if (ease < 0.96) {
    const curlW = 14;
    ctx.fillStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.roundRect(-curW / 2 - 4, -fullH / 2 - 3, curlW, fullH + 6, 6);
    ctx.roundRect(curW / 2 - curlW + 4, -fullH / 2 - 3, curlW, fullH + 6, 6);
    ctx.fill();
  }

  // Printed club content inside slip (fades in cleanly once > 35% unrolled)
  if (ease > 0.35) {
    const textAlpha = clamp01((ease - 0.35) / 0.45);
    ctx.save();
    ctx.globalAlpha = textAlpha;
    ctx.beginPath();
    ctx.rect(-curW / 2 + 12, -fullH / 2 + 10, curW - 24, fullH - 20);
    ctx.clip();

    // Mini crest stamped on left of paper
    drawMiniCrestOnCanvas(ctx, identity, -fullW / 2 + 64, 2, 64);

    // Kicker label
    ctx.fillStyle = '#047857';
    ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(roleLabel.toUpperCase(), -fullW / 2 + 114, -26);

    // Bold club name printed on paper
    ctx.fillStyle = '#0F172A';
    const fontSize = clubName.length > 15 ? 28 : 34;
    ctx.font = `900 ${fontSize}px "Barlow Condensed", "Plus Jakarta Sans", sans-serif`;
    ctx.fillText(clubName.toUpperCase(), -fullW / 2 + 114, 7, fullW - 140);

    // Sigla subline
    ctx.fillStyle = '#64748B';
    ctx.font = '700 13px "JetBrains Mono", monospace';
    ctx.fillText(`CÓDIGO OFICIAL · ${sigla}`, -fullW / 2 + 114, 36);

    ctx.restore();
  }

  ctx.restore();
}

export const DrawCeremonyModal: React.FC<DrawCeremonyModalProps> = ({
  ceremony,
  userClubId,
  onClose,
}) => {
  const [pairIndex, setPairIndex] = useState(0);
  const [beat, setBeat] = useState<DrawBeat>('HOME_REACH');
  const [revealedCount, setRevealedCount] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [statusLine, setStatusLine] = useState('Iniciando transmissão da Copa Libertadora...');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageImageRef = useRef<HTMLImageElement | null>(null);
  const stageLoadedRef = useRef(false);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const runIdRef = useRef(0);
  const beatStartPerfRef = useRef(performance.now());
  const beatRef = useRef<DrawBeat>('HOME_REACH');
  const pairIndexRef = useRef(0);
  const ceremonyRef = useRef<DrawCeremonyState | null>(ceremony);
  const mutedRef = useRef(isMuted);
  const pausedRef = useRef(isPaused);

  beatRef.current = beat;
  pairIndexRef.current = pairIndex;
  ceremonyRef.current = ceremony;
  mutedRef.current = isMuted;
  pausedRef.current = isPaused;

  // Load studio stage photo once
  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      stageImageRef.current = img;
      stageLoadedRef.current = true;
    };
    img.onerror = () => {
      stageLoadedRef.current = false;
    };
    img.src = drawStageImg;
  }, []);

  const stopAudio = useCallback(() => {
    const a = audioRef.current;
    if (a) {
      a.onended = null;
      a.onerror = null;
      a.onloadedmetadata = null;
      a.pause();
      a.currentTime = 0;
      audioRef.current = null;
    }
  }, []);

  // Reset when ceremony opens
  useEffect(() => {
    if (!ceremony) return;
    runIdRef.current += 1;
    stopAudio();
    setPairIndex(0);
    setRevealedCount(0);
    setIsPaused(false);
    const startBeat: DrawBeat = ceremony.pairs.length > 0 ? 'HOME_REACH' : 'FINISHED';
    setBeat(startBeat);
    beatStartPerfRef.current = performance.now();
    setStatusLine('Estúdio Libertadores no ar — preparando os potes...');

    ceremony.pairs.slice(0, 3).forEach((p, idx) => {
      void fetchDrawClipUrl(ceremony, p, idx);
    });

    return () => {
      runIdRef.current += 1;
      stopAudio();
    };
  }, [ceremony, stopAudio]);

  // Sync mute & pause on active audio
  useEffect(() => {
    const a = audioRef.current;
    if (!a) return;
    a.muted = isMuted;
    if (isPaused) {
      a.pause();
    } else if (a.paused && a.currentTime < (a.duration || 999)) {
      a.play().catch(() => {});
    }
  }, [isMuted, isPaused]);

  // Update beat timestamp whenever beat changes
  useEffect(() => {
    beatStartPerfRef.current = performance.now();
  }, [beat, pairIndex]);

  // Drive draw choreography + audio sync
  useEffect(() => {
    if (!ceremony || ceremony.pairs.length === 0) return;
    if (beat === 'FINISHED' || isPaused) return;

    const currentPair = ceremony.pairs[pairIndex];
    if (!currentPair) {
      setBeat('FINISHED');
      return;
    }

    const myRun = ++runIdRef.current;
    let cancelled = false;
    const timers: number[] = [];

    const schedule = (fn: () => void, ms: number) => {
      const id = window.setTimeout(() => {
        if (!cancelled && runIdRef.current === myRun) fn();
      }, ms);
      timers.push(id);
    };

    const goNextPair = () => {
      if (cancelled || runIdRef.current !== myRun) return;
      setRevealedCount((prev) => Math.max(prev, pairIndex + 1));
      if (pairIndex + 1 >= ceremony.pairs.length) {
        setBeat('FINISHED');
        setStatusLine('Sorteio da Copa Libertadora concluído!');
      } else {
        setPairIndex(pairIndex + 1);
        setBeat('HOME_REACH');
      }
    };

    if (beat === 'HOME_REACH') {
      playDrawDrumrollFx(mutedRef.current);
      setStatusLine(`Mão no Pote 1 · Sorteando mandante da Chave ${pairIndex + 1}...`);
      for (let ahead = 1; ahead <= 2; ahead++) {
        const nextP = ceremony.pairs[pairIndex + ahead];
        if (nextP) void fetchDrawClipUrl(ceremony, nextP, pairIndex + ahead);
      }
      schedule(() => setBeat('HOME_LIFT'), 680);
    } else if (beat === 'HOME_LIFT') {
      setStatusLine('Retirando a bolinha dourada do pote...');
      schedule(() => {
        playDrawBallOpenFx(mutedRef.current);
        setBeat('HOME_OPEN');
      }, 580);
    } else if (beat === 'HOME_OPEN') {
      setStatusLine('Abrindo a cápsula e puxando o papel...');
      schedule(() => setBeat('HOME_PAPER'), 460);
    } else if (beat === 'HOME_PAPER') {
      setStatusLine(`Papel aberto: ${currentPair.homeShortName}!`);

      void (async () => {
        const url = await fetchDrawClipUrl(ceremony, currentPair, pairIndex);
        if (cancelled || runIdRef.current !== myRun) return;

        let startedAway = false;
        const triggerAway = () => {
          if (startedAway || cancelled || runIdRef.current !== myRun) return;
          startedAway = true;
          playDrawDrumrollFx(mutedRef.current);
          setBeat('AWAY_REACH');
          setStatusLine(`Mão no Pote 2 · Sorteando adversário de ${currentPair.homeShortName}...`);
        };

        if (url) {
          stopAudio();
          const audio = new Audio(url);
          audio.muted = mutedRef.current;
          audioRef.current = audio;

          let splitScheduled = false;
          audio.onloadedmetadata = () => {
            if (splitScheduled || cancelled || runIdRef.current !== myRun) return;
            splitScheduled = true;
            const durMs =
              Number.isFinite(audio.duration) && audio.duration > 0
                ? audio.duration * 1000
                : 3800;
            const homeHold = Math.max(1050, Math.min(2200, durMs * 0.46));
            schedule(triggerAway, homeHold);
          };

          audio.onended = () => {
            if (cancelled || runIdRef.current !== myRun) return;
            if (!startedAway) triggerAway();
            playDrawMatchLockFx(mutedRef.current);
            schedule(goNextPair, 650);
          };

          audio.onerror = () => {
            if (cancelled || runIdRef.current !== myRun) return;
            schedule(triggerAway, 1300);
          };

          try {
            if (!pausedRef.current) {
              await audio.play();
              if (!splitScheduled) {
                schedule(triggerAway, 1500);
              }
            }
          } catch {
            schedule(triggerAway, 1300);
          }
        } else {
          schedule(triggerAway, 1350);
        }
      })();
    } else if (beat === 'AWAY_REACH') {
      schedule(() => setBeat('AWAY_LIFT'), 620);
    } else if (beat === 'AWAY_LIFT') {
      setStatusLine('Retirando a segunda bolinha do pote...');
      schedule(() => {
        playDrawBallOpenFx(mutedRef.current);
        setBeat('AWAY_OPEN');
      }, 540);
    } else if (beat === 'AWAY_OPEN') {
      setStatusLine('Desenrolando o papel do adversário...');
      schedule(() => setBeat('AWAY_PAPER'), 430);
    } else if (beat === 'AWAY_PAPER') {
      setStatusLine(`Confronto fechado: ${currentPair.homeShortName} × ${currentPair.awayShortName}`);
      playDrawMatchLockFx(mutedRef.current);
      // Fallback progression if audio isn't active or already ended
      const a = audioRef.current;
      if (!a || a.ended || a.paused) {
        schedule(goNextPair, 1450);
      } else {
        schedule(() => {
          if (!cancelled && runIdRef.current === myRun) goNextPair();
        }, 3200);
      }
    }

    return () => {
      cancelled = true;
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [ceremony, pairIndex, beat, isPaused, stopAudio]);

  // 60FPS Broadcast Canvas Render Loop
  useEffect(() => {
    if (!ceremony) return;
    let rafId = 0;

    const renderFrame = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(renderFrame);
        return;
      }

      const W = 1280;
      const H = 720;
      const curCeremony = ceremonyRef.current;
      const idx = pairIndexRef.current;
      const pair = curCeremony?.pairs[Math.min(idx, Math.max(0, (curCeremony?.pairs.length ?? 1) - 1))];
      const b = beatRef.current;
      const elapsed = pausedRef.current ? 0 : now - beatStartPerfRef.current;

      ctx.clearRect(0, 0, W, H);

      // Subtle cinematic camera push-in during lift/open/paper beats
      const isCloseUp =
        b === 'HOME_OPEN' ||
        b === 'HOME_PAPER' ||
        b === 'AWAY_OPEN' ||
        b === 'AWAY_PAPER';
      const zoom = isCloseUp ? 1.09 : b === 'HOME_LIFT' || b === 'AWAY_LIFT' ? 1.04 : 1.0;

      ctx.save();
      ctx.translate(W / 2, H / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-W / 2, -H / 2);

      // 1. Studio Backdrop
      if (stageLoadedRef.current && stageImageRef.current) {
        ctx.drawImage(stageImageRef.current, 0, 0, W, H);
        // Subtle vignette & dark scrim for foreground contrast
        const scrim = ctx.createRadialGradient(W * 0.5, H * 0.48, 120, W * 0.5, H * 0.5, 760);
        scrim.addColorStop(0, 'rgba(3, 14, 11, 0.12)');
        scrim.addColorStop(1, 'rgba(2, 8, 6, 0.65)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, W, H);
      } else {
        const bg = ctx.createLinearGradient(0, 0, 0, H);
        bg.addColorStop(0, '#04120E');
        bg.addColorStop(0.6, '#072219');
        bg.addColorStop(1, '#020907');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
      }

      // 2. Animated volumetric spotlight beam + golden floating dust
      const sweepX = W * 0.5 + Math.sin(now * 0.0007) * 90;
      const beam = ctx.createLinearGradient(sweepX, 0, W * 0.5, H * 0.72);
      beam.addColorStop(0, 'rgba(253, 224, 71, 0.22)');
      beam.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(sweepX - 75, 0);
      ctx.lineTo(sweepX + 75, 0);
      ctx.lineTo(W * 0.5 + 290, H * 0.78);
      ctx.lineTo(W * 0.5 - 290, H * 0.78);
      ctx.closePath();
      ctx.fill();

      for (let m = 0; m < 18; m++) {
        const mx = ((m * 173 + now * 0.025 * (1 + (m % 3) * 0.3)) % (W + 40)) - 20;
        const my = ((m * 97 + Math.sin(now * 0.001 + m) * 28) % (H * 0.85));
        ctx.fillStyle = `rgba(253, 224, 71, ${0.14 + (m % 4) * 0.06})`;
        ctx.beginPath();
        ctx.arc(mx, my, 1.5 + (m % 3), 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Foreground Crystal Bowls on Podium
      const leftBowlX = 435;
      const rightBowlX = 845;
      const bowlY = 470;
      const stirT = now * 0.003;

      drawGlassBowl(
        ctx,
        leftBowlX,
        bowlY,
        125,
        84,
        'GOLD',
        stirT,
        b === 'HOME_REACH'
      );
      drawGlassBowl(
        ctx,
        rightBowlX,
        bowlY,
        125,
        84,
        'EMERALD',
        stirT + 1.4,
        b === 'AWAY_REACH'
      );

      // Pote labels
      ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
      ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POTE 1 · MANDANTES', leftBowlX, bowlY + 104);
      ctx.fillStyle = 'rgba(167, 243, 208, 0.9)';
      ctx.fillText('POTE 2 · VISITANTES', rightBowlX, bowlY + 104);

      // 4. Hand + Ball + Unrolling Paper Choreography
      if (pair && b !== 'FINISHED') {
        const isHomeStage =
          b === 'HOME_REACH' || b === 'HOME_LIFT' || b === 'HOME_OPEN' || b === 'HOME_PAPER';
        const activeBowlX = isHomeStage ? leftBowlX : rightBowlX;
        const activeVariant: 'GOLD' | 'EMERALD' = isHomeStage ? 'GOLD' : 'EMERALD';
        const centerBallX = W * 0.5;
        const centerBallY = 265;

        if (b === 'HOME_REACH' || b === 'AWAY_REACH') {
          const t = easeInOutQuad(elapsed / 650);
          const handX = activeBowlX + 90 - t * 90 + Math.sin(elapsed * 0.025) * 14;
          const handY = 210 + t * 235;
          drawPresenterArmAndHand(ctx, {
            shoulderX: W + 60,
            shoulderY: 160,
            wristX: handX,
            wristY: handY,
            gripOpen01: 0.8 - t * 0.55,
            side: 'RIGHT',
          });
        } else if (b === 'HOME_LIFT' || b === 'AWAY_LIFT') {
          const t = easeOutCubic(elapsed / 540);
          const bx = activeBowlX + (centerBallX - activeBowlX) * t;
          const by = bowlY - 25 + (centerBallY - (bowlY - 25)) * t;
          const br = 24 + t * 28;
          drawCapsuleSphere(ctx, bx, by, br, activeVariant, 0);
          drawPresenterArmAndHand(ctx, {
            shoulderX: W + 60,
            shoulderY: 180,
            wristX: bx + 28,
            wristY: by + 8,
            gripOpen01: 0.18,
            side: 'RIGHT',
          });
        } else if (b === 'HOME_OPEN' || b === 'AWAY_OPEN') {
          const t = easeOutCubic(elapsed / 430);
          drawCapsuleSphere(ctx, centerBallX, centerBallY, 54, activeVariant, t);
          // Left & right hands twisting open the capsule
          drawPresenterArmAndHand(ctx, {
            shoulderX: -60,
            shoulderY: 280,
            wristX: centerBallX - 66 - t * 18,
            wristY: centerBallY + 18,
            gripOpen01: 0.25 + t * 0.3,
            side: 'LEFT',
          });
          drawPresenterArmAndHand(ctx, {
            shoulderX: W + 60,
            shoulderY: 220,
            wristX: centerBallX + 66 + t * 18,
            wristY: centerBallY - 18 * t,
            gripOpen01: 0.25 + t * 0.3,
            side: 'RIGHT',
          });
        } else if (b === 'HOME_PAPER' || b === 'AWAY_PAPER') {
          const t = easeOutCubic(elapsed / 520);
          const clubName = isHomeStage ? pair.homeShortName : pair.awayShortName;
          const sigla = isHomeStage ? pair.homeSigla : pair.awaySigla;
          const identity = isHomeStage ? pair.homeIdentity : pair.awayIdentity;
          const role = isHomeStage ? 'Mandante Sorteado' : 'Adversário Sorteado';

          drawUnrolledPaperSlip(
            ctx,
            centerBallX,
            centerBallY,
            t,
            clubName,
            sigla,
            identity,
            role
          );

          const halfPaper = Math.max(24, (470 * t) / 2);
          drawPresenterArmAndHand(ctx, {
            shoulderX: -60,
            shoulderY: 340,
            wristX: centerBallX - halfPaper - 36,
            wristY: centerBallY + 6,
            gripOpen01: 0.2,
            side: 'LEFT',
            holdingSlip: true,
          });
          drawPresenterArmAndHand(ctx, {
            shoulderX: W + 60,
            shoulderY: 340,
            wristX: centerBallX + halfPaper + 36,
            wristY: centerBallY + 6,
            gripOpen01: 0.2,
            side: 'RIGHT',
            holdingSlip: true,
          });
        }
      }

      ctx.restore();

      // 5. Broadcast TV Overlay HUD (fixed camera layer)
      // Top-left studio bug
      ctx.fillStyle = 'rgba(4, 15, 12, 0.85)';
      ctx.beginPath();
      ctx.roundRect(28, 24, 340, 44, 10);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.fillStyle = '#FBBF24';
      ctx.font = '800 13px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('AO VIVO · SORTEIO LIBERTADORA', 46, 46);

      // Bottom TV Lower-Third showing Home vs Away matchup building live
      if (pair) {
        const showHomeLower =
          b === 'HOME_PAPER' ||
          b === 'AWAY_REACH' ||
          b === 'AWAY_LIFT' ||
          b === 'AWAY_OPEN' ||
          b === 'AWAY_PAPER' ||
          b === 'FINISHED';
        const showAwayLower = b === 'AWAY_PAPER' || b === 'FINISHED';

        ctx.fillStyle = 'rgba(4, 14, 11, 0.92)';
        ctx.beginPath();
        ctx.roundRect(140, H - 104, W - 280, 78, 16);
        ctx.fill();
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
        ctx.lineWidth = 2;
        ctx.stroke();

        // Stage kicker pill-free text
        ctx.fillStyle = '#FCD34D';
        ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(pair.stageLabel.toUpperCase(), W / 2, H - 84);

        // Home Side
        if (showHomeLower) {
          drawMiniCrestOnCanvas(ctx, pair.homeIdentity, W / 2 - 265, H - 52, 42);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 22px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(pair.homeShortName.toUpperCase(), W / 2 - 232, H - 51);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText('Sorteando Mandante...', W / 2 - 54, H - 51);
        }

        // VS divider
        ctx.fillStyle = '#FBBF24';
        ctx.font = '900 24px "Barlow Condensed", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('×', W / 2, H - 51);

        // Away Side
        if (showAwayLower) {
          drawMiniCrestOnCanvas(ctx, pair.awayIdentity, W / 2 + 265, H - 52, 42);
          ctx.fillStyle = '#FFFFFF';
          ctx.font = '800 22px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'right';
          ctx.fillText(pair.awayShortName.toUpperCase(), W / 2 + 232, H - 51);
        } else {
          ctx.fillStyle = 'rgba(255,255,255,0.45)';
          ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(
            showHomeLower ? 'Sorteando Visitante...' : 'Aguardando...',
            W / 2 + 54,
            H - 51
          );
        }
      }

      rafId = window.requestAnimationFrame(renderFrame);
    };

    rafId = window.requestAnimationFrame(renderFrame);
    return () => window.cancelAnimationFrame(rafId);
  }, [ceremony]);

  if (!ceremony) return null;

  const totalPairs = ceremony.pairs.length;
  const isFinished = beat === 'FINISHED';
  const progressPct = isFinished
    ? 100
    : Math.round(
        ((revealedCount +
          (beat === 'HOME_PAPER' || beat.startsWith('AWAY') ? 0.5 : 0)) /
          Math.max(1, totalPairs)) *
          100
      );

  const handleRevealAll = () => {
    runIdRef.current += 1;
    stopAudio();
    setRevealedCount(totalPairs);
    setPairIndex(Math.max(0, totalPairs - 1));
    setBeat('FINISHED');
    setIsPaused(false);
    playDrawMatchLockFx(mutedRef.current);
    setStatusLine('Todas as chaves da Copa Libertadora reveladas!');
  };

  const handleRestart = () => {
    runIdRef.current += 1;
    stopAudio();
    setPairIndex(0);
    setRevealedCount(0);
    setIsPaused(false);
    setBeat(totalPairs > 0 ? 'HOME_REACH' : 'FINISHED');
  };

  const handleJumpToPair = (idx: number) => {
    runIdRef.current += 1;
    stopAudio();
    setPairIndex(idx);
    setRevealedCount((prev) => Math.max(prev, idx));
    setIsPaused(false);
    setBeat('HOME_REACH');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ceremony.title}
      className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-6xl rounded-3xl bg-[#071512] text-white border border-amber-400/35 shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        {/* Header Bar */}
        <header className="px-4 sm:px-6 py-3.5 bg-gradient-to-r from-[#04100D] via-[#0A221B] to-[#04100D] border-b border-amber-400/20 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>
                Copa Libertadora · {ceremony.competitionLabel} ·{' '}
                {isFinished
                  ? 'Encerrado'
                  : `Chave ${Math.min(pairIndex + 1, totalPairs)}/${totalPairs}`}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white truncate mt-0.5">
              {ceremony.title}
            </h2>
            <p className="text-xs text-emerald-200/80 truncate">{ceremony.subtitle}</p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsMuted((m) => !m)}
              aria-label={isMuted ? 'Ativar áudio' : 'Silenciar áudio'}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-300" />
              )}
              <span className="hidden sm:inline">{isMuted ? 'Mudo' : 'Locução ON'}</span>
            </button>

            {!isFinished && (
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                aria-label={isPaused ? 'Retomar sorteio' : 'Pausar sorteio'}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                <span className="hidden sm:inline">{isPaused ? 'Retomar' : 'Pausar'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                stopAudio();
                onClose();
              }}
              aria-label="Fechar sorteio"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 inline-flex items-center justify-center transition-colors shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Studio Video + Live Bracket Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 flex-1 min-h-0 overflow-y-auto lg:overflow-hidden">
          {/* Left: 16:9 Broadcast Video Feed */}
          <div className="lg:col-span-8 p-3.5 sm:p-5 flex flex-col justify-between bg-[#040D0B] border-b lg:border-b-0 lg:border-r border-amber-400/20">
            <div className="flex items-center justify-between gap-2 text-xs mb-2.5">
              <span className="font-semibold text-amber-200 truncate">{statusLine}</span>
              <span className="font-mono font-bold text-amber-400 tabular-nums shrink-0">
                {progressPct}%
              </span>
            </div>

            {isFinished ? (
              <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-amber-400/35 bg-gradient-to-b from-[#0A201A] to-[#040D0B] flex flex-col items-center justify-center text-center p-6">
                <img
                  src={drawStageImg}
                  alt="Estúdio oficial da Copa Libertadora"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover opacity-30"
                />
                <div className="relative z-10 flex flex-col items-center">
                  <div className="w-16 h-16 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shadow-xl mb-3">
                    <Trophy className="w-8 h-8" />
                  </div>
                  <h3 className="text-xl sm:text-2xl font-extrabold text-white">
                    Sorteio da Copa Libertadora Concluído!
                  </h3>
                  <p className="text-xs sm:text-sm text-emerald-100/90 mt-1 max-w-md">
                    Todas as chaves foram definidas e sincronizadas para todos os técnicos.
                  </p>
                  <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        stopAudio();
                        onClose();
                      }}
                      className="min-h-[44px] px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      Ir para a Libertadora
                    </button>
                    <button
                      type="button"
                      onClick={handleRestart}
                      className="min-h-[44px] px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                    >
                      <RotateCcw className="w-4 h-4" />
                      Rever Sorteio
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <div className="relative aspect-video w-full rounded-2xl overflow-hidden border border-amber-400/35 bg-black shadow-2xl">
                <canvas
                  ref={canvasRef}
                  width={1280}
                  height={720}
                  className="w-full h-full block object-cover"
                />
              </div>
            )}

            {/* Progress & Skip Bar */}
            <div className="space-y-2.5 pt-3">
              <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] text-emerald-200/75">
                  Transmissão Oficial · Locução Masculina em Português
                </span>
                {!isFinished && (
                  <button
                    type="button"
                    onClick={handleRevealAll}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Revelar Todas as Chaves
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Right: Live Drawn Matchups Board */}
          <div className="lg:col-span-4 p-4 sm:p-5 bg-[#05100D] flex flex-col min-h-0">
            <div className="flex items-center justify-between gap-2 mb-3">
              <h3 className="text-sm font-extrabold uppercase tracking-wider text-amber-300">
                Chaves Definidas
              </h3>
              <span className="text-xs font-mono font-bold text-emerald-300 tabular-nums">
                {revealedCount}/{totalPairs}
              </span>
            </div>

            <div className="space-y-2 overflow-y-auto pr-1 flex-1 max-h-[340px] lg:max-h-[470px]">
              {ceremony.pairs.map((pair, idx) => {
                const isRevealed = idx < revealedCount || isFinished;
                const isCurrent = idx === pairIndex && !isFinished;
                const involvesUser =
                  pair.homeClubId === userClubId || pair.awayClubId === userClubId;

                if (!isRevealed && !isCurrent) {
                  return (
                    <div
                      key={pair.id}
                      className="rounded-xl border border-white/10 bg-white/[0.02] px-3 py-2.5 flex items-center justify-between text-xs text-slate-400"
                    >
                      <span className="font-mono font-bold">Chave {idx + 1}</span>
                      <span>No pote oficial...</span>
                    </div>
                  );
                }

                const showHomeName =
                  isRevealed ||
                  (isCurrent &&
                    (beat === 'HOME_PAPER' || beat.startsWith('AWAY')));
                const showAwayName = isRevealed || (isCurrent && beat === 'AWAY_PAPER');

                return (
                  <button
                    key={pair.id}
                    type="button"
                    onClick={() => handleJumpToPair(idx)}
                    className={`w-full text-left rounded-xl border px-3 py-2.5 transition-colors ${
                      involvesUser
                        ? 'border-emerald-400/70 bg-emerald-500/15'
                        : isCurrent
                        ? 'border-amber-400/70 bg-amber-400/10'
                        : 'border-white/10 bg-white/[0.04] hover:bg-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-bold text-emerald-200/80 mb-1.5">
                      <span>{pair.stageLabel}</span>
                      {involvesUser && (
                        <span className="text-amber-300 font-extrabold">Seu Clube</span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        {showHomeName && (
                          <ClubCrest identity={pair.homeIdentity} size={22} />
                        )}
                        <span className="text-xs font-extrabold text-white truncate">
                          {showHomeName ? pair.homeShortName : 'Sorteando...'}
                        </span>
                      </div>
                      <span className="text-[11px] font-mono font-extrabold text-amber-400 shrink-0">
                        ×
                      </span>
                      <div className="flex items-center justify-end gap-2 min-w-0 flex-1">
                        <span className="text-xs font-extrabold text-white truncate text-right">
                          {showAwayName ? pair.awayShortName : showHomeName ? 'Sorteando...' : '???'}
                        </span>
                        {showAwayName && (
                          <ClubCrest identity={pair.awayIdentity} size={22} />
                        )}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
