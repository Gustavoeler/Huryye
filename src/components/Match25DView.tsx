import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Cpu,
  EyeOff,
  FastForward,
  Flag,
  Flame,
  Heart,
  Lock,
  Maximize2,
  Megaphone,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Shield,
  SkipForward,
  Sliders,
  Smartphone,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Waves,
  X,
  Zap,
} from 'lucide-react';
import {
  FORMATIONS,
  canPlayerPlaySlot,
  getFormationsForTeamSize,
  getPlayStylesForTeamSize,
  getPlayerPlayablePositions,
  getSlotDisplayLabel,
  getTacticalUiLabels,
  normalizeFormationForTeamSize,
} from '../data/realPlayers';
import {
  AttackFocus,
  ChannelLock,
  Club,
  DefensiveLine,
  FormationId,
  MatchEvent,
  MatchFixture,
  Mentality,
  OnlineLiveMatchDoc,
  OpponentTacticalPlan,
  PassingStyle,
  Player,
  PlayerInstructionId,
  PlayStyleId,
  PressureLevel,
  SetPieceMode,
  ShotInstruction,
  TeamTackleIntensity,
  TeamTactics,
} from '../types/game';
import {
  ensureLiveMatchExists,
  publishOnlineLiveMatchSnapshot,
  submitAwayLiveMatchPatch,
  subscribeOnlineLiveMatch,
} from '../lib/onlineSync';
import { calcClubOvr } from '../utils/engine';
import { formatMoneyM } from '../utils/formatters';
import {
  InspectedPlayerInfo,
  Match2DController,
  PenaltyStageUiState,
} from '../utils/match2DCanvas';
import {
  BENCH_ORDER_CATALOG,
  BenchOrderKind,
  BroadcastCommentaryLine,
  HalftimePepTalkKind,
  HalftimeTeamDraft,
  SidelineShoutKind,
  TacticalMatchState,
  applyBenchOrderCall,
  applyHalftimeCommitAndStartSecondHalf,
  buildAiHalftimeDraft,
  computePenaltyPressure,
  createInitialMatchState,
  describeTeamTactics,
  effStat,
  performTacticalSubstitution,
  pickBroadcastCommentary,
  previewTeamWithHalftimeDraft,
  resolveInteractivePenaltyKick,
  resolveInteractiveShootoutKick,
  resolveNextShootoutKick,
  stepTacticalMatchTick,
} from '../utils/matchEngine25D';
import {
  getHapticsEnabled,
  playButtonClickFx,
  playCardWhistleFx,
  playCrowdBooFx,
  playFoulClashFx,
  playGoalFx,
  playHeartbeatFx,
  playOffsideFlagFx,
  playPassFx,
  playSaveFx,
  playShotImpactFx,
  playShoutWhistleFx,
  playWhistleCutFx,
  playWhistleFx,
  playWoodworkFx,
  setHapticsEnabled,
  stadiumAudio,
  triggerHaptic,
  unlockAudioContext,
} from '../utils/sound';
import {
  PLAYER_INSTRUCTION_CATALOG,
  calculateMatchPayout,
  evaluateTacticalMatchup,
  getPlayerPersonality,
  getSignatureStarInstruction,
  resolveEffectivePlayerInstruction,
  suggestIndividualInstructions,
} from '../utils/tacticsCoach';
import { ClubCrest } from './ClubCrest';

interface Match25DViewProps {
  fixture: MatchFixture;
  homeClub: Club;
  awayClub: Club;
  durationMinutes: number; // 3, 5, or 10
  userClubId: string;
  isKnockout?: boolean;
  isOnlineRoom?: boolean;
  onlineRoomId?: string;
  currentUid?: string;
  awayIsHuman?: boolean;
  onFinishMatch: (result: {
    fixtureId: string;
    homeGoals: number;
    awayGoals: number;
    penaltyHomeGoals?: number | null;
    penaltyAwayGoals?: number | null;
    events: MatchEvent[];
    scorers: { clubId: string; playerId: string; assistId?: string }[];
    yellows: { clubId: string; playerId: string }[];
    reds?: { clubId: string; playerId: string }[];
    injuries?: { clubId: string; playerId: string }[];
    missionBonusM?: number;
    missionLabel?: string;
  }) => void;
  onExitWithoutSave: () => void;
}

type TacticalPanelTab = 'TACTICS' | 'INSTR' | 'SET_PIECES' | 'SUBS';
type HalftimeModalTab = 'FORMATION' | 'TACTICS' | 'SUBS';

const HALFTIME_COUNTDOWN_SEC = 25;

