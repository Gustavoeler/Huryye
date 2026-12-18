import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import { ClubIdentity, DrawCeremonyState, DrawGroupSlot, DrawGroupTable } from '../types/game';
import {
  playCrowdRoarFx,
  playDrawBallOpenFx,
  playDrawCountdownTickFx,
  playDrawDrumrollFx,
  playDrawMatchLockFx,
  playRewardChimeFx,
  unlockAudioContext,
} from '../utils/sound';
import { ClubCrest } from './ClubCrest';

interface DrawCeremonyModalProps {
  ceremony: DrawCeremonyState | null;
  userClubId: string;
  onClose: () => void;
}

type ModalPhase = 'COUNTDOWN' | 'DRAWING' | 'FINISHED';

interface FlatDrawStep {
  globalIdx: number;
  groupIdx: number;
  slotIdx: number;
  groupName: string;
  entry: DrawGroupSlot;
}

const COUNTDOWN_SECONDS = 3;
const STEP_INTERVAL_MS = 1900;
const LEAD_IN_MS = 450;

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function easeOutCubic(t: number): number {
  const c = clamp01(t);
  return 1 - Math.pow(1 - c, 3);
}

function drawCapsuleSphere(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  split01: number,
  goldVariant: boolean
) {
  const gap = easeOutCubic(split01) * radius * 0.95;
  const paintHalf = (isTop: boolean) => {
    ctx.save();
    ctx.translate(cx, cy + (isTop ? -gap : gap * 0.55));
    ctx.rotate(isTop ? -easeOutCubic(split01) * 0.25 : easeOutCubic(split01) * 0.14);
    if (isTop && split01 > 0.55) {
      ctx.globalAlpha = Math.max(0, 1 - (split01 - 0.55) * 2.1);
    }
    ctx.beginPath();
    if (isTop) {
      ctx.arc(0, 0, radius, Math.PI, 0, false);
    } else {
      ctx.arc(0, 0, radius, 0, Math.PI, false);
    }
    ctx.closePath();

    const grad = ctx.createRadialGradient(-radius * 0.35, -radius * 0.3, 2, 0, 0, radius * 1.1);
    if (goldVariant) {
      grad.addColorStop(0, '#FEF9C3');
      grad.addColorStop(0.4, '#FACC15');
      grad.addColorStop(0.85, '#B45309');
      grad.addColorStop(1, '#451A03');
    } else {
      grad.addColorStop(0, '#A7F3D0');
      grad.addColorStop(0.4, '#10B981');
      grad.addColorStop(0.85, '#047857');
      grad.addColorStop(1, '#022C22');
    }
    ctx.fillStyle = grad;
    ctx.fill();
    ctx.strokeStyle = goldVariant ? 'rgba(254,240,138,0.75)' : 'rgba(167,243,208,0.7)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  };
  paintHalf(false);
  paintHalf(true);
}

function drawMiniCrest(
  ctx: CanvasRenderingContext2D,
  identity: ClubIdentity,
  cx: number,
  cy: number,
  size: number
) {
  ctx.save();
  ctx.translate(cx, cy);
  const r = size * 0.48;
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
  ctx.lineWidth = 2;
  ctx.strokeStyle = identity.crest.accentColor || '#FBBF24';
  ctx.stroke();

  ctx.fillStyle = identity.crest.siglaColor || '#FFFFFF';
  ctx.font = `900 ${Math.round(size * 0.28)}px "Barlow Condensed", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText((identity.sigla || 'CLB').slice(0, 3), 0, 1);
  ctx.restore();
}

function drawPresenterHand(
  ctx: CanvasRenderingContext2D,
  shoulderX: number,
  shoulderY: number,
  wristX: number,
  wristY: number,
  side: 'LEFT' | 'RIGHT',
  open01: number
) {
  const angle = Math.atan2(wristY - shoulderY, wristX - shoulderX);
  const len = Math.hypot(wristX - shoulderX, wristY - shoulderY);

  ctx.save();
  ctx.translate(shoulderX, shoulderY);
  ctx.rotate(angle);

  ctx.fillStyle = '#0F172A';
  ctx.beginPath();
  ctx.roundRect(-16, -24, Math.max(30, len - 14), 48, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  ctx.fillStyle = '#F8FAFC';
  ctx.beginPath();
  ctx.roundRect(len - 22, -19, 14, 38, 4);
  ctx.fill();

  ctx.translate(len - 6, 0);
  const skin = '#DFAA88';
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.roundRect(-4, -14, 26, 28, 9);
  ctx.fill();

  const spread = open01 * 8;
  const fY = [-10, -3, 4, 10];
  const fL = [22, 26, 23, 18];
  fY.forEach((oy, i) => {
    ctx.save();
    ctx.translate(18, oy - spread * (i < 2 ? 0.3 : -0.2));
    ctx.rotate((i - 1.5) * 0.08 + (1 - open01) * (side === 'RIGHT' ? 0.25 : -0.25));
    ctx.fillStyle = skin;
    ctx.beginPath();
    ctx.roundRect(0, -3.5, fL[i], 7, 3.5);
    ctx.fill();
    ctx.restore();
  });

  const dir = side === 'RIGHT' ? -1 : 1;
  ctx.save();
  ctx.translate(10, dir * (11 + spread * 0.35));
  ctx.rotate(dir * 0.5);
  ctx.fillStyle = skin;
  ctx.beginPath();
  ctx.roundRect(0, -4, 19, 8, 4);
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

export const DrawCeremonyModal: React.FC<DrawCeremonyModalProps> = ({
  ceremony,
  userClubId,
  onClose,
}) => {
  const groups = useMemo<DrawGroupTable[]>(
    () => ceremony?.groupsDraw ?? [],
    [ceremony]
  );

  const steps = useMemo<FlatDrawStep[]>(() => {
    const list: FlatDrawStep[] = [];
    let globalIdx = 0;
    groups.forEach((grp, gIdx) => {
      grp.entries.forEach((entry, sIdx) => {
        list.push({
          globalIdx,
          groupIdx: gIdx,
          slotIdx: sIdx,
          groupName: grp.groupName,
          entry,
        });
        globalIdx += 1;
      });
    });
    return list;
  }, [groups]);

  const totalSlots = steps.length;

  const [phase, setPhase] = useState<ModalPhase>('COUNTDOWN');
  const [countdown, setCountdown] = useState<number>(COUNTDOWN_SECONDS);
  const [activeGroupIdx, setActiveGroupIdx] = useState(0);
  const [revealedGlobalCount, setRevealedGlobalCount] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [currentSlot, setCurrentSlot] = useState<DrawGroupSlot | null>(null);
  const [statusLine, setStatusLine] = useState('Preparando o pote oficial...');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stageImgRef = useRef<HTMLImageElement | null>(null);
  const stageLoadedRef = useRef(false);
  const runIdRef = useRef(0);
  const nextStepIdxRef = useRef(0);
  const slotStartRef = useRef(performance.now());
  const mutedRef = useRef(isMuted);
  const pausedRef = useRef(isPaused);
  const activeGroupNameRef = useRef('Grupo A');
  const currentSlotRef = useRef<DrawGroupSlot | null>(null);
  const phaseRef = useRef<ModalPhase>('COUNTDOWN');
  const countdownRef = useRef<number>(COUNTDOWN_SECONDS);

  mutedRef.current = isMuted;
  pausedRef.current = isPaused;
  currentSlotRef.current = currentSlot;
  phaseRef.current = phase;
  countdownRef.current = countdown;
  activeGroupNameRef.current = groups[activeGroupIdx]?.groupName || 'Grupos';

  useEffect(() => {
    const img = new Image();
    img.onload = () => {
      stageImgRef.current = img;
      stageLoadedRef.current = true;
    };
    img.src = drawStageImg;
  }, []);

  // Reset & start crisp 3-second countdown with SFX ticks
  useEffect(() => {
    if (!ceremony) return;
    unlockAudioContext();
    runIdRef.current += 1;
    nextStepIdxRef.current = 0;
    setActiveGroupIdx(0);
    setRevealedGlobalCount(0);
    setCurrentSlot(null);
    setIsPaused(false);

    if (groups.length === 0 || totalSlots === 0) {
      setPhase('FINISHED');
      setStatusLine('Sorteio dos grupos concluído!');
      return;
    }

    let alive = true;
    setPhase('COUNTDOWN');
    setCountdown(COUNTDOWN_SECONDS);
    setStatusLine('O sorteio oficial vai começar...');
    playDrawCountdownTickFx(false, mutedRef.current);

    let remaining = COUNTDOWN_SECONDS;
    const timer = window.setInterval(() => {
      if (!alive) {
        window.clearInterval(timer);
        return;
      }
      remaining -= 1;
      if (remaining > 0) {
        setCountdown(remaining);
        playDrawCountdownTickFx(false, mutedRef.current);
      } else {
        window.clearInterval(timer);
        setCountdown(0);
        playDrawCountdownTickFx(true, mutedRef.current);
        setPhase('DRAWING');
      }
    }, 1000);

    return () => {
      alive = false;
      window.clearInterval(timer);
    };
  }, [ceremony, groups.length, totalSlots]);

  // Continuous, zero-pause draw stream driven solely by Web Audio SFX + canvas animation
  useEffect(() => {
    if (!ceremony || phase !== 'DRAWING' || isPaused || totalSlots === 0) return;

    const myRun = ++runIdRef.current;
    let cancelled = false;
    const openTimers: number[] = [];

    const clearOpenTimers = () => {
      while (openTimers.length > 0) {
        const id = openTimers.pop();
        if (id !== undefined) window.clearTimeout(id);
      }
    };

    const startIdx = nextStepIdxRef.current;
    const streamStartMs = performance.now();
    playDrawDrumrollFx(mutedRef.current);
    setStatusLine('Sorteando todos os 6 grupos ao vivo...');

    const revealStep = (idx: number) => {
      const step = steps[idx];
      if (!step) return;
      slotStartRef.current = performance.now();
      setActiveGroupIdx(step.groupIdx);
      setCurrentSlot(step.entry);
      setRevealedGlobalCount((prev) => Math.max(prev, idx + 1));
      setStatusLine(`${step.groupName} · ${step.entry.shortName} sorteado!`);

      // Trigger crack sound when the sphere splits open (~340ms) and fanfare when user club unrolls (~600ms)
      const isUser = step.entry.clubId === userClubId;
      openTimers.push(
        window.setTimeout(() => {
          if (cancelled || runIdRef.current !== myRun) return;
          playDrawBallOpenFx(mutedRef.current);
        }, 320)
      );
      if (isUser) {
        openTimers.push(
          window.setTimeout(() => {
            if (cancelled || runIdRef.current !== myRun) return;
            playRewardChimeFx(mutedRef.current);
          }, 560)
        );
      }
    };

    const intervalId = window.setInterval(() => {
      if (cancelled || runIdRef.current !== myRun) return;
      const elapsed = performance.now() - streamStartMs;

      while (
        nextStepIdxRef.current < totalSlots &&
        elapsed >= LEAD_IN_MS + (nextStepIdxRef.current - startIdx) * STEP_INTERVAL_MS
      ) {
        revealStep(nextStepIdxRef.current);
        nextStepIdxRef.current += 1;
      }

      if (
        nextStepIdxRef.current >= totalSlots &&
        elapsed >= LEAD_IN_MS + (totalSlots - startIdx) * STEP_INTERVAL_MS + 450
      ) {
        window.clearInterval(intervalId);
        setRevealedGlobalCount(totalSlots);
        setPhase('FINISHED');
        playDrawMatchLockFx(mutedRef.current);
        playCrowdRoarFx(1, mutedRef.current);
        setStatusLine('Todos os 6 grupos da Copa Libertadora foram definidos!');
      }
    }, 35);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      clearOpenTimers();
    };
  }, [ceremony, phase, isPaused, totalSlots, steps, userClubId]);

  // 60FPS Studio Broadcast Strip (Countdown + 4-stage lift/open/unroll/hold animation)
  useEffect(() => {
    if (!ceremony) return;
    let rafId = 0;

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) {
        rafId = window.requestAnimationFrame(render);
        return;
      }
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = window.requestAnimationFrame(render);
        return;
      }

      const W = 1280;
      const H = 260;
      ctx.clearRect(0, 0, W, H);

      if (stageLoadedRef.current && stageImgRef.current) {
        const img = stageImgRef.current;
        const imgRatio = img.width / img.height;
        const drawH = W / imgRatio;
        ctx.drawImage(img, 0, -(drawH - H) * 0.42, W, drawH);
        const scrim = ctx.createLinearGradient(0, 0, W, 0);
        scrim.addColorStop(0, 'rgba(3, 14, 11, 0.85)');
        scrim.addColorStop(0.5, 'rgba(3, 14, 11, 0.35)');
        scrim.addColorStop(1, 'rgba(3, 14, 11, 0.85)');
        ctx.fillStyle = scrim;
        ctx.fillRect(0, 0, W, H);
      } else {
        const bg = ctx.createLinearGradient(0, 0, W, H);
        bg.addColorStop(0, '#04120E');
        bg.addColorStop(1, '#08241B');
        ctx.fillStyle = bg;
        ctx.fillRect(0, 0, W, H);
      }

      const beam = ctx.createRadialGradient(W * 0.5, 0, 12, W * 0.5, H * 0.5, 420);
      beam.addColorStop(0, 'rgba(253, 224, 71, 0.25)');
      beam.addColorStop(1, 'rgba(253, 224, 71, 0)');
      ctx.fillStyle = beam;
      ctx.fillRect(0, 0, W, H);

      // Left crystal bowl with stirring spheres
      const bowlX = 195;
      const bowlY = 175;
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(bowlX, bowlY, 108, 62, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(4, 16, 12, 0.68)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.stroke();

      ctx.beginPath();
      ctx.ellipse(bowlX, bowlY + 4, 100, 54, 0, 0, Math.PI * 2);
      ctx.clip();
      for (let i = 0; i < 7; i++) {
        const ph = now * (phaseRef.current === 'COUNTDOWN' ? 0.005 : 0.003) + i * 0.95;
        const bx = bowlX + Math.sin(ph + i) * 58;
        const by = bowlY + 14 + Math.cos(ph * 1.1 + i) * 20;
        drawCapsuleSphere(ctx, bx, by, 18, 0, i % 2 === 0);
      }
      ctx.restore();

      ctx.fillStyle = 'rgba(254, 240, 138, 0.9)';
      ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('POTE OFICIAL', bowlX, 246);

      // Right label: active group / status
      ctx.fillStyle = 'rgba(4, 15, 12, 0.85)';
      ctx.beginPath();
      ctx.roundRect(W - 290, 32, 256, 76, 14);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.5)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#FBBF24';
      ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        phaseRef.current === 'COUNTDOWN'
          ? 'PREPARE-SE'
          : phaseRef.current === 'FINISHED'
          ? 'SORTEIO FINALIZADO'
          : 'MONTANDO TABELA',
        W - 162,
        56
      );
      ctx.fillStyle = '#FFFFFF';
      ctx.font = '900 32px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        phaseRef.current === 'COUNTDOWN'
          ? 'FASE DE GRUPOS'
          : phaseRef.current === 'FINISHED'
          ? '6 GRUPOS PRONTOS'
          : activeGroupNameRef.current.toUpperCase(),
        W - 162,
        88
      );

      // Center stage graphic
      if (phaseRef.current === 'COUNTDOWN') {
        const cx = W * 0.5 - 10;
        const cy = 128;

        ctx.save();
        ctx.beginPath();
        ctx.arc(cx, cy, 74, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(4, 15, 12, 0.88)';
        ctx.fill();
        ctx.lineWidth = 6;
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.3)';
        ctx.stroke();

        ctx.beginPath();
        const prog = Math.max(0.05, countdownRef.current / COUNTDOWN_SECONDS);
        ctx.arc(cx, cy, 74, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
        ctx.strokeStyle = '#FBBF24';
        ctx.lineWidth = 6;
        ctx.stroke();

        ctx.fillStyle = '#FDE047';
        ctx.font = '900 76px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(
          countdownRef.current > 0 ? String(countdownRef.current) : 'JÁ!',
          cx,
          cy + 2
        );
        ctx.restore();
      } else if (phaseRef.current === 'FINISHED') {
        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 40px "Barlow Condensed", "Plus Jakarta Sans", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TABELAS DA FASE DE GRUPOS DEFINIDAS', W * 0.5 - 20, 125);
        ctx.fillStyle = '#FCD34D';
        ctx.font = '700 15px "Plus Jakarta Sans", sans-serif';
        ctx.fillText('Confira os 6 grupos sorteados abaixo!', W * 0.5 - 20, 158);
      } else {
        const slot = currentSlotRef.current;
        const elapsed = pausedRef.current ? 1200 : now - slotStartRef.current;
        if (slot) {
          const targetX = W * 0.5 - 10;
          const targetY = 128;

          const lift01 = easeOutCubic(clamp01(elapsed / 340));
          const cx = bowlX + (targetX - bowlX) * lift01;
          const cy = bowlY - 26 + (targetY - (bowlY - 26)) * lift01;
          const radius = 24 + lift01 * 24;
          const open01 = clamp01((elapsed - 340) / 480);
          const paper01 = easeOutCubic(clamp01((elapsed - 560) / 620));

          if (open01 < 0.98) {
            drawCapsuleSphere(ctx, cx, cy, radius, open01, true);
          }

          if (paper01 <= 0.02) {
            drawPresenterHand(ctx, W + 40, 210, cx + radius * 0.65, cy + 6, 'RIGHT', 0.2);
          } else {
            const fullW = 460;
            const fullH = 114;
            const curW = Math.max(40, fullW * paper01);

            ctx.save();
            ctx.translate(targetX, targetY);
            ctx.shadowColor = 'rgba(0,0,0,0.5)';
            ctx.shadowBlur = 20;
            ctx.shadowOffsetY = 8;

            ctx.fillStyle = '#FFFFFF';
            ctx.beginPath();
            ctx.roundRect(-curW / 2, -fullH / 2, curW, fullH, 10);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            ctx.strokeStyle = '#D97706';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(-curW / 2 + 8, -fullH / 2 + 8, Math.max(10, curW - 16), fullH - 16);

            if (paper01 > 0.35) {
              ctx.save();
              ctx.globalAlpha = clamp01((paper01 - 0.35) / 0.45);
              ctx.beginPath();
              ctx.rect(-curW / 2 + 10, -fullH / 2 + 8, curW - 20, fullH - 16);
              ctx.clip();

              drawMiniCrest(ctx, slot.identity, -fullW / 2 + 64, 0, 58);

              ctx.fillStyle = '#047857';
              ctx.font = '800 12px "Plus Jakarta Sans", sans-serif';
              ctx.textAlign = 'left';
              ctx.fillText(
                `${activeGroupNameRef.current.toUpperCase()} · POTE ${slot.potIndex}`,
                -fullW / 2 + 110,
                -24
              );

              ctx.fillStyle = '#0F172A';
              ctx.font = `900 ${slot.shortName.length > 14 ? 26 : 32}px "Barlow Condensed", "Plus Jakarta Sans", sans-serif`;
              ctx.fillText(slot.shortName.toUpperCase(), -fullW / 2 + 110, 8);

              ctx.fillStyle = '#64748B';
              ctx.font = '700 12px "JetBrains Mono", monospace';
              ctx.fillText(`OVR ${slot.ovr} · SALA ${slot.roomOrigin}`, -fullW / 2 + 110, 34);
              ctx.restore();
            }
            ctx.restore();

            const half = Math.max(28, (fullW * paper01) / 2);
            drawPresenterHand(ctx, -40, 215, targetX - half - 22, targetY + 4, 'LEFT', 0.25);
            drawPresenterHand(ctx, W + 40, 215, targetX + half + 22, targetY + 4, 'RIGHT', 0.25);
          }
        } else {
          const stir = Math.sin(now * 0.005) * 18;
          drawPresenterHand(
            ctx,
            -40,
            150,
            bowlX + 35 + stir,
            bowlY - 22 + Math.cos(now * 0.006) * 8,
            'LEFT',
            0.65
          );
        }
      }

      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [ceremony]);

  if (!ceremony) return null;

  const isFinished = phase === 'FINISHED';
  const progressPct = isFinished
    ? 100
    : phase === 'COUNTDOWN'
    ? Math.round(((COUNTDOWN_SECONDS - countdown) / COUNTDOWN_SECONDS) * 100)
    : Math.round((revealedGlobalCount / Math.max(1, totalSlots)) * 100);

  const handleStartNow = () => {
    unlockAudioContext();
    setCountdown(0);
    setPhase('DRAWING');
    setStatusLine('No ar! Iniciando o sorteio contínuo...');
  };

  const handleRevealAll = () => {
    runIdRef.current += 1;
    nextStepIdxRef.current = totalSlots;
    setRevealedGlobalCount(totalSlots);
    setActiveGroupIdx(Math.max(0, groups.length - 1));
    setPhase('FINISHED');
    setIsPaused(false);
    playDrawMatchLockFx(mutedRef.current);
    playCrowdRoarFx(1, mutedRef.current);
    setStatusLine('Todos os 6 grupos sorteados!');
  };

  const handleRestart = () => {
    unlockAudioContext();
    runIdRef.current += 1;
    nextStepIdxRef.current = 0;
    setActiveGroupIdx(0);
    setRevealedGlobalCount(0);
    setCurrentSlot(null);
    setIsPaused(false);
    setPhase('DRAWING');
    setStatusLine('Recomeçando o sorteio...');
  };

  const revealedPerGroup: number[] = [];
  let rem = isFinished ? totalSlots : revealedGlobalCount;
  groups.forEach((g) => {
    const take = Math.max(0, Math.min(g.entries.length, rem));
    revealedPerGroup.push(take);
    rem -= take;
  });

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={ceremony.title}
      className="fixed inset-0 z-50 bg-slate-950/92 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-6xl rounded-3xl bg-[#071512] text-white border border-amber-400/35 shadow-2xl overflow-hidden flex flex-col max-h-[95vh]">
        <header className="px-4 sm:px-6 py-3 bg-gradient-to-r from-[#04100D] via-[#0A221B] to-[#04100D] border-b border-amber-400/20 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-wider text-amber-400">
              <Radio className="w-3.5 h-3.5 shrink-0" />
              <span>
                Copa Libertadora · Fase de Grupos ·{' '}
                {phase === 'COUNTDOWN'
                  ? `Começa em ${countdown}s`
                  : isFinished
                  ? '6/6 Grupos'
                  : `Grupo ${Math.min(activeGroupIdx + 1, groups.length)}/${groups.length}`}
              </span>
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-white truncate mt-0.5">
              {ceremony.title}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                unlockAudioContext();
                setIsMuted((m) => !m);
              }}
              className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {isMuted ? (
                <VolumeX className="w-4 h-4 text-rose-400" />
              ) : (
                <Volume2 className="w-4 h-4 text-amber-300" />
              )}
              <span className="hidden sm:inline">{isMuted ? 'Mudo' : 'Som ON'}</span>
            </button>

            {phase === 'DRAWING' && (
              <button
                type="button"
                onClick={() => setIsPaused((p) => !p)}
                className="min-h-[40px] px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                {isPaused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
                <span className="hidden sm:inline">{isPaused ? 'Retomar' : 'Pausar'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Fechar sorteio"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-white/10 hover:bg-white/20 border border-white/10 inline-flex items-center justify-center shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        <div className="flex-1 overflow-y-auto p-3.5 sm:p-5 space-y-4">
          <div className="relative rounded-2xl overflow-hidden border border-amber-400/35 bg-black shadow-xl">
            <canvas
              ref={canvasRef}
              width={1280}
              height={260}
              className="w-full h-auto block"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-amber-200">
                {phase === 'COUNTDOWN'
                  ? `Sorteio começa em ${countdown}s...`
                  : statusLine}
              </span>
              <span className="font-mono font-bold text-amber-400 tabular-nums">
                {phase === 'COUNTDOWN'
                  ? 'Preparando...'
                  : `${revealedGlobalCount}/${totalSlots} clubes · ${progressPct}%`}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-emerald-400 to-amber-400 transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {groups.map((grp, gIdx) => {
              const revealedCount = revealedPerGroup[gIdx] ?? 0;
              const isActive = phase === 'DRAWING' && gIdx === activeGroupIdx;
              const hasUser = grp.entries.some((e) => e.clubId === userClubId);
              const showUserHighlight =
                hasUser &&
                grp.entries.some(
                  (e, idx) => e.clubId === userClubId && idx < revealedCount
                );

              return (
                <section
                  key={grp.groupName}
                  className={`rounded-2xl border overflow-hidden transition-all duration-300 ${
                    isActive
                      ? 'border-amber-400 bg-amber-400/10 shadow-lg shadow-amber-500/10'
                      : showUserHighlight
                      ? 'border-emerald-400/70 bg-emerald-500/10'
                      : 'border-white/15 bg-white/[0.03]'
                  }`}
                >
                  <div
                    className={`px-3.5 py-2 flex items-center justify-between text-xs font-extrabold border-b ${
                      isActive
                        ? 'bg-amber-400 text-slate-950 border-amber-300'
                        : 'bg-white/[0.05] text-amber-300 border-white/10'
                    }`}
                  >
                    <span className="uppercase tracking-wider">{grp.groupName}</span>
                    <span className="font-mono text-[11px] tabular-nums">
                      {revealedCount}/{grp.entries.length}
                    </span>
                  </div>

                  <div className="divide-y divide-white/10">
                    {grp.entries.map((entry, sIdx) => {
                      const isRevealed = sIdx < revealedCount;
                      const isUser = entry.clubId === userClubId;

                      return (
                        <div
                          key={`${grp.groupName}-${entry.clubId}`}
                          className={`min-h-[46px] px-3 py-2 flex items-center justify-between gap-2 transition-all duration-300 ${
                            isRevealed && isUser
                              ? 'bg-emerald-500/20'
                              : isRevealed
                              ? 'bg-transparent'
                              : 'opacity-45'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="w-5 text-[11px] font-mono font-bold text-slate-400 tabular-nums shrink-0">
                              {sIdx + 1}º
                            </span>
                            {isRevealed ? (
                              <>
                                <ClubCrest identity={entry.identity} size={24} />
                                <div className="min-w-0">
                                  <span className="block text-xs font-extrabold text-white truncate">
                                    {entry.shortName}
                                  </span>
                                  {isUser && (
                                    <span className="block text-[10px] font-extrabold text-emerald-300 leading-none">
                                      Seu Clube
                                    </span>
                                  )}
                                </div>
                              </>
                            ) : (
                              <span className="text-xs text-slate-500 font-semibold">
                                Pote {entry.potIndex} · Aguardando...
                              </span>
                            )}
                          </div>
                          {isRevealed && (
                            <span className="text-[11px] font-mono font-bold text-amber-300 tabular-nums shrink-0">
                              {entry.ovr}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>

        <footer className="px-4 sm:px-6 py-3.5 bg-[#040D0B] border-t border-amber-400/20 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 text-xs text-emerald-200/80">
            <Trophy className="w-4 h-4 text-amber-400 shrink-0" />
            <span>Sorteio contínuo das 6 tabelas · Efeitos sonoros ao vivo</span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {phase === 'COUNTDOWN' ? (
              <>
                <button
                  type="button"
                  onClick={handleStartNow}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Play className="w-3.5 h-3.5" />
                  Começar Agora
                </button>
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <SkipForward className="w-3.5 h-3.5" />
                  Sortear Todos Agora
                </button>
              </>
            ) : isFinished ? (
              <>
                <button
                  type="button"
                  onClick={handleRestart}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-white font-bold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Rever Sorteio
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  Ir para a Libertadora
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={handleRevealAll}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
              >
                <SkipForward className="w-3.5 h-3.5" />
                Sortear Todos Agora
              </button>
            )}
          </div>
        </footer>
      </div>
    </div>
  );
};