export const Match25DView: React.FC<Match25DViewProps> = ({
  fixture,
  homeClub,
  awayClub,
  durationMinutes,
  userClubId,
  isKnockout = false,
  isOnlineRoom = false,
  onlineRoomId,
  currentUid,
  awayIsHuman = false,
  onFinishMatch,
  onExitWithoutSave,
}) => {
  const userIsHome = homeClub.id === userClubId;
  const userIsAway = awayClub.id === userClubId;
  const userPlays = userIsHome || userIsAway;

  const bothHumanOnline = Boolean(
    isOnlineRoom &&
      (awayIsHuman ||
        (homeClub.ownerUid &&
          awayClub.ownerUid &&
          homeClub.ownerUid !== awayClub.ownerUid))
  );
  const isSpectatorOnline = Boolean(isOnlineRoom && !userPlays);
  const isRemoteAwayOnline = Boolean(isOnlineRoom && bothHumanOnline && userIsAway);
  const isAuthorityMatch = !isSpectatorOnline && !isRemoteAwayOnline;
  const isRemoteMirror = !isAuthorityMatch;

  const knockoutActive = Boolean(isKnockout || fixture.isKnockout);

  const [matchState, setMatchState] = useState<TacticalMatchState>(() =>
    createInitialMatchState(homeClub, awayClub, knockoutActive)
  );
  const matchRef = useRef<TacticalMatchState>(matchState);
  matchRef.current = matchState;

  const [paused, setPaused] = useState(false);
  const [homeAgreed2x, setHomeAgreed2x] = useState(false);
  const [awayAgreed2x, setAwayAgreed2x] = useState(false);
  const [botAutoEval2x, setBotAutoEval2x] = useState(true);
  const [speedPanelOpen, setSpeedPanelOpen] = useState(false);
  const [speedNotice, setSpeedNotice] = useState<string | null>(null);
  const [activeDuration, setActiveDuration] = useState<number>(durationMinutes);
  const [remoteConnected, setRemoteConnected] = useState<boolean>(!isRemoteMirror);
  const [muted, setMuted] = useState(false);
  const [panelTab, setPanelTab] = useState<TacticalPanelTab>('TACTICS');
  const [selectedSubOutIdx, setSelectedSubOutIdx] = useState<number | null>(null);
  const [showAntiRival, setShowAntiRival] = useState(false);
  const [inspectedPlayer, setInspectedPlayer] = useState<InspectedPlayerInfo | null>(null);
  const [goalBanner, setGoalBanner] = useState<{
    text: string;
    scoringClub: Club;
  } | null>(null);
  const [offsideBanner, setOffsideBanner] = useState<string | null>(null);
  const [shoutCooldownUntilMin, setShoutCooldownUntilMin] = useState(0);

  // Ordens Estratégicas do Banco (substituem botões de reflexo rápido — 14s de leitura e 8 min de efeito real!)
  const [benchOrderPrompt, setBenchOrderPrompt] = useState<{
    id: number;
    startedAtMs: number;
    expiresAtMs: number;
    durationMs: number;
    headline: string;
    options: BenchOrderKind[];
  } | null>(null);
  const [promptProgressPct, setPromptProgressPct] = useState(100);
  const [playCombo, setPlayCombo] = useState(0);
  const [playBonusM, setPlayBonusM] = useState(0);
  const [playFeedback, setPlayFeedback] = useState<{ text: string; ok: boolean } | null>(null);
  const [waveCooldownLeftSec, setWaveCooldownLeftSec] = useState(0);
  const nextPromptAllowedAtRef = useRef(0);
  const promptIdRef = useRef(1);
  const playFeedbackTimerRef = useRef<number | null>(null);

  // Imersão máxima: modo tela cheia / deitado, engrenagem tática flutuante, vibração, narração e pênalti 3D
  const [arenaMode, setArenaMode] = useState(false);
  const [gearDrawerOpen, setGearDrawerOpen] = useState(false);
  const [hapticsOn, setHapticsOn] = useState(() => getHapticsEnabled());
  const [replayStatus, setReplayStatus] = useState<{ active: boolean; label: string | null }>({
    active: false,
    label: null,
  });
  const replayActiveRef = useRef(false);
  replayActiveRef.current = replayStatus.active;
  const [broadcastLine, setBroadcastLine] = useState<BroadcastCommentaryLine | null>(() =>
    pickBroadcastCommentary(null, matchState, userClubId)
  );

  const goalBannerTimerRef = useRef<number | null>(null);
  const offsideBannerTimerRef = useRef<number | null>(null);
  const penaltyAnimRafRef = useRef<number | null>(null);
  const unmountedRef = useRef(false);

  const showGoalBanner = (text: string, scoringClub: Club, durationMs = 2800) => {
    if (goalBannerTimerRef.current !== null) {
      window.clearTimeout(goalBannerTimerRef.current);
    }
    setGoalBanner({ text, scoringClub });
    goalBannerTimerRef.current = window.setTimeout(() => {
      goalBannerTimerRef.current = null;
      if (!unmountedRef.current) setGoalBanner(null);
    }, durationMs);
  };

  const showOffsideBanner = (text: string, durationMs = 2100) => {
    if (offsideBannerTimerRef.current !== null) {
      window.clearTimeout(offsideBannerTimerRef.current);
    }
    setOffsideBanner(text);
    offsideBannerTimerRef.current = window.setTimeout(() => {
      offsideBannerTimerRef.current = null;
      if (!unmountedRef.current) setOffsideBanner(null);
    }, durationMs);
  };

  const [penaltyCornerBias, setPenaltyCornerBias] = useState<'LEFT' | 'CENTER' | 'RIGHT'>('RIGHT');
  const [penaltyShotHeight, setPenaltyShotHeight] = useState<'LOW' | 'MID' | 'TOP'>('MID');
  const [penaltyGkBluff, setPenaltyGkBluff] = useState(false);
  const [penaltyAim, setPenaltyAim] = useState({ x: 0, y: 0 });
  const [penaltyAnimResult, setPenaltyAnimResult] = useState<{
    outcome: 'GOAL' | 'SAVED' | 'MISS';
    kickerCorner: 'LEFT' | 'CENTER' | 'RIGHT';
    gkDive: 'LEFT' | 'CENTER' | 'RIGHT';
    height: 'LOW' | 'MID' | 'TOP';
    progress: number;
    nextState: TacticalMatchState;
  } | null>(null);

  // Halftime staged adjustments (isolated from live matchState until 2nd half begins)
  const [halftimeSecondsLeft, setHalftimeSecondsLeft] = useState(HALFTIME_COUNTDOWN_SEC);
  const [halftimeTab, setHalftimeTab] = useState<HalftimeModalTab>('FORMATION');
  const [halftimeSubOutIdx, setHalftimeSubOutIdx] = useState<number | null>(null);
  const [homeHalftimeReady, setHomeHalftimeReady] = useState(false);
  const [awayHalftimeReady, setAwayHalftimeReady] = useState(false);
  const [userHalftimeDraft, setUserHalftimeDraft] = useState<HalftimeTeamDraft>({});
  const oppHalftimeDraftRef = useRef<HalftimeTeamDraft>({});
  const halftimeStartedRef = useRef(false);
  const halftimeCommittedRef = useRef(false);

  const effectiveSpeed: 1 | 2 = homeAgreed2x && awayAgreed2x ? 2 : 1;

  const mount2DRef = useRef<HTMLDivElement | null>(null);
  const controller2DRef = useRef<Match2DController | null>(null);

  const liveSeqRef = useRef(1);
  const lastLivePublishAtRef = useRef(0);
  const lastPublishedPhaseRef = useRef<string>(matchState.phase);
  const lastPublishedScoreRef = useRef<string>('0-0');
  const appliedAwayPendingAtRef = useRef<number>(0);

  const pausedRef = useRef(paused);
  pausedRef.current = isOnlineRoom ? false : paused;
  const speedRef = useRef<1 | 2>(effectiveSpeed);
  speedRef.current = effectiveSpeed;
  const mutedRef = useRef(muted);
  mutedRef.current = muted;
  const activeDurationRef = useRef(activeDuration);
  activeDurationRef.current = isOnlineRoom ? durationMinutes : activeDuration;
  const homeAgreed2xRef = useRef(homeAgreed2x);
  homeAgreed2xRef.current = homeAgreed2x;
  const awayAgreed2xRef = useRef(awayAgreed2x);
  awayAgreed2xRef.current = awayAgreed2x;
  const homeHalftimeReadyRef = useRef(homeHalftimeReady);
  homeHalftimeReadyRef.current = homeHalftimeReady;
  const awayHalftimeReadyRef = useRef(awayHalftimeReady);
  awayHalftimeReadyRef.current = awayHalftimeReady;

  useEffect(() => {
    unmountedRef.current = false;
    unlockAudioContext();
    playWhistleFx(muted);
    stadiumAudio.start(muted);
    return () => {
      unmountedRef.current = true;
      stadiumAudio.stop();
      if (goalBannerTimerRef.current !== null) window.clearTimeout(goalBannerTimerRef.current);
      if (offsideBannerTimerRef.current !== null) window.clearTimeout(offsideBannerTimerRef.current);
      if (playFeedbackTimerRef.current !== null) window.clearTimeout(playFeedbackTimerRef.current);
      if (penaltyAnimRafRef.current !== null) cancelAnimationFrame(penaltyAnimRafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const userSide: 'HOME' | 'AWAY' = userIsAway ? 'AWAY' : 'HOME';
  const isInteractivePenaltyPhase =
    isAuthorityMatch &&
    userPlays &&
    (matchState.phase === 'PENALTY_KICK' ||
      matchState.phase === 'TEN_METER_KICK' ||
      (matchState.phase === 'PENALTY_SHOOTOUT' && !matchState.shootout.finished));

  // Calcula nível de pressão emocional (0..1) em tempo real para trilha, vinheta e mira
  const fullMins = matchState.fullTimeMinutes || (matchState.isFutsal ? 40 : 90);
  const timeProgress = Math.min(1, matchState.minuteFloat / Math.max(1, fullMins));
  const scoreMargin = Math.abs(matchState.homeGoals - matchState.awayGoals);
  const lateTension = timeProgress > 0.72 && scoreMargin <= 1 ? (timeProgress - 0.72) / 0.28 : 0;
  const redTension = (matchState.home.stats.redCards + matchState.away.stats.redCards) > 0 ? 0.22 : 0;
  const liveUrgency = Math.max(
    0,
    Math.min(
      1,
      lateTension * 0.78 +
        redTension +
        (knockoutActive && scoreMargin === 0 ? 0.2 : 0) +
        (isInteractivePenaltyPhase ? 0.45 : 0)
    )
  );
  const liveExcitement = Math.max(
    0.15,
    Math.min(
      1,
      0.28 +
        (matchState.crowdMood === 'ELECTRIC' ? 0.45 : matchState.crowdMood === 'ANGRY_BOO' ? 0.35 : 0.1) +
        (matchState.phase === 'ATTACK_BOX' ? 0.25 : 0)
    )
  );

  // Atualiza áudio dinâmico do estádio + silêncio de pênalti
  useEffect(() => {
    stadiumAudio.updateAtmosphere({
      excitement: liveExcitement,
      urgency: liveUrgency,
      isPenaltySilence: isInteractivePenaltyPhase && !penaltyAnimResult,
      isPaused: paused || matchState.phase === 'HALFTIME' || matchState.phase === 'FULLTIME',
      muted,
    });
  }, [
    isInteractivePenaltyPhase,
    liveExcitement,
    liveUrgency,
    matchState.phase,
    muted,
    paused,
    penaltyAnimResult,
  ]);

  // Se o jogador estiver em modo espectador durante pênalti no tempo normal, resolve automaticamente (apenas na autoridade)
  useEffect(() => {
    if (
      isAuthorityMatch &&
      !userPlays &&
      (matchState.phase === 'PENALTY_KICK' || matchState.phase === 'TEN_METER_KICK')
    ) {
      const timer = window.setTimeout(() => {
        const next = stepTacticalMatchTick(matchRef.current, 0.25, false, false);
        matchRef.current = next;
        setMatchState(next);
        pushLiveAuthoritySnapshot(next, true);
      }, 950);
      return () => window.clearTimeout(timer);
    }
  }, [isAuthorityMatch, matchState.phase, userPlays]);

  // Pressão do batedor atual no pênalti
  const penaltyContext = useMemo(() => {
    if (!isInteractivePenaltyPhase) return null;
    const kickerSide: 'HOME' | 'AWAY' =
      matchState.phase === 'PENALTY_SHOOTOUT'
        ? matchState.shootout.turnSide
        : matchState.possessionSide;
    const defSide: 'HOME' | 'AWAY' = kickerSide === 'HOME' ? 'AWAY' : 'HOME';
    const atkTeam = kickerSide === 'HOME' ? matchState.home : matchState.away;
    const defTeam = defSide === 'HOME' ? matchState.home : matchState.away;
    const atkPlayers = atkTeam.onPitchIds
      .map((id) => (id ? atkTeam.club.players.find((p) => p.id === id) : undefined))
      .filter((p): p is Player => Boolean(p));
    const gk =
      defTeam.club.players.find((p) => p.id === defTeam.onPitchIds[0]) ||
      defTeam.club.players[0];
    const kicker =
      (atkTeam.tactics.setPieceTakerId
        ? atkPlayers.find((p) => p.id === atkTeam.tactics.setPieceTakerId)
        : undefined) ||
      atkPlayers.filter((p) => p.position !== 'GOL').sort((a, b) => b.stats.fin - a.stats.fin)[0] ||
      atkPlayers[0];
    const pressure01 = computePenaltyPressure(matchState, kicker?.id || '', kickerSide);
    const isUserKicking = kickerSide === userSide;
    return { kickerSide, kicker, gk, pressure01, isUserKicking };
  }, [isInteractivePenaltyPhase, matchState, userSide]);

  // Batimento cardíaco + mira oscilante no modo Pênalti e Medo
  useEffect(() => {
    if (!penaltyContext || penaltyAnimResult) {
      controller2DRef.current?.setPenaltyViewState(null);
      return;
    }

    const pressure = penaltyContext.pressure01;
    const beatMs = Math.max(430, 880 - pressure * 420);
    const beatTimer = window.setInterval(() => {
      playHeartbeatFx(pressure, mutedRef.current);
    }, beatMs);

    let rafId = 0;
    const startTs = performance.now();
    const loopAim = (now: number) => {
      const t = (now - startTs) / 1000;
      const biasX =
        penaltyCornerBias === 'LEFT' ? -0.66 : penaltyCornerBias === 'RIGHT' ? 0.66 : 0;
      const wobbleAmp = 0.14 + pressure * 0.34;
      const speedFreq = 2.6 + pressure * 3.8;
      const ax = Math.max(-0.94, Math.min(0.94, biasX + Math.sin(t * speedFreq) * wobbleAmp));
      const ay = Math.max(-0.78, Math.min(0.78, Math.cos(t * (speedFreq * 1.27)) * (0.18 + pressure * 0.25)));
      setPenaltyAim({ x: ax, y: ay });
      rafId = requestAnimationFrame(loopAim);
    };
    rafId = requestAnimationFrame(loopAim);

    return () => {
      window.clearInterval(beatTimer);
      cancelAnimationFrame(rafId);
    };
  }, [penaltyAnimResult, penaltyCornerBias, penaltyContext]);

  // Sincroniza estado visual 3D do pênalti com o canvas
  useEffect(() => {
    if (!penaltyContext) {
      controller2DRef.current?.setPenaltyViewState(null);
      return;
    }
    const readHints = [
      `${penaltyContext.gk?.shortName || 'Goleiro'} encara o batedor fixamente...`,
      `${penaltyContext.gk?.shortName || 'Goleiro'} ameaça sair para o canto direito...`,
      `${penaltyContext.gk?.shortName || 'Goleiro'} balança os braços tentando distrair!`,
    ];
    const hintIdx = Math.floor(penaltyContext.pressure01 * 2.99) % readHints.length;
    const stUi: PenaltyStageUiState = {
      active: true,
      isUserKicking: penaltyContext.isUserKicking,
      kickerName: penaltyContext.kicker?.shortName || 'Batedor',
      gkName: penaltyContext.gk?.shortName || 'Goleiro',
      pressure01: penaltyContext.pressure01,
      aimXNorm: penaltyAim.x,
      aimYNorm: penaltyAim.y,
      gkReadHint: readHints[hintIdx],
      gkBluffActive: penaltyGkBluff,
      shotHeight: penaltyShotHeight,
      shotResult: penaltyAnimResult
        ? {
            outcome: penaltyAnimResult.outcome,
            kickerCorner: penaltyAnimResult.kickerCorner,
            gkDive: penaltyAnimResult.gkDive,
            height: penaltyAnimResult.height,
            progress: penaltyAnimResult.progress,
          }
        : null,
    };
    controller2DRef.current?.setPenaltyViewState(stUi);
  }, [penaltyAim.x, penaltyAim.y, penaltyAnimResult, penaltyContext, penaltyGkBluff, penaltyShotHeight]);



  const userAgreed2x = userIsAway ? awayAgreed2x : homeAgreed2x;
  const oppAgreed2x = userIsAway ? homeAgreed2x : awayAgreed2x;
  const oppClub = userIsAway ? homeClub : awayClub;
  const oppIsBot = isOnlineRoom ? !bothHumanOnline : !oppClub.isUser;

  const buildLiveMatchPayload = (
    st: TacticalMatchState
  ): Omit<OnlineLiveMatchDoc, 'roomId' | 'fixtureId' | 'updatedByUid' | 'updatedAt'> => {
    const totPoss = Math.max(1, st.home.stats.possessionTicks + st.away.stats.possessionTicks);
    const homePossPctVal = Math.round((st.home.stats.possessionTicks / totPoss) * 100);
    const awayOwnerUid =
      awayClub.ownerUid && awayClub.ownerUid !== currentUid ? awayClub.ownerUid : '';
    liveSeqRef.current += 1;
    const isOver =
      st.phase === 'FULLTIME' ||
      (st.phase === 'PENALTY_SHOOTOUT' && st.shootout.finished);
    return {
      authorityUid: currentUid || homeClub.ownerUid || '',
      awayUid: awayOwnerUid,
      homeClubId: homeClub.id,
      awayClubId: awayClub.id,
      phase: st.phase,
      minuteFloat: Number(st.minuteFloat.toFixed(2)),
      homeGoals: st.homeGoals,
      awayGoals: st.awayGoals,
      penaltyHomeGoals: st.shootout.active ? st.shootout.homeScore : null,
      penaltyAwayGoals: st.shootout.active ? st.shootout.awayScore : null,
      events: st.events.slice(0, 60),
      homeOnPitchIds: st.home.onPitchIds.map((id) => id || ''),
      awayOnPitchIds: st.away.onPitchIds.map((id) => id || ''),
      homeYellowIds: Object.entries(st.home.yellowCards)
        .filter(([, count]) => count > 0)
        .map(([pid]) => pid),
      awayYellowIds: Object.entries(st.away.yellowCards)
        .filter(([, count]) => count > 0)
        .map(([pid]) => pid),
      homeRedIds: st.reds.filter((r) => r.clubId === homeClub.id).map((r) => r.playerId),
      awayRedIds: st.reds.filter((r) => r.clubId === awayClub.id).map((r) => r.playerId),
      homeSubsUsed: st.home.subsUsed,
      awaySubsUsed: st.away.subsUsed,
      homeTactics: st.home.tactics,
      awayTactics: st.away.tactics,
      agreed2xHome: homeAgreed2xRef.current,
      agreed2xAway: awayAgreed2xRef.current,
      halftimeReadyHome: homeHalftimeReadyRef.current,
      halftimeReadyAway: awayHalftimeReadyRef.current,
      homeShots: st.home.stats.shots,
      awayShots: st.away.stats.shots,
      homeShotsOnTarget: st.home.stats.shotsOnTarget,
      awayShotsOnTarget: st.away.stats.shotsOnTarget,
      homePossessionPct: homePossPctVal,
      finished: isOver,
      seq: liveSeqRef.current,
    };
  };

  const pushLiveAuthoritySnapshot = (st: TacticalMatchState, force = false) => {
    if (!isOnlineRoom || !onlineRoomId || !currentUid || !isAuthorityMatch) return;
    const now = Date.now();
    const scoreSig = `${st.homeGoals}-${st.awayGoals}-${st.shootout.homeScore}-${st.shootout.awayScore}`;
    const importantTransition =
      scoreSig !== lastPublishedScoreRef.current ||
      st.phase !== lastPublishedPhaseRef.current ||
      st.phase === 'HALFTIME' ||
      st.phase === 'FULLTIME' ||
      (st.phase === 'PENALTY_SHOOTOUT' && st.shootout.finished);

    if (!force && !importantTransition && now - lastLivePublishAtRef.current < 1400) {
      return;
    }
    lastLivePublishAtRef.current = now;
    lastPublishedScoreRef.current = scoreSig;
    lastPublishedPhaseRef.current = st.phase;

    void publishOnlineLiveMatchSnapshot(
      onlineRoomId,
      fixture.id,
      currentUid,
      buildLiveMatchPayload(st)
    ).catch((err) => {
      console.warn('Falha ao publicar lance ao vivo:', err);
    });
  };

  // Online Firestore sync for Authority (ensure doc exists + receive away commands) AND Remote Mirror
  useEffect(() => {
    if (!isOnlineRoom || !onlineRoomId || !currentUid) return;

    if (isAuthorityMatch) {
      const initialDoc: OnlineLiveMatchDoc = {
        ...buildLiveMatchPayload(matchRef.current),
        roomId: onlineRoomId,
        fixtureId: fixture.id,
        updatedByUid: currentUid,
      };
      void ensureLiveMatchExists(onlineRoomId, fixture.id, initialDoc).catch(() => {});

      const unsub = subscribeOnlineLiveMatch(onlineRoomId, fixture.id, (docData) => {
        if (!docData) return;
        if (bothHumanOnline) {
          setAwayAgreed2x(Boolean(docData.agreed2xAway));
          setAwayHalftimeReady(Boolean(docData.halftimeReadyAway));
          if (
            docData.awayPendingTacticsAt &&
            docData.awayPendingTacticsAt > appliedAwayPendingAtRef.current
          ) {
            appliedAwayPendingAtRef.current = docData.awayPendingTacticsAt;
            setMatchState((prev) => {
              const curAway = prev.away;
              const nextOnPitch =
                docData.awayPendingOnPitchIds && docData.awayPendingOnPitchIds.length > 0
                  ? docData.awayPendingOnPitchIds
                  : curAway.onPitchIds;
              const pitchSet = new Set(nextOnPitch.filter(Boolean));
              const nextBench = curAway.club.players
                .filter((p) => !pitchSet.has(p.id))
                .map((p) => p.id)
                .slice(0, 7);
              const nextState: TacticalMatchState = {
                ...prev,
                away: {
                  ...curAway,
                  tactics: docData.awayPendingTactics ?? curAway.tactics,
                  onPitchIds: nextOnPitch,
                  benchIds: nextBench,
                  subsUsed:
                    typeof docData.awayPendingSubsUsed === 'number'
                      ? docData.awayPendingSubsUsed
                      : curAway.subsUsed,
                },
              };
              matchRef.current = nextState;
              return nextState;
            });
          }
        }
      });
      return unsub;
    }

    // Remote Mirror (Away Human in H2H or Spectator)
    const unsubMirror = subscribeOnlineLiveMatch(onlineRoomId, fixture.id, (docData) => {
      if (!docData) {
        setRemoteConnected(false);
        return;
      }
      setRemoteConnected(true);
      setHomeAgreed2x(Boolean(docData.agreed2xHome));
      setAwayAgreed2x(Boolean(docData.agreed2xAway));
      setHomeHalftimeReady(Boolean(docData.halftimeReadyHome));
      setAwayHalftimeReady(Boolean(docData.halftimeReadyAway));

      const prevSnap = matchRef.current;
      const homeScored = docData.homeGoals > prevSnap.homeGoals;
      const awayScored = docData.awayGoals > prevSnap.awayGoals;
      const phaseChanged = docData.phase !== prevSnap.phase;

      if (homeScored) {
        playGoalFx(mutedRef.current);
        triggerHaptic('GOAL');
        const gEv = docData.events.find((e) => e.type === 'GOAL');
        showGoalBanner(gEv?.description || `GOOOOL de ${homeClub.identity.shortName}!`, homeClub, 2800);
      } else if (awayScored) {
        playGoalFx(mutedRef.current);
        triggerHaptic('GOAL');
        const gEv = docData.events.find((e) => e.type === 'GOAL');
        showGoalBanner(gEv?.description || `GOOOOL de ${awayClub.identity.shortName}!`, awayClub, 2800);
      } else if (
        phaseChanged &&
        (docData.phase === 'HALFTIME' ||
          docData.phase === 'FULLTIME' ||
          docData.phase === 'PENALTY_SHOOTOUT')
      ) {
        playWhistleFx(mutedRef.current);
      }

      setMatchState((prev) => {
        const isFut = prev.isFutsal;
        const halfMark = isFut ? 20 : 45;
        const homeYellowMap = Object.fromEntries(docData.homeYellowIds.map((id) => [id, 1]));
        const awayYellowMap = Object.fromEntries(docData.awayYellowIds.map((id) => [id, 1]));
        const homePitchSet = new Set(docData.homeOnPitchIds.filter(Boolean));
        const awayPitchSet = new Set(docData.awayOnPitchIds.filter(Boolean));
        const possHome = Math.max(10, Math.min(90, docData.homePossessionPct ?? 50));

        const nextState: TacticalMatchState = {
          ...prev,
          phase: docData.phase as TacticalMatchState['phase'],
          minuteFloat: docData.minuteFloat,
          half: docData.minuteFloat >= halfMark ? 2 : 1,
          homeGoals: docData.homeGoals,
          awayGoals: docData.awayGoals,
          events: docData.events,
          reds: [
            ...docData.homeRedIds.map((pid) => ({ clubId: homeClub.id, playerId: pid })),
            ...docData.awayRedIds.map((pid) => ({ clubId: awayClub.id, playerId: pid })),
          ],
          shootout:
            docData.penaltyHomeGoals !== undefined && docData.penaltyHomeGoals !== null
              ? {
                  ...prev.shootout,
                  active: true,
                  homeScore: docData.penaltyHomeGoals,
                  awayScore: docData.penaltyAwayGoals ?? 0,
                  finished: docData.finished,
                  winnerSide:
                    docData.finished && docData.penaltyHomeGoals !== docData.penaltyAwayGoals
                      ? docData.penaltyHomeGoals > (docData.penaltyAwayGoals ?? 0)
                        ? 'HOME'
                        : 'AWAY'
                      : prev.shootout.winnerSide,
                }
              : prev.shootout,
          home: {
            ...prev.home,
            onPitchIds: docData.homeOnPitchIds.map((id) => id || null),
            benchIds: prev.home.club.players
              .filter((p) => !homePitchSet.has(p.id))
              .map((p) => p.id)
              .slice(0, 7),
            subsUsed: docData.homeSubsUsed,
            tactics: docData.homeTactics,
            yellowCards: homeYellowMap,
            stats: {
              ...prev.home.stats,
              shots: docData.homeShots ?? prev.home.stats.shots,
              shotsOnTarget: docData.homeShotsOnTarget ?? prev.home.stats.shotsOnTarget,
              possessionTicks: possHome,
            },
          },
          away: {
            ...prev.away,
            onPitchIds: docData.awayOnPitchIds.map((id) => id || null),
            benchIds: prev.away.club.players
              .filter((p) => !awayPitchSet.has(p.id))
              .map((p) => p.id)
              .slice(0, 7),
            subsUsed: docData.awaySubsUsed,
            // Preserve local away user's latest tactical edits if newer than server echo
            tactics:
              isRemoteAwayOnline && appliedAwayPendingAtRef.current > (docData.awayPendingTacticsAt ?? 0)
                ? prev.away.tactics
                : docData.awayTactics,
            yellowCards: awayYellowMap,
            stats: {
              ...prev.away.stats,
              shots: docData.awayShots ?? prev.away.stats.shots,
              shotsOnTarget: docData.awayShotsOnTarget ?? prev.away.stats.shotsOnTarget,
              possessionTicks: 100 - possHome,
            },
          },
          lastActionLabel: docData.events[0]?.description || prev.lastActionLabel,
        };
        matchRef.current = nextState;
        return nextState;
      });
    });

    return unsubMirror;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOnlineRoom, onlineRoomId, currentUid, fixture.id, isAuthorityMatch, bothHumanOnline]);

  useEffect(() => {
    if (!userPlays || !oppIsBot || !botAutoEval2x) return;
    if (userAgreed2x && !oppAgreed2x) {
      const timer = setTimeout(() => {
        const cur = matchRef.current;
        const oppGoals = userIsAway ? cur.homeGoals : cur.awayGoals;
        const userGoals = userIsAway ? cur.awayGoals : cur.homeGoals;
        const isFutsalCur = Boolean(cur.isFutsal || homeClub.starterIds.length === 5);
        const holdingTightLeadLate =
          cur.minuteFloat >= (isFutsalCur ? 32 : 75) && oppGoals - userGoals === 1;

        if (holdingTightLeadLate) {
          setSpeedNotice(
            `${oppClub.identity.shortName} (IA) recusou o 2x na reta final.`
          );
        } else {
          if (userIsAway) setHomeAgreed2x(true);
          else setAwayAgreed2x(true);
          setSpeedNotice(
            `Acordo confirmado! ${oppClub.identity.shortName} aceitou 2x.`
          );
        }
      }, 1100);
      return () => clearTimeout(timer);
    }
  }, [
    botAutoEval2x,
    homeClub.starterIds.length,
    oppAgreed2x,
    oppClub.identity.shortName,
    oppIsBot,
    userAgreed2x,
    userIsAway,
    userPlays,
  ]);

  // Mount Fluid 60 FPS 2D Futebol de Botão Canvas Engine
  useEffect(() => {
    const mountEl = mount2DRef.current;
    if (!mountEl) return;

    const controller = new Match2DController(
      mountEl,
      homeClub,
      awayClub,
      matchRef.current,
      {
        getState: () => matchRef.current,
        isPaused: () => pausedRef.current,
        getSpeed: () => speedRef.current,
        getDurationMinutes: () => activeDurationRef.current,
        onReplayStateChange: (active, label) => {
          setReplayStatus({ active, label });
        },
        onStepMatch: (syncedCur, matchDelta) => {
          if (!isAuthorityMatch) {
            // Remote mirror: animate ball & players visually without advancing authoritative clock/score
            const possBias =
              syncedCur.home.stats.possessionTicks >= syncedCur.away.stats.possessionTicks
                ? 580
                : 420;
            const nextX = Math.max(140, Math.min(860, possBias + Math.sin(Date.now() / 700) * 210));
            const nextY = Math.max(95, Math.min(505, 300 + Math.cos(Date.now() / 530) * 165));
            const activeIds =
              nextX >= 500
                ? syncedCur.home.onPitchIds.filter(Boolean)
                : syncedCur.away.onPitchIds.filter(Boolean);
            const nextCarrier =
              activeIds[Math.floor((Date.now() / 900) % Math.max(1, activeIds.length))] ??
              syncedCur.carrierId;
            const visualNext: TacticalMatchState = {
              ...syncedCur,
              targetBallX: nextX,
              targetBallY: nextY,
              carrierId: nextCarrier,
              motionKind: 'PASS_FLIGHT',
              motionDurationSec: 0.72,
            };
            matchRef.current = visualNext;
            setMatchState(visualNext);
            return;
          }

          const next = stepTacticalMatchTick(syncedCur, matchDelta, false, false);

          const comm = pickBroadcastCommentary(syncedCur, next, userClubId);
          if (comm) setBroadcastLine(comm);

          // Gol, defesa e trave no SHOT_FLIGHT disparam no momento exato do impacto visual (onVisualImpact)!
          if (next.woodworkHitAt && !syncedCur.woodworkHitAt && next.motionKind !== 'SHOT_FLIGHT') {
            playWoodworkFx(mutedRef.current);
            triggerHaptic('WOODWORK');
          } else if (next.controversialMoment && (!syncedCur.controversialMoment || next.controversialMoment.id !== syncedCur.controversialMoment.id)) {
            playFoulClashFx(mutedRef.current);
            playWhistleCutFx(mutedRef.current);
            playCrowdBooFx(mutedRef.current);
            triggerHaptic('FOUL');
          } else if (next.lastFoulClash && (!syncedCur.lastFoulClash || next.lastFoulClash.id !== syncedCur.lastFoulClash.id)) {
            playFoulClashFx(mutedRef.current);
            playWhistleCutFx(mutedRef.current);
            triggerHaptic('FOUL');
          } else if (
            (next.home.stats.saves > syncedCur.home.stats.saves ||
              next.away.stats.saves > syncedCur.away.stats.saves) &&
            next.motionKind !== 'SHOT_FLIGHT'
          ) {
            playSaveFx(mutedRef.current);
          } else if (next.reds.length > syncedCur.reds.length) {
            playCardWhistleFx(true, mutedRef.current);
            triggerHaptic('CARD');
          } else if (next.yellows.length > syncedCur.yellows.length) {
            playCardWhistleFx(false, mutedRef.current);
            triggerHaptic('CARD');
          } else if (next.phase === 'OFFSIDE' && syncedCur.phase !== 'OFFSIDE') {
            playOffsideFlagFx(mutedRef.current);
            triggerHaptic('FOUL');
            showOffsideBanner(next.lastActionLabel || 'Bandeira levantada! Impedimento marcado.');
          } else if (
            next.half !== syncedCur.half ||
            (next.phase !== syncedCur.phase &&
              (next.phase === 'HALFTIME' ||
                next.phase === 'PENALTY_KICK' ||
                next.phase === 'TEN_METER_KICK' ||
                next.phase === 'SET_PIECE_FREEKICK' ||
                next.phase === 'FULLTIME' ||
                next.phase === 'PENALTY_SHOOTOUT'))
          ) {
            if (next.phase === 'PENALTY_KICK' || next.phase === 'TEN_METER_KICK') {
              playWhistleCutFx(mutedRef.current);
              triggerHaptic('PENALTY');
            } else {
              playWhistleFx(mutedRef.current);
            }
          } else if (next.motionKind === 'SHOT_FLIGHT') {
            playShotImpactFx(next.lastShotPower ?? 0.72, mutedRef.current);
            triggerHaptic('SHOT');
          } else if (next.motionKind === 'PASS_FLIGHT' || next.motionKind === 'CROSS_FLIGHT') {
            playPassFx(mutedRef.current);
            triggerHaptic('PASS');
          } else if (next.motionKind === 'TACKLE_CLASH') {
            playButtonClickFx(mutedRef.current);
          }

          matchRef.current = next;
          setMatchState(next);
          pushLiveAuthoritySnapshot(next);
        },
        onStepShootout: (cur) => {
          if (!isAuthorityMatch) return;
          const next = resolveNextShootoutKick(cur);
          const lastAttempt =
            next.shootout.turnSide === 'AWAY'
              ? next.shootout.homeAttempts[next.shootout.homeAttempts.length - 1]
              : next.shootout.awayAttempts[next.shootout.awayAttempts.length - 1];
          if (lastAttempt?.scored) {
            playGoalFx(mutedRef.current);
            triggerHaptic('GOAL');
          } else if (lastAttempt?.saved) {
            playSaveFx(mutedRef.current);
          } else {
            playButtonClickFx(mutedRef.current);
          }
          if (next.shootout.finished) {
            playWhistleFx(mutedRef.current);
          }
          matchRef.current = next;
          setMatchState(next);
          pushLiveAuthoritySnapshot(next, Boolean(next.shootout.finished));
        },
        onInspectPlayer: (info) => {
          setInspectedPlayer(info);
        },
        onVisualImpact: (kind, impactState) => {
          if (kind === 'GOAL') {
            playGoalFx(mutedRef.current);
            triggerHaptic('GOAL');
            const scoringClub =
              impactState.lastGoalSide === 'AWAY' ? awayClub : homeClub;
            const lastGoal = impactState.events.find((e) => e.type === 'GOAL');
            if (lastGoal) {
              showGoalBanner(lastGoal.description, scoringClub, 2800);
            }
          } else if (kind === 'WOODWORK') {
            playWoodworkFx(mutedRef.current);
            triggerHaptic('WOODWORK');
          } else if (kind === 'SAVE') {
            playSaveFx(mutedRef.current);
          }
        },
      }
    );

    controller2DRef.current = controller;
    return () => {
      controller.dispose();
      controller2DRef.current = null;
    };
  }, [awayClub, homeClub, userClubId, isAuthorityMatch]);

  const userTeamKey: 'home' | 'away' = userIsAway ? 'away' : 'home';
  const oppTeamKey: 'home' | 'away' = userIsAway ? 'home' : 'away';
  const userTeamState = matchState[userTeamKey];
  const oppTeamState = matchState[oppTeamKey];

  const userHalftimeReady = userIsAway ? awayHalftimeReady : homeHalftimeReady;
  const oppHalftimeReady = userIsAway ? homeHalftimeReady : awayHalftimeReady;

  const setUserHalftimeReady = (ready: boolean) => {
    if (!userPlays) {
      setHomeHalftimeReady(ready);
      setAwayHalftimeReady(ready);
      return;
    }
    if (userIsAway) {
      setAwayHalftimeReady(ready);
      if (isRemoteAwayOnline && onlineRoomId && currentUid) {
        const preview = previewTeamWithHalftimeDraft(
          matchRef.current.away,
          userHalftimeDraft,
          halftimeLabelMin + 1
        );
        const now = Date.now();
        appliedAwayPendingAtRef.current = now;
        void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
          halftimeReadyAway: ready,
          awayPendingTactics: preview.team.tactics,
          awayPendingOnPitchIds: preview.team.onPitchIds.map((id) => id || ''),
          awayPendingSubsUsed: preview.team.subsUsed,
          awayPendingTacticsAt: now,
        }).catch(() => {});
      }
    } else {
      setHomeHalftimeReady(ready);
      if (isOnlineRoom && isAuthorityMatch) {
        homeHalftimeReadyRef.current = ready;
        pushLiveAuthoritySnapshot(matchRef.current, true);
      }
    }
  };

  const setOppHalftimeReady = (ready: boolean) => {
    if (userIsAway) setHomeHalftimeReady(ready);
    else setAwayHalftimeReady(ready);
  };

  const commitHalftimeAndStartSecondHalf = () => {
    if (!isAuthorityMatch) return;
    if (halftimeCommittedRef.current) return;
    halftimeCommittedRef.current = true;
    const cur = matchRef.current;
    if (cur.phase !== 'HALFTIME') return;

    const homeDraft = userPlays
      ? userIsHome
        ? userHalftimeDraft
        : oppHalftimeDraftRef.current
      : buildAiHalftimeDraft(cur.home, cur.homeGoals, cur.awayGoals, cur.isFutsal);

    const awayDraft = userPlays
      ? userIsAway
        ? userHalftimeDraft
        : oppHalftimeDraftRef.current
      : buildAiHalftimeDraft(cur.away, cur.awayGoals, cur.homeGoals, cur.isFutsal);

    const next = applyHalftimeCommitAndStartSecondHalf(cur, homeDraft, awayDraft);
    playWhistleFx(mutedRef.current);
    matchRef.current = next;
    controller2DRef.current?.snapToState(next);
    setMatchState(next);
    setUserHalftimeDraft({});
    oppHalftimeDraftRef.current = {};
    setHalftimeSubOutIdx(null);
    setHomeHalftimeReady(false);
    setAwayHalftimeReady(false);
    homeHalftimeReadyRef.current = false;
    awayHalftimeReadyRef.current = false;
    halftimeStartedRef.current = false;
    pushLiveAuthoritySnapshot(next, true);
  };

  // Initialize Halftime Overlay state when phase enters HALFTIME
  useEffect(() => {
    if (matchState.phase !== 'HALFTIME') {
      halftimeStartedRef.current = false;
      halftimeCommittedRef.current = false;
      return;
    }

    if (!halftimeStartedRef.current) {
      halftimeStartedRef.current = true;
      halftimeCommittedRef.current = false;
      setHalftimeSecondsLeft(HALFTIME_COUNTDOWN_SEC);
      setHalftimeTab('FORMATION');
      setHalftimeSubOutIdx(null);
      setUserHalftimeDraft({});
      setHomeHalftimeReady(false);
      setAwayHalftimeReady(false);

      const cur = matchRef.current;
      const oppState = cur[oppTeamKey];
      const oppGoals = oppTeamKey === 'home' ? cur.homeGoals : cur.awayGoals;
      const ownGoals = oppTeamKey === 'home' ? cur.awayGoals : cur.homeGoals;
      oppHalftimeDraftRef.current =
        oppState.club.isUser || bothHumanOnline
          ? {}
          : buildAiHalftimeDraft(oppState, oppGoals, ownGoals, cur.isFutsal);
    }

    const countdownInterval = setInterval(() => {
      setHalftimeSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);

    let aiReadyTimer: ReturnType<typeof setTimeout> | undefined;
    if ((!userPlays && !isOnlineRoom) || oppIsBot) {
      const delayMs = !userPlays ? 1800 : 2800;
      aiReadyTimer = setTimeout(() => {
        if (!userPlays) {
          setHomeHalftimeReady(true);
          setAwayHalftimeReady(true);
        } else {
          setOppHalftimeReady(true);
        }
      }, delayMs);
    }

    return () => {
      clearInterval(countdownInterval);
      if (aiReadyTimer) clearTimeout(aiReadyTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchState.phase]);

  // Auto-close overlay & start 2nd half when timer ends OR both managers confirm
  useEffect(() => {
    if (matchState.phase !== 'HALFTIME') return;
    if (!isAuthorityMatch) return;
    if (halftimeSecondsLeft <= 0 || (homeHalftimeReady && awayHalftimeReady)) {
      commitHalftimeAndStartSecondHalf();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [matchState.phase, halftimeSecondsLeft, homeHalftimeReady, awayHalftimeReady, isAuthorityMatch]);

  const updateUserTactics = (patch: Partial<TeamTactics>) => {
    if (!userPlays) return;
    setMatchState((prev) => {
      const currentTeam = prev[userTeamKey];
      const nextTactics = { ...currentTeam.tactics, ...patch };
      const nextEvents = [...prev.events];
      const min = Math.max(1, Math.floor(prev.minuteFloat));
      const sigla = currentTeam.club.identity.sigla;

      const ts: 5 | 11 = prev.isFutsal ? 5 : 11;
      const stylesList = getPlayStylesForTeamSize(ts);
      const changes: string[] = [];
      if (patch.formation && patch.formation !== currentTeam.tactics.formation) {
        changes.push(`formação ${patch.formation}`);
      }
      if (patch.playStyle && patch.playStyle !== currentTeam.tactics.playStyle) {
        const stName = stylesList.find((s) => s.id === patch.playStyle)?.name || patch.playStyle;
        changes.push(`estratégia ${stName}`);
      }
      if (patch.mentality && patch.mentality !== currentTeam.tactics.mentality) {
        changes.push(`mentalidade ${patch.mentality}`);
      }
      if (patch.pressure && patch.pressure !== currentTeam.tactics.pressure) {
        changes.push(`pressão ${patch.pressure}`);
      }
      if (patch.defensiveLine && patch.defensiveLine !== currentTeam.tactics.defensiveLine) {
        changes.push(`linha ${patch.defensiveLine}`);
      }
      if (patch.passingStyle && patch.passingStyle !== currentTeam.tactics.passingStyle) {
        changes.push(`passe ${patch.passingStyle}`);
      }
      if (patch.attackFocus && patch.attackFocus !== currentTeam.tactics.attackFocus) {
        const focusLabel = describeTeamTactics(nextTactics, ts).focusLabel;
        changes.push(`foco ${focusLabel}`);
      }
      if (
        patch.flyingGoalkeeper !== undefined &&
        patch.flyingGoalkeeper !== currentTeam.tactics.flyingGoalkeeper
      ) {
        changes.push(
          patch.flyingGoalkeeper ? 'Goleiro-Linha ativado (5x4)' : 'Goleiro fixo no gol'
        );
      }

      if (changes.length > 0) {
        nextEvents.unshift({
          minute: min,
          type: 'SUBSTITUTION',
          teamId: currentTeam.club.id,
          description: `Comando tático (${sigla}): ${changes.join(' · ')}.`,
        });
      }

      const nextState: TacticalMatchState = {
        ...prev,
        events: nextEvents,
        [userTeamKey]: {
          ...currentTeam,
          tactics: nextTactics,
        },
      };
      matchRef.current = nextState;
      if (isRemoteAwayOnline && onlineRoomId && currentUid) {
        const now = Date.now();
        appliedAwayPendingAtRef.current = now;
        void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
          awayPendingTactics: nextTactics,
          awayPendingTacticsAt: now,
        }).catch(() => {});
      } else if (isAuthorityMatch) {
        pushLiveAuthoritySnapshot(nextState, true);
      }
      return nextState;
    });
  };

  const handleUserSub = (benchPlayerId: string, overrideOutIdx?: number) => {
    const outIdx = overrideOutIdx ?? selectedSubOutIdx;
    if (outIdx === null || !userPlays) return;
    const min = Math.max(1, Math.floor(matchState.minuteFloat));
    setMatchState((prev) => {
      const curTeam = prev[userTeamKey];
      const res = performTacticalSubstitution(curTeam, outIdx, benchPlayerId, min);
      if (!res.event) return prev;
      const nextState = {
        ...prev,
        events: [res.event, ...prev.events],
        [userTeamKey]: res.team,
      };
      matchRef.current = nextState;
      if (isRemoteAwayOnline && onlineRoomId && currentUid) {
        const now = Date.now();
        appliedAwayPendingAtRef.current = now;
        void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
          awayPendingOnPitchIds: res.team.onPitchIds.map((id) => id || ''),
          awayPendingSubsUsed: res.team.subsUsed,
          awayPendingTactics: res.team.tactics,
          awayPendingTacticsAt: now,
        }).catch(() => {});
      } else if (isAuthorityMatch) {
        pushLiveAuthoritySnapshot(nextState, true);
      }
      return nextState;
    });
    setSelectedSubOutIdx(null);
  };

  const handleCompleteAndSave = () => {
    const st = matchRef.current;
    const achievedMission = liveMission?.completed ? liveMission : null;
    const totalBonus = Number(
      ((achievedMission ? achievedMission.bonusM : 0) + playBonusM).toFixed(2)
    );
    const labelParts: string[] = [];
    if (achievedMission) labelParts.push(achievedMission.title);
    if (playBonusM > 0) labelParts.push(`Jogadas ao Vivo (+${formatMoneyM(playBonusM)})`);
    onFinishMatch({
      fixtureId: fixture.id,
      homeGoals: st.homeGoals,
      awayGoals: st.awayGoals,
      penaltyHomeGoals: st.shootout.active ? st.shootout.homeScore : null,
      penaltyAwayGoals: st.shootout.active ? st.shootout.awayScore : null,
      events: st.events,
      scorers: st.scorers,
      yellows: st.yellows,
      reds: st.reds,
      injuries: st.injuries,
      missionBonusM: totalBonus,
      missionLabel: labelParts.length > 0 ? labelParts.join(' · ') : undefined,
    });
  };

  const handleSimulateToEndNow = () => {
    let working = matchRef.current;
    if (working.phase === 'HALFTIME') {
      const homeDraft = userPlays
        ? userIsHome
          ? userHalftimeDraft
          : oppHalftimeDraftRef.current
        : buildAiHalftimeDraft(working.home, working.homeGoals, working.awayGoals, working.isFutsal);
      const awayDraft = userPlays
        ? userIsAway
          ? userHalftimeDraft
          : oppHalftimeDraftRef.current
        : buildAiHalftimeDraft(working.away, working.awayGoals, working.homeGoals, working.isFutsal);
      working = applyHalftimeCommitAndStartSecondHalf(working, homeDraft, awayDraft);
    }

    let guard = 0;
    while (working.phase !== 'FULLTIME' && working.phase !== 'PENALTY_SHOOTOUT' && guard < 180) {
      working = stepTacticalMatchTick(working, 1, true, true);
      guard++;
    }
    while (working.phase === 'PENALTY_SHOOTOUT' && !working.shootout.finished && guard < 220) {
      working = resolveNextShootoutKick(working);
      guard++;
    }
    playWhistleFx(muted);
    matchRef.current = working;
    controller2DRef.current?.snapToState(working);
    setMatchState(working);
  };

  const minuteDisplay = Math.floor(matchState.minuteFloat);
  const isFinished =
    matchState.phase === 'FULLTIME' ||
    (matchState.phase === 'PENALTY_SHOOTOUT' && matchState.shootout.finished);
  const isHalftime = matchState.phase === 'HALFTIME';

  const totalPoss = Math.max(
    1,
    matchState.home.stats.possessionTicks + matchState.away.stats.possessionTicks
  );
  const homePossPct = Math.round(
    (matchState.home.stats.possessionTicks / totalPoss) * 100
  );
  const awayPossPct = 100 - homePossPct;

  const isFutsalMatch = Boolean(matchState.isFutsal || userTeamState.onPitchIds.length === 5);
  const teamSizeForMatch: 5 | 11 = isFutsalMatch ? 5 : 11;
  const playStylesList = getPlayStylesForTeamSize(teamSizeForMatch);
  const formationsList = getFormationsForTeamSize(teamSizeForMatch);
  const uiLabels = getTacticalUiLabels(teamSizeForMatch);
  const halftimeLabelMin = isFutsalMatch ? 20 : 45;

  const phaseLabels: Record<string, string> = {
    KICKOFF: 'Saída de Bola',
    BUILD_UP: isFutsalMatch ? 'Rodízio em Quadra' : 'Construção',
    TRANSITION: 'Transição',
    ATTACK_BOX: isFutsalMatch ? 'Pressão nos 6m' : 'Ataque Perigoso',
    CROSS_IN_BOX: isFutsalMatch ? 'Passe na 2ª Trave!' : 'Cruzamento na Área!',
    SET_PIECE_FREEKICK: isFutsalMatch ? 'Falta em Quadra' : 'Falta em Campo',
    SET_PIECE_CORNER: 'Escanteio',
    SET_PIECE_THROWIN: isFutsalMatch ? 'Tiro Lateral (Pés)' : 'Cobrança de Lateral',
    OFFSIDE: 'Impedimento!',
    GOAL_SCORED: 'GOOOOL!',
    PENALTY_KICK: isFutsalMatch ? 'Pênalti (6m)!' : 'Pênalti!',
    TEN_METER_KICK: 'Tiro Livre 10m (Sem Barreira)!',
    HALFTIME: `Intervalo (${halftimeLabelMin}')`,
    FULLTIME: 'Encerrado',
    PENALTY_SHOOTOUT: 'Disputa de Pênaltis',
  };

  const homeOvr = calcClubOvr(homeClub);
  const awayOvr = calcClubOvr(awayClub);

  const matchAttendance = useMemo(() => {
    let h = 0;
    for (let i = 0; i < fixture.id.length; i++) {
      h = (h * 31 + fixture.id.charCodeAt(i)) % 10000;
    }
    const base = isFutsalMatch ? 6400 + (h % 5200) : 24500 + (h % 31500);
    return (knockoutActive ? Math.round(base * 1.18) : base).toLocaleString('pt-BR');
  }, [fixture.id, isFutsalMatch, knockoutActive]);

  const liveMatchup = userPlays
    ? evaluateTacticalMatchup(
        userTeamState.tactics,
        oppTeamState.tactics,
        teamSizeForMatch,
        userTeamState.club,
        oppTeamState.club
      )
    : null;

  const homeMomentumRaw =
    50 +
    (homePossPct - 50) * 0.45 +
    (matchState.home.stats.shotsOnTarget - matchState.away.stats.shotsOnTarget) * 4 +
    (matchState.possessionSide === 'HOME' ? 6 : -6);
  const homeMomentumPct = Math.max(18, Math.min(82, Math.round(homeMomentumRaw)));
  const awayMomentumPct = 100 - homeMomentumPct;

  // Quick 1-tap fatigue suggestion
  const quickSubSuggestion = useMemo(() => {
    if (!userPlays || isFinished) return null;
    if (!isFutsalMatch && userTeamState.subsUsed >= 5) return null;
    let worstIdx = -1;
    let lowestEn = 70;
    userTeamState.onPitchIds.forEach((pid, idx) => {
      if (!pid || idx === 0) return;
      const en = userTeamState.liveEnergy[pid] ?? 85;
      const penalty = (userTeamState.yellowCards[pid] ?? 0) > 0 ? 12 : 0;
      if (en - penalty < lowestEn) {
        lowestEn = en - penalty;
        worstIdx = idx;
      }
    });
    if (worstIdx === -1) return null;
    const normForm = normalizeFormationForTeamSize(
      userTeamState.tactics.formation,
      teamSizeForMatch
    );
    const slot = FORMATIONS[normForm]?.[worstIdx];
    const outId = userTeamState.onPitchIds[worstIdx];
    const outPlayer = outId
      ? userTeamState.club.players.find((p) => p.id === outId)
      : undefined;
    if (!outPlayer) return null;
    const bestSub = userTeamState.benchIds
      .map((bid) => userTeamState.club.players.find((p) => p.id === bid))
      .filter((bp): bp is Player => Boolean(bp))
      .filter((bp) =>
        slot ? canPlayerPlaySlot(bp, slot, worstIdx) : bp.position !== 'GOL'
      )
      .sort(
        (a, b) =>
          (userTeamState.liveEnergy[b.id] ?? 95) + b.ovr -
          ((userTeamState.liveEnergy[a.id] ?? 95) + a.ovr)
      )[0];
    if (!bestSub) return null;
    return {
      outIndex: worstIdx,
      outPlayer,
      outEnergy: Math.round(userTeamState.liveEnergy[outPlayer.id] ?? 60),
      inPlayer: bestSub,
    };
  }, [isFinished, isFutsalMatch, teamSizeForMatch, userPlays, userTeamState]);

  const tiredStarterIdx = userPlays
    ? userTeamState.onPitchIds.findIndex((pid, idx) => {
        if (!pid || idx === 0) return false;
        const en = userTeamState.liveEnergy[pid] ?? 90;
        return en < 56;
      })
    : -1;

  const assistantHint: {
    title: string;
    detail: string;
    actionLabel: string;
    onApply: () => void;
  } | null = !isFinished && userPlays
    ? liveMatchup && liveMatchup.netAdvantagePct <= -3
      ? {
          title: `Alerta Tático (${liveMatchup.netAdvantagePct}%)`,
          detail: liveMatchup.recommendedCounter.reason,
          actionLabel: `Aplicar ${liveMatchup.recommendedCounter.playStyleName}`,
          onApply: () =>
            updateUserTactics({
              playStyle: liveMatchup.recommendedCounter.playStyle,
              mentality: liveMatchup.recommendedCounter.mentality,
              defensiveLine: liveMatchup.recommendedCounter.defensiveLine,
              passingStyle: liveMatchup.recommendedCounter.passingStyle,
              attackFocus: liveMatchup.recommendedCounter.attackFocus,
            }),
        }
      : tiredStarterIdx !== -1 &&
        (isFutsalMatch || userTeamState.subsUsed < 5) &&
        userTeamState.benchIds.length > 0
      ? {
          title: 'Jogador Cansado em Campo',
          detail: 'Um titular caiu abaixo de 56% de energia — toque para renovar o fôlego.',
          actionLabel: 'Abrir Trocas',
          onApply: () => {
            setPanelTab('SUBS');
            setSelectedSubOutIdx(tiredStarterIdx);
          },
        }
      : null
    : null;

  // Preview of the user's OWN staged halftime team (kept private until 2nd half starts)
  const stagedPreview = useMemo(() => {
    return previewTeamWithHalftimeDraft(
      userTeamState,
      userHalftimeDraft,
      halftimeLabelMin + 1
    );
  }, [userTeamState, userHalftimeDraft, halftimeLabelMin]);

  const updateHalftimeDraftTactics = (patch: Partial<TeamTactics>) => {
    setUserHalftimeDraft((prev) => ({
      ...prev,
      tacticsPatch: {
        ...(prev.tacticsPatch || {}),
        ...patch,
      },
    }));
  };

  const queueHalftimeSub = (benchPlayerId: string) => {
    if (halftimeSubOutIdx === null) return;
    setUserHalftimeDraft((prev) => ({
      ...prev,
      substitutions: [
        ...(prev.substitutions || []),
        { outIndex: halftimeSubOutIdx, inPlayerId: benchPlayerId },
      ],
    }));
    setHalftimeSubOutIdx(null);
  };

  const fulltimeSummary = isFinished
    ? (() => {
        const playerImpact = new Map<
          string,
          { player: Player; clubShort: string; score: number; notes: string[] }
        >();
        const allStarters = [
          ...matchState.home.onPitchIds.map((id) => ({
            id,
            club: matchState.home.club,
            stats: matchState.home.stats,
          })),
          ...matchState.away.onPitchIds.map((id) => ({
            id,
            club: matchState.away.club,
            stats: matchState.away.stats,
          })),
        ];

        allStarters.forEach(({ id, club, stats }) => {
          if (!id) return;
          const p = club.players.find((pl) => pl.id === id);
          if (!p) return;
          const g = matchState.scorers.filter((s) => s.playerId === id).length;
          const a = matchState.scorers.filter((s) => s.assistId === id).length;
          const gkSaves = p.position === 'GOL' ? stats.saves : 0;
          const score = g * 35 + a * 18 + gkSaves * 8 + p.ovr * 0.4;
          const notes: string[] = [];
          if (g > 0) notes.push(`${g} gol(s)`);
          if (a > 0) notes.push(`${a} assistência(s)`);
          if (gkSaves >= 3) notes.push(`${gkSaves} defesas`);
          playerImpact.set(id, {
            player: p,
            clubShort: club.identity.shortName,
            score,
            notes,
          });
        });

        const mvp = [...playerImpact.values()].sort((a, b) => b.score - a.score)[0];
        const userGf = userIsHome ? matchState.homeGoals : matchState.awayGoals;
        const userGa = userIsHome ? matchState.awayGoals : matchState.homeGoals;
        const userWon =
          userPlays &&
          (userGf > userGa ||
            (userGf === userGa &&
              matchState.shootout.active &&
              matchState.shootout.winnerSide === (userIsHome ? 'HOME' : 'AWAY')));
        const userDraw = userPlays && !userWon && userGf === userGa;
        const userClubRef = userIsHome ? homeClub : awayClub;
        const payout = userPlays
          ? calculateMatchPayout({
              goalsFor: userGf,
              goalsAgainst: userGa,
              won: userWon,
              draw: userDraw,
              prevWinStreak: userClubRef.winStreak ?? 0,
            })
          : null;

        return { mvp, payout, userWon, userDraw };
      })()
    : null;

  const stagedTactics = stagedPreview.team.tactics;
  const stagedSubsCount = userHalftimeDraft.substitutions?.length ?? 0;

  // Missão da Partida (determinística por partida para dar objetivo extra em tempo real)
  const liveMission = useMemo(() => {
    if (!userPlays) return null;
    let h = 0;
    for (let i = 0; i < fixture.id.length; i++) {
      h = (h * 33 + fixture.id.charCodeAt(i)) % 997;
    }
    const userGf = userIsHome ? matchState.homeGoals : matchState.awayGoals;
    const userGa = userIsHome ? matchState.awayGoals : matchState.homeGoals;
    const userPoss = userIsHome ? homePossPct : awayPossPct;
    const userWonNow =
      userGf > userGa ||
      (userGf === userGa &&
        matchState.shootout.active &&
        matchState.shootout.winnerSide === userSide);

    const kind = h % 4;
    if (kind === 0) {
      return {
        title: 'Marcar 2+ gols no jogo',
        progressText: `${Math.min(2, userGf)}/2 gols`,
        bonusM: 1.8,
        completed: userGf >= 2,
      };
    }
    if (kind === 1) {
      return {
        title: 'Manter 55%+ de posse',
        progressText: `${userPoss}% posse`,
        bonusM: 1.5,
        completed: userPoss >= 55 && (isFinished || matchState.minuteFloat >= (isFutsalMatch ? 12 : 25)),
      };
    }
    if (kind === 2) {
      return {
        title: 'Vencer sem sofrer gols',
        progressText: userGa === 0 && userGf > 0 ? 'No caminho!' : `${userGf}x${userGa}`,
        bonusM: 2.4,
        completed: userWonNow && userGa === 0,
      };
    }
    return {
      title: 'Sair com a vitória',
      progressText: userWonNow ? 'Vencendo!' : `${userGf}x${userGa}`,
      bonusM: 1.4,
      completed: userWonNow,
    };
  }, [
    awayPossPct,
    fixture.id,
    homePossPct,
    isFinished,
    isFutsalMatch,
    matchState.awayGoals,
    matchState.homeGoals,
    matchState.minuteFloat,
    matchState.shootout.active,
    matchState.shootout.winnerSide,
    userIsHome,
    userPlays,
    userSide,
  ]);

  const activeShout =
    matchState.shoutBoost && matchState.minuteFloat < matchState.shoutBoost.expiresAtMinute
      ? matchState.shoutBoost
      : null;

  const shoutRemainingSec = activeShout
    ? Math.max(1, Math.ceil((activeShout.expiresAtMinute - matchState.minuteFloat) * 1.5))
    : 0;

  const shoutCooldownLeftMin = Math.max(
    0,
    Math.ceil(shoutCooldownUntilMin - matchState.minuteFloat)
  );

  const triggerSidelineShout = (kind: SidelineShoutKind) => {
    if (!userPlays || isFinished || isHalftime) return;
    const cur = matchRef.current;
    if (cur.minuteFloat < shoutCooldownUntilMin) return;
    unlockAudioContext();

    const labels: Record<SidelineShoutKind, { title: string; log: string }> = {
      PRESSURE: {
        title: 'Pressionar!',
        log: 'Grito da lateral: "Sobe a marcação e abafa a saída!"',
      },
      CALM: {
        title: 'Calma & Posse',
        log: 'Grito da lateral: "Esfria o jogo, valoriza a posse!"',
      },
      COUNTER: {
        title: 'Contra-Ataque!',
        log: 'Grito da lateral: "Acelera nas costas da zaga agora!"',
      },
      ROAR: {
        title: 'Incendiar Torcida!',
        log: 'Técnico chama a arquibancada e o estádio explode junto!',
      },
      SHOOT_ON_SIGHT: {
        title: 'Chutar de Longe!',
        log: 'Grito da lateral: "Arrisca de fora da área sempre que abrir espaço!"',
      },
      LOCK_BOX: {
        title: 'Fechar Área!',
        log: 'Grito da lateral: "Tranca a entrada da área e protege o gol!"',
      },
    };

    const expiresAtMinute = cur.minuteFloat + 6;
    const sigla = cur[userTeamKey].club.identity.sigla;
    const nextMin = Math.max(1, Math.floor(cur.minuteFloat));

    const updatedTeam = {
      ...cur[userTeamKey],
      liveConfidence: Object.fromEntries(
        Object.entries(cur[userTeamKey].liveConfidence).map(([pid, c]) => [
          pid,
          Math.min(99, c + (kind === 'ROAR' ? 6 : 3)),
        ])
      ),
    };

    const nextState: TacticalMatchState = {
      ...cur,
      crowdMood: kind === 'ROAR' ? 'ELECTRIC' : cur.crowdMood,
      lastActionLabel: `${sigla}: ${labels[kind].title}`,
      shoutBoost: {
        side: userSide,
        kind,
        expiresAtMinute,
      },
      [userTeamKey]: updatedTeam,
      events: [
        {
          minute: nextMin,
          type: 'SUBSTITUTION',
          teamId: cur[userTeamKey].club.id,
          description: `${labels[kind].log} (${sigla})`,
        },
        ...cur.events,
      ],
    };

    setShoutCooldownUntilMin(cur.minuteFloat + 4);
    if (kind === 'ROAR') {
      controller2DRef.current?.triggerCrowdWave(6.5);
    }
    playShoutWhistleFx(mutedRef.current);
    triggerHaptic('SHOT');
    matchRef.current = nextState;
    setMatchState(nextState);
  };

  const showPlayFeedback = (text: string, ok: boolean) => {
    if (playFeedbackTimerRef.current !== null) {
      window.clearTimeout(playFeedbackTimerRef.current);
    }
    setPlayFeedback({ text, ok });
    playFeedbackTimerRef.current = window.setTimeout(() => {
      playFeedbackTimerRef.current = null;
      if (!unmountedRef.current) setPlayFeedback(null);
    }, 2200);
  };

  const triggerCrowdWaveAction = () => {
    if (!userPlays || isFinished || isHalftime || waveCooldownLeftSec > 0) return;
    unlockAudioContext();
    controller2DRef.current?.triggerCrowdWave(6.5);
    playShoutWhistleFx(mutedRef.current);
    triggerHaptic('GOAL');
    setWaveCooldownLeftSec(14);
    setMatchState((prev) => {
      const team = prev[userTeamKey];
      const boostedConfidence = Object.fromEntries(
        Object.entries(team.liveConfidence).map(([pid, c]) => [pid, Math.min(99, c + 2)])
      );
      const next: TacticalMatchState = {
        ...prev,
        crowdMood: 'ELECTRIC',
        lastActionLabel: `OLA GIGANTE! Torcida de ${team.club.identity.sigla} levanta o estádio!`,
        [userTeamKey]: { ...team, liveConfidence: boostedConfidence },
      };
      matchRef.current = next;
      return next;
    });
    showPlayFeedback('Ola na arquibancada! +Confiança', true);
  };

  const activeBenchOrder =
    matchState.activeBenchOrder &&
    matchState.activeBenchOrder.side === userSide &&
    matchState.minuteFloat < matchState.activeBenchOrder.expiresAtMinute
      ? matchState.activeBenchOrder
      : null;

  const handleBenchOrderChoice = (kind: BenchOrderKind) => {
    if (!userPlays) return;
    unlockAudioContext();
    const cur = matchRef.current;
    const res = applyBenchOrderCall(cur, userSide, kind);
    setBenchOrderPrompt(null);
    nextPromptAllowedAtRef.current = Date.now() + 18500;

    if (!res.applied) {
      showPlayFeedback(res.feedback, false);
      return;
    }

    matchRef.current = res.state;
    setMatchState(res.state);

    const nextCombo = playCombo + 1;
    const bonus = nextCombo >= 3 ? 0.3 : 0.2;
    setPlayCombo(nextCombo);
    setPlayBonusM((b) => Number(Math.min(2.5, b + bonus).toFixed(2)));
    playShoutWhistleFx(mutedRef.current);
    triggerHaptic('PASS');
    showPlayFeedback(`${res.feedback} (+${formatMoneyM(bonus)})`, true);

    const comm = pickBroadcastCommentary(cur, res.state, userClubId);
    if (comm) setBroadcastLine(comm);
  };

  // Loop de cooldown da Ola + spawn tranquilo de Ordens Estratégicas do Banco (14s na tela, 8 min de efeito)
  useEffect(() => {
    if (!userPlays || isFinished) return;
    const timer = window.setInterval(() => {
      setWaveCooldownLeftSec((prev) => (prev > 0 ? prev - 1 : 0));

      const now = Date.now();
      const st = matchRef.current;
      const canPrompt =
        !pausedRef.current &&
        st.phase !== 'HALFTIME' &&
        st.phase !== 'FULLTIME' &&
        st.phase !== 'PENALTY_KICK' &&
        st.phase !== 'TEN_METER_KICK' &&
        st.phase !== 'PENALTY_SHOOTOUT' &&
        !replayActiveRef.current;

      setBenchOrderPrompt((current) => {
        if (current) {
          if (!canPrompt || now >= current.expiresAtMs) {
            nextPromptAllowedAtRef.current = Math.max(
              nextPromptAllowedAtRef.current,
              now + 13500
            );
            return null;
          }
          const pct = Math.max(
            0,
            Math.min(100, ((current.expiresAtMs - now) / current.durationMs) * 100)
          );
          setPromptProgressPct(pct);
          return current;
        }

        const hasActiveOrder =
          st.activeBenchOrder &&
          st.activeBenchOrder.side === userSide &&
          st.minuteFloat < st.activeBenchOrder.expiresAtMinute;

        if (!canPrompt || hasActiveOrder || now < nextPromptAllowedAtRef.current || st.minuteFloat < 3.0) {
          return null;
        }

        const userGf = userIsHome ? st.homeGoals : st.awayGoals;
        const userGa = userIsHome ? st.awayGoals : st.homeGoals;
        const diff = userGf - userGa;
        const possUser =
          (userIsHome ? st.home.stats.possessionTicks : st.away.stats.possessionTicks) /
          Math.max(1, st.home.stats.possessionTicks + st.away.stats.possessionTicks);

        let headline = 'Ajuste Estratégico do Banco (8 min)';
        let options: BenchOrderKind[] = ['BOX_CROSSES', 'BLITZ_PRESS', 'LONG_SHOTS_NOW'];

        if (diff < 0) {
          headline = 'Atrás no Placar · Ajuste a Estratégia!';
          options = ['BLITZ_PRESS', 'BOX_CROSSES', 'LONG_SHOTS_NOW'];
        } else if (diff > 0) {
          headline = 'Na Frente · Como Gerir o Jogo?';
          options = ['LOCK_DEFENSE', 'COUNTER_TRAP', 'POSSESSION_CALM'];
        } else if (possUser < 0.45) {
          headline = 'Rival Dominando · Dê uma Ordem!';
          options = ['COUNTER_TRAP', 'POSSESSION_CALM', 'BLITZ_PRESS'];
        } else {
          headline = 'Jogo Pare lho · Escolha a Postura!';
          options = ['BOX_CROSSES', 'COUNTER_TRAP', 'LONG_SHOTS_NOW'];
        }

        const dur = 14000;
        promptIdRef.current += 1;
        setPromptProgressPct(100);
        return {
          id: promptIdRef.current,
          startedAtMs: now,
          expiresAtMs: now + dur,
          durationMs: dur,
          headline: headline.replace('Pare lho', 'Parelho'),
          options,
        };
      });
    }, 200);

    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFinished, replayStatus.active, userIsHome, userPlays, userSide]);

  const toggleArenaMode = () => {
    const next = !arenaMode;
    setArenaMode(next);
    if (next) {
      try {
        document.documentElement.requestFullscreen?.().catch(() => {});
        const ori = (screen as unknown as { orientation?: { lock?: (m: string) => Promise<void> } }).orientation;
        ori?.lock?.('landscape').catch(() => {});
      } catch {
        // Ignora caso navegador/iframe bloqueie fullscreen ou orientation lock
      }
    } else {
      try {
        if (document.fullscreenElement) {
          document.exitFullscreen?.().catch(() => {});
        }
      } catch {
        // ignore
      }
    }
  };

  const executeInteractivePenaltyAction = (gkChoice?: 'LEFT' | 'CENTER' | 'RIGHT') => {
    if (!penaltyContext || penaltyAnimResult) return;
    unlockAudioContext();
    const prev = matchRef.current;
    // Precisão baseada em quão próxima a mira está do centro do alvo escolhido
    const biasTargetX =
      penaltyCornerBias === 'LEFT' ? -0.66 : penaltyCornerBias === 'RIGHT' ? 0.66 : 0;
    const aimOffset = Math.hypot(penaltyAim.x - biasTargetX, penaltyAim.y);
    const precision01 = Math.max(0.24, Math.min(0.97, 1 - aimOffset * 0.68));
    const power01 = Math.max(0.55, Math.min(0.95, 0.72 + (1 - Math.abs(penaltyAim.y)) * 0.2));

    const res =
      prev.phase === 'PENALTY_SHOOTOUT'
        ? resolveInteractiveShootoutKick(prev, {
            corner: penaltyCornerBias,
            precision01,
            power01,
            height: penaltyShotHeight,
            gkDiveChoice: gkChoice,
            gkBluff: penaltyGkBluff,
            userSide,
          })
        : resolveInteractivePenaltyKick(prev, {
            corner: penaltyCornerBias,
            precision01,
            power01,
            height: penaltyShotHeight,
            gkDiveChoice: gkChoice,
            gkBluff: penaltyGkBluff,
            userSide,
          });

    playShotImpactFx(power01, mutedRef.current);
    triggerHaptic('SHOT');

    const chosenHeight = penaltyShotHeight;
    const startTs = performance.now();
    const animDur = 820;
    const runResultAnim = (now: number) => {
      if (unmountedRef.current) return;
      const progress = Math.min(1, (now - startTs) / animDur);
      setPenaltyAnimResult({
        outcome: res.outcome,
        kickerCorner: res.kickerCorner,
        gkDive: res.gkDive,
        height: chosenHeight,
        progress,
        nextState: res.state,
      });
      if (progress < 1) {
        penaltyAnimRafRef.current = requestAnimationFrame(runResultAnim);
      } else {
        penaltyAnimRafRef.current = null;
        if (res.outcome === 'GOAL') {
          playGoalFx(mutedRef.current);
          triggerHaptic('GOAL');
          if (res.state.phase === 'GOAL_SCORED') {
            const scClub = res.state.homeGoals > prev.homeGoals ? homeClub : awayClub;
            showGoalBanner(res.state.lastActionLabel, scClub, 2600);
          }
        } else if (res.outcome === 'SAVED') {
          playSaveFx(mutedRef.current);
          triggerHaptic('PENALTY');
        } else {
          playCrowdBooFx(mutedRef.current);
          triggerHaptic('FOUL');
        }
        const comm = pickBroadcastCommentary(prev, res.state, userClubId);
        if (comm) setBroadcastLine(comm);
        matchRef.current = res.state;
        setMatchState(res.state);
        setPenaltyGkBluff(false);
        controller2DRef.current?.setPenaltyViewState(null);
        setPenaltyAnimResult(null);
      }
    };
    penaltyAnimRafRef.current = requestAnimationFrame(runResultAnim);
  };

  return (
    <div className="space-y-4 pb-10">
      {/* Clean Top Controls Bar */}
      <div className="bg-white rounded-2xl border border-slate-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitWithoutSave}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>

          <button
            type="button"
            onClick={() => setMuted(!muted)}
            aria-label={muted ? 'Ativar som' : 'Silenciar'}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSpectatorOnline && (
            <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-extrabold text-emerald-800">
              Assistindo ao Vivo
            </span>
          )}
          {!remoteConnected && isRemoteMirror && (
            <span className="px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-200 text-xs font-bold text-amber-800">
              Aguardando mandante conectar...
            </span>
          )}

          {!isFinished && (
            <>
              {!isOnlineRoom && (
                <button
                  type="button"
                  onClick={() => setPaused(!paused)}
                  className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-800 hover:bg-slate-50 whitespace-nowrap"
                >
                  {paused ? <Play className="w-3.5 h-3.5 text-emerald-700" /> : <Pause className="w-3.5 h-3.5" />}
                  {paused ? 'Retomar' : 'Pausar'}
                </button>
              )}

              {/* Clean 1x / 2x Speed Control */}
              {!isSpectatorOnline && (
                <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      if (userPlays) {
                        if (userIsAway) {
                          setAwayAgreed2x(false);
                          awayAgreed2xRef.current = false;
                          if (isRemoteAwayOnline && onlineRoomId && currentUid) {
                            void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
                              agreed2xAway: false,
                            }).catch(() => {});
                          }
                        } else {
                          setHomeAgreed2x(false);
                          homeAgreed2xRef.current = false;
                          if (isOnlineRoom && isAuthorityMatch) {
                            pushLiveAuthoritySnapshot(matchRef.current, true);
                          }
                        }
                      } else {
                        setHomeAgreed2x(false);
                        setAwayAgreed2x(false);
                      }
                      setSpeedNotice('Ritmo definido em 1x para ambos.');
                    }}
                    className={`min-h-[32px] px-2.5 rounded-lg text-xs font-mono font-bold transition-colors ${
                      effectiveSpeed === 1 ? 'bg-emerald-600 text-white' : 'text-slate-600'
                    }`}
                  >
                    1x
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      if (!userPlays) {
                        const bothOn = homeAgreed2x && awayAgreed2x;
                        setHomeAgreed2x(!bothOn);
                        setAwayAgreed2x(!bothOn);
                        setSpeedNotice(!bothOn ? '2x ativo para ambos.' : 'Ritmo voltou para 1x.');
                        return;
                      }
                      const nextUserVal = !userAgreed2x;
                      if (userIsAway) {
                        setAwayAgreed2x(nextUserVal);
                        awayAgreed2xRef.current = nextUserVal;
                        if (isRemoteAwayOnline && onlineRoomId && currentUid) {
                          void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
                            agreed2xAway: nextUserVal,
                          }).catch(() => {});
                        }
                      } else {
                        setHomeAgreed2x(nextUserVal);
                        homeAgreed2xRef.current = nextUserVal;
                        if (isOnlineRoom && isAuthorityMatch) {
                          pushLiveAuthoritySnapshot(matchRef.current, true);
                        }
                      }

                      if (!nextUserVal) {
                        setSpeedNotice('Você voltou o ritmo para 1x.');
                      } else if (!oppAgreed2x) {
                        setSpeedNotice(`Pedido de 2x enviado para ${oppClub.identity.shortName}.`);
                      } else {
                        setSpeedNotice('Acordo confirmado! Partida em 2x.');
                      }
                    }}
                    className={`min-h-[32px] inline-flex items-center gap-1 px-2.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                      effectiveSpeed === 2
                        ? 'bg-emerald-600 text-white'
                        : userAgreed2x && !oppAgreed2x
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-700 hover:bg-slate-200/70'
                    }`}
                  >
                    {effectiveSpeed === 2 ? (
                      <>
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        2x
                      </>
                    ) : userAgreed2x && !oppAgreed2x ? (
                      <>
                        <Clock className="w-3.5 h-3.5" />
                        2x?
                      </>
                    ) : (
                      '2x'
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpeedPanelOpen((v) => !v)}
                    title="Opções de ritmo e acordo 2x"
                    className="min-h-[32px] px-1.5 rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-200/70"
                  >
                    {speedPanelOpen ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>
              )}
            </>
          )}

          {isFinished ? (
            isSpectatorOnline ? (
              <button
                type="button"
                onClick={onExitWithoutSave}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap"
              >
                Voltar à Sala
              </button>
            ) : (
              <button
                type="button"
                onClick={handleCompleteAndSave}
                className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap"
              >
                Salvar Placar & Continuar
              </button>
            )
          ) : !isOnlineRoom ? (
            <button
              type="button"
              onClick={handleSimulateToEndNow}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-extrabold whitespace-nowrap"
            >
              <FastForward className="w-4 h-4" />
              Simular Fim
            </button>
          ) : null}
        </div>
      </div>

      {/* Expandable Speed / Duration / 2x Agreement Details (Cleanly tucked unless opened or rival requests 2x) */}
      {!isFinished && !isSpectatorOnline && (speedPanelOpen || (userPlays && oppAgreed2x && !userAgreed2x)) && (
        <section className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-bold text-slate-800 tabular-nums">
              Ritmo: {effectiveSpeed}x · Casa ({homeAgreed2x ? '2x' : '1x'}) · Visitante ({awayAgreed2x ? '2x' : '1x'})
            </span>

            {!isOnlineRoom && (
              <div className="inline-flex p-0.5 bg-slate-100 rounded-lg">
                {([3, 5, 10] as const).map((dur) => (
                  <button
                    key={dur}
                    type="button"
                    onClick={() => setActiveDuration(dur)}
                    className={`px-2 py-1 rounded-md text-xs font-mono font-bold ${
                      activeDuration === dur
                        ? 'bg-emerald-600 text-white'
                        : 'text-slate-600'
                    }`}
                  >
                    {dur}m
                  </button>
                ))}
              </div>
            )}

            {speedNotice && (
              <span className="text-emerald-700 font-semibold">{speedNotice}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {userPlays && oppAgreed2x && !userAgreed2x && (
              <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-50 border border-amber-300">
                <span className="font-bold text-amber-900">
                  {oppClub.identity.sigla} pediu 2x:
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (userIsAway) {
                      setAwayAgreed2x(true);
                      awayAgreed2xRef.current = true;
                      if (isRemoteAwayOnline && onlineRoomId && currentUid) {
                        void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
                          agreed2xAway: true,
                        }).catch(() => {});
                      }
                    } else {
                      setHomeAgreed2x(true);
                      homeAgreed2xRef.current = true;
                      if (isOnlineRoom && isAuthorityMatch) {
                        pushLiveAuthoritySnapshot(matchRef.current, true);
                      }
                    }
                    setSpeedNotice('Velocidade 2x ativada para os dois.');
                  }}
                  className="px-2 py-1 rounded-md bg-emerald-600 text-white font-bold"
                >
                  Aceitar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (userIsAway) {
                      setAwayAgreed2x(false);
                      awayAgreed2xRef.current = false;
                      if (isRemoteAwayOnline && onlineRoomId && currentUid) {
                        void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
                          agreed2xAway: false,
                        }).catch(() => {});
                      } else if (!bothHumanOnline) {
                        setHomeAgreed2x(false);
                      }
                    } else {
                      setHomeAgreed2x(false);
                      homeAgreed2xRef.current = false;
                      if (!bothHumanOnline) setAwayAgreed2x(false);
                      if (isOnlineRoom && isAuthorityMatch) {
                        pushLiveAuthoritySnapshot(matchRef.current, true);
                      }
                    }
                    setSpeedNotice('Pedido recusado. Segue em 1x.');
                  }}
                  className="px-2 py-1 rounded-md bg-rose-600 text-white font-bold"
                >
                  Recusar
                </button>
              </div>
            )}

            {oppIsBot && !isOnlineRoom && (
              <label className="inline-flex items-center gap-1.5 text-slate-600 font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={botAutoEval2x}
                  onChange={(e) => setBotAutoEval2x(e.target.checked)}
                  className="rounded border-slate-300 accent-emerald-600"
                />
                Bot avalia 2x
              </label>
            )}

            {!isOnlineRoom && userPlays && userAgreed2x && !oppAgreed2x && (
              <button
                type="button"
                onClick={() => {
                  setHomeAgreed2x(false);
                  setAwayAgreed2x(false);
                  setSpeedNotice(`${oppClub.identity.sigla} recusou o pedido de 2x.`);
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-rose-200 bg-rose-50 text-rose-700 font-bold whitespace-nowrap"
              >
                <X className="w-3 h-3" />
                Simular Recusa
              </button>
            )}

            {!isOnlineRoom && (
              <button
                type="button"
                onClick={() => {
                  const nextOpp = !oppAgreed2x;
                  if (userIsAway) setHomeAgreed2x(nextOpp);
                  else setAwayAgreed2x(nextOpp);
                  setSpeedNotice(
                    nextOpp
                      ? userAgreed2x
                        ? `Adversário (${oppClub.identity.sigla}) aceitou 2x!`
                        : `${oppClub.identity.sigla} pediu 2x.`
                      : `${oppClub.identity.sigla} voltou para 1x.`
                  );
                }}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 font-bold whitespace-nowrap"
              >
                {oppAgreed2x ? 'Simular Rival Desmarcar 2x' : 'Simular Rival Aceitar 2x'}
              </button>
            )}
          </div>
        </section>
      )}

      {/* Clean Emerald & White Scoreboard */}
      <section className="bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#022C22] text-white rounded-2xl p-4 sm:p-5 shadow-xs">
        <div className="grid grid-cols-3 items-center gap-2">
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <ClubCrest identity={homeClub.identity} size={42} />
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold truncate">
                {homeClub.identity.shortName}
                {matchState.home.stats.redCards > 0 && (
                  <span className="ml-1 text-xs text-rose-300">
                    ({matchState.home.onPitchIds.filter(Boolean).length})
                  </span>
                )}
              </p>
              <p className="text-[11px] text-emerald-200/90 truncate">
                OVR {homeOvr} · {matchState.home.tactics.formation}
              </p>
            </div>
          </div>

          <div className="flex flex-col items-center">
            <span className="text-xs font-mono font-bold text-emerald-300 tabular-nums">
              {isFinished
                ? 'ENCERRADO'
                : isHalftime
                ? `INTERVALO · ${halftimeLabelMin}'`
                : matchState.phase === 'PENALTY_SHOOTOUT'
                ? 'PÊNALTIS'
                : `${matchState.half}ºT · ${minuteDisplay}'`}
            </span>
            <div className="text-3xl sm:text-4xl font-extrabold font-display tracking-wider tabular-nums leading-tight">
              {matchState.homeGoals} <span className="text-emerald-300/60">x</span>{' '}
              {matchState.awayGoals}
            </div>
            {matchState.shootout.active && (
              <span className="text-xs font-mono font-bold text-amber-300 tabular-nums">
                Pênaltis: {matchState.shootout.homeScore} x {matchState.shootout.awayScore}
              </span>
            )}
            <span className="text-[11px] text-emerald-100/90 mt-0.5 text-center">
              {phaseLabels[matchState.phase] || 'Ao Vivo'}
              {knockoutActive ? ' · Mata-Mata' : ''}
            </span>
            {isFutsalMatch && !isFinished && (
              <div className="mt-1 flex items-center gap-2 text-[10px] font-mono font-bold tabular-nums">
                <span
                  className={
                    matchState.home.stats.foulsInHalf >= 6
                      ? 'text-rose-300'
                      : matchState.home.stats.foulsInHalf === 5
                      ? 'text-amber-300'
                      : 'text-emerald-200'
                  }
                >
                  {homeClub.identity.sigla}: {matchState.home.stats.foulsInHalf}/5 faltas
                </span>
                <span className="text-emerald-400/50">·</span>
                <span
                  className={
                    matchState.away.stats.foulsInHalf >= 6
                      ? 'text-rose-300'
                      : matchState.away.stats.foulsInHalf === 5
                      ? 'text-amber-300'
                      : 'text-emerald-200'
                  }
                >
                  {awayClub.identity.sigla}: {matchState.away.stats.foulsInHalf}/5 faltas
                </span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 sm:gap-3 min-w-0 text-right">
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-extrabold truncate">
                {awayClub.identity.shortName}
                {matchState.away.stats.redCards > 0 && (
                  <span className="ml-1 text-xs text-rose-300">
                    ({matchState.away.onPitchIds.filter(Boolean).length})
                  </span>
                )}
              </p>
              <p className="text-[11px] text-emerald-200/90 truncate">
                OVR {awayOvr} · {matchState.away.tactics.formation}
              </p>
            </div>
            <ClubCrest identity={awayClub.identity} size={42} />
          </div>
        </div>

        {/* Live Momentum Bar + Action Ticker */}
        <div className="mt-3 pt-2.5 border-t border-white/15 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-100">
            <span className="tabular-nums text-emerald-300">
              {homeClub.identity.sigla} {homeMomentumPct}%
            </span>
            <span className="text-emerald-200/80">Termômetro</span>
            <span className="tabular-nums text-white">
              {awayMomentumPct}% {awayClub.identity.sigla}
            </span>
          </div>
          <div className="h-1.5 rounded-full bg-black/30 overflow-hidden flex">
            <div
              className="h-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${homeMomentumPct}%` }}
            />
            <div
              className="h-full bg-white/80 transition-all duration-300"
              style={{ width: `${awayMomentumPct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-emerald-50 pt-0.5 gap-2">
            <span className="truncate font-medium">{matchState.lastActionLabel}</span>
            <div className="flex items-center gap-2.5 shrink-0">
              {liveMission && (
                <span
                  className={`hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-extrabold ${
                    liveMission.completed
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-white/10 text-emerald-100'
                  }`}
                >
                  <Trophy className="w-3 h-3" />
                  {liveMission.title} · {liveMission.progressText}
                </span>
              )}
              <span className="font-mono text-[11px] text-emerald-200/80 tabular-nums">
                {matchAttendance} torc. · {activeDuration}m · {effectiveSpeed}x
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* Fulltime Post-Match Card */}
      {isFinished && fulltimeSummary && (
        <section className="bg-white rounded-2xl border border-emerald-200 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
          <div className="space-y-1.5 min-w-0">
            <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700 inline-flex items-center gap-1.5">
              <Trophy className="w-3.5 h-3.5 text-amber-500" />
              {fulltimeSummary.userWon
                ? 'Vitória Confirmada · Resumo'
                : fulltimeSummary.userDraw
                ? 'Empate Encerrado · Resumo'
                : 'Fim de Jogo · Resumo'}
            </p>
            {fulltimeSummary.mvp && (
              <p className="text-base font-extrabold text-slate-900">
                Craque: {fulltimeSummary.mvp.player.name} ({fulltimeSummary.mvp.clubShort})
                {fulltimeSummary.mvp.notes.length > 0
                  ? ` · ${fulltimeSummary.mvp.notes.join(' · ')}`
                  : ''}
              </p>
            )}
            <p className="text-xs text-slate-600 tabular-nums">
              Finalizações no gol: {matchState.home.stats.shotsOnTarget} x{' '}
              {matchState.away.stats.shotsOnTarget} · Posse: {homePossPct}% x {awayPossPct}%
              {!isFutsalMatch &&
                ` · Impedimentos: ${matchState.home.stats.offsides} x ${matchState.away.stats.offsides}`}
            </p>
            <div className="flex flex-wrap items-center gap-3 text-xs font-bold tabular-nums">
              {fulltimeSummary.payout && (
                <span className="text-emerald-800">
                  Recompensa: +{formatMoneyM(fulltimeSummary.payout.totalCashM)} · +
                  {fulltimeSummary.payout.xpEarned} XP
                  {fulltimeSummary.payout.nextWinStreak >= 2
                    ? ` · Sequência ${fulltimeSummary.payout.nextWinStreak}V`
                    : ''}
                </span>
              )}
              {liveMission && (
                <span
                  className={`inline-flex items-center gap-1 ${
                    liveMission.completed ? 'text-amber-700' : 'text-slate-500'
                  }`}
                >
                  <Trophy className="w-3.5 h-3.5" />
                  {liveMission.completed
                    ? `Missão cumprida (+${formatMoneyM(liveMission.bonusM)})!`
                    : `Missão: ${liveMission.title} (não atingida)`}
                </span>
              )}
              {playBonusM > 0 && (
                <span className="inline-flex items-center gap-1 text-emerald-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  Jogadas ao Vivo: +{formatMoneyM(playBonusM)}
                </span>
              )}
            </div>
          </div>

          {isSpectatorOnline ? (
            <button
              type="button"
              onClick={onExitWithoutSave}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors"
            >
              Voltar à Sala
            </button>
          ) : (
            <button
              type="button"
              onClick={handleCompleteAndSave}
              className="min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold whitespace-nowrap shrink-0 transition-colors"
            >
              Salvar Placar & Receber
            </button>
          )}
        </section>
      )}

      {/* Penalty Shootout Overlay Card when in Mata-Mata tie */}
      {matchState.shootout.active && (
        <section className="bg-white border-2 border-emerald-500 text-slate-900 rounded-2xl p-5 space-y-4 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-extrabold text-emerald-700 uppercase tracking-wider">
                Decisão por Pênaltis · Mata-Mata
              </p>
              <h3 className="text-xl font-extrabold mt-0.5 tabular-nums">
                {homeClub.identity.shortName} {matchState.shootout.homeScore} x{' '}
                {matchState.shootout.awayScore} {awayClub.identity.shortName}
              </h3>
            </div>
            {matchState.shootout.finished && matchState.shootout.winnerSide && (
              <span className="px-4 py-2 rounded-xl bg-emerald-600 text-white font-extrabold text-xs">
                Classificado:{' '}
                {matchState.shootout.winnerSide === 'HOME'
                  ? homeClub.identity.shortName
                  : awayClub.identity.shortName}
              </span>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">{homeClub.identity.shortName}</p>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.max(5, matchState.shootout.homeAttempts.length) }).map(
                    (_, i) => {
                      const att = matchState.shootout.homeAttempts[i];
                      return (
                        <span
                          key={i}
                          className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[9px] font-bold ${
                            !att
                              ? 'bg-slate-200 text-slate-400'
                              : att.scored
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {!att ? '' : att.scored ? '✓' : '✕'}
                        </span>
                      );
                    }
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchState.shootout.homeAttempts.map((a, i) => (
                  <span
                    key={i}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-bold ${
                      a.scored ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {a.scored ? 'GOL' : 'X'} · {a.kickerName}
                  </span>
                ))}
              </div>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-slate-700">{awayClub.identity.shortName}</p>
                <div className="flex items-center gap-1">
                  {Array.from({ length: Math.max(5, matchState.shootout.awayAttempts.length) }).map(
                    (_, i) => {
                      const att = matchState.shootout.awayAttempts[i];
                      return (
                        <span
                          key={i}
                          className={`w-3.5 h-3.5 rounded-full inline-flex items-center justify-center text-[9px] font-bold ${
                            !att
                              ? 'bg-slate-200 text-slate-400'
                              : att.scored
                              ? 'bg-emerald-600 text-white'
                              : 'bg-rose-600 text-white'
                          }`}
                        >
                          {!att ? '' : att.scored ? '✓' : '✕'}
                        </span>
                      );
                    }
                  )}
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {matchState.shootout.awayAttempts.map((a, i) => (
                  <span
                    key={i}
                    className={`px-2 py-1 rounded text-[11px] font-mono font-bold ${
                      a.scored ? 'bg-emerald-600 text-white' : 'bg-rose-600 text-white'
                    }`}
                  >
                    {a.scored ? 'GOL' : 'X'} · {a.kickerName}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Main Split: Expanded Spacious Pitch + Mobile-First Quick Tactical Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* 2D Pitch Column (Mais largo e espaçoso + Tela Cheia cobrindo 100% da viewport!) */}
        <div className="xl:col-span-9 space-y-3">
          <section
            className={
              arenaMode
                ? 'fixed inset-0 z-50 w-screen h-dvh bg-[#062312] p-0 m-0 overflow-hidden select-none'
                : 'relative bg-white rounded-2xl border border-slate-200/80 p-1.5 sm:p-2 overflow-hidden shadow-xs'
            }
          >
            {/* Container Relativo do Campo Cobrindo 100% da Tela no Modo Arena */}
            <div className={`relative w-full ${arenaMode ? 'h-full' : ''}`}>
              {/* Mini Placar Flutuante Translúcido no Topo-Esquerdo (Modo Tela Cheia / Deitado) */}
              {arenaMode && (
                <div className="absolute top-2.5 left-2.5 z-20 flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-950/75 border border-white/15 text-white backdrop-blur-md shadow-lg pointer-events-auto max-w-[62%]">
                  <ClubCrest identity={homeClub.identity} size={22} />
                  <span className="text-xs font-extrabold truncate">
                    {homeClub.identity.sigla}
                  </span>
                  <span className="text-base sm:text-lg font-black font-display tabular-nums px-1 text-emerald-400">
                    {matchState.homeGoals} x {matchState.awayGoals}
                  </span>
                  <span className="text-xs font-extrabold truncate">
                    {awayClub.identity.sigla}
                  </span>
                  <ClubCrest identity={awayClub.identity} size={22} />
                  <span className="text-[11px] font-mono font-bold text-emerald-300 tabular-nums pl-1.5 border-l border-white/15">
                    {matchState.half}ºT · {minuteDisplay}'
                  </span>
                </div>
              )}

              {/* Vinheta escura de pressão nos minutos finais / expulsão / pênalti */}
              {liveUrgency > 0.25 && (
                <div
                  className={`pointer-events-none absolute inset-0 z-10 transition-opacity duration-500 ${
                    arenaMode ? '' : 'rounded-xl'
                  }`}
                  style={{
                    boxShadow: `inset 0 0 ${Math.round(45 + liveUrgency * 75)}px rgba(2, 6, 23, ${
                      0.25 + liveUrgency * 0.55
                    })`,
                  }}
                />
              )}

              {goalBanner && (
                <div
                  className={`absolute left-1/2 -translate-x-1/2 z-30 px-4 py-2 rounded-2xl bg-slate-950/95 border-2 border-amber-400 text-white shadow-2xl flex items-center gap-3 backdrop-blur-sm animate-bounce ${
                    arenaMode ? 'top-16 max-w-[78%]' : 'top-12 sm:top-3 max-w-[92%]'
                  }`}
                >
                  <ClubCrest identity={goalBanner.scoringClub.identity} size={26} />
                  <div className="min-w-0">
                    <p className="text-[10px] font-black uppercase tracking-widest text-amber-400 leading-none">
                      GOOOOL!
                    </p>
                    <p className="text-xs sm:text-sm font-extrabold text-white truncate mt-0.5">
                      {goalBanner.text}
                    </p>
                  </div>
                </div>
              )}

              {!goalBanner && offsideBanner && (
                <div
                  className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-30 px-3.5 py-2 rounded-xl bg-slate-950/92 border border-amber-400 text-white shadow-xl flex items-center gap-2 backdrop-blur-sm ${
                    arenaMode ? 'top-16 max-w-[78%]' : 'top-12 sm:top-3 max-w-[90%]'
                  }`}
                >
                  <Flag className="w-4 h-4 text-amber-400 shrink-0" />
                  <span className="text-xs font-extrabold text-amber-200 truncate">
                    {offsideBanner}
                  </span>
                </div>
              )}

              {/* Controles Flutuantes no Topo-Direito: Pular Replay + Fazer Ola + Pausar + Engrenagem Tática + Tela Cheia */}
              <div className="absolute top-2.5 right-2.5 z-20 flex items-center gap-1.5">
                {replayStatus.active && (
                  <button
                    type="button"
                    onClick={() => controller2DRef.current?.skipReplay()}
                    className="min-h-[40px] px-3 inline-flex items-center gap-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-black shadow-lg"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Pular Replay
                  </button>
                )}

                {userPlays && !isFinished && !isHalftime && (
                  <button
                    type="button"
                    disabled={waveCooldownLeftSec > 0}
                    onClick={triggerCrowdWaveAction}
                    title="Fazer Ola na Arquibancada"
                    className={`min-h-[42px] px-2.5 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold shadow-lg backdrop-blur-md transition-colors ${
                      waveCooldownLeftSec > 0
                        ? 'bg-slate-950/60 border-white/10 text-slate-400 cursor-not-allowed'
                        : 'bg-amber-400/95 hover:bg-amber-300 border-amber-200 text-slate-950'
                    }`}
                  >
                    <Waves className="w-4 h-4 shrink-0" />
                    <span className="hidden md:inline">
                      {waveCooldownLeftSec > 0 ? `${waveCooldownLeftSec}s` : 'Ola!'}
                    </span>
                  </button>
                )}

                {arenaMode && !isOnlineRoom && (
                  <button
                    type="button"
                    onClick={() => setPaused(!paused)}
                    className="min-h-[42px] min-w-[42px] inline-flex items-center justify-center rounded-xl bg-slate-950/75 border border-white/20 text-white hover:bg-slate-900 backdrop-blur-md shadow-lg"
                    aria-label={paused ? 'Retomar' : 'Pausar'}
                  >
                    {paused ? <Play className="w-4 h-4 text-emerald-400" /> : <Pause className="w-4 h-4" />}
                  </button>
                )}

                {userPlays && !isFinished && (
                  <button
                    type="button"
                    onClick={() => setGearDrawerOpen((v) => !v)}
                    title="Abrir Tática Rápida (Engrenagem)"
                    aria-label="Abrir Engrenagem Tática"
                    className={`min-h-[42px] min-w-[42px] px-3 inline-flex items-center justify-center gap-1.5 rounded-xl border text-xs font-extrabold shadow-lg backdrop-blur-md transition-colors ${
                      gearDrawerOpen
                        ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                        : 'bg-slate-950/75 border-white/20 text-white hover:bg-slate-900'
                    }`}
                  >
                    <Settings className={`w-4 h-4 ${gearDrawerOpen ? 'animate-spin' : ''}`} />
                    <span className="hidden sm:inline">Tática</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={toggleArenaMode}
                  title={arenaMode ? 'Sair da Tela Cheia' : 'Tela Cheia / Modo Deitado'}
                  aria-label={arenaMode ? 'Sair da tela cheia' : 'Expandir campo para tela cheia'}
                  className={`min-h-[42px] min-w-[42px] px-2.5 inline-flex items-center justify-center gap-1 rounded-xl border text-xs font-extrabold shadow-lg backdrop-blur-md ${
                    arenaMode
                      ? 'bg-emerald-600/90 border-emerald-300 text-white hover:bg-emerald-500'
                      : 'bg-slate-950/80 border-white/20 text-white hover:bg-slate-900'
                  }`}
                >
                  {arenaMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
                  <span className="hidden sm:inline">{arenaMode ? 'Sair' : 'Tela Cheia'}</span>
                </button>
              </div>

              {/* Gaveta Translúcida Flutuante da Engrenagem (Muda tática e faz trocas sem sair do campo!) */}
              {gearDrawerOpen && userPlays && !isFinished && (
                <div className="absolute top-14 right-2.5 bottom-2.5 w-[min(310px,90%)] z-30 rounded-2xl bg-slate-950/92 border border-white/15 text-white p-3.5 shadow-2xl backdrop-blur-md flex flex-col gap-3 overflow-y-auto text-xs">
                  <div className="flex items-center justify-between border-b border-white/10 pb-2">
                    <span className="font-extrabold inline-flex items-center gap-1.5 text-emerald-300">
                      <Settings className="w-3.5 h-3.5" />
                      Engrenagem Tática
                    </span>
                    <button
                      type="button"
                      onClick={() => setGearDrawerOpen(false)}
                      className="min-h-[32px] min-w-[32px] inline-flex items-center justify-center rounded-lg bg-white/10 hover:bg-white/20"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Ritmo + Vibração + Som */}
                  <div className="grid grid-cols-3 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        const nextHap = !hapticsOn;
                        setHapticsOn(nextHap);
                        setHapticsEnabled(nextHap);
                      }}
                      className={`min-h-[38px] px-2 rounded-lg font-bold inline-flex items-center justify-center gap-1 border ${
                        hapticsOn
                          ? 'bg-emerald-600/80 border-emerald-400 text-white'
                          : 'bg-white/5 border-white/15 text-slate-300'
                      }`}
                    >
                      <Smartphone className="w-3.5 h-3.5" />
                      Vibrar
                    </button>
                    <button
                      type="button"
                      onClick={() => setMuted(!muted)}
                      className={`min-h-[38px] px-2 rounded-lg font-bold inline-flex items-center justify-center gap-1 border ${
                        !muted
                          ? 'bg-emerald-600/80 border-emerald-400 text-white'
                          : 'bg-rose-600/70 border-rose-400 text-white'
                      }`}
                    >
                      {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
                      Áudio
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const nextVal = !userAgreed2x;
                        if (userIsAway) {
                          setAwayAgreed2x(nextVal);
                          awayAgreed2xRef.current = nextVal;
                          if (isRemoteAwayOnline && onlineRoomId && currentUid) {
                            void submitAwayLiveMatchPatch(onlineRoomId, fixture.id, currentUid, {
                              agreed2xAway: nextVal,
                            }).catch(() => {});
                          }
                        } else {
                          setHomeAgreed2x(nextVal);
                          homeAgreed2xRef.current = nextVal;
                          if (isOnlineRoom && isAuthorityMatch) {
                            pushLiveAuthoritySnapshot(matchRef.current, true);
                          }
                        }
                      }}
                      className={`min-h-[38px] px-2 rounded-lg font-mono font-extrabold border ${
                        effectiveSpeed === 2
                          ? 'bg-amber-400 border-amber-300 text-slate-950'
                          : 'bg-white/5 border-white/15 text-white'
                      }`}
                    >
                      {effectiveSpeed}x
                    </button>
                  </div>

                  {/* Combos Táticos Rápidos (1 toque) */}
                  <div>
                    <p className="text-[11px] font-bold text-slate-300 mb-1.5">Táticas Rápidas (1 toque)</p>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          {
                            id: 'BLITZ',
                            label: 'Blitz',
                            patch: {
                              playStyle: 'PRESSAO_ALTA',
                              mentality: 'ULTRAOFENSIVO',
                              pressure: 'ALTA',
                              defensiveLine: 'ADIANTADA',
                              passingStyle: 'MISTO',
                              attackFocus: 'BALANCED',
                            },
                          },
                          {
                            id: 'TIKI',
                            label: 'Tiki-Taka',
                            patch: {
                              playStyle: 'TIKI_TAKA',
                              mentality: 'OFENSIVO',
                              pressure: 'MEDIA',
                              defensiveLine: 'ADIANTADA',
                              passingStyle: 'CURTO',
                              attackFocus: 'CENTER',
                            },
                          },
                          {
                            id: 'COUNTER',
                            label: 'Contra-Golpe',
                            patch: {
                              playStyle: 'CONTRA_ATAQUE_RAPIDO',
                              mentality: 'DEFENSIVO',
                              pressure: 'BAIXA',
                              defensiveLine: 'RECUADA',
                              passingStyle: 'LONGO',
                              attackFocus: 'COUNTER',
                            },
                          },
                          {
                            id: 'WINGS',
                            label: 'Pelos Lados',
                            patch: {
                              playStyle: 'ALAS_OFENSIVOS',
                              mentality: 'OFENSIVO',
                              pressure: 'MEDIA',
                              defensiveLine: 'EQUILIBRADA',
                              passingStyle: 'MISTO',
                              attackFocus: 'LEFT',
                            },
                          },
                          {
                            id: 'LOCK',
                            label: 'Cadeado',
                            patch: {
                              playStyle: 'LINHA_BAIXA',
                              mentality: 'RETRANCA',
                              pressure: 'BAIXA',
                              defensiveLine: 'RECUADA',
                              passingStyle: 'LONGO',
                              attackFocus: 'COUNTER',
                            },
                          },
                          {
                            id: 'BALANCED',
                            label: 'Equilibrado',
                            patch: {
                              playStyle: 'POSSE_DE_BOLA',
                              mentality: 'EQUILIBRADO',
                              pressure: 'MEDIA',
                              defensiveLine: 'EQUILIBRADA',
                              passingStyle: 'CURTO',
                              attackFocus: 'BALANCED',
                            },
                          },
                        ] as { id: string; label: string; patch: Partial<TeamTactics> }[]
                      ).map((preset) => {
                        const isPresetActive =
                          userTeamState.tactics.playStyle === preset.patch.playStyle &&
                          userTeamState.tactics.mentality === preset.patch.mentality;
                        return (
                          <button
                            key={preset.id}
                            type="button"
                            onClick={() => updateUserTactics(preset.patch)}
                            className={`min-h-[34px] px-1.5 rounded-lg font-bold text-[10px] border transition-colors ${
                              isPresetActive
                                ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                                : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/15'
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold text-slate-300 mb-1.5">Mentalidade</p>
                    <div className="grid grid-cols-3 gap-1">
                      {(
                        [
                          { id: 'RETRANCA', label: 'Retranca' },
                          { id: 'DEFENSIVO', label: 'Defesa' },
                          { id: 'EQUILIBRADO', label: 'Normal' },
                          { id: 'OFENSIVO', label: 'Ataque' },
                          { id: 'ULTRAOFENSIVO', label: 'Pressão!' },
                        ] as { id: Mentality; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateUserTactics({ mentality: m.id })}
                          className={`min-h-[36px] px-1.5 rounded-lg font-bold text-[11px] border ${
                            userTeamState.tactics.mentality === m.id
                              ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                              : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold text-slate-300 mb-1.5">Estilo de Jogo</p>
                    <div className="grid grid-cols-2 gap-1">
                      {playStylesList.slice(0, 6).map((st) => (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => updateUserTactics({ playStyle: st.id })}
                          className={`min-h-[36px] px-2 rounded-lg font-bold text-[11px] text-left truncate border ${
                            userTeamState.tactics.playStyle === st.id
                              ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                              : 'bg-white/5 border-white/10 text-slate-200 hover:bg-white/10'
                          }`}
                        >
                          {st.name}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <p className="text-[11px] font-bold text-slate-300 mb-1.5">Pressão & Linha</p>
                    <div className="grid grid-cols-3 gap-1">
                      {(['BAIXA', 'MEDIA', 'ALTA'] as PressureLevel[]).map((pr) => (
                        <button
                          key={pr}
                          type="button"
                          onClick={() =>
                            updateUserTactics({
                              pressure: pr,
                              defensiveLine:
                                pr === 'ALTA'
                                  ? 'ADIANTADA'
                                  : pr === 'BAIXA'
                                  ? 'RECUADA'
                                  : 'EQUILIBRADA',
                            })
                          }
                          className={`min-h-[36px] rounded-lg font-bold border ${
                            userTeamState.tactics.pressure === pr
                              ? 'bg-emerald-500 border-emerald-300 text-slate-950'
                              : 'bg-white/5 border-white/10 text-slate-200'
                          }`}
                        >
                          {pr === 'BAIXA' ? 'Compacto' : pr === 'MEDIA' ? 'Média' : 'Pressão Alta'}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Grito da Beira do Campo dentro da engrenagem (Tela Cheia) */}
                  <div>
                    <div className="flex items-center justify-between mb-1.5">
                      <p className="text-[11px] font-bold text-slate-300 inline-flex items-center gap-1">
                        <Megaphone className="w-3.5 h-3.5 text-amber-400" />
                        Grito da Lateral
                      </p>
                      {activeShout ? (
                        <span className="text-[10px] font-mono font-bold text-emerald-300">
                          Ativo ({shoutRemainingSec}s)
                        </span>
                      ) : shoutCooldownLeftMin > 0 ? (
                        <span className="text-[10px] font-mono text-slate-400">
                          Recarga {shoutCooldownLeftMin}m
                        </span>
                      ) : (
                        <span className="text-[10px] font-bold text-amber-300">Pronto</span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 gap-1">
                      {(
                        [
                          { id: 'PRESSURE', label: 'Pressionar!' },
                          { id: 'CALM', label: 'Calma & Posse' },
                          { id: 'COUNTER', label: 'Contra-Ataque!' },
                          { id: 'ROAR', label: 'Incendiar Torcida!' },
                          { id: 'SHOOT_ON_SIGHT', label: 'Chutar de Longe!' },
                          { id: 'LOCK_BOX', label: 'Fechar Área!' },
                        ] as { id: SidelineShoutKind; label: string }[]
                      ).map((sh) => (
                        <button
                          key={sh.id}
                          type="button"
                          disabled={shoutCooldownLeftMin > 0 || isHalftime}
                          onClick={() => triggerSidelineShout(sh.id)}
                          className={`min-h-[36px] px-2 rounded-lg font-bold text-[11px] border transition-colors ${
                            activeShout?.kind === sh.id
                              ? 'bg-amber-400 border-white text-slate-950'
                              : 'bg-white/5 border-white/10 text-slate-100 hover:bg-white/15 disabled:opacity-45'
                          }`}
                        >
                          {sh.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {quickSubSuggestion && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUserSub(quickSubSuggestion.inPlayer.id, quickSubSuggestion.outIndex)
                      }
                      className="min-h-[44px] px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-left flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <p className="text-[11px] font-black">Troca Rápida ({quickSubSuggestion.outEnergy}%)</p>
                        <p className="text-[10px] truncate font-bold">
                          Sai {quickSubSuggestion.outPlayer.shortName} → {quickSubSuggestion.inPlayer.shortName}
                        </p>
                      </div>
                      <ArrowLeftRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}
                </div>
              )}

              {/* HUD Tenso de Pênalti & Medo (3D atrás do batedor) */}
              {penaltyContext && (
                <div className="absolute bottom-2.5 left-2.5 right-2.5 z-20 flex flex-col items-center gap-2">
                  <div className="w-full max-w-md bg-slate-950/92 border border-white/15 rounded-2xl p-3 text-white shadow-2xl backdrop-blur-md space-y-2">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-1.5 font-extrabold text-rose-400">
                        <Heart className="w-3.5 h-3.5 animate-ping" />
                        PRESSÃO {Math.round(penaltyContext.pressure01 * 100)}%
                      </span>
                      <span className="font-bold text-amber-300 truncate">
                        {penaltyContext.kicker?.shortName} vs {penaltyContext.gk?.shortName}
                      </span>
                    </div>

                    {matchState.shootout.active && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-white/5 border border-white/10 text-[11px] font-mono tabular-nums">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-slate-200">{homeClub.identity.sigla}</span>
                          <div className="flex items-center gap-1">
                            {Array.from({ length: Math.max(5, matchState.shootout.homeAttempts.length) }).map((_, i) => {
                              const a = matchState.shootout.homeAttempts[i];
                              return (
                                <span
                                  key={`sh-h-${i}`}
                                  className={`w-2.5 h-2.5 rounded-full ${
                                    !a ? 'bg-white/20' : a.scored ? 'bg-emerald-400' : 'bg-rose-500'
                                  }`}
                                />
                              );
                            })}
                          </div>
                        </div>
                        <span className="font-black text-amber-300">
                          {matchState.shootout.homeScore} × {matchState.shootout.awayScore}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <div className="flex items-center gap-1">
                            {Array.from({ length: Math.max(5, matchState.shootout.awayAttempts.length) }).map((_, i) => {
                              const a = matchState.shootout.awayAttempts[i];
                              return (
                                <span
                                  key={`sh-a-${i}`}
                                  className={`w-2.5 h-2.5 rounded-full ${
                                    !a ? 'bg-white/20' : a.scored ? 'bg-emerald-400' : 'bg-rose-500'
                                  }`}
                                />
                              );
                            })}
                          </div>
                          <span className="font-bold text-slate-200">{awayClub.identity.sigla}</span>
                        </div>
                      </div>
                    )}

                    {penaltyAnimResult ? (
                      <div className="text-center py-1.5 font-black text-sm text-amber-300">
                        {penaltyAnimResult.outcome === 'GOAL'
                          ? 'NO FUNDO DA REDE!'
                          : penaltyAnimResult.outcome === 'SAVED'
                          ? `DEFENDEU ${penaltyContext.gk?.shortName?.toUpperCase() || 'O GOLEIRO'}!`
                          : 'PRA FORA!'}
                      </div>
                    ) : penaltyContext.isUserKicking ? (
                      <div className="space-y-1.5">
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'LEFT', label: 'Canto Esq.' },
                              { id: 'CENTER', label: 'Meio' },
                              { id: 'RIGHT', label: 'Canto Dir.' },
                            ] as const
                          ).map((c) => (
                            <button
                              key={c.id}
                              type="button"
                              onClick={() => setPenaltyCornerBias(c.id)}
                              className={`min-h-[36px] rounded-xl font-bold text-xs border ${
                                penaltyCornerBias === c.id
                                  ? 'bg-amber-400 border-white text-slate-950'
                                  : 'bg-white/10 border-white/15 text-white'
                              }`}
                            >
                              {c.label}
                            </button>
                          ))}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          {(
                            [
                              { id: 'LOW', label: 'Rasteiro' },
                              { id: 'MID', label: 'Meia Altura' },
                              { id: 'TOP', label: 'No Ângulo' },
                            ] as const
                          ).map((h) => (
                            <button
                              key={h.id}
                              type="button"
                              onClick={() => setPenaltyShotHeight(h.id)}
                              className={`min-h-[32px] rounded-lg font-bold text-[11px] border ${
                                penaltyShotHeight === h.id
                                  ? 'bg-emerald-400 border-white text-slate-950'
                                  : 'bg-white/5 border-white/15 text-slate-200'
                              }`}
                            >
                              {h.label}
                            </button>
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => executeInteractivePenaltyAction()}
                          className="w-full min-h-[46px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-sm shadow-lg"
                        >
                          BATER PÊNALTI AGORA!
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-[11px] text-slate-300">
                            Escolha o canto para {penaltyContext.gk?.shortName} saltar:
                          </p>
                          <button
                            type="button"
                            onClick={() => setPenaltyGkBluff((v) => !v)}
                            className={`px-2.5 py-1 rounded-lg text-[10px] font-extrabold border whitespace-nowrap ${
                              penaltyGkBluff
                                ? 'bg-rose-500 border-white text-white'
                                : 'bg-white/10 border-white/20 text-amber-200 hover:bg-white/15'
                            }`}
                          >
                            {penaltyGkBluff ? 'Catimba Ativa (+Pressão)' : 'Fazer Catimba'}
                          </button>
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <button
                            type="button"
                            onClick={() => executeInteractivePenaltyAction('LEFT')}
                            className="min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs"
                          >
                            Pular Esq.
                          </button>
                          <button
                            type="button"
                            onClick={() => executeInteractivePenaltyAction('CENTER')}
                            className="min-h-[46px] rounded-xl bg-slate-200 hover:bg-white text-slate-950 font-black text-xs"
                          >
                            Ficar Meio
                          </button>
                          <button
                            type="button"
                            onClick={() => executeInteractivePenaltyAction('RIGHT')}
                            className="min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs"
                          >
                            Pular Dir.
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              <div
                ref={mount2DRef}
                className={`${
                  arenaMode
                    ? 'w-full h-full'
                    : 'w-full aspect-[16/10] max-h-[680px] rounded-xl'
                } overflow-hidden ${isFutsalMatch ? 'bg-slate-950' : 'bg-emerald-950'}`}
              />

              {/* Faixa Flutuante de Transmissão em Tela Cheia */}
              {arenaMode && broadcastLine && (
                <div className="pointer-events-none absolute bottom-2.5 left-2.5 z-20 max-w-[48%] sm:max-w-[44%] flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-950/75 border border-white/15 text-white backdrop-blur-md text-xs shadow-lg">
                  <span
                    className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase shrink-0 ${
                      broadcastLine.tone === 'EXCITED'
                        ? 'bg-emerald-600 text-white'
                        : broadcastLine.tone === 'ANGRY'
                        ? 'bg-rose-600 text-white'
                        : broadcastLine.tone === 'TENSE'
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-800 text-white'
                    }`}
                  >
                    {broadcastLine.name}
                  </span>
                  <span className="font-semibold truncate">{broadcastLine.line}</span>
                </div>
              )}

              {/* Toast rápido de feedback das decisões ao vivo */}
              {playFeedback && !benchOrderPrompt && (
                <div
                  className={`pointer-events-none absolute bottom-2.5 right-2.5 z-25 px-3 py-1.5 rounded-xl border text-xs font-extrabold shadow-xl backdrop-blur-md flex items-center gap-1.5 ${
                    playFeedback.ok
                      ? 'bg-emerald-950/90 border-emerald-400 text-emerald-200'
                      : 'bg-rose-950/90 border-rose-400 text-rose-200'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{playFeedback.text}</span>
                </div>
              )}

              {/* Ordem Estratégica do Banco (sem pressa: 14s na tela e 8 min de efeito tático real) */}
              {userPlays && benchOrderPrompt && !penaltyContext && !gearDrawerOpen && (
                <div className="absolute bottom-2.5 right-2.5 z-25 w-[min(350px,62%)] min-w-[245px] rounded-2xl bg-slate-950/92 border border-amber-400/80 text-white p-2.5 shadow-2xl backdrop-blur-md space-y-2 pointer-events-auto">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-black text-amber-300 uppercase tracking-wide inline-flex items-center gap-1 truncate">
                      <Megaphone className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                      {benchOrderPrompt.headline}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      {playBonusM > 0 && (
                        <span className="text-[10px] font-bold text-emerald-300">
                          +{formatMoneyM(playBonusM)}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setBenchOrderPrompt(null);
                          nextPromptAllowedAtRef.current = Date.now() + 14000;
                        }}
                        aria-label="Dispensar ordem do banco"
                        className="w-5 h-5 rounded-md bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-300"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="h-1 rounded-full bg-white/15 overflow-hidden">
                    <div
                      className="h-full bg-amber-400 transition-all duration-150"
                      style={{ width: `${promptProgressPct}%` }}
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-1.5">
                    {benchOrderPrompt.options.map((kind) => {
                      const meta = BENCH_ORDER_CATALOG[kind];
                      return (
                        <button
                          key={kind}
                          type="button"
                          onClick={() => handleBenchOrderChoice(kind)}
                          className="min-h-[44px] px-1.5 py-1 rounded-xl bg-white/10 hover:bg-amber-400 hover:text-slate-950 border border-white/15 text-center transition-colors flex flex-col items-center justify-center"
                        >
                          <span className="text-[11px] font-black leading-tight">{meta.label}</span>
                          <span className="text-[9px] opacity-80 leading-tight">{meta.shortHint}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Faixa de Transmissão normal + Barra de Grito da Beira do Campo & Fazer Ola */}
            {!arenaMode && (
              <div className="mt-2 space-y-2 px-1">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    {broadcastLine && (
                      <>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase shrink-0 ${
                            broadcastLine.tone === 'EXCITED'
                              ? 'bg-emerald-600 text-white'
                              : broadcastLine.tone === 'ANGRY'
                              ? 'bg-rose-600 text-white'
                              : broadcastLine.tone === 'TENSE'
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 text-white'
                          }`}
                        >
                          {broadcastLine.name}
                        </span>
                        <span className="font-semibold truncate">{broadcastLine.line}</span>
                      </>
                    )}
                  </div>
                  <span className="text-[11px] font-mono shrink-0 text-slate-500">
                    Árbitro: {matchState.refereeStrictness}
                    {matchState.refereeErrors > 0 ? ` · ${matchState.refereeErrors} polêmica(s)` : ''}
                  </span>
                </div>

                {userPlays && !isFinished && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-100">
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-extrabold text-slate-700">
                      <Megaphone className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                      <span>Grito da Lateral</span>
                      {activeShout ? (
                        <span className="text-emerald-700 font-mono">· Ativo ({shoutRemainingSec}s)</span>
                      ) : shoutCooldownLeftMin > 0 ? (
                        <span className="text-slate-400 font-mono">· {shoutCooldownLeftMin}m</span>
                      ) : (
                        <span className="text-amber-600">· Disponível</span>
                      )}
                      {activeBenchOrder && (
                        <span className="px-2 py-0.5 rounded-md bg-amber-100 border border-amber-300 text-amber-950 text-[10px] font-extrabold">
                          Banco: {activeBenchOrder.label}
                        </span>
                      )}
                      {playBonusM > 0 && (
                        <span className="text-emerald-700 font-mono">
                          · +{formatMoneyM(playBonusM)}
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-2 sm:flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                      {(
                        [
                          { id: 'PRESSURE', label: 'Pressionar!', icon: Flame },
                          { id: 'CALM', label: 'Calma & Posse', icon: Shield },
                          { id: 'COUNTER', label: 'Contra-Ataque!', icon: Zap },
                          { id: 'SHOOT_ON_SIGHT', label: 'Chutar de Longe!', icon: Target },
                          { id: 'LOCK_BOX', label: 'Fechar Área!', icon: Lock },
                          { id: 'ROAR', label: 'Incendiar Torcida!', icon: Megaphone },
                        ] as { id: SidelineShoutKind; label: string; icon: React.ComponentType<{ className?: string }> }[]
                      ).map((sh) => {
                        const ShIcon = sh.icon;
                        const isActive = activeShout?.kind === sh.id;
                        return (
                          <button
                            key={sh.id}
                            type="button"
                            disabled={shoutCooldownLeftMin > 0 || isHalftime}
                            onClick={() => triggerSidelineShout(sh.id)}
                            className={`min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border transition-colors ${
                              isActive
                                ? 'bg-amber-400 border-amber-500 text-slate-950'
                                : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-emerald-50 hover:border-emerald-300 disabled:opacity-45'
                            }`}
                          >
                            <ShIcon className="w-3.5 h-3.5 shrink-0" />
                            <span>{sh.label}</span>
                          </button>
                        );
                      })}
                      <button
                        type="button"
                        disabled={waveCooldownLeftSec > 0 || isHalftime}
                        onClick={triggerCrowdWaveAction}
                        className="min-h-[38px] px-2.5 py-1.5 rounded-xl text-xs font-extrabold inline-flex items-center justify-center gap-1.5 border border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100 disabled:opacity-45 transition-colors col-span-2 sm:col-span-1"
                      >
                        <Waves className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                        <span>
                          {waveCooldownLeftSec > 0
                            ? `Ola (${waveCooldownLeftSec}s)`
                            : 'Fazer Ola!'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {!arenaMode && inspectedPlayer && (() => {
              const pers = getPlayerPersonality(inspectedPlayer.player);
              const isUserOwned =
                userPlays &&
                (userTeamState.club.identity.shortName === inspectedPlayer.teamName ||
                  userTeamState.onPitchIds.includes(inspectedPlayer.player.id));
              const liveInstrId: PlayerInstructionId =
                (isUserOwned
                  ? userTeamState.tactics.playerInstructions?.[inspectedPlayer.player.id]
                  : oppTeamState.tactics.playerInstructions?.[inspectedPlayer.player.id]) || 'NONE';
              const resolvedInstr = resolveEffectivePlayerInstruction(inspectedPlayer.player, liveInstrId);
              return (
                <div className="mt-2.5 p-3 rounded-xl bg-slate-50 border border-slate-200 text-slate-900 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <p className="font-extrabold flex flex-wrap items-center gap-2">
                      <span>
                        {inspectedPlayer.player.name} ({inspectedPlayer.player.position}) ·{' '}
                        <span className="text-emerald-700">{inspectedPlayer.teamName}</span>
                      </span>
                      <span
                        className="px-2 py-0.5 rounded-md text-[10px] font-extrabold text-slate-950"
                        style={{ backgroundColor: pers.accentColor }}
                      >
                        {pers.label}
                      </span>
                      {resolvedInstr.id !== 'NONE' && (
                        <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold bg-emerald-100 text-emerald-900 border border-emerald-300">
                          {resolvedInstr.shortTag}
                        </span>
                      )}
                    </p>
                    <p className="text-[11px] text-slate-600">
                      {resolvedInstr.id !== 'NONE' ? resolvedInstr.description : pers.summary}
                    </p>
                    <p className="text-slate-500 font-mono text-[11px] tabular-nums">
                      OVR {inspectedPlayer.player.ovr} · FIN{' '}
                      {Math.round(effStat(inspectedPlayer.player, 'fin', inspectedPlayer.energy, 85))} · PAS{' '}
                      {Math.round(effStat(inspectedPlayer.player, 'pas', inspectedPlayer.energy, 85))} · DEF{' '}
                      {Math.round(effStat(inspectedPlayer.player, 'def', inspectedPlayer.energy, 85))}
                    </p>
                  </div>
                  <div className="flex items-center gap-3 font-mono font-bold tabular-nums">
                    {isUserOwned && inspectedPlayer.player.position !== 'GOL' && (
                      <button
                        type="button"
                        onClick={() =>
                          updateUserTactics({
                            playerInstructions: {
                              ...(userTeamState.tactics.playerInstructions || {}),
                              [inspectedPlayer.player.id]:
                                liveInstrId === 'SIGNATURE_STAR' ? 'NONE' : 'SIGNATURE_STAR',
                            },
                          })
                        }
                        className={`min-h-[34px] px-2.5 rounded-lg font-sans text-[11px] font-extrabold border ${
                          liveInstrId === 'SIGNATURE_STAR'
                            ? 'bg-amber-400 border-amber-500 text-slate-950'
                            : 'bg-white border-slate-300 text-slate-800 hover:border-amber-400'
                        }`}
                      >
                        {liveInstrId === 'SIGNATURE_STAR' ? '⭐ Craque ON' : 'Ativar ⭐ Craque'}
                      </button>
                    )}
                    <span className="text-emerald-700">Energia {inspectedPlayer.energy}%</span>
                    {inspectedPlayer.yellows > 0 && (
                      <span className="text-amber-700">1 Amarelo</span>
                    )}
                  </div>
                </div>
              );
            })()}
          </section>

          {/* On Desktop, Stats stay under Pitch cleanly; on Mobile, Stats come after Quick Controls */}
          <div className="hidden xl:block">
            <MatchStatsCard
              matchState={matchState}
              homePossPct={homePossPct}
              awayPossPct={awayPossPct}
              isFutsalMatch={isFutsalMatch}
            />
          </div>
        </div>

        {/* Tactical Command Deck (Right on Desktop, Immediately Below Pitch on Mobile!) */}
        <div className="xl:col-span-3 space-y-4">
          {userPlays && (
            <section className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                  <Sliders className="w-4 h-4 text-emerald-700" />
                  Alterações Rápidas ({userTeamState.club.identity.sigla})
                </h3>
                <span className="text-xs font-semibold text-emerald-700">
                  {userTeamState.tactics.formation}
                </span>
              </div>

              {/* 1-Tap Quick Tactical Combos */}
              <div className="space-y-1.5">
                <p className="text-[11px] font-bold text-slate-500">
                  Táticas Rápidas (1 toque)
                </p>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      {
                        id: 'BLITZ',
                        label: 'Blitz',
                        patch: {
                          playStyle: 'PRESSAO_ALTA',
                          mentality: 'ULTRAOFENSIVO',
                          pressure: 'ALTA',
                          defensiveLine: 'ADIANTADA',
                          passingStyle: 'MISTO',
                          attackFocus: 'BALANCED',
                        },
                      },
                      {
                        id: 'TIKI',
                        label: 'Tiki-Taka',
                        patch: {
                          playStyle: 'TIKI_TAKA',
                          mentality: 'OFENSIVO',
                          pressure: 'MEDIA',
                          defensiveLine: 'ADIANTADA',
                          passingStyle: 'CURTO',
                          attackFocus: 'CENTER',
                        },
                      },
                      {
                        id: 'COUNTER',
                        label: 'Contra-Golpe',
                        patch: {
                          playStyle: 'CONTRA_ATAQUE_RAPIDO',
                          mentality: 'DEFENSIVO',
                          pressure: 'BAIXA',
                          defensiveLine: 'RECUADA',
                          passingStyle: 'LONGO',
                          attackFocus: 'COUNTER',
                        },
                      },
                      {
                        id: 'WINGS',
                        label: 'Pelos Lados',
                        patch: {
                          playStyle: 'ALAS_OFENSIVOS',
                          mentality: 'OFENSIVO',
                          pressure: 'MEDIA',
                          defensiveLine: 'EQUILIBRADA',
                          passingStyle: 'MISTO',
                          attackFocus: 'LEFT',
                        },
                      },
                      {
                        id: 'LOCK',
                        label: 'Cadeado',
                        patch: {
                          playStyle: 'LINHA_BAIXA',
                          mentality: 'RETRANCA',
                          pressure: 'BAIXA',
                          defensiveLine: 'RECUADA',
                          passingStyle: 'LONGO',
                          attackFocus: 'COUNTER',
                        },
                      },
                      {
                        id: 'BALANCED',
                        label: 'Equilibrado',
                        patch: {
                          playStyle: 'POSSE_DE_BOLA',
                          mentality: 'EQUILIBRADO',
                          pressure: 'MEDIA',
                          defensiveLine: 'EQUILIBRADA',
                          passingStyle: 'CURTO',
                          attackFocus: 'BALANCED',
                        },
                      },
                    ] as { id: string; label: string; patch: Partial<TeamTactics> }[]
                  ).map((preset) => {
                    const active =
                      userTeamState.tactics.playStyle === preset.patch.playStyle &&
                      userTeamState.tactics.mentality === preset.patch.mentality;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => updateUserTactics(preset.patch)}
                        className={`min-h-[36px] px-2 rounded-xl text-[11px] font-extrabold border transition-colors ${
                          active
                            ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                            : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Big Mobile-First Tab Bar */}
              <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-xl">
                {(
                  [
                    { id: 'TACTICS', label: 'Tática' },
                    { id: 'INSTR', label: 'Individuais' },
                    {
                      id: 'SUBS',
                      label: isFutsalMatch
                        ? `Trocas (${userTeamState.subsUsed})`
                        : `Trocas (${userTeamState.subsUsed}/5)`,
                    },
                    { id: 'SET_PIECES', label: 'Bola Parada' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setPanelTab(t.id)}
                    className={`min-h-[42px] px-1.5 rounded-lg text-[11px] font-extrabold transition-colors leading-tight ${
                      panelTab === t.id
                        ? 'bg-emerald-600 text-white shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              {assistantHint && (
                <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-extrabold text-emerald-950">{assistantHint.title}</p>
                    <p className="text-emerald-800 text-[11px]">{assistantHint.detail}</p>
                  </div>
                  <button
                    type="button"
                    onClick={assistantHint.onApply}
                    className="min-h-[38px] px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs whitespace-nowrap shrink-0"
                  >
                    {assistantHint.actionLabel}
                  </button>
                </div>
              )}

              {panelTab === 'TACTICS' && (
                <div className="space-y-4 text-xs">
                  {/* 1-Tap Formation Grid */}
                  <div>
                    <p className="font-bold text-slate-700 mb-2">Formação (1 toque)</p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                      {formationsList.map((f) => {
                        const active =
                          normalizeFormationForTeamSize(
                            userTeamState.tactics.formation,
                            teamSizeForMatch
                          ) === f;
                        return (
                          <button
                            key={f}
                            type="button"
                            onClick={() => updateUserTactics({ formation: f })}
                            className={`min-h-[44px] px-2.5 py-2 rounded-xl font-bold text-xs text-center border transition-colors ${
                              active
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40'
                            }`}
                          >
                            {f.replace(' (Futsal)', '')}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 1-Tap Strategy Grid */}
                  <div>
                    <p className="font-bold text-slate-700 mb-2">
                      {isFutsalMatch ? 'Estratégia Futsal (1 toque)' : 'Estratégia de Jogo (1 toque)'}
                    </p>
                    <div className="grid grid-cols-2 gap-2">
                      {playStylesList.map((st) => {
                        const active = userTeamState.tactics.playStyle === st.id;
                        return (
                          <button
                            key={st.id}
                            type="button"
                            onClick={() => updateUserTactics({ playStyle: st.id })}
                            className={`min-h-[44px] px-3 py-2 rounded-xl font-bold text-xs text-left border transition-colors ${
                              active
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300 hover:bg-emerald-50/40'
                            }`}
                          >
                            {st.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* 1-Tap Mentality Row */}
                  <div>
                    <p className="font-bold text-slate-700 mb-2">Mentalidade</p>
                    <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                      {(
                        [
                          { id: 'RETRANCA', label: 'Retranca' },
                          { id: 'DEFENSIVO', label: 'Defensivo' },
                          { id: 'EQUILIBRADO', label: 'Equilibrado' },
                          { id: 'OFENSIVO', label: 'Ofensivo' },
                          { id: 'ULTRAOFENSIVO', label: 'Tudo ou Nada' },
                        ] as { id: Mentality; label: string }[]
                      ).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => updateUserTactics({ mentality: m.id })}
                          className={`min-h-[44px] px-2 py-2 rounded-xl font-bold text-[11px] leading-tight border transition-colors ${
                            userTeamState.tactics.mentality === m.id
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Pressure & Defensive Line */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="font-bold text-slate-700 mb-1.5">Pressão</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['BAIXA', 'MEDIA', 'ALTA'] as PressureLevel[]).map((pr) => (
                          <button
                            key={pr}
                            type="button"
                            onClick={() => updateUserTactics({ pressure: pr })}
                            className={`min-h-[44px] rounded-xl font-bold border transition-colors ${
                              userTeamState.tactics.pressure === pr
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {pr === 'BAIXA' ? 'Baixa' : pr === 'MEDIA' ? 'Média' : 'Alta'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="font-bold text-slate-700 mb-1.5">
                        {isFutsalMatch ? 'Altura da Marcação' : 'Linha Defensiva'}
                      </p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['RECUADA', 'EQUILIBRADA', 'ADIANTADA'] as DefensiveLine[]).map(
                          (dl) => (
                            <button
                              key={dl}
                              type="button"
                              onClick={() => updateUserTactics({ defensiveLine: dl })}
                              className={`min-h-[44px] px-1.5 rounded-xl font-bold text-[11px] leading-tight border transition-colors ${
                                userTeamState.tactics.defensiveLine === dl
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {uiLabels.defensiveLines[dl]}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Passing & Attack Focus */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="font-bold text-slate-700 mb-1.5">Estilo de Passe</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['CURTO', 'MISTO', 'LONGO'] as PassingStyle[]).map((ps) => (
                          <button
                            key={ps}
                            type="button"
                            onClick={() => updateUserTactics({ passingStyle: ps })}
                            className={`min-h-[44px] rounded-xl font-bold border transition-colors ${
                              userTeamState.tactics.passingStyle === ps
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                            }`}
                          >
                            {ps === 'CURTO' ? 'Curto' : ps === 'MISTO' ? 'Misto' : 'Longo'}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <p className="font-bold text-slate-700 mb-1.5">Direção de Ataque</p>
                      <div className="grid grid-cols-3 gap-1.5">
                        {(['BALANCED', 'LEFT', 'RIGHT', 'CENTER', 'COUNTER'] as AttackFocus[]).map(
                          (af) => (
                            <button
                              key={af}
                              type="button"
                              onClick={() => updateUserTactics({ attackFocus: af })}
                              className={`min-h-[40px] px-1.5 rounded-xl font-bold text-[10px] leading-tight border transition-colors ${
                                (userTeamState.tactics.attackFocus || 'BALANCED') === af
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {uiLabels.attackFocus[af]}
                            </button>
                          )
                        )}
                      </div>
                    </div>
                  </div>

                  {isFutsalMatch && (
                    <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-3.5 py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-extrabold text-amber-950">
                          Goleiro-Linha (5x4)
                        </p>
                        <p className="text-[11px] text-amber-900">
                          5º jogador no ataque; gol fica aberto na perda.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          updateUserTactics({
                            flyingGoalkeeper: !userTeamState.tactics.flyingGoalkeeper,
                          })
                        }
                        className={`min-h-[44px] px-3.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                          userTeamState.tactics.flyingGoalkeeper
                            ? 'bg-amber-500 text-slate-950 shadow-xs'
                            : 'bg-white border border-amber-300 text-amber-900 hover:bg-amber-100'
                        }`}
                      >
                        {userTeamState.tactics.flyingGoalkeeper ? 'Ativo (5x4)' : 'Ativar 5x4'}
                      </button>
                    </div>
                  )}

                  {/* Collapsible Anti-Opponent Live Controls */}
                  <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 overflow-hidden">
                    <button
                      type="button"
                      onClick={() => setShowAntiRival((v) => !v)}
                      className="w-full min-h-[44px] px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-slate-100/60 transition-colors"
                    >
                      <span className="text-xs font-extrabold text-slate-900">
                        Marcação Individual & Plano Anti-{oppTeamState.club.identity.sigla}
                      </span>
                      {showAntiRival ? (
                        <ChevronUp className="w-4 h-4 text-slate-500" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500" />
                      )}
                    </button>

                    {showAntiRival && (() => {
                      const livePlan: OpponentTacticalPlan =
                        userTeamState.tactics.opponentPlan || {};
                      const oppOnPitch = oppTeamState.onPitchIds
                        .map((id) =>
                          id ? oppTeamState.club.players.find((p) => p.id === id) : undefined
                        )
                        .filter((p): p is Player => Boolean(p))
                        .filter((p) => p.position !== 'GOL')
                        .sort((a, b) => b.ovr - a.ovr)
                        .slice(0, 3);
                      const userOutfield = userTeamState.onPitchIds
                        .map((id) =>
                          id ? userTeamState.club.players.find((p) => p.id === id) : undefined
                        )
                        .filter((p): p is Player => Boolean(p))
                        .filter((p) => p.position !== 'GOL');

                      const updatePlan = (patch: Partial<OpponentTacticalPlan>) => {
                        updateUserTactics({
                          opponentPlan: {
                            ...livePlan,
                            ...patch,
                          },
                        });
                      };

                      const toggleLiveMark = (
                        targetId: string,
                        mode: 'FREE' | 'PRESS' | 'HARD'
                      ) => {
                        const marks = [...(livePlan.manMarks || [])];
                        const hardSet = new Set(livePlan.hardTacklePlayerIds || []);
                        const existing = marks.find((m) => m.targetPlayerId === targetId);

                        if (mode === 'FREE') {
                          hardSet.delete(targetId);
                          updatePlan({
                            manMarks: marks.filter((m) => m.targetPlayerId !== targetId),
                            hardTacklePlayerIds: Array.from(hardSet),
                          });
                          return;
                        }

                        const fallbackMarker = [...userOutfield].sort(
                          (a, b) => b.stats.def + b.stats.fis - (a.stats.def + a.stats.fis)
                        )[0];
                        const markerId =
                          existing?.markerPlayerId ||
                          userOutfield.find(
                            (u) => !marks.some((m) => m.markerPlayerId === u.id)
                          )?.id ||
                          fallbackMarker?.id;

                        if (mode === 'HARD') hardSet.add(targetId);
                        else hardSet.delete(targetId);

                        let nextMarks = marks.filter((m) => m.targetPlayerId !== targetId);
                        if (markerId) {
                          nextMarks = nextMarks.filter((m) => m.markerPlayerId !== markerId);
                          nextMarks.push({
                            markerPlayerId: markerId,
                            targetPlayerId: targetId,
                            intensity: mode === 'HARD' ? 'HARD_TACKLE' : 'PRESS_ALL_GAME',
                          });
                        }
                        updatePlan({
                          manMarks: nextMarks,
                          hardTacklePlayerIds: Array.from(hardSet),
                        });
                      };

                      return (
                        <div className="px-3.5 pb-3.5 pt-1 space-y-3 border-t border-slate-200/80">
                          {oppOnPitch.length > 0 && (
                            <div className="space-y-1.5">
                              <p className="text-[11px] font-semibold text-slate-500">
                                Marcar Destaques do Rival
                              </p>
                              {oppOnPitch.map((op) => {
                                const rule = livePlan.manMarks?.find(
                                  (m) => m.targetPlayerId === op.id
                                );
                                const isHard =
                                  rule?.intensity === 'HARD_TACKLE' ||
                                  Boolean(livePlan.hardTacklePlayerIds?.includes(op.id));
                                const mode: 'FREE' | 'PRESS' | 'HARD' = isHard
                                  ? 'HARD'
                                  : rule
                                  ? 'PRESS'
                                  : 'FREE';
                                const markerName = rule
                                  ? userOutfield.find((u) => u.id === rule.markerPlayerId)
                                      ?.shortName
                                  : null;
                                return (
                                  <div
                                    key={op.id}
                                    className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-xl border border-slate-200/80 px-2.5 py-2"
                                  >
                                    <div className="min-w-0">
                                      <p className="text-xs font-bold text-slate-900 truncate">
                                        {op.shortName} ({op.position} · {op.ovr})
                                      </p>
                                      {markerName && (
                                        <p className="text-[10px] font-semibold text-emerald-700">
                                          Marcado por {markerName}
                                        </p>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => toggleLiveMark(op.id, 'FREE')}
                                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold ${
                                          mode === 'FREE'
                                            ? 'bg-slate-800 text-white'
                                            : 'bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        Livre
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => toggleLiveMark(op.id, 'PRESS')}
                                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold ${
                                          mode === 'PRESS'
                                            ? 'bg-emerald-600 text-white'
                                            : 'bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        Colar
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => toggleLiveMark(op.id, 'HARD')}
                                        className={`min-h-[34px] px-2.5 rounded-lg text-[11px] font-bold ${
                                          mode === 'HARD'
                                            ? 'bg-rose-600 text-white'
                                            : 'bg-slate-100 text-slate-700'
                                        }`}
                                      >
                                        Firme
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label
                                htmlFor="live-lock-channel"
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                              >
                                Fechar Setor
                              </label>
                              <select
                                id="live-lock-channel"
                                value={livePlan.lockChannel || 'NONE'}
                                onChange={(e) =>
                                  updatePlan({ lockChannel: e.target.value as ChannelLock })
                                }
                                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
                              >
                                <option value="NONE">{uiLabels.channelLocks.NONE}</option>
                                <option value="LEFT">{uiLabels.channelLocks.LEFT}</option>
                                <option value="CENTER">{uiLabels.channelLocks.CENTER}</option>
                                <option value="RIGHT">{uiLabels.channelLocks.RIGHT}</option>
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="live-shot-instruction"
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                              >
                                Finalização
                              </label>
                              <select
                                id="live-shot-instruction"
                                value={livePlan.shotInstruction || 'BALANCED'}
                                onChange={(e) =>
                                  updatePlan({
                                    shotInstruction: e.target.value as ShotInstruction,
                                  })
                                }
                                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
                              >
                                <option value="BALANCED">Equilibrado</option>
                                <option value="LONG_SHOTS">Chutar de Longe</option>
                                <option value="INSIDE_BOX">Entrar na Área</option>
                              </select>
                            </div>

                            <div>
                              <label
                                htmlFor="live-tackle-intensity"
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                              >
                                Pegada Coletiva
                              </label>
                              <select
                                id="live-tackle-intensity"
                                value={livePlan.tackleIntensity || 'NORMAL'}
                                onChange={(e) =>
                                  updatePlan({
                                    tackleIntensity: e.target.value as TeamTackleIntensity,
                                  })
                                }
                                className="w-full min-h-[40px] px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
                              >
                                <option value="CAUTIOUS">Cautelosa</option>
                                <option value="NORMAL">Normal</option>
                                <option value="HARD">Forte / Carrinhos</option>
                              </select>
                            </div>

                            {!isFutsalMatch && (
                              <div className="flex items-end">
                                <button
                                  type="button"
                                  onClick={() =>
                                    updatePlan({ offsideTrap: !livePlan.offsideTrap })
                                  }
                                  className={`w-full min-h-[40px] py-1.5 px-2.5 rounded-xl text-xs font-bold transition-colors whitespace-nowrap ${
                                    livePlan.offsideTrap
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-white border border-slate-200 text-slate-700'
                                  }`}
                                >
                                  Impedimento: {livePlan.offsideTrap ? 'Ativa' : 'Desligada'}
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}
                  </div>
                </div>
              )}

              {panelTab === 'INSTR' && (() => {
                const instrMap = userTeamState.tactics.playerInstructions || {};
                const starters = userTeamState.onPitchIds
                  .map((id) => (id ? userTeamState.club.players.find((p) => p.id === id) : undefined))
                  .filter((p): p is Player => Boolean(p))
                  .filter((p) => p.position !== 'GOL');

                return (
                  <div className="space-y-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-semibold text-slate-600">
                        Ajuste ordens individuais ou ative o Modo Craque ao vivo:
                      </p>
                      <button
                        type="button"
                        onClick={() =>
                          updateUserTactics({
                            playerInstructions: suggestIndividualInstructions(userTeamState.club),
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-extrabold shrink-0"
                      >
                        ⭐ Auto Craques
                      </button>
                    </div>

                    <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                      {starters.map((p) => {
                        const curId = instrMap[p.id] || 'NONE';
                        const sig = getSignatureStarInstruction(p);
                        return (
                          <div
                            key={p.id}
                            className="p-2.5 rounded-xl border border-slate-200 bg-slate-50/70 space-y-1.5"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-extrabold text-slate-900 truncate">
                                <span className="font-mono text-emerald-700 mr-1.5">{p.position}</span>
                                {p.shortName}
                                {sig.isNamedStar && (
                                  <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-200 text-amber-950 text-[9px] font-black">
                                    ⭐ CRAQUE
                                  </span>
                                )}
                              </span>
                              <span className="text-[10px] font-mono text-slate-500">OVR {p.ovr}</span>
                            </div>
                            <select
                              value={curId}
                              onChange={(e) =>
                                updateUserTactics({
                                  playerInstructions: {
                                    ...instrMap,
                                    [p.id]: e.target.value as PlayerInstructionId,
                                  },
                                })
                              }
                              className="w-full min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-xs font-bold text-slate-900"
                            >
                              <option value="NONE">Padrão da Posição</option>
                              <option value="SIGNATURE_STAR">⭐ {sig.title}</option>
                              {PLAYER_INSTRUCTION_CATALOG.filter((c) => c.id !== 'NONE').map((c) => (
                                <option key={c.id} value={c.id}>
                                  {c.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })()}

              {panelTab === 'SET_PIECES' && (
                <div className="space-y-4 text-xs">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1.5 inline-flex items-center gap-1">
                      <Target className="w-3.5 h-3.5 text-emerald-700" />
                      Cobrador Oficial (Faltas, Escanteios & Pênaltis)
                    </label>
                    <select
                      value={userTeamState.tactics.setPieceTakerId || ''}
                      onChange={(e) =>
                        updateUserTactics({ setPieceTakerId: e.target.value || undefined })
                      }
                      className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-200 font-bold text-slate-900 bg-white"
                    >
                      <option value="">Automático (Melhor FIN + PAS em campo)</option>
                      {userTeamState.onPitchIds
                        .map((id) =>
                          id ? userTeamState.club.players.find((p) => p.id === id) : undefined
                        )
                        .filter((p): p is Player => Boolean(p))
                        .filter((p) => p.position !== 'GOL')
                        .map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.shortName} ({p.position}) · FIN {p.stats.fin} · PAS {p.stats.pas}
                          </option>
                        ))}
                    </select>
                  </div>

                  <div>
                    <p className="font-bold text-slate-700 mb-2 inline-flex items-center gap-1">
                      <Flag className="w-3.5 h-3.5 text-emerald-700" />
                      Estratégia em Escanteios & Faltas
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(['NORMAL', 'AERIAL', 'SHORT'] as SetPieceMode[]).map((modeId) => (
                        <button
                          key={modeId}
                          type="button"
                          onClick={() => updateUserTactics({ setPieceMode: modeId })}
                          className={`min-h-[46px] py-2 px-2 rounded-xl font-bold text-xs leading-tight border transition-colors ${
                            (userTeamState.tactics.setPieceMode || 'NORMAL') === modeId
                              ? 'bg-emerald-600 border-emerald-600 text-white'
                              : 'bg-slate-50 border-slate-200 text-slate-700'
                          }`}
                        >
                          {uiLabels.setPieceModes[modeId]}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {panelTab === 'SUBS' && (
                <div className="space-y-3 text-xs">
                  {quickSubSuggestion && selectedSubOutIdx === null && (
                    <button
                      type="button"
                      onClick={() =>
                        handleUserSub(quickSubSuggestion.inPlayer.id, quickSubSuggestion.outIndex)
                      }
                      className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-between gap-2 text-left transition-colors"
                    >
                      <div className="min-w-0">
                        <p className="font-extrabold flex items-center gap-1.5">
                          <Zap className="w-3.5 h-3.5 shrink-0" />
                          Troca Rápida (1 toque)
                        </p>
                        <p className="text-[11px] text-emerald-100 truncate">
                          Sai {quickSubSuggestion.outPlayer.shortName} ({quickSubSuggestion.outEnergy}%) → Entra{' '}
                          {quickSubSuggestion.inPlayer.shortName} ({quickSubSuggestion.inPlayer.ovr})
                        </p>
                      </div>
                      <ArrowLeftRight className="w-4 h-4 shrink-0" />
                    </button>
                  )}

                  <p className="text-slate-600 font-medium">
                    {selectedSubOutIdx === null
                      ? 'Toque em quem sai:'
                      : 'Toque no reserva que entra:'}
                  </p>

                  {selectedSubOutIdx === null ? (
                    <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                      {userTeamState.onPitchIds.map((pid, idx) => {
                        if (!pid) {
                          return (
                            <div
                              key={`empty-${idx}`}
                              className="px-3 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 font-bold"
                            >
                              Vaga {idx + 1} · {isFutsalMatch ? 'Expulso (2 min)' : 'Expulso'}
                            </div>
                          );
                        }
                        const p = userTeamState.club.players.find((pl) => pl.id === pid);
                        if (!p) return null;
                        const en = Math.round(userTeamState.liveEnergy[pid] ?? 85);
                        const ylw = userTeamState.yellowCards[pid] ?? 0;
                        const inj = userTeamState.injuredIds[pid];
                        return (
                          <button
                            key={pid}
                            type="button"
                            disabled={!isFutsalMatch && userTeamState.subsUsed >= 5}
                            onClick={() => setSelectedSubOutIdx(idx)}
                            className="w-full min-h-[50px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:border-emerald-300 hover:bg-emerald-50/30 text-left disabled:opacity-50 transition-colors"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="font-mono font-extrabold text-emerald-800 bg-emerald-50 px-2 py-1 rounded-lg text-[11px] shrink-0">
                                {p.position}
                              </span>
                              <div className="min-w-0">
                                <p className="font-extrabold text-slate-900 truncate flex items-center gap-1.5">
                                  <span>{p.shortName}</span>
                                  {ylw > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-300 text-slate-950 text-[10px] font-extrabold">
                                      CA
                                    </span>
                                  )}
                                  {inj && <AlertTriangle className="w-3.5 h-3.5 text-rose-600 shrink-0" />}
                                </p>
                                <div className="w-24 h-1.5 rounded-full bg-slate-100 mt-1 overflow-hidden">
                                  <div
                                    className={`h-full ${
                                      en > 65 ? 'bg-emerald-500' : en > 42 ? 'bg-amber-500' : 'bg-rose-500'
                                    }`}
                                    style={{ width: `${en}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                            <span
                              className={`font-mono font-extrabold tabular-nums shrink-0 ${
                                en > 65
                                  ? 'text-emerald-700'
                                  : en > 42
                                  ? 'text-amber-600'
                                  : 'text-rose-600'
                              }`}
                            >
                              {en}%
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <button
                        type="button"
                        onClick={() => setSelectedSubOutIdx(null)}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-emerald-700 font-extrabold inline-flex items-center gap-1.5"
                      >
                        ← Escolher outro titular
                      </button>
                      <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                        <BenchPickerList
                          team={userTeamState}
                          outIdx={selectedSubOutIdx}
                          teamSize={teamSizeForMatch}
                          onPick={(bid) => handleUserSub(bid)}
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* On Mobile, Stats show cleanly below Tactical Deck */}
          <div className="xl:hidden">
            <MatchStatsCard
              matchState={matchState}
              homePossPct={homePossPct}
              awayPossPct={awayPossPct}
              isFutsalMatch={isFutsalMatch}
            />
          </div>

          {/* Opponent Live Readout (Shows only what is currently live — halftime edits hidden until 2nd half!) */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                <Cpu className="w-4 h-4 text-emerald-700" />
                Tática do Adversário ({oppTeamState.club.identity.sigla})
              </h4>
              <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                {isFutsalMatch
                  ? `Trocas: ${oppTeamState.subsUsed}`
                  : `Trocas: ${oppTeamState.subsUsed}/5`}
              </span>
            </div>
            <p className="text-xs text-slate-600 leading-relaxed">
              {oppTeamState.tactics.formation} ·{' '}
              {playStylesList.find((s) => s.id === oppTeamState.tactics.playStyle)?.name ||
                oppTeamState.tactics.playStyle}{' '}
              · {oppTeamState.tactics.mentality} · Pressão {oppTeamState.tactics.pressure} ·{' '}
              {describeTeamTactics(oppTeamState.tactics, teamSizeForMatch).focusLabel}
              {oppTeamState.tactics.flyingGoalkeeper ? ' · Goleiro-Linha (5x4)' : ''}
            </p>
            {oppTeamState.lastAiDecision && (
              <p className="text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                {oppTeamState.lastAiDecision}
              </p>
            )}
          </section>

          {/* Live Match Log */}
          <section className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
            <h3 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
              <Shield className="w-4 h-4 text-emerald-700" />
              Lance a Lance
            </h3>
            <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
              {matchState.events.map((ev, idx) => {
                const styleClass =
                  ev.type === 'GOAL'
                    ? 'bg-emerald-50 border border-emerald-200 text-emerald-950 font-bold'
                    : ev.type === 'RED' || ev.type === 'INJURY' || ev.type === 'TEN_METER'
                    ? 'bg-rose-50 border border-rose-200 text-rose-900 font-semibold'
                    : ev.type === 'YELLOW' ||
                      ev.type === 'PENALTY' ||
                      ev.type === 'SHOOTOUT' ||
                      ev.type === 'OFFSIDE' ||
                      ev.type === 'FOUL'
                    ? 'bg-amber-50 border border-amber-200 text-amber-950 font-semibold'
                    : ev.type === 'HALFTIME'
                    ? 'bg-emerald-50/70 border border-emerald-200 text-emerald-900 font-bold'
                    : 'bg-slate-50 text-slate-700';
                return (
                  <div
                    key={idx}
                    className={`flex items-start gap-2.5 text-xs p-2.5 rounded-xl ${styleClass}`}
                  >
                    <span className="font-mono font-bold text-slate-500 w-8 shrink-0 tabular-nums">
                      {ev.minute}'
                    </span>
                    <span>{ev.description}</span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>

      {/* HALFTIME PAUSE OVERLAY MODAL (Opens smoothly over live match at 45' or 20', closes automatically on return) */}
      {isHalftime && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Intervalo da Partida"
        >
          <div className="w-full sm:max-w-2xl max-h-[92dvh] bg-white rounded-t-3xl sm:rounded-3xl shadow-2xl border border-slate-200 flex flex-col overflow-hidden">
            {/* Emerald Halftime Header with Scoreboard & Countdown */}
            <div className="bg-gradient-to-r from-[#064E3B] via-[#065F46] to-[#047857] text-white px-4 sm:px-6 py-4 space-y-3 shrink-0">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-200">
                    Intervalo · {halftimeLabelMin}' Jogados
                  </p>
                  <h2 className="text-lg sm:text-xl font-extrabold">
                    Ajustes para o 2º Tempo
                  </h2>
                </div>

                <div className="flex items-center gap-2 bg-white/15 border border-white/20 rounded-2xl px-3.5 py-2 shrink-0">
                  <Clock className="w-4 h-4 text-emerald-200" />
                  <span className="text-xl font-mono font-extrabold tabular-nums">
                    {halftimeSecondsLeft}s
                  </span>
                </div>
              </div>

              {/* Compact Scoreboard inside Overlay */}
              <div className="grid grid-cols-3 items-center bg-black/20 rounded-2xl px-3.5 py-2.5 gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <ClubCrest identity={homeClub.identity} size={32} />
                  <span className="text-xs sm:text-sm font-extrabold truncate">
                    {homeClub.identity.shortName}
                  </span>
                </div>
                <div className="text-center font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                  {matchState.homeGoals} <span className="text-emerald-300/70">x</span>{' '}
                  {matchState.awayGoals}
                </div>
                <div className="flex items-center justify-end gap-2 min-w-0 text-right">
                  <span className="text-xs sm:text-sm font-extrabold truncate">
                    {awayClub.identity.shortName}
                  </span>
                  <ClubCrest identity={awayClub.identity} size={32} />
                </div>
              </div>

              {/* Managers Readiness + Hidden Changes Guarantee */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-3">
                  <span className="inline-flex items-center gap-1 font-bold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        homeHalftimeReady ? 'bg-emerald-300' : 'bg-amber-300'
                      }`}
                    />
                    {homeClub.identity.sigla}:{' '}
                    {homeHalftimeReady ? 'Confirmado' : 'Ajustando'}
                  </span>
                  <span className="inline-flex items-center gap-1 font-bold">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        awayHalftimeReady ? 'bg-emerald-300' : 'bg-amber-300'
                      }`}
                    />
                    {awayClub.identity.sigla}:{' '}
                    {awayHalftimeReady ? 'Confirmado' : 'Ajustando'}
                  </span>
                </div>

                {!isOnlineRoom && userPlays && !oppHalftimeReady && (
                  <button
                    type="button"
                    onClick={() => setOppHalftimeReady(true)}
                    className="px-2.5 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-white font-bold transition-colors"
                  >
                    Simular Rival Pronto
                  </button>
                )}
              </div>
            </div>

            {/* Privacy Banner */}
            <div className="bg-emerald-50 border-b border-emerald-100 px-4 sm:px-6 py-2 flex items-center justify-between gap-2 text-xs text-emerald-900 shrink-0">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <EyeOff className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                Oculto ao rival até o 2º tempo iniciar.
              </span>
              {(stagedSubsCount > 0 ||
                Boolean(userHalftimeDraft.pepTalk) ||
                Boolean(
                  userHalftimeDraft.tacticsPatch &&
                    Object.keys(userHalftimeDraft.tacticsPatch).length > 0
                )) && (
                <button
                  type="button"
                  onClick={() => {
                    setUserHalftimeDraft({});
                    setHalftimeSubOutIdx(null);
                  }}
                  className="inline-flex items-center gap-1 text-emerald-800 font-extrabold hover:underline shrink-0"
                >
                  <RotateCcw className="w-3 h-3" />
                  Desfazer
                </button>
              )}
            </div>

            {/* Halftime Tabs */}
            {userPlays ? (
              <>
                <div className="px-4 sm:px-6 pt-3 pb-2 bg-white border-b border-slate-100 shrink-0">
                  <div className="grid grid-cols-3 gap-2 p-1 bg-slate-100 rounded-xl">
                    {(
                      [
                        { id: 'FORMATION', label: 'Formação' },
                        { id: 'TACTICS', label: 'Tática' },
                        {
                          id: 'SUBS',
                          label:
                            stagedSubsCount > 0
                              ? `Trocas (+${stagedSubsCount})`
                              : 'Substituições',
                        },
                      ] as const
                    ).map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setHalftimeTab(t.id)}
                        className={`min-h-[44px] px-2 rounded-lg text-xs font-extrabold transition-colors ${
                          halftimeTab === t.id
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Scrollable Body */}
                <div className="p-4 sm:p-6 overflow-y-auto space-y-4 text-xs flex-1">
                  {/* Preleção no Intervalo */}
                  <div className="rounded-xl border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <p className="font-extrabold text-emerald-950 inline-flex items-center gap-1.5">
                        <Megaphone className="w-3.5 h-3.5 text-emerald-700" />
                        Preleção no Vestiário
                      </p>
                      <span className="text-[11px] font-semibold text-emerald-800">
                        Bônus para o 2º tempo
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      {(
                        [
                          {
                            id: 'ENERGY_CALM',
                            title: 'Acalmar & Fôlego',
                            hint: '+6% Energia · -Nervosismo',
                          },
                          {
                            id: 'ALL_OUT_FIRE',
                            title: 'Raça Máxima!',
                            hint: '+10 Confiança ofensiva',
                          },
                          {
                            id: 'DEFENSE_FOCUS',
                            title: 'Foco Defensivo',
                            hint: '+6 Confiança · +Concentração',
                          },
                        ] as { id: HalftimePepTalkKind; title: string; hint: string }[]
                      ).map((talk) => {
                        const selected = userHalftimeDraft.pepTalk === talk.id;
                        return (
                          <button
                            key={talk.id}
                            type="button"
                            onClick={() =>
                              setUserHalftimeDraft((prev) => ({
                                ...prev,
                                pepTalk: prev.pepTalk === talk.id ? undefined : talk.id,
                              }))
                            }
                            className={`px-3 py-2 rounded-xl border text-left transition-colors ${
                              selected
                                ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                : 'bg-white border-emerald-200 text-slate-800 hover:border-emerald-400'
                            }`}
                          >
                            <p className="font-extrabold text-[11px]">{talk.title}</p>
                            <p
                              className={`text-[10px] mt-0.5 ${
                                selected ? 'text-emerald-100' : 'text-slate-500'
                              }`}
                            >
                              {talk.hint}
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  {halftimeTab === 'FORMATION' && (
                    <div className="space-y-3">
                      <p className="font-bold text-slate-700">
                        Escolha a formação para o 2º tempo:
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {formationsList.map((f) => {
                          const active =
                            normalizeFormationForTeamSize(
                              stagedTactics.formation,
                              teamSizeForMatch
                            ) === f;
                          return (
                            <button
                              key={f}
                              type="button"
                              onClick={() => updateHalftimeDraftTactics({ formation: f })}
                              className={`min-h-[50px] px-3 py-2.5 rounded-xl font-extrabold text-xs border transition-colors ${
                                active
                                  ? 'bg-emerald-600 border-emerald-600 text-white shadow-xs'
                                  : 'bg-white border-slate-200 text-slate-800 hover:border-emerald-300'
                              }`}
                            >
                              {f.replace(' (Futsal)', '')}
                            </button>
                          );
                        })}
                      </div>
                      <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-slate-600">
                        <strong className="text-slate-900">{stagedTactics.formation}:</strong>{' '}
                        {describeTeamTactics(stagedTactics, teamSizeForMatch).formationSummary}
                      </div>
                    </div>
                  )}

                  {halftimeTab === 'TACTICS' && (
                    <div className="space-y-4">
                      <div>
                        <p className="font-bold text-slate-700 mb-2">
                          {isFutsalMatch ? 'Estratégia Futsal' : 'Estilo de Jogo'}
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                          {playStylesList.map((st) => {
                            const active = stagedTactics.playStyle === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => updateHalftimeDraftTactics({ playStyle: st.id })}
                                className={`min-h-[44px] px-3 py-2 rounded-xl font-bold text-left border transition-colors ${
                                  active
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-white border-slate-200 text-slate-700 hover:border-emerald-300'
                                }`}
                              >
                                {st.name}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <p className="font-bold text-slate-700 mb-2">Mentalidade</p>
                        <div className="grid grid-cols-3 sm:grid-cols-5 gap-1.5">
                          {(
                            [
                              { id: 'RETRANCA', label: 'Retranca' },
                              { id: 'DEFENSIVO', label: 'Defensivo' },
                              { id: 'EQUILIBRADO', label: 'Equilibrado' },
                              { id: 'OFENSIVO', label: 'Ofensivo' },
                              { id: 'ULTRAOFENSIVO', label: 'Tudo ou Nada' },
                            ] as { id: Mentality; label: string }[]
                          ).map((m) => (
                            <button
                              key={m.id}
                              type="button"
                              onClick={() => updateHalftimeDraftTactics({ mentality: m.id })}
                              className={`min-h-[44px] px-2 rounded-xl font-bold text-[11px] border transition-colors ${
                                stagedTactics.mentality === m.id
                                  ? 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700'
                              }`}
                            >
                              {m.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <p className="font-bold text-slate-700 mb-1.5">Pressão</p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['BAIXA', 'MEDIA', 'ALTA'] as PressureLevel[]).map((pr) => (
                              <button
                                key={pr}
                                type="button"
                                onClick={() => updateHalftimeDraftTactics({ pressure: pr })}
                                className={`min-h-[44px] rounded-xl font-bold border ${
                                  stagedTactics.pressure === pr
                                    ? 'bg-emerald-600 border-emerald-600 text-white'
                                    : 'bg-slate-50 border-slate-200 text-slate-700'
                                }`}
                              >
                                {pr === 'BAIXA' ? 'Baixa' : pr === 'MEDIA' ? 'Média' : 'Alta'}
                              </button>
                            ))}
                          </div>
                        </div>

                        <div>
                          <p className="font-bold text-slate-700 mb-1.5">
                            {isFutsalMatch ? 'Altura da Marcação' : 'Linha Defensiva'}
                          </p>
                          <div className="grid grid-cols-3 gap-1.5">
                            {(['RECUADA', 'EQUILIBRADA', 'ADIANTADA'] as DefensiveLine[]).map(
                              (dl) => (
                                <button
                                  key={dl}
                                  type="button"
                                  onClick={() =>
                                    updateHalftimeDraftTactics({ defensiveLine: dl })
                                  }
                                  className={`min-h-[44px] px-1 rounded-xl font-bold text-[11px] border ${
                                    stagedTactics.defensiveLine === dl
                                      ? 'bg-emerald-600 border-emerald-600 text-white'
                                      : 'bg-slate-50 border-slate-200 text-slate-700'
                                  }`}
                                >
                                  {uiLabels.defensiveLines[dl]}
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      </div>

                      {isFutsalMatch && (
                        <div className="rounded-xl border border-amber-300 bg-amber-50/70 px-3.5 py-3 flex items-center justify-between gap-3">
                          <div>
                            <p className="font-extrabold text-amber-950">Goleiro-Linha (5x4)</p>
                            <p className="text-[11px] text-amber-900">
                              Começa o 2º tempo em superioridade ofensiva.
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              updateHalftimeDraftTactics({
                                flyingGoalkeeper: !stagedTactics.flyingGoalkeeper,
                              })
                            }
                            className={`min-h-[44px] px-3.5 rounded-xl font-extrabold whitespace-nowrap ${
                              stagedTactics.flyingGoalkeeper
                                ? 'bg-amber-500 text-slate-950'
                                : 'bg-white border border-amber-300 text-amber-900'
                            }`}
                          >
                            {stagedTactics.flyingGoalkeeper ? 'Ativo (5x4)' : 'Ativar 5x4'}
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  {halftimeTab === 'SUBS' && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <p className="font-bold text-slate-700">
                          {halftimeSubOutIdx === null
                            ? 'Toque em quem sai para o 2º tempo:'
                            : 'Toque no reserva que vai entrar:'}
                        </p>
                        <span className="font-mono font-bold text-emerald-700 tabular-nums">
                          {isFutsalMatch
                            ? `Trocas: ${stagedPreview.team.subsUsed}`
                            : `Usadas: ${stagedPreview.team.subsUsed}/5`}
                        </span>
                      </div>

                      {halftimeSubOutIdx === null ? (
                        <div className="space-y-2">
                          {stagedPreview.team.onPitchIds.map((pid, idx) => {
                            if (!pid) return null;
                            const p = stagedPreview.team.club.players.find(
                              (pl) => pl.id === pid
                            );
                            if (!p) return null;
                            const en = Math.min(
                              96,
                              Math.round((stagedPreview.team.liveEnergy[pid] ?? 80) + 10)
                            );
                            const ylw = stagedPreview.team.yellowCards[pid] ?? 0;
                            const isQueuedIn = Boolean(
                              userHalftimeDraft.substitutions?.some((s) => s.inPlayerId === pid)
                            );
                            return (
                              <button
                                key={`${pid}-${idx}`}
                                type="button"
                                disabled={!isFutsalMatch && stagedPreview.team.subsUsed >= 5}
                                onClick={() => setHalftimeSubOutIdx(idx)}
                                className={`w-full min-h-[50px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-left disabled:opacity-50 ${
                                  isQueuedIn
                                    ? 'border-emerald-400 bg-emerald-50/50'
                                    : 'border-slate-200 bg-white hover:border-emerald-300'
                                }`}
                              >
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <span className="font-mono font-extrabold text-emerald-800 bg-emerald-50 px-2 py-1 rounded-lg text-[11px] shrink-0">
                                    {p.position}
                                  </span>
                                  <span className="font-extrabold text-slate-900 truncate">
                                    {p.shortName}
                                  </span>
                                  {isQueuedIn && (
                                    <span className="px-1.5 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold">
                                      Entra 2ºT
                                    </span>
                                  )}
                                  {ylw > 0 && (
                                    <span className="px-1.5 py-0.5 rounded bg-amber-300 text-slate-950 text-[10px] font-extrabold">
                                      CA
                                    </span>
                                  )}
                                </div>
                                <span
                                  className={`font-mono font-extrabold tabular-nums ${
                                    en > 70 ? 'text-emerald-700' : 'text-amber-600'
                                  }`}
                                >
                                  {en}%
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <button
                            type="button"
                            onClick={() => setHalftimeSubOutIdx(null)}
                            className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-slate-50 text-emerald-700 font-extrabold"
                          >
                            ← Voltar para titulares
                          </button>
                          <BenchPickerList
                            team={stagedPreview.team}
                            outIdx={halftimeSubOutIdx}
                            teamSize={teamSizeForMatch}
                            onPick={queueHalftimeSub}
                          />
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <div className="p-6 text-center text-sm text-slate-600">
                Os treinadores estão realizando ajustes de intervalo. O 2º tempo começa em{' '}
                <strong className="text-emerald-700 tabular-nums">{halftimeSecondsLeft}s</strong>.
              </div>
            )}

            {/* Sticky Bottom Confirm Action */}
            <div className="p-4 sm:px-6 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-3 shrink-0">
              {userPlays ? (
                <button
                  type="button"
                  onClick={() => setUserHalftimeReady(!userHalftimeReady)}
                  className={`w-full min-h-[50px] px-5 py-3 rounded-2xl text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors ${
                    userHalftimeReady
                      ? 'bg-emerald-100 text-emerald-900 border border-emerald-300'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white shadow-sm'
                  }`}
                >
                  <Check className="w-4 h-4" />
                  {userHalftimeReady
                    ? oppHalftimeReady
                      ? 'Iniciando 2º Tempo...'
                      : `Confirmado! Aguardando adversário (${halftimeSecondsLeft}s)`
                    : 'Confirmar e Voltar para o 2º Tempo'}
                </button>
              ) : isAuthorityMatch ? (
                <button
                  type="button"
                  onClick={commitHalftimeAndStartSecondHalf}
                  className="w-full min-h-[50px] px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-extrabold"
                >
                  Iniciar 2º Tempo Agora
                </button>
              ) : (
                <div className="w-full text-center text-xs font-bold text-slate-600 py-2">
                  Aguardando os treinadores retornarem para o 2º tempo ({halftimeSecondsLeft}s)...
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

interface BenchPickerListProps {
  team: TacticalMatchState['home'];
  outIdx: number;
  teamSize: 5 | 11;
  onPick: (playerId: string) => void;
}

const BenchPickerList: React.FC<BenchPickerListProps> = ({
  team,
  outIdx,
  teamSize,
  onPick,
}) => {
  const normalizedForm = normalizeFormationForTeamSize(team.tactics.formation, teamSize);
  const targetSlot = FORMATIONS[normalizedForm]?.[outIdx];
  const targetSlotLabel = targetSlot
    ? getSlotDisplayLabel(targetSlot, teamSize)
    : 'selecionada';
  const benchPlayers = team.benchIds
    .map((bid) => team.club.players.find((pl) => pl.id === bid))
    .filter((bp): bp is Player => Boolean(bp));
  const eligibleBench = benchPlayers.filter((bp) =>
    targetSlot
      ? canPlayerPlaySlot(bp, targetSlot, outIdx)
      : outIdx === 0
      ? bp.position === 'GOL'
      : bp.position !== 'GOL'
  );
  const incompatibleBench = benchPlayers.filter((bp) => !eligibleBench.includes(bp));

  if (benchPlayers.length === 0) {
    return (
      <p className="text-xs text-slate-500 bg-slate-50 border border-slate-200 rounded-xl px-3 py-2.5">
        Nenhum reserva disponível no banco.
      </p>
    );
  }

  return (
    <div className="space-y-2">
      {eligibleBench.length === 0 && (
        <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2.5">
          Nenhum reserva compatível com a vaga <strong>{targetSlotLabel}</strong>.
        </p>
      )}
      {eligibleBench.map((bp) => {
        const playable = getPlayerPlayablePositions(bp);
        const en = Math.round(team.liveEnergy[bp.id] ?? 92);
        return (
          <button
            key={bp.id}
            type="button"
            onClick={() => onPick(bp.id)}
            className="w-full min-h-[52px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 text-left transition-colors"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="font-mono font-extrabold text-emerald-800 bg-white border border-emerald-200 px-2 py-1 rounded-lg text-xs shrink-0 tabular-nums">
                {bp.ovr}
              </span>
              <div className="min-w-0">
                <p className="font-extrabold text-slate-900 truncate">{bp.name}</p>
                <p className="text-[11px] font-semibold text-emerald-800">
                  {bp.position}
                  {playable.length > 1 ? ` (${playable.slice(1).join('/')})` : ''} · Energia {en}%
                </p>
              </div>
            </div>
            <ArrowLeftRight className="w-4 h-4 text-emerald-700 shrink-0" />
          </button>
        );
      })}
      {incompatibleBench.map((bp) => (
        <div
          key={bp.id}
          className="w-full min-h-[46px] flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 opacity-60 text-left"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-mono font-bold text-slate-500 tabular-nums">{bp.ovr}</span>
            <span className="font-bold text-slate-400">{bp.position}</span>
            <span className="font-semibold text-slate-600 truncate">{bp.name}</span>
          </div>
          <span className="text-[10px] font-bold text-rose-600 shrink-0">
            {bp.position === 'ZAG'
              ? 'Só ZAG'
              : bp.position === 'GOL'
              ? 'Só GOL'
              : `Não faz ${targetSlot?.label ?? 'vaga'}`}
          </span>
        </div>
      ))}
    </div>
  );
};

interface MatchStatsCardProps {
  matchState: TacticalMatchState;
  homePossPct: number;
  awayPossPct: number;
  isFutsalMatch: boolean;
}

const MatchStatsCard: React.FC<MatchStatsCardProps> = ({
  matchState,
  homePossPct,
  awayPossPct,
  isFutsalMatch,
}) => (
  <section className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
    <h3 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
      <Activity className="w-4 h-4 text-emerald-700" />
      Estatísticas
    </h3>

    <div className="space-y-2 text-xs">
      <div className="flex justify-between font-bold text-slate-700 tabular-nums">
        <span>{homePossPct}%</span>
        <span className="text-slate-400">Posse de Bola</span>
        <span>{awayPossPct}%</span>
      </div>
      <div className="h-2 rounded-full bg-slate-100 overflow-hidden flex">
        <div className="bg-emerald-600 h-full" style={{ width: `${homePossPct}%` }} />
        <div className="bg-slate-700 h-full" style={{ width: `${awayPossPct}%` }} />
      </div>

      <div className="grid grid-cols-3 gap-y-2 pt-2 text-center font-mono tabular-nums">
        <span className="font-bold text-slate-900">
          {matchState.home.stats.shots} ({matchState.home.stats.shotsOnTarget})
        </span>
        <span className="font-sans text-slate-500">Chutes (No Gol)</span>
        <span className="font-bold text-slate-900">
          {matchState.away.stats.shots} ({matchState.away.stats.shotsOnTarget})
        </span>

        <span className="font-bold text-slate-900">{matchState.home.stats.saves}</span>
        <span className="font-sans text-slate-500">Defesas do Goleiro</span>
        <span className="font-bold text-slate-900">{matchState.away.stats.saves}</span>

        <span className="font-bold text-slate-900">
          {matchState.home.stats.passesAttempted > 0
            ? Math.round(
                (matchState.home.stats.passesCompleted /
                  matchState.home.stats.passesAttempted) *
                  100
              )
            : 100}
          %
        </span>
        <span className="font-sans text-slate-500">Precisão de Passes</span>
        <span className="font-bold text-slate-900">
          {matchState.away.stats.passesAttempted > 0
            ? Math.round(
                (matchState.away.stats.passesCompleted /
                  matchState.away.stats.passesAttempted) *
                  100
              )
            : 100}
          %
        </span>

        <span className="font-bold text-slate-900">{matchState.home.stats.foulsCommitted}</span>
        <span className="font-sans text-slate-500">Faltas</span>
        <span className="font-bold text-slate-900">{matchState.away.stats.foulsCommitted}</span>

        {isFutsalMatch ? (
          <>
            <span className="font-bold text-slate-900">
              {matchState.home.stats.foulsInHalf}/5 ({matchState.home.stats.tenMeterKicks})
            </span>
            <span className="font-sans text-slate-500">Faltas Tempo (10m)</span>
            <span className="font-bold text-slate-900">
              {matchState.away.stats.foulsInHalf}/5 ({matchState.away.stats.tenMeterKicks})
            </span>
          </>
        ) : (
          <>
            <span className="font-bold text-slate-900">{matchState.home.stats.offsides}</span>
            <span className="font-sans text-slate-500">Impedimentos</span>
            <span className="font-bold text-slate-900">{matchState.away.stats.offsides}</span>
          </>
        )}

        <span className="font-bold text-slate-900">
          {matchState.home.stats.yellowCards} / {matchState.home.stats.redCards}
        </span>
        <span className="font-sans text-slate-500">Cartões (CA / CV)</span>
        <span className="font-bold text-slate-900">
          {matchState.away.stats.yellowCards} / {matchState.away.stats.redCards}
        </span>
      </div>
    </div>
  </section>
);
