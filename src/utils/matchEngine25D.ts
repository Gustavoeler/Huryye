import {
  FORMATIONS,
  PLAY_STYLES,
  canPlayerPlaySlot,
  getPlayStylesForTeamSize,
  getTacticalUiLabels,
  normalizeFormationForTeamSize,
} from '../data/realPlayers';
import {
  AttackFocus,
  Club,
  DefensiveLine,
  FormationId,
  MatchEvent,
  Mentality,
  PassingStyle,
  Player,
  PlayerStats,
  PlayStyleId,
  PressureLevel,
  TeamTactics,
} from '../types/game';
import {
  evaluateSquadChemistry,
  evaluateTacticalMatchup,
  getPlayerPersonality,
  resolveEffectivePlayerInstruction,
  suggestIndividualInstructions,
} from './tacticsCoach';

export type MatchPhase =
  | 'KICKOFF'
  | 'BUILD_UP'
  | 'TRANSITION'
  | 'ATTACK_BOX'
  | 'CROSS_IN_BOX'
  | 'SET_PIECE_FREEKICK'
  | 'SET_PIECE_CORNER'
  | 'SET_PIECE_THROWIN'
  | 'PENALTY_KICK'
  | 'TEN_METER_KICK'
  | 'OFFSIDE'
  | 'GOAL_SCORED'
  | 'HALFTIME'
  | 'FULLTIME'
  | 'PENALTY_SHOOTOUT';

export type MotionKind =
  | 'KICKOFF'
  | 'PASS_FLIGHT'
  | 'DRIBBLE_RUN'
  | 'SETTLE_TOUCH'
  | 'TACKLE_CLASH'
  | 'INTERCEPT_CUT'
  | 'SHOT_FLIGHT'
  | 'CROSS_FLIGHT'
  | 'SET_PIECE';

export interface LiveTeamStats {
  shots: number;
  shotsOnTarget: number;
  saves: number;
  passesCompleted: number;
  passesAttempted: number;
  foulsCommitted: number;
  foulsInHalf: number;
  tenMeterKicks: number;
  offsides: number;
  corners: number;
  yellowCards: number;
  redCards: number;
  possessionTicks: number;
}

export interface LiveTeamState {
  club: Club;
  tactics: TeamTactics;
  onPitchIds: (string | null)[]; // 5 or 11 slots; null = ejected/empty
  benchIds: string[];
  subsUsed: number;
  liveEnergy: Record<string, number>;
  liveConfidence: Record<string, number>;
  liveNervousness: Record<string, number>;
  yellowCards: Record<string, number>;
  redCards: Record<string, boolean>;
  injuredIds: Record<string, boolean>;
  stats: LiveTeamStats;
  lastAiDecision?: string;
}

export interface ShootoutAttempt {
  round: number;
  teamSide: 'HOME' | 'AWAY';
  kickerName: string;
  gkName: string;
  scored: boolean;
  saved: boolean;
  targetCorner: 'LEFT' | 'CENTER' | 'RIGHT';
}

export interface FutsalRedCardPenalty {
  teamSide: 'HOME' | 'AWAY';
  slotIndex: number;
  restoreAtMinute: number;
}

export type RefereeStrictness = 'PERMISSIVO' | 'EQUILIBRADO' | 'RIGOROSO';

export type SidelineShoutKind =
  | 'PRESSURE'
  | 'CALM'
  | 'COUNTER'
  | 'ROAR'
  | 'SHOOT_ON_SIGHT'
  | 'LOCK_BOX';

export type BenchOrderKind =
  | 'BLITZ_PRESS'
  | 'BOX_CROSSES'
  | 'LONG_SHOTS_NOW'
  | 'LOCK_DEFENSE'
  | 'COUNTER_TRAP'
  | 'POSSESSION_CALM';

let nextMatchEventSeq = 1;

export interface FoulClashVisual {
  id: number;
  x: number;
  y: number;
  fouledPlayerId: string;
  fouledSide: 'HOME' | 'AWAY';
  isControversial: boolean;
  isCard: 'YELLOW' | 'RED' | 'NONE';
  protestLabel: string;
}

export interface ControversialMoment {
  id: number;
  kind: 'DOUBTFUL_PENALTY' | 'MISSED_FOUL' | 'HARSH_CARD';
  minute: number;
  x: number;
  y: number;
  headline: string;
  detail: string;
}

export interface TacticalMatchState {
  isFutsal: boolean;
  fullTimeMinutes: 40 | 90;
  half: 1 | 2;
  halftimeCompleted?: boolean;
  redCardPenalties: FutsalRedCardPenalty[];
  minuteFloat: number;
  phase: MatchPhase;
  possessionSide: 'HOME' | 'AWAY';
  carrierId: string | null;
  lastAssisterId: string | null;
  triangleReturnId: string | null;
  controlSettleTicks: number;
  lastDecisionKind: string;
  throwInSideY: 'TOP' | 'BOTTOM';
  // Kinematic state for locked 60 FPS continuous ball & player simulation
  motionKind: MotionKind;
  motionFromX: number;
  motionFromY: number;
  motionDurationSec: number;
  duelDefenderId: string | null;
  dribbleChainCount: number;
  postDribbleBoost: boolean;
  playerLivePos: Record<string, { x: number; y: number }>;
  ballX: number; // 0..1000
  ballY: number; // 0..600
  targetBallX: number;
  targetBallY: number;
  ballArcHeight: number;
  offsideLineHomeX?: number;
  offsideLineAwayX?: number;
  lastGoalSide?: 'HOME' | 'AWAY' | null;
  woodworkHitAt?: { x: number; y: number; side: 'LEFT' | 'RIGHT' } | null;
  shotVisualTarget?: {
    x: number;
    y: number;
    outcome: 'GOAL' | 'SAVE' | 'CORNER' | 'WOODWORK' | 'MISS';
  } | null;
  refereeStrictness: RefereeStrictness;
  refereeName: string;
  refereeErrors: number;
  lastShotPower?: number;
  lastShotAccuracy?: number;
  lastShotWasUser?: boolean;
  lastFoulClash?: FoulClashVisual | null;
  controversialMoment?: ControversialMoment | null;
  shoutBoost?: {
    side: 'HOME' | 'AWAY';
    kind: SidelineShoutKind;
    expiresAtMinute: number;
  } | null;
  activeBenchOrder?: {
    side: 'HOME' | 'AWAY';
    kind: BenchOrderKind;
    label: string;
    summary: string;
    expiresAtMinute: number;
  } | null;
  crowdMood: 'CALM' | 'ELECTRIC' | 'ANGRY_BOO' | 'TENSE';
  homeGoals: number;
  awayGoals: number;
  home: LiveTeamState;
  away: LiveTeamState;
  events: MatchEvent[];
  scorers: { clubId: string; playerId: string; assistId?: string }[];
  yellows: { clubId: string; playerId: string }[];
  reds: { clubId: string; playerId: string }[];
  injuries: { clubId: string; playerId: string }[];
  isKnockout: boolean;
  shootout: {
    active: boolean;
    finished: boolean;
    turnSide: 'HOME' | 'AWAY';
    homeScore: number;
    awayScore: number;
    homeAttempts: ShootoutAttempt[];
    awayAttempts: ShootoutAttempt[];
    winnerSide: 'HOME' | 'AWAY' | null;
  };
  lastActionLabel: string;
  aiLastCheckMinute: number;
}

export function effStat(
  player: Player,
  key: keyof PlayerStats,
  energy: number,
  morale: number,
  confidence = 68,
  nervousness = 14,
  injured = false
): number {
  const base = player.stats[key];
  const energyMult = 0.7 + (0.3 * Math.max(0, Math.min(100, energy))) / 100;
  const moraleMult = 0.94 + (0.06 * Math.max(0, Math.min(100, morale))) / 100;
  const confBoost = 1 + ((Math.max(0, Math.min(100, confidence)) - 60) / 100) * 0.09;
  const nervPenalty = 1 - (Math.max(0, Math.min(100, nervousness)) / 100) * 0.085;
  const injMult = injured ? (key === 'vel' ? 0.66 : 0.78) : 1;
  return base * energyMult * moraleMult * confBoost * nervPenalty * injMult;
}

export interface FormationProfile {
  label: string;
  summary: string;
  midfieldCtrl: number;
  centralShield: number;
  wingTransition: number;
  positionalAttack: number;
  boxAerialDef: number;
  flankVulnerability: number;
  twinStrikerSynergy: number;
  lateMidRunBonus: number;
  counterLaunchBonus: number;
  staminaMult: number;
}

export const FORMATION_PROFILES: Record<FormationId, FormationProfile> = {
  '4-3-3 Ofensivo': {
    label: '4-3-3 Ofensivo',
    summary: 'Pontas abertos e agressivos com 1 volante e 2 meias adiantados; forte pelos lados, deixa espaço atrás.',
    midfieldCtrl: 0.0,
    centralShield: -0.04,
    wingTransition: 0.16,
    positionalAttack: 0.12,
    boxAerialDef: -0.02,
    flankVulnerability: 0.11,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.05,
    counterLaunchBonus: 0.06,
    staminaMult: 1.05,
  },
  '4-4-2 Clássico': {
    label: '4-4-2 Clássico',
    summary: 'Duas linhas compactas de 4 com dupla de ataque; boa cobertura lateral e presença na área, exige fôlego no meio.',
    midfieldCtrl: 0.02,
    centralShield: 0.03,
    wingTransition: 0.04,
    positionalAttack: 0.03,
    boxAerialDef: 0.07,
    flankVulnerability: -0.06,
    twinStrikerSynergy: 0.14,
    lateMidRunBonus: 0.04,
    counterLaunchBonus: 0.05,
    staminaMult: 1.08,
  },
  '4-2-3-1': {
    label: '4-2-3-1',
    summary: 'Dupla de volantes protege a zaga com 3 meias armando atrás do centroavante; controle central e transição segura.',
    midfieldCtrl: 0.14,
    centralShield: 0.15,
    wingTransition: 0.05,
    positionalAttack: 0.09,
    boxAerialDef: 0.02,
    flankVulnerability: -0.03,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.08,
    counterLaunchBonus: 0.02,
    staminaMult: 1.01,
  },
  '3-5-2': {
    label: '3-5-2',
    summary: '3 zagueiros, 5 no meio com alas altos e dupla de ataque; domina posse, mas sofre nas costas dos alas.',
    midfieldCtrl: 0.16,
    centralShield: 0.09,
    wingTransition: 0.09,
    positionalAttack: 0.06,
    boxAerialDef: 0.09,
    flankVulnerability: 0.16,
    twinStrikerSynergy: 0.14,
    lateMidRunBonus: 0.06,
    counterLaunchBonus: 0.04,
    staminaMult: 1.09,
  },
  '5-3-2': {
    label: '5-3-2',
    summary: 'Linha de 5 atrás fecha a área contra cruzamentos e infiltrações, apostando em lançamentos para os 2 atacantes.',
    midfieldCtrl: -0.07,
    centralShield: 0.12,
    wingTransition: 0.02,
    positionalAttack: -0.06,
    boxAerialDef: 0.18,
    flankVulnerability: -0.15,
    twinStrikerSynergy: 0.12,
    lateMidRunBonus: 0.0,
    counterLaunchBonus: 0.13,
    staminaMult: 0.94,
  },
  '4-1-4-1': {
    label: '4-1-4-1',
    summary: '1 cabeça de área trava entrelinhas enquanto 4 meias fecham o bloco e chegam de surpresa pelos lados e centro.',
    midfieldCtrl: 0.08,
    centralShield: 0.17,
    wingTransition: 0.13,
    positionalAttack: 0.04,
    boxAerialDef: 0.05,
    flankVulnerability: -0.05,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.16,
    counterLaunchBonus: 0.06,
    staminaMult: 1.03,
  },
  '1-2-1 Losango (Futsal)': {
    label: '1-2-1 Losango (Futsal)',
    summary: 'Losango clássico com 1 fixo, 2 alas abertos e 1 pivô; amplitude, tabelas e bola na segunda trave.',
    midfieldCtrl: 0.12,
    centralShield: 0.04,
    wingTransition: 0.16,
    positionalAttack: 0.11,
    boxAerialDef: 0.02,
    flankVulnerability: 0.05,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.12,
    counterLaunchBonus: 0.1,
    staminaMult: 1.05,
  },
  '2-2 Quadrado (Futsal)': {
    label: '2-2 Quadrado (Futsal)',
    summary: 'Quadrado compacto com 2 fixos e dupla na frente; marcação por zona firme na entrada dos 6 metros.',
    midfieldCtrl: 0.02,
    centralShield: 0.12,
    wingTransition: 0.06,
    positionalAttack: 0.09,
    boxAerialDef: 0.12,
    flankVulnerability: 0.0,
    twinStrikerSynergy: 0.16,
    lateMidRunBonus: 0.05,
    counterLaunchBonus: 0.11,
    staminaMult: 1.02,
  },
  '3-1 Compacto (Futsal)': {
    label: '3-1 Compacto (Futsal)',
    summary: 'Linha de 3 fechando a quadra baixa e 1 pivô de referência para segurar o placar e girar no contra-ataque.',
    midfieldCtrl: -0.02,
    centralShield: 0.18,
    wingTransition: 0.04,
    positionalAttack: -0.02,
    boxAerialDef: 0.18,
    flankVulnerability: -0.12,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.04,
    counterLaunchBonus: 0.15,
    staminaMult: 0.94,
  },
  '4-0 Rodízio (Futsal)': {
    label: '4-0 Rodízio (Futsal)',
    summary: 'Quatro jogadores na linha em troca contínua de posições; máxima posse, pisadas e infiltrações surpresa.',
    midfieldCtrl: 0.16,
    centralShield: 0.05,
    wingTransition: 0.14,
    positionalAttack: 0.12,
    boxAerialDef: 0.04,
    flankVulnerability: 0.06,
    twinStrikerSynergy: 0.08,
    lateMidRunBonus: 0.16,
    counterLaunchBonus: 0.06,
    staminaMult: 1.08,
  },
  '1-1-2 Pressão (Futsal)': {
    label: '1-1-2 Pressão (Futsal)',
    summary: 'Encaixe agressivo com 1 fixo, 1 ala articulador e 2 atacantes na linha alta sufocando a saída rival.',
    midfieldCtrl: 0.04,
    centralShield: -0.08,
    wingTransition: 0.12,
    positionalAttack: 0.16,
    boxAerialDef: -0.06,
    flankVulnerability: 0.14,
    twinStrikerSynergy: 0.16,
    lateMidRunBonus: 0.12,
    counterLaunchBonus: 0.1,
    staminaMult: 1.1,
  },
  '2-1-1 (4+1)': {
    label: '2-1-1 (4+1)',
    summary: 'Dois defensores fixos, 1 armador central e 1 pivô; equilíbrio ideal para quadra de futsal.',
    midfieldCtrl: 0.08,
    centralShield: 0.1,
    wingTransition: 0.08,
    positionalAttack: 0.08,
    boxAerialDef: 0.08,
    flankVulnerability: 0.0,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.12,
    counterLaunchBonus: 0.08,
    staminaMult: 1.02,
  },
  '1-2-1 (4+1)': {
    label: '1-2-1 (4+1)',
    summary: 'Losango clássico com 1 fixo, 2 alas abertos e 1 pivô; amplitude e triangulações rápidas pelos lados.',
    midfieldCtrl: 0.11,
    centralShield: 0.02,
    wingTransition: 0.16,
    positionalAttack: 0.11,
    boxAerialDef: 0.0,
    flankVulnerability: 0.06,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.1,
    counterLaunchBonus: 0.09,
    staminaMult: 1.06,
  },
  '2-2 (4+1)': {
    label: '2-2 (4+1)',
    summary: 'Quadrado compacto com 2 fixos e dupla na frente; forte presença nos 6m e pressão direta na saída.',
    midfieldCtrl: -0.02,
    centralShield: 0.08,
    wingTransition: 0.06,
    positionalAttack: 0.1,
    boxAerialDef: 0.1,
    flankVulnerability: 0.02,
    twinStrikerSynergy: 0.16,
    lateMidRunBonus: 0.04,
    counterLaunchBonus: 0.11,
    staminaMult: 1.04,
  },
  '1-1-2 (4+1)': {
    label: '1-1-2 (4+1)',
    summary: 'Proposta agressiva com 1 fixo, 1 meia de ligação e 2 atacantes agudos buscando o gol a todo momento.',
    midfieldCtrl: 0.04,
    centralShield: -0.08,
    wingTransition: 0.11,
    positionalAttack: 0.16,
    boxAerialDef: -0.06,
    flankVulnerability: 0.14,
    twinStrikerSynergy: 0.16,
    lateMidRunBonus: 0.12,
    counterLaunchBonus: 0.1,
    staminaMult: 1.09,
  },
  '3-1 (4+1)': {
    label: '3-1 (4+1)',
    summary: 'Linha de 3 protegendo o goleiro e 1 pivô isolado na frente para segurar resultado e sair no contra-ataque.',
    midfieldCtrl: -0.04,
    centralShield: 0.18,
    wingTransition: 0.03,
    positionalAttack: -0.05,
    boxAerialDef: 0.18,
    flankVulnerability: -0.14,
    twinStrikerSynergy: 0.0,
    lateMidRunBonus: 0.02,
    counterLaunchBonus: 0.15,
    staminaMult: 0.94,
  },
};

interface PlayStyleProfile {
  offBallPush: number;
  onBallPush: number;
  widePushBonus: number;
  zagPushBonus: number;
  triangleMult: number;
  switchMult: number;
  recycleMult: number;
  forwardMult: number;
  carryMult: number;
  dribbleAttemptMult: number;
  tempoMult: number;
  controlBonus: number;
  passAccBonus: number;
  crossBonus: number;
  shotQualityBonus: number;
  boxDefBonus: number;
  pressBonus: number;
  foulRiskBonus: number;
  yellowBias: number;
  counterBonus: number;
  spaceBehindVulnerability: number;
  throughBallBlock: number;
  concedeLongShots: number;
  staminaCost: number;
  oneTouchCapable: boolean;
}

function getPlayStyleProfile(id: PlayStyleId): PlayStyleProfile {
  switch (id) {
    case 'CONTRA_ATAQUE_RAPIDO':
      return {
        offBallPush: -42,
        onBallPush: 38,
        widePushBonus: 18,
        zagPushBonus: -18,
        triangleMult: 0.54,
        switchMult: 1.24,
        recycleMult: 0.45,
        forwardMult: 1.92,
        carryMult: 1.38,
        dribbleAttemptMult: 1.15,
        tempoMult: 0.8,
        controlBonus: 0,
        passAccBonus: -0.5,
        crossBonus: 0.1,
        shotQualityBonus: 2.4,
        boxDefBonus: 0.08,
        pressBonus: -4,
        foulRiskBonus: 0,
        yellowBias: 0,
        counterBonus: 0.28,
        spaceBehindVulnerability: -0.08,
        throughBallBlock: 0.14,
        concedeLongShots: 0.05,
        staminaCost: 0.98,
        oneTouchCapable: false,
      };
    case 'POSSE_DE_BOLA':
      return {
        offBallPush: 12,
        onBallPush: 14,
        widePushBonus: 10,
        zagPushBonus: 6,
        triangleMult: 1.85,
        switchMult: 1.52,
        recycleMult: 1.68,
        forwardMult: 0.62,
        carryMult: 0.9,
        dribbleAttemptMult: 0.94,
        tempoMult: 1.07,
        controlBonus: 7.0,
        passAccBonus: 6.0,
        crossBonus: -0.08,
        shotQualityBonus: 0.8,
        boxDefBonus: 0.03,
        pressBonus: 2,
        foulRiskBonus: -0.005,
        yellowBias: -0.03,
        counterBonus: -0.04,
        spaceBehindVulnerability: 0.02,
        throughBallBlock: 0,
        concedeLongShots: 0,
        staminaCost: 0.9,
        oneTouchCapable: true,
      };
    case 'PRESSAO_ALTA':
      return {
        offBallPush: 36,
        onBallPush: 24,
        widePushBonus: 14,
        zagPushBonus: 14,
        triangleMult: 1.04,
        switchMult: 1.08,
        recycleMult: 0.62,
        forwardMult: 1.38,
        carryMult: 1.12,
        dribbleAttemptMult: 1.08,
        tempoMult: 0.88,
        controlBonus: 0.5,
        passAccBonus: 0.5,
        crossBonus: 0.08,
        shotQualityBonus: 2.4,
        boxDefBonus: -0.04,
        pressBonus: 15,
        foulRiskBonus: 0.026,
        yellowBias: 0.11,
        counterBonus: 0.1,
        spaceBehindVulnerability: 0.16,
        throughBallBlock: -0.08,
        concedeLongShots: -0.04,
        staminaCost: 1.24,
        oneTouchCapable: false,
      };
    case 'TIKI_TAKA':
      return {
        offBallPush: 20,
        onBallPush: 20,
        widePushBonus: -4,
        zagPushBonus: 8,
        triangleMult: 2.32,
        switchMult: 0.88,
        recycleMult: 1.3,
        forwardMult: 0.78,
        carryMult: 1.1,
        dribbleAttemptMult: 1.15,
        tempoMult: 0.83,
        controlBonus: 9.0,
        passAccBonus: 7.5,
        crossBonus: -0.18,
        shotQualityBonus: 2.8,
        boxDefBonus: -0.02,
        pressBonus: 4,
        foulRiskBonus: -0.005,
        yellowBias: 0,
        counterBonus: 0.0,
        spaceBehindVulnerability: 0.06,
        throughBallBlock: -0.02,
        concedeLongShots: 0,
        staminaCost: 1.07,
        oneTouchCapable: true,
      };
    case 'JOGO_DIRETO':
      return {
        offBallPush: -12,
        onBallPush: 34,
        widePushBonus: 16,
        zagPushBonus: -12,
        triangleMult: 0.36,
        switchMult: 1.68,
        recycleMult: 0.34,
        forwardMult: 2.25,
        carryMult: 0.84,
        dribbleAttemptMult: 0.86,
        tempoMult: 0.82,
        controlBonus: -2,
        passAccBonus: -3.5,
        crossBonus: 0.24,
        shotQualityBonus: 1.8,
        boxDefBonus: 0.02,
        pressBonus: -1,
        foulRiskBonus: 0.005,
        yellowBias: 0,
        counterBonus: 0.14,
        spaceBehindVulnerability: 0.0,
        throughBallBlock: 0.02,
        concedeLongShots: 0,
        staminaCost: 0.96,
        oneTouchCapable: false,
      };
    case 'LINHA_BAIXA':
      return {
        offBallPush: -48,
        onBallPush: -14,
        widePushBonus: -14,
        zagPushBonus: -22,
        triangleMult: 0.75,
        switchMult: 0.92,
        recycleMult: 1.48,
        forwardMult: 1.18,
        carryMult: 0.82,
        dribbleAttemptMult: 0.82,
        tempoMult: 1.1,
        controlBonus: 0,
        passAccBonus: 1.5,
        crossBonus: -0.04,
        shotQualityBonus: -1.8,
        boxDefBonus: 0.22,
        pressBonus: -8,
        foulRiskBonus: -0.014,
        yellowBias: -0.05,
        counterBonus: 0.09,
        spaceBehindVulnerability: -0.22,
        throughBallBlock: 0.28,
        concedeLongShots: 0.16,
        staminaCost: 0.84,
        oneTouchCapable: false,
      };
    case 'ALAS_OFENSIVOS':
      return {
        offBallPush: 14,
        onBallPush: 28,
        widePushBonus: 48,
        zagPushBonus: 4,
        triangleMult: 1.04,
        switchMult: 1.98,
        recycleMult: 0.82,
        forwardMult: 1.24,
        carryMult: 1.22,
        dribbleAttemptMult: 1.2,
        tempoMult: 0.92,
        controlBonus: 1.5,
        passAccBonus: 1.5,
        crossBonus: 0.46,
        shotQualityBonus: 1.6,
        boxDefBonus: -0.04,
        pressBonus: 3,
        foulRiskBonus: 0.004,
        yellowBias: 0,
        counterBonus: 0.08,
        spaceBehindVulnerability: 0.15,
        throughBallBlock: -0.05,
        concedeLongShots: 0.02,
        staminaCost: 1.12,
        oneTouchCapable: false,
      };
    case 'TRANSICAO_RAPIDA':
      return {
        offBallPush: 6,
        onBallPush: 32,
        widePushBonus: 20,
        zagPushBonus: 2,
        triangleMult: 0.92,
        switchMult: 1.38,
        recycleMult: 0.62,
        forwardMult: 1.68,
        carryMult: 1.32,
        dribbleAttemptMult: 1.18,
        tempoMult: 0.84,
        controlBonus: 1.5,
        passAccBonus: 1.0,
        crossBonus: 0.14,
        shotQualityBonus: 2.0,
        boxDefBonus: 0.02,
        pressBonus: 4,
        foulRiskBonus: 0.006,
        yellowBias: 0.03,
        counterBonus: 0.18,
        spaceBehindVulnerability: 0.05,
        throughBallBlock: 0,
        concedeLongShots: 0,
        staminaCost: 1.05,
        oneTouchCapable: false,
      };
    case 'CONTROLE_DE_RITMO':
      return {
        offBallPush: -6,
        onBallPush: 8,
        widePushBonus: 6,
        zagPushBonus: -4,
        triangleMult: 1.52,
        switchMult: 1.32,
        recycleMult: 1.72,
        forwardMult: 0.72,
        carryMult: 0.88,
        dribbleAttemptMult: 0.86,
        tempoMult: 1.22,
        controlBonus: 5.5,
        passAccBonus: 5.0,
        crossBonus: -0.06,
        shotQualityBonus: 0.4,
        boxDefBonus: 0.07,
        pressBonus: -2,
        foulRiskBonus: -0.008,
        yellowBias: -0.05,
        counterBonus: -0.03,
        spaceBehindVulnerability: -0.05,
        throughBallBlock: 0.06,
        concedeLongShots: 0,
        staminaCost: 0.83,
        oneTouchCapable: false,
      };
    case 'TUDO_OU_NADA':
      return {
        offBallPush: 42,
        onBallPush: 56,
        widePushBonus: 28,
        zagPushBonus: 20,
        triangleMult: 0.96,
        switchMult: 1.34,
        recycleMult: 0.25,
        forwardMult: 2.08,
        carryMult: 1.42,
        dribbleAttemptMult: 1.38,
        tempoMult: 0.78,
        controlBonus: 0,
        passAccBonus: -2.0,
        crossBonus: 0.32,
        shotQualityBonus: 7.4,
        boxDefBonus: -0.15,
        pressBonus: 10,
        foulRiskBonus: 0.022,
        yellowBias: 0.1,
        counterBonus: 0.12,
        spaceBehindVulnerability: 0.3,
        throughBallBlock: -0.2,
        concedeLongShots: -0.06,
        staminaCost: 1.28,
        oneTouchCapable: false,
      };
    default:
      return {
        offBallPush: 12,
        onBallPush: 14,
        widePushBonus: 10,
        zagPushBonus: 6,
        triangleMult: 1.85,
        switchMult: 1.52,
        recycleMult: 1.68,
        forwardMult: 0.62,
        carryMult: 0.9,
        dribbleAttemptMult: 0.94,
        tempoMult: 1.07,
        controlBonus: 7.0,
        passAccBonus: 6.0,
        crossBonus: -0.08,
        shotQualityBonus: 0.8,
        boxDefBonus: 0.03,
        pressBonus: 2,
        foulRiskBonus: -0.005,
        yellowBias: -0.03,
        counterBonus: -0.04,
        spaceBehindVulnerability: 0.02,
        throughBallBlock: 0,
        concedeLongShots: 0,
        staminaCost: 0.9,
        oneTouchCapable: true,
      };
  }
}

function getMentalityProfile(mentality: Mentality) {
  switch (mentality) {
    case 'RETRANCA':
      return {
        shift: -58,
        forwardMult: 0.56,
        recycleMult: 1.78,
        shotBonus: -3.6,
        boxDefBonus: 0.18,
        spaceBehindRisk: -0.15,
        staminaMult: 0.85,
      };
    case 'DEFENSIVO':
      return {
        shift: -28,
        forwardMult: 0.78,
        recycleMult: 1.36,
        shotBonus: -1.6,
        boxDefBonus: 0.1,
        spaceBehindRisk: -0.08,
        staminaMult: 0.91,
      };
    case 'EQUILIBRADO':
      return {
        shift: 0,
        forwardMult: 1.0,
        recycleMult: 1.0,
        shotBonus: 0,
        boxDefBonus: 0,
        spaceBehindRisk: 0,
        staminaMult: 1.0,
      };
    case 'OFENSIVO':
      return {
        shift: 30,
        forwardMult: 1.36,
        recycleMult: 0.65,
        shotBonus: 2.5,
        boxDefBonus: -0.06,
        spaceBehindRisk: 0.08,
        staminaMult: 1.08,
      };
    case 'ULTRAOFENSIVO':
      return {
        shift: 56,
        forwardMult: 1.72,
        recycleMult: 0.36,
        shotBonus: 5.2,
        boxDefBonus: -0.14,
        spaceBehindRisk: 0.18,
        staminaMult: 1.18,
      };
  }
}

function getPressureProfile(pressure: PressureLevel) {
  switch (pressure) {
    case 'BAIXA':
      return {
        pressShift: -20,
        approachGap: 66,
        pressMod: -11,
        foulMod: -0.018,
        yellowMod: -0.09,
        staminaMult: 0.81,
        spaceBehindRisk: -0.08,
      };
    case 'MEDIA':
      return {
        pressShift: 0,
        approachGap: 42,
        pressMod: 0,
        foulMod: 0,
        yellowMod: 0,
        staminaMult: 1.0,
        spaceBehindRisk: 0,
      };
    case 'ALTA':
      return {
        pressShift: 34,
        approachGap: 16,
        pressMod: 13.5,
        foulMod: 0.028,
        yellowMod: 0.14,
        staminaMult: 1.28,
        spaceBehindRisk: 0.12,
      };
  }
}

function getDefensiveLineProfile(line: DefensiveLine) {
  switch (line) {
    case 'RECUADA':
      return {
        lineShift: -44,
        maxZagOnBall: 365,
        maxZagOffBall: 308,
        throughBallBlock: 0.22,
        longShotAllow: 0.13,
        compactPressMod: -4,
      };
    case 'EQUILIBRADA':
      return {
        lineShift: 0,
        maxZagOnBall: 428,
        maxZagOffBall: 378,
        throughBallBlock: 0,
        longShotAllow: 0,
        compactPressMod: 0,
      };
    case 'ADIANTADA':
      return {
        lineShift: 42,
        maxZagOnBall: 486,
        maxZagOffBall: 444,
        throughBallBlock: -0.21,
        longShotAllow: -0.09,
        compactPressMod: 7.5,
      };
  }
}

function getPassingProfile(passing: PassingStyle) {
  switch (passing) {
    case 'CURTO':
      return {
        triangleMult: 1.72,
        forwardMult: 0.62,
        switchMult: 0.56,
        longPassProb: 0.05,
        passAccBonus: 7.5,
        leadPx: 9,
        arcBonus: 0,
      };
    case 'MISTO':
      return {
        triangleMult: 1.0,
        forwardMult: 1.0,
        switchMult: 1.0,
        longPassProb: 0.32,
        passAccBonus: 1.0,
        leadPx: 14,
        arcBonus: 3,
      };
    case 'LONGO':
      return {
        triangleMult: 0.44,
        forwardMult: 1.88,
        switchMult: 1.76,
        longPassProb: 0.92,
        passAccBonus: -4.5,
        leadPx: 22,
        arcBonus: 12,
      };
  }
}

function getAttackFocusProfile(focus: AttackFocus | undefined) {
  switch (focus || 'BALANCED') {
    case 'LEFT':
      return {
        id: 'LEFT' as AttackFocus,
        label: 'Ponta Esquerda',
        forwardMult: 1.08,
        crossMult: 1.52,
        switchMult: 1.32,
        carryMult: 1.2,
      };
    case 'RIGHT':
      return {
        id: 'RIGHT' as AttackFocus,
        label: 'Ponta Direita',
        forwardMult: 1.08,
        crossMult: 1.52,
        switchMult: 1.32,
        carryMult: 1.2,
      };
    case 'CENTER':
      return {
        id: 'CENTER' as AttackFocus,
        label: 'Pelo Centro',
        forwardMult: 1.24,
        crossMult: 0.42,
        switchMult: 0.58,
        carryMult: 1.18,
      };
    case 'COUNTER':
      return {
        id: 'COUNTER' as AttackFocus,
        label: 'Contra-Ataque Direto',
        forwardMult: 1.68,
        crossMult: 0.88,
        switchMult: 1.2,
        carryMult: 1.4,
      };
    default:
      return {
        id: 'BALANCED' as AttackFocus,
        label: 'Equilibrado',
        forwardMult: 1.0,
        crossMult: 1.0,
        switchMult: 1.0,
        carryMult: 1.0,
      };
  }
}

export function describeTeamTactics(
  tactics: TeamTactics,
  teamSize: 5 | 11 = 11
): {
  formationSummary: string;
  playStyleSummary: string;
  focusLabel: string;
} {
  const normFormation = normalizeFormationForTeamSize(tactics.formation, teamSize);
  const form = FORMATION_PROFILES[normFormation] || FORMATION_PROFILES[tactics.formation];
  const style = getPlayStylesForTeamSize(teamSize).find((s) => s.id === tactics.playStyle);
  const uiLabels = getTacticalUiLabels(teamSize);
  const focusKey = tactics.attackFocus || 'BALANCED';
  return {
    formationSummary: form?.summary ?? '',
    playStyleSummary: style?.summary ?? '',
    focusLabel: uiLabels.attackFocus[focusKey] || getAttackFocusProfile(focusKey).label,
  };
}

export function createInitialTeamState(club: Club): LiveTeamState {
  const used = new Set<string>();
  const teamSize: 5 | 11 =
    club.starterIds.length === 5 || FORMATIONS[club.tactics.formation]?.length === 5 ? 5 : 11;
  const normFormation = normalizeFormationForTeamSize(club.tactics.formation, teamSize);
  const slotCount = FORMATIONS[normFormation]?.length ?? teamSize;
  const onPitchIds: (string | null)[] = new Array(slotCount).fill(null);

  // Fill valid unique starterIds first
  for (let idx = 0; idx < slotCount; idx++) {
    const id = club.starterIds[idx];
    if (id && !used.has(id) && club.players.some((p) => p.id === id)) {
      onPitchIds[idx] = id;
      used.add(id);
    }
  }

  // Ensure slot 0 is a GOL if any GOL exists in the club
  const slot0Player = onPitchIds[0]
    ? club.players.find((p) => p.id === onPitchIds[0])
    : undefined;
  if (!slot0Player || slot0Player.position !== 'GOL') {
    const bestGk = club.players
      .filter((p) => p.position === 'GOL')
      .sort((a, b) => b.ovr - a.ovr)[0];
    if (bestGk) {
      const prevSlotIdx = onPitchIds.indexOf(bestGk.id);
      if (prevSlotIdx > 0) {
        onPitchIds[prevSlotIdx] = onPitchIds[0];
      }
      if (onPitchIds[0] && onPitchIds[0] !== bestGk.id && prevSlotIdx <= 0) {
        used.delete(onPitchIds[0]!);
      }
      onPitchIds[0] = bestGk.id;
      used.add(bestGk.id);
    }
  }

  // Never leave a reserve GOL in an outfield slot if an unused outfielder exists
  const unusedOutfielders = club.players
    .filter((p) => p.position !== 'GOL' && !used.has(p.id))
    .sort((a, b) => b.ovr - a.ovr);

  for (let idx = 1; idx < slotCount; idx++) {
    const curId = onPitchIds[idx];
    const curPlayer = curId ? club.players.find((p) => p.id === curId) : undefined;
    if (!curPlayer || (curPlayer.position === 'GOL' && unusedOutfielders.length > 0)) {
      const replacement = unusedOutfielders.shift() || club.players.find((p) => !used.has(p.id));
      if (replacement) {
        if (curId) used.delete(curId);
        onPitchIds[idx] = replacement.id;
        used.add(replacement.id);
      }
    }
  }

  // Also ensure slot 0 is filled if still null
  if (!onPitchIds[0]) {
    const fallback0 = club.players.find((p) => !used.has(p.id));
    if (fallback0) {
      onPitchIds[0] = fallback0.id;
      used.add(fallback0.id);
    }
  }

  const benchIds = club.benchIds.filter((id) => !used.has(id));
  const liveEnergy: Record<string, number> = {};
  const liveConfidence: Record<string, number> = {};
  const liveNervousness: Record<string, number> = {};
  club.players.forEach((p) => {
    liveEnergy[p.id] = Math.max(68, Math.min(100, p.energy || 95));
    liveConfidence[p.id] = Math.max(45, Math.min(92, Math.round(58 + (club.morale - 65) * 0.45)));
    liveNervousness[p.id] = Math.max(6, Math.min(34, Math.round(22 - (p.ovr - 70) * 0.35)));
  });

  const aiInstructions =
    !club.isUser && !club.tactics.playerInstructions
      ? suggestIndividualInstructions(club)
      : club.tactics.playerInstructions
      ? { ...club.tactics.playerInstructions }
      : undefined;

  return {
    club,
    tactics: {
      ...club.tactics,
      formation: normFormation,
      attackFocus: club.tactics.attackFocus ?? 'BALANCED',
      setPieceMode: club.tactics.setPieceMode ?? 'NORMAL',
      flyingGoalkeeper: teamSize === 5 ? Boolean(club.tactics.flyingGoalkeeper) : false,
      playerInstructions: aiInstructions,
    },
    onPitchIds,
    benchIds,
    subsUsed: 0,
    liveEnergy,
    liveConfidence,
    liveNervousness,
    yellowCards: {},
    redCards: {},
    injuredIds: {},
    stats: {
      shots: 0,
      shotsOnTarget: 0,
      saves: 0,
      passesCompleted: 0,
      passesAttempted: 0,
      foulsCommitted: 0,
      foulsInHalf: 0,
      tenMeterKicks: 0,
      offsides: 0,
      corners: 0,
      yellowCards: 0,
      redCards: 0,
      possessionTicks: 1,
    },
  };
}

export function createInitialMatchState(
  homeClub: Club,
  awayClub: Club,
  isKnockout: boolean
): TacticalMatchState {
  const home = createInitialTeamState(homeClub);
  const away = createInitialTeamState(awayClub);
  const isFutsal = home.onPitchIds.length === 5 || away.onPitchIds.length === 5;
  const fullTimeMinutes: 40 | 90 = isFutsal ? 40 : 90;

  const refRoster: { name: string; strictness: RefereeStrictness }[] = [
    { name: 'Raphael Claus', strictness: 'EQUILIBRADO' },
    { name: 'Anderson Daronco', strictness: 'RIGOROSO' },
    { name: 'Wilton Pereira', strictness: 'RIGOROSO' },
    { name: 'Flávio Rodrigues', strictness: 'PERMISSIVO' },
    { name: 'Edina Alves', strictness: 'EQUILIBRADO' },
    { name: 'Bráulio Machado', strictness: 'PERMISSIVO' },
  ];
  const pickedRef = refRoster[Math.floor(Math.random() * refRoster.length)];

  const kickoffCarrier =
    home.onPitchIds[home.onPitchIds.length - 1] ||
    home.onPitchIds[Math.floor(home.onPitchIds.length / 2)] ||
    home.onPitchIds[1] ||
    home.onPitchIds[0];

  const initial: TacticalMatchState = {
    isFutsal,
    fullTimeMinutes,
    half: 1,
    redCardPenalties: [],
    minuteFloat: 0,
    phase: 'KICKOFF',
    possessionSide: 'HOME',
    carrierId: kickoffCarrier,
    lastAssisterId: null,
    triangleReturnId: null,
    controlSettleTicks: 0,
    lastDecisionKind: 'KICKOFF',
    throwInSideY: 'TOP',
    motionKind: 'KICKOFF',
    motionFromX: 500,
    motionFromY: 300,
    motionDurationSec: 0.95,
    duelDefenderId: null,
    dribbleChainCount: 0,
    postDribbleBoost: false,
    playerLivePos: {},
    ballX: 500,
    ballY: 300,
    targetBallX: 500,
    targetBallY: 300,
    ballArcHeight: 0,
    offsideLineHomeX: 255,
    offsideLineAwayX: 745,
    lastGoalSide: null,
    woodworkHitAt: null,
    shotVisualTarget: null,
    refereeStrictness: pickedRef.strictness,
    refereeName: pickedRef.name,
    refereeErrors: 0,
    lastShotPower: 0.72,
    lastShotAccuracy: 0.75,
    lastShotWasUser: false,
    lastFoulClash: null,
    controversialMoment: null,
    activeBenchOrder: null,
    crowdMood: isKnockout ? 'ELECTRIC' : 'CALM',
    homeGoals: 0,
    awayGoals: 0,
    home,
    away,
    events: [
      {
        minute: 1,
        type: 'KICKOFF',
        teamId: homeClub.id,
        description: isFutsal
          ? `Apita ${pickedRef.name} (${pickedRef.strictness}) na quadra! ${homeClub.identity.shortName} x ${awayClub.identity.shortName} (2x20 min)!`
          : `Apita ${pickedRef.name} (${pickedRef.strictness})! ${homeClub.identity.shortName} e ${awayClub.identity.shortName} iniciam o confronto!`,
      },
    ],
    scorers: [],
    yellows: [],
    reds: [],
    injuries: [],
    isKnockout,
    shootout: {
      active: false,
      finished: false,
      turnSide: 'HOME',
      homeScore: 0,
      awayScore: 0,
      homeAttempts: [],
      awayAttempts: [],
      winnerSide: null,
    },
    lastActionLabel: isFutsal
      ? 'Saída de bola no centro da quadra (4+1)'
      : 'Saída de bola no centro',
    aiLastCheckMinute: 0,
  };

  const pos = computeTargetPositions(initial);
  const livePos: Record<string, { x: number; y: number }> = {};
  pos.homePositions.forEach((p) => {
    if (p) livePos[p.player.id] = { x: p.x, y: p.y };
  });
  pos.awayPositions.forEach((p) => {
    if (p) livePos[p.player.id] = { x: p.x, y: p.y };
  });
  initial.playerLivePos = livePos;

  return initial;
}

export function getOnPitchPlayers(team: LiveTeamState): Player[] {
  return team.onPitchIds
    .map((id) => (id ? team.club.players.find((p) => p.id === id) : undefined))
    .filter((p): p is Player => Boolean(p));
}

function getGoalkeeper(team: LiveTeamState): Player {
  const gkId = team.onPitchIds[0];
  const gk = gkId ? team.club.players.find((p) => p.id === gkId) : undefined;
  return (
    gk ||
    getOnPitchPlayers(team).find((p) => p.position === 'GOL') ||
    team.club.players[0]
  );
}

function pickWeightedPlayer(
  players: Player[],
  weightFn: (p: Player) => number
): Player {
  const weights = players.map((p) => Math.max(0.1, weightFn(p)));
  const total = weights.reduce((a, b) => a + b, 0);
  let r = Math.random() * total;
  for (let i = 0; i < players.length; i++) {
    r -= weights[i];
    if (r <= 0) return players[i];
  }
  return players[players.length - 1];
}

function getLiveCoord(
  state: TacticalMatchState,
  playerId: string,
  fallbackX: number,
  fallbackY: number
): { x: number; y: number } {
  return state.playerLivePos[playerId] || { x: fallbackX, y: fallbackY };
}

function findClosestFieldPlayer(
  state: TacticalMatchState,
  players: Player[],
  x: number,
  y: number
): { player: Player; dist: number; x: number; y: number } {
  const field = players.filter((p) => p.position !== 'GOL');
  const pool = field.length > 0 ? field : players;
  let best = pool[0];
  let bestDist = Infinity;
  let bestX = x;
  let bestY = y;

  for (const p of pool) {
    const pos = getLiveCoord(state, p.id, x, y);
    const d = Math.hypot(pos.x - x, pos.y - y);
    if (d < bestDist) {
      bestDist = d;
      best = p;
      bestX = pos.x;
      bestY = pos.y;
    }
  }
  return { player: best, dist: bestDist, x: bestX, y: bestY };
}

function findClosestToSegment(
  state: TacticalMatchState,
  players: Player[],
  ax: number,
  ay: number,
  bx: number,
  by: number
): { player: Player; dist: number; projX: number; projY: number } {
  const field = players.filter((p) => p.position !== 'GOL');
  const pool = field.length > 0 ? field : players;
  let best = pool[0];
  let bestDist = Infinity;
  let bestProjX = (ax + bx) / 2;
  let bestProjY = (ay + by) / 2;

  const dx = bx - ax;
  const dy = by - ay;
  const lenSq = Math.max(1, dx * dx + dy * dy);

  for (const p of pool) {
    const pos = getLiveCoord(state, p.id, bestProjX, bestProjY);
    const t = Math.max(0.18, Math.min(0.85, ((pos.x - ax) * dx + (pos.y - ay) * dy) / lenSq));
    const px = ax + dx * t;
    const py = ay + dy * t;
    const d = Math.hypot(pos.x - px, pos.y - py);
    if (d < bestDist) {
      bestDist = d;
      best = p;
      bestProjX = px;
      bestProjY = py;
    }
  }
  return { player: best, dist: bestDist, projX: bestProjX, projY: bestProjY };
}

function aimPassAtReceiver(
  state: TacticalMatchState,
  receiver: Player,
  fromX: number,
  fromY: number,
  isHomeAtk: boolean,
  forwardLead = 14,
  tempoMult = 1.0
): { x: number; y: number; durationSec: number } {
  const dir = isHomeAtk ? 1 : -1;
  const fallbackX = Math.max(95, Math.min(905, fromX + dir * 70));
  const rPos = getLiveCoord(state, receiver.id, fallbackX, fromY);

  // Respect offside line on forward leads so smart passes don't throw onside runners into unnecessary offsides
  const oppLineX = isHomeAtk
    ? state.offsideLineAwayX ?? 755
    : state.offsideLineHomeX ?? 245;
  const maxOnsideX = isHomeAtk
    ? Math.max(oppLineX, fromX) - 2
    : Math.min(oppLineX, fromX) + 2;

  const safeLead =
    receiver.position === 'ZAG' || receiver.position === 'GOL'
      ? 0
      : forwardLead;
  let tx = Math.max(70, Math.min(930, rPos.x + dir * safeLead));
  if (!state.isFutsal && safeLead > 0) {
    if (isHomeAtk && rPos.x <= maxOnsideX + 2 && tx > maxOnsideX) {
      tx = Math.max(rPos.x, maxOnsideX);
    } else if (!isHomeAtk && rPos.x >= maxOnsideX - 2 && tx < maxOnsideX) {
      tx = Math.min(rPos.x, maxOnsideX);
    }
  }
  const ty = Math.max(54, Math.min(546, rPos.y));

  if (receiver.position === 'ZAG') {
    tx = isHomeAtk ? Math.min(tx, 495) : Math.max(tx, 505);
  }

  const ballDist = Math.hypot(tx - fromX, ty - fromY);
  const receiverTravel = Math.hypot(tx - rPos.x, ty - rPos.y);
  const baseDur = Math.max(ballDist / 345, receiverTravel / 165);
  const durationSec = Math.max(
    0.3,
    Math.min(0.95, baseDur * tempoMult)
  );

  return { x: tx, y: ty, durationSec };
}

function getSlotCoordinates(
  team: LiveTeamState,
  player: Player,
  slotIndex: number,
  isHome: boolean,
  hasBall: boolean,
  ballX: number,
  ballY: number,
  phase: MatchPhase,
  minuteFloat: number,
  triangleReturnId: string | null,
  throwInSideY: 'TOP' | 'BOTTOM',
  duelDefenderId: string | null,
  motionKind: MotionKind,
  playerLivePos?: Record<string, { x: number; y: number }>,
  oppSecondLastX?: number
): { x: number; y: number } {
  const formationId = team.tactics.formation;
  const slots = FORMATIONS[formationId];
  const slot = slots[slotIndex] || slots[0];
  const role = slot.label;
  const isGk = slotIndex === 0;

  const styleP = getPlayStyleProfile(team.tactics.playStyle);
  const mentP = getMentalityProfile(team.tactics.mentality);
  const pressP = getPressureProfile(team.tactics.pressure);
  const lineP = getDefensiveLineProfile(team.tactics.defensiveLine);
  const focus = team.tactics.attackFocus || 'BALANCED';
  const oppPlan = team.tactics.opponentPlan;
  const isFutsal = team.onPitchIds.length === 5;

  if (isGk) {
    // Goleiro-Linha (5º jogador no ataque) em Futsal
    if (
      isFutsal &&
      hasBall &&
      (team.tactics.flyingGoalkeeper || team.tactics.playStyle === 'TUDO_OU_NADA') &&
      phase !== 'KICKOFF' &&
      phase !== 'PENALTY_KICK' &&
      phase !== 'TEN_METER_KICK' &&
      phase !== 'GOAL_SCORED'
    ) {
      return {
        x: isHome ? 645 : 355,
        y: Math.max(150, Math.min(450, ballY > 300 ? 210 : 390)),
      };
    }
    const gkX = isHome ? 58 : 942;
    const stepOut =
      hasBall || team.tactics.defensiveLine === 'ADIANTADA'
        ? isHome
          ? isFutsal ? 12 : 18
          : isFutsal ? -12 : -18
        : 0;
    const gkY = Math.max(248, Math.min(352, 300 + (ballY - 300) * 0.32));
    return { x: Math.max(56, Math.min(944, gkX + stepOut)), y: gkY };
  }

  // Closest challenging or intercepting defender steps physically onto the ball/clash
  if (!hasBall && duelDefenderId === player.id) {
    const defPers = getPlayerPersonality(player);
    if (motionKind === 'TACKLE_CLASH' || motionKind === 'INTERCEPT_CUT') {
      return {
        x: Math.max(56, Math.min(944, ballX + (isHome ? -10 : 10))),
        y: Math.max(50, Math.min(550, ballY)),
      };
    }
    const xerifeTighten = defPers.id === 'XERIFE' ? -7 : 0;
    const approachGap = Math.max(
      16,
      Math.min(
        64,
        pressP.approachGap -
          (team.tactics.playStyle === 'PRESSAO_ALTA' ? 8 : 0) +
          xerifeTighten
      )
    );
    return {
      x: Math.max(56, Math.min(944, ballX + (isHome ? -approachGap : approachGap))),
      y: Math.max(50, Math.min(550, ballY + Math.sin(minuteFloat * 3 + slotIndex) * 8)),
    };
  }

  const depth = (100 - slot.y) / 100;

  // Em início de jogo, intervalo e reinício após gol: formação exata no próprio campo,
  // ignorando pressão alta, linha adiantada ou mentalidade (só valem com bola rolando).
  if (phase === 'KICKOFF' || phase === 'HALFTIME') {
    let kickX = isHome ? 96 + depth * 355 : 904 - depth * 355;
    let kickY = isHome
      ? (slot.x / 100) * 488 + 56
      : ((100 - slot.x) / 100) * 488 + 56;
    const teamCount = team.onPitchIds.filter(Boolean).length;
    if (phase === 'KICKOFF' && hasBall && slotIndex === Math.max(1, teamCount - 2)) {
      kickX = isHome ? 472 : 528;
      kickY = 336;
    } else {
      const dx = kickX - 500;
      const dy = kickY - 300;
      const distCenter = Math.hypot(dx, dy);
      if (distCenter < 88) {
        const pushOut = 90 / Math.max(1, distCenter);
        kickX = 500 + (dx === 0 ? (isHome ? -90 : 90) : dx * pushOut);
        kickY = 300 + dy * pushOut;
      }
      kickX = isHome ? Math.min(468, kickX) : Math.max(532, kickX);
    }
    return {
      x: Math.max(56, Math.min(944, kickX)),
      y: Math.max(52, Math.min(548, kickY)),
    };
  }

  let baseX = isHome ? 96 + depth * 545 : 904 - depth * 545;
  let baseY = isHome
    ? (slot.x / 100) * 480 + 60
    : ((100 - slot.x) / 100) * 480 + 60;

  const dir = isHome ? 1 : -1;

  const possessionShift = hasBall
    ? 28 + styleP.onBallPush
    : -24 + styleP.offBallPush;
  const pressureShift = !hasBall ? pressP.pressShift : 0;
  const transitionSurge =
    hasBall &&
    phase === 'TRANSITION' &&
    (team.tactics.playStyle === 'CONTRA_ATAQUE_RAPIDO' ||
      team.tactics.playStyle === 'TRANSICAO_RAPIDA' ||
      focus === 'COUNTER')
      ? 26
      : 0;

  const ballPull = (ballX - 500) * 0.24;
  const offsideLinePush = !isFutsal && !hasBall && oppPlan?.offsideTrap ? 12 : 0;
  baseX +=
    dir *
      (lineP.lineShift +
        offsideLinePush +
        mentP.shift +
        possessionShift +
        pressureShift +
        transitionSurge) +
    ballPull;

  // FORMATION + POSITIONAL ROLE CHOREOGRAPHY
  const isLeftSlot = slot.x < 45;
  const isRightSlot = slot.x > 55;

  if (role === 'PE' || role === 'PD') {
    const isLeftWing = role === 'PE';
    const wingY = isHome ? (isLeftWing ? 80 : 520) : isLeftWing ? 520 : 80;
    const isFlatMidFormation = formationId === '4-4-2 Clássico' || formationId === '4-1-4-1';
    const is433 = formationId === '4-3-3 Ofensivo';

    if (hasBall) {
      const ballOnMySide = Math.abs(ballY - wingY) < 190;
      const forwardPush =
        (is433 ? 66 : isFlatMidFormation ? 46 : 56) +
        (focus === 'COUNTER' ? 20 : 0) +
        (team.tactics.playStyle === 'ALAS_OFENSIVOS' ? 18 : 0);
      baseX += dir * (ballOnMySide ? forwardPush : forwardPush * 0.72);
      if (focus === 'CENTER') {
        baseY = wingY * 0.54 + 300 * 0.46;
      } else {
        baseY = ballOnMySide ? wingY : wingY * 0.72 + 300 * 0.28;
      }
    } else {
      if (isFlatMidFormation) baseX -= dir * 20;
      baseY = wingY * 0.74 + 300 * 0.26;
      if (focus === 'COUNTER') baseX += dir * 22;
    }
  } else if (role === 'LE' || role === 'LD') {
    const isLeftBack = role === 'LE';
    const fbY = isHome ? (isLeftBack ? 94 : 506) : isLeftBack ? 506 : 94;
    const is352Wingback = formationId === '3-5-2';
    const is532Cautious = formationId === '5-3-2';

    baseY = hasBall ? fbY : fbY * 0.8 + 300 * 0.2;

    if (is352Wingback) {
      // 3-5-2 wing-backs play high as true wing-mids when attacking
      baseX += dir * (hasBall ? 58 : -10);
      baseY = isHome ? (isLeftBack ? 68 : 532) : isLeftBack ? 532 : 68;
    } else if (is532Cautious) {
      // 5-3-2 wing-backs guard flanks cautiously & protect box
      baseX += dir * (hasBall ? 14 : -24);
    }

    if (
      hasBall &&
      (team.tactics.playStyle === 'ALAS_OFENSIVOS' ||
        (focus === 'LEFT' && isLeftBack) ||
        (focus === 'RIGHT' && !isLeftBack))
    ) {
      baseX += dir * (is532Cautious ? 32 : 52);
    }
  } else if (role === 'VOL' || role === 'MC' || role === 'MEI') {
    const ballShiftY = (ballY - 300) * 0.22;
    const isDoublePivot = formationId === '4-2-3-1' && (slotIndex === 5 || slotIndex === 6);
    const isSingleAnchor = formationId === '4-1-4-1' && role === 'VOL';
    const isLateRunnerMid = formationId === '4-1-4-1' && (role === 'MC' || role === 'MEI');

    if (role === 'VOL' || isDoublePivot) {
      const pivotSpread = isDoublePivot ? (isLeftSlot ? -52 : 52) : 0;
      baseY = Math.max(
        185,
        Math.min(415, 300 + pivotSpread + (baseY - 300) * 0.35 + ballShiftY * 0.55)
      );
      if (hasBall) baseX -= dir * (isSingleAnchor ? 32 : 22);
      else if (isSingleAnchor) baseX -= dir * 16;
    } else if (role === 'MC') {
      const centerPinch = focus === 'CENTER' ? 0.45 : 0.65;
      baseY = Math.max(175, Math.min(425, 300 + (baseY - 300) * centerPinch + ballShiftY));
      if (hasBall) {
        const supportWeight =
          team.tactics.playStyle === 'TIKI_TAKA'
            ? 0.28
            : team.tactics.playStyle === 'POSSE_DE_BOLA'
            ? 0.22
            : 0.15;
        baseX = baseX * (1 - supportWeight) + ballX * supportWeight;
        baseY = baseY * (1 - supportWeight) + ballY * supportWeight;
        if (isLateRunnerMid && atkHalf(isHome, ballX) > 55) {
          baseX += dir * 36;
        }
      }
    } else {
      const centerPinch = focus === 'CENTER' ? 0.36 : 0.55;
      baseY = Math.max(185, Math.min(415, 300 + (baseY - 300) * centerPinch + ballShiftY));
      const ballInWideFinalThird =
        hasBall &&
        (isHome ? ballX > 660 : ballX < 340) &&
        (ballY < 175 || ballY > 425);
      if (ballInWideFinalThird || (hasBall && isLateRunnerMid && atkHalf(isHome, ballX) > 60)) {
        baseX += dir * 48;
        baseY = 270 + ((slotIndex % 3) - 1) * 32;
      }
    }
  } else if (role === 'ATA') {
    const isTwinStriker =
      formationId === '4-4-2 Clássico' ||
      formationId === '3-5-2' ||
      formationId === '5-3-2' ||
      formationId === '2-2 Quadrado (Futsal)' ||
      formationId === '1-1-2 Pressão (Futsal)' ||
      formationId === '2-2 (4+1)' ||
      formationId === '1-1-2 (4+1)';
    const twinOffset = isTwinStriker ? (isLeftSlot ? -56 : isRightSlot ? 56 : 0) : 0;
    baseY = Math.max(
      195,
      Math.min(405, 300 + twinOffset + (ballY - 300) * 0.2)
    );
    if (hasBall) {
      baseX += dir * (36 + (focus === 'COUNTER' ? 22 : 0));
    } else if (
      focus === 'COUNTER' ||
      team.tactics.playStyle === 'CONTRA_ATAQUE_RAPIDO'
    ) {
      baseX += dir * 26;
    }
  } else if (role === 'ZAG') {
    const spread = formationId === '3-5-2' || formationId === '5-3-2' ? 0.68 : 0.5;
    baseY = Math.max(185, Math.min(415, 300 + (baseY - 300) * spread + (ballY - 300) * 0.14));
  }

  const instr = resolveEffectivePlayerInstruction(
    player,
    team.tactics.playerInstructions?.[player.id]
  );

  // Individual Player Instructions & Star Signatures (spatial positioning)
  if (instr.stayForward && role !== 'GOL') {
    baseX += dir * (hasBall ? 18 : 48);
  }
  if (instr.campInBox && role !== 'GOL') {
    if (hasBall) {
      const boxTargetX = isHome ? (isFutsal ? 842 : 865) : (isFutsal ? 158 : 135);
      baseX = baseX * 0.5 + boxTargetX * 0.5;
      baseY = baseY * 0.48 + 300 * 0.52;
    } else {
      baseX += dir * 32;
    }
  }
  if (instr.infiltrateSpeed && role !== 'GOL' && hasBall) {
    baseX += dir * (phase === 'TRANSITION' ? 38 : 22);
  }
  if (instr.freePlaymaker && hasBall && role !== 'GOL' && role !== 'ZAG') {
    baseX = baseX * 0.78 + ballX * 0.22;
    baseY = baseY * 0.72 + ballY * 0.28;
  }
  if (instr.attackSupport && hasBall && role !== 'GOL' && role !== 'ZAG') {
    baseX += dir * 40;
  }
  if (instr.tightMark && !hasBall && role !== 'GOL') {
    baseX += dir * 14;
    baseY = baseY * 0.8 + ballY * 0.2;
  }
  if (instr.holdPosition && role !== 'GOL') {
    baseX -= dir * (hasBall ? 34 : 26);
  }

  // Smart attacker timing near offside line (holds run onside most of the time, occasional rare timed gamble)
  if (
    !isFutsal &&
    hasBall &&
    (role === 'ATA' || role === 'PE' || role === 'PD' || instr.infiltrateSpeed) &&
    (phase === 'BUILD_UP' || phase === 'TRANSITION') &&
    (isHome ? ballX > 440 : ballX < 560)
  ) {
    const shoulderWave = Math.sin(minuteFloat * 2.4 + slotIndex * 1.9 + (isHome ? 0.3 : 1.7));
    const waveTrigger = instr.infiltrateSpeed ? 0.55 : 0.78;
    if (shoulderWave > waveTrigger) {
      baseX += dir * ((instr.infiltrateSpeed ? 14 : 8) + (shoulderWave - waveTrigger) * 18);
    }
  }

  // Strict positional discipline during open play: defenders stay behind attacking zone
  if (phase !== 'SET_PIECE_CORNER') {
    const holdPenalty = instr.holdPosition ? 52 : 0;
    if (role === 'ZAG') {
      const futsalRotationBonus =
        isFutsal && (formationId === '4-0 Rodízio (Futsal)' || team.tactics.playStyle === 'POSSE_DE_BOLA')
          ? 40
          : isFutsal
          ? 18
          : 0;
      const maxZagAdvance = Math.max(
        isHome ? 240 : 240,
        (hasBall ? lineP.maxZagOnBall : lineP.maxZagOffBall) +
          styleP.zagPushBonus +
          futsalRotationBonus -
          holdPenalty
      );
      baseX = isHome ? Math.min(maxZagAdvance, baseX) : Math.max(1000 - maxZagAdvance, baseX);
    } else if (role === 'VOL' || (formationId === '4-2-3-1' && slotIndex === 6)) {
      const maxVolAdvance =
        (team.tactics.playStyle === 'TUDO_OU_NADA' ? 645 : 600) +
        (instr.attackSupport ? 48 : 0) -
        holdPenalty;
      baseX = isHome ? Math.min(maxVolAdvance, baseX) : Math.max(1000 - maxVolAdvance, baseX);
    } else if (role === 'LE' || role === 'LD') {
      const cap =
        (formationId === '5-3-2'
          ? 635
          : formationId === '3-5-2'
          ? 755
          : 715) +
        (instr.attackSupport ? 48 : 0) -
        holdPenalty;
      baseX = isHome ? Math.min(cap, baseX) : Math.max(1000 - cap, baseX);
    } else if (role === 'MC') {
      const mcCap = 780 + (instr.attackSupport || instr.campInBox ? 55 : 0) - holdPenalty;
      baseX = isHome ? Math.min(mcCap, baseX) : Math.max(1000 - mcCap, baseX);
    } else if (role === 'MEI') {
      const meiCap = 855 + (instr.campInBox ? 32 : 0) - holdPenalty;
      baseX = isHome ? Math.min(meiCap, baseX) : Math.max(1000 - meiCap, baseX);
    }
  }

  // Give-and-go ("tabela") forward sprint run by passer (never by ZAG/GOL)
  if (hasBall && triangleReturnId === player.id && role !== 'ZAG' && role !== 'GOL') {
    baseX += dir * (team.tactics.playStyle === 'TIKI_TAKA' ? 86 : 74);
    baseY = baseY * 0.68 + 300 * 0.32;
  }

  if (hasBall && focus === 'LEFT') {
    baseY += isHome ? -28 : 28;
  } else if (hasBall && focus === 'RIGHT') {
    baseY += isHome ? 28 : -28;
  } else if (hasBall && focus === 'CENTER') {
    baseY = baseY * 0.8 + 300 * 0.2;
  }

  // Defending opponent plan: channel lock & persistent man-marking shadow
  const isOpenPlayPhase =
    phase !== 'SET_PIECE_CORNER' &&
    phase !== 'SET_PIECE_THROWIN' &&
    phase !== 'PENALTY_KICK' &&
    phase !== 'TEN_METER_KICK' &&
    phase !== 'GOAL_SCORED' &&
    phase !== 'OFFSIDE';

  if (!hasBall && isOpenPlayPhase && oppPlan) {
    if (oppPlan.lockChannel === 'LEFT') {
      baseY += isHome ? -22 : 22;
    } else if (oppPlan.lockChannel === 'RIGHT') {
      baseY += isHome ? 22 : -22;
    } else if (oppPlan.lockChannel === 'CENTER') {
      baseY = baseY * 0.78 + 300 * 0.22;
    }

    const markRule = oppPlan.manMarks?.find((m) => m.markerPlayerId === player.id);
    const targetLive = markRule ? playerLivePos?.[markRule.targetPlayerId] : undefined;
    if (markRule && targetLive) {
      const shadowX = targetLive.x + (isHome ? -18 : 18);
      const shadowY = targetLive.y + ((slotIndex % 2 === 0 ? -1 : 1) * 7);
      const blend = markRule.intensity === 'HARD_TACKLE' ? 0.8 : 0.68;
      baseX = baseX * (1 - blend) + shadowX * blend;
      baseY = baseY * (1 - blend) + shadowY * blend;
      if (role === 'ZAG') {
        const capX = lineP.maxZagOffBall + styleP.zagPushBonus + (!isFutsal && oppPlan.offsideTrap ? 18 : 12);
        baseX = isHome ? Math.min(capX, baseX) : Math.max(1000 - capX, baseX);
      }
    }
  }

  // Organic living movement without grid stiffness
  const driftPhase = minuteFloat * 1.15 + slotIndex * 2.17 + (isHome ? 0 : 1.3);
  baseX += Math.sin(driftPhase) * 10;
  baseY += Math.cos(driftPhase * 0.85) * 8;

  // Intelligent offside awareness: off-ball attackers hold their run right behind the 2nd-last defender
  // instead of constantly camping deep behind the defensive line.
  if (
    !isFutsal &&
    hasBall &&
    typeof oppSecondLastX === 'number' &&
    isOpenPlayPhase &&
    phase !== 'FULLTIME' &&
    phase !== 'PENALTY_SHOOTOUT'
  ) {
    const lineLimitX = isHome
      ? Math.max(500, Math.max(oppSecondLastX, ballX))
      : Math.min(500, Math.min(oppSecondLastX, ballX));
    // Allow only a rare razor-thin timing gamble on fast breakouts so offsides still exist realistically,
    // while keeping attackers onside ~92% of the time.
    const gambleWave = Math.sin(minuteFloat * 2.9 + slotIndex * 2.3);
    const rareGamble =
      (role === 'ATA' || instr.infiltrateSpeed) && gambleWave > 0.9 ? 4 : -7;
    if (isHome) {
      baseX = Math.min(baseX, lineLimitX + rareGamble);
    } else {
      baseX = Math.max(baseX, lineLimitX - rareGamble);
    }
  }

  // Set piece spatial choreography
  if (phase === 'SET_PIECE_CORNER') {
    const cornerAtRight = ballX > 500;
    const boxX = cornerAtRight ? (isFutsal ? 840 : 885) : (isFutsal ? 160 : 115);
    if (hasBall) {
      if (role === 'ZAG' || role === 'ATA') {
        baseX = boxX + (cornerAtRight ? -24 : 24) + Math.sin(slotIndex * 2.4) * 26;
        baseY = 255 + (slotIndex % 4) * 30;
      } else if (role === 'MEI' || role === 'MC') {
        baseX = cornerAtRight ? 765 : 235;
        baseY = 235 + (slotIndex % 3) * 65;
      } else if (role === 'PE' || role === 'PD') {
        baseX = cornerAtRight ? 920 : 80;
        baseY = team.tactics.setPieceMode === 'SHORT' ? (ballY < 300 ? 95 : 505) : 345;
      }
    } else {
      baseX = cornerAtRight ? (isFutsal ? 885 : 915) : (isFutsal ? 115 : 85);
      baseY = 230 + (slotIndex % 5) * 36;
    }
  } else if (phase === 'SET_PIECE_THROWIN') {
    const touchY = throwInSideY === 'TOP' ? 54 : 546;
    const distFromBall = Math.abs(baseX - ballX);
    if (distFromBall < 240 && role !== 'ZAG') {
      baseX = ballX + (slotIndex % 2 === 0 ? 48 : -44) * dir;
      baseY =
        touchY +
        (throwInSideY === 'TOP'
          ? 42 + (slotIndex % 3) * 26
          : -42 - (slotIndex % 3) * 26);
    }
  } else if (phase === 'CROSS_IN_BOX') {
    const crossAtRight = ballX > 500;
    if (hasBall && (role === 'ATA' || role === 'MEI' || role === 'PE' || role === 'PD')) {
      baseX = crossAtRight ? (isFutsal ? 855 : 892) : (isFutsal ? 145 : 108);
      baseY = 240 + (slotIndex % 4) * 40;
    }
  } else if (phase === 'PENALTY_KICK') {
    const penBoxEdgeX = ballX > 500 ? (isFutsal ? 792 : 775) : (isFutsal ? 208 : 225);
    baseX = penBoxEdgeX + (isHome ? -22 : 22);
    baseY = 190 + (slotIndex % 5) * 55;
  } else if (phase === 'TEN_METER_KICK') {
    // 10m direct free kick without wall: all field players stay behind the ball line
    const behindBallX = ballX > 500 ? 675 : 325;
    baseX = behindBallX + (isHome ? -18 : 18);
    baseY = 140 + (slotIndex % 4) * 95;
  } else if (phase === 'OFFSIDE') {
    if (!hasBall) {
      baseX = isHome ? Math.min(ballX - 18, baseX) : Math.max(ballX + 18, baseX);
    } else {
      baseX = isHome ? Math.min(ballX + 60, baseX) : Math.max(ballX - 60, baseX);
    }
    baseX = Math.max(85, Math.min(915, baseX));
  } else if (phase === 'GOAL_SCORED') {
    const scoringSideIsRightGoal = ballX > 500;
    const isScoringTeam =
      (scoringSideIsRightGoal && isHome) || (!scoringSideIsRightGoal && !isHome);
    if (isScoringTeam) {
      if (role === 'ATA' || role === 'PE' || role === 'PD' || role === 'MEI') {
        const celX = scoringSideIsRightGoal ? 852 : 148;
        const celY = 278 + ((slotIndex % 4) - 1.5) * 24;
        baseX = celX + Math.sin(slotIndex * 1.9) * 20;
        baseY = celY;
      } else {
        baseX = isHome ? Math.min(485, baseX) : Math.max(515, baseX);
      }
    } else {
      baseX = isHome ? Math.min(462, baseX) : Math.max(538, baseX);
      const distCenter = Math.hypot(baseX - 500, baseY - 300);
      if (distCenter < 84) {
        baseX = isHome ? 412 : 588;
      }
    }
  }

  return {
    x: Math.max(56, Math.min(944, baseX)),
    y: Math.max(50, Math.min(550, baseY)),
  };
}

function atkHalf(isHome: boolean, ballX: number): number {
  return isHome ? ballX / 10 : (1000 - ballX) / 10;
}

function isInsideDefendingPenaltyBox(
  isHomeAtk: boolean,
  x: number,
  y: number,
  isFutsal = false
): boolean {
  if (isFutsal) {
    // 6-meter semicircular penalty D-arc around goal line (42, 300) and (958, 300)
    const gx = isHomeAtk ? 958 : 42;
    return Math.hypot(x - gx, y - 300) <= 128;
  }
  const inBoxY = y >= 166 && y <= 434;
  if (!inBoxY) return false;
  return isHomeAtk ? x >= 822 : x <= 178;
}

function getPenaltySpot(isHomeAtk: boolean, isFutsal = false): { x: number; y: number } {
  if (isFutsal) {
    return { x: isHomeAtk ? 830 : 170, y: 300 };
  }
  return { x: isHomeAtk ? 864 : 136, y: 300 };
}

function getTenMeterSpot(isHomeAtk: boolean): { x: number; y: number } {
  return { x: isHomeAtk ? 729 : 271, y: 300 };
}

function getSecondLastOpponent(
  state: TacticalMatchState,
  defPlayers: Player[],
  isHomeAtk: boolean
): { secondLastPlayer: Player; secondLastX: number } {
  const ranked = defPlayers
    .map((p) => ({
      player: p,
      x: getLiveCoord(state, p.id, isHomeAtk ? 760 : 240, 300).x,
    }))
    .sort((a, b) => (isHomeAtk ? b.x - a.x : a.x - b.x));

  const target = ranked[1] || ranked[0];
  return {
    secondLastPlayer: target?.player || defPlayers[0],
    secondLastX: target?.x ?? (isHomeAtk ? 760 : 240),
  };
}

function isCandidateOffsideNow(
  state: TacticalMatchState,
  defPlayers: Player[],
  candidate: Player,
  fromX: number,
  isHomeAtk: boolean
): boolean {
  if (state.isFutsal || candidate.position === 'GOL') return false;
  const { secondLastX } = getSecondLastOpponent(state, defPlayers, isHomeAtk);
  const cPos = getLiveCoord(state, candidate.id, fromX, 300);
  const inOppHalf = isHomeAtk ? cPos.x > 502 : cPos.x < 498;
  const aheadOfBall = isHomeAtk ? cPos.x > fromX + 3 : cPos.x < fromX - 3;
  if (!inOppHalf || !aheadOfBall) return false;
  const margin = isHomeAtk ? cPos.x - secondLastX : secondLastX - cPos.x;
  return margin > 2.5;
}

function checkOffsideOnPass(
  state: TacticalMatchState,
  defPlayers: Player[],
  passer: Player,
  receiver: Player,
  fromX: number,
  aimX: number,
  isHomeAtk: boolean,
  defTeam: LiveTeamState
): { offside: boolean; deepestDef: Player; spotX: number } {
  if (state.isFutsal || receiver.id === passer.id) {
    return { offside: false, deepestDef: defPlayers[0], spotX: aimX };
  }
  const { secondLastPlayer, secondLastX } = getSecondLastOpponent(
    state,
    defPlayers,
    isHomeAtk
  );

  const rPos = getLiveCoord(state, receiver.id, aimX, 300);

  // IFAB Law 11: Receiver is in offside position if ANY part of body is in opp half AND ahead of BOTH ball and 2nd-last opponent
  const inOppHalf = isHomeAtk ? rPos.x > 502 : rPos.x < 498;
  const aheadOfBall = isHomeAtk ? rPos.x > fromX + 3 : rPos.x < fromX - 3;
  if (!inOppHalf || !aheadOfBall || receiver.position === 'GOL') {
    return { offside: false, deepestDef: secondLastPlayer, spotX: rPos.x };
  }

  const clearMargin = isHomeAtk ? rPos.x - secondLastX : secondLastX - rPos.x;
  const clearlyPastLine = clearMargin > 6.5;
  const razorCloseToLine = clearMargin > -1.0 && clearMargin <= 6.5;

  const baseTrapChance =
    defTeam.tactics.defensiveLine === 'ADIANTADA'
      ? 0.045
      : defTeam.tactics.defensiveLine === 'EQUILIBRADA'
      ? 0.018
      : 0.006;
  const trapChance = baseTrapChance + (defTeam.tactics.opponentPlan?.offsideTrap ? 0.06 : 0);

  const flagProb = clearMargin > 12 ? 0.92 : 0.78;
  const offside =
    (clearlyPastLine && Math.random() < flagProb) ||
    (razorCloseToLine && Math.random() < trapChance);

  return {
    offside,
    deepestDef: secondLastPlayer,
    spotX: Math.max(70, Math.min(930, rPos.x)),
  };
}

export function computeTargetPositions(
  state: TacticalMatchState
): {
  homePositions: ({ x: number; y: number; player: Player; slotIdx: number } | null)[];
  awayPositions: ({ x: number; y: number; player: Player; slotIdx: number } | null)[];
} {
  const computeOppSecondLast = (team: LiveTeamState, isHomeDef: boolean) => {
    const xs = team.onPitchIds
      .filter((pid): pid is string => Boolean(pid))
      .map((pid) => {
        const p = team.club.players.find((pl) => pl.id === pid);
        const live = state.playerLivePos?.[pid];
        if (live) return live.x;
        return p?.position === 'GOL' ? (isHomeDef ? 58 : 942) : isHomeDef ? 255 : 745;
      })
      .sort((a, b) => (isHomeDef ? a - b : b - a));
    return xs[1] ?? xs[0] ?? (isHomeDef ? 255 : 745);
  };

  const homeSecondLastX = computeOppSecondLast(state.home, true);
  const awaySecondLastX = computeOppSecondLast(state.away, false);

  const buildFor = (team: LiveTeamState, isHome: boolean) => {
    const hasBall =
      (isHome && state.possessionSide === 'HOME') ||
      (!isHome && state.possessionSide === 'AWAY');
    const oppLineX = isHome ? awaySecondLastX : homeSecondLastX;

    return team.onPitchIds.map((pid, idx) => {
      if (!pid) return null;
      const player = team.club.players.find((p) => p.id === pid);
      if (!player) return null;

      if (state.carrierId === pid) {
        // On GOAL_SCORED, keep scorer celebrating near box instead of snapping inside goal net
        if (state.phase === 'GOAL_SCORED') {
          const celX = isHome ? 882 : 118;
          const celY = Math.max(190, Math.min(410, state.targetBallY + (idx % 2 === 0 ? -18 : 18)));
          return { x: celX, y: celY, player, slotIdx: idx };
        }
        // On OFFSIDE, taker visibly jogs straight to the ball spot to pick up and set it
        if (state.phase === 'OFFSIDE') {
          return {
            x: Math.max(56, Math.min(944, state.targetBallX + (isHome ? -10 : 10))),
            y: Math.max(50, Math.min(550, state.targetBallY)),
            player,
            slotIdx: idx,
          };
        }
        // On TEN_METER_KICK or PENALTY_KICK, taker steps up directly behind the ball spot
        if (state.phase === 'TEN_METER_KICK' || state.phase === 'PENALTY_KICK') {
          return {
            x: Math.max(56, Math.min(944, state.targetBallX + (isHome ? -12 : 12))),
            y: Math.max(50, Math.min(550, state.targetBallY)),
            player,
            slotIdx: idx,
          };
        }
        // On KICKOFF, taker stands right at the center spot (500, 300)
        if (state.phase === 'KICKOFF') {
          return {
            x: 500 + (isHome ? -14 : 14),
            y: 300,
            player,
            slotIdx: idx,
          };
        }
        const ctrlOffset = state.controlSettleTicks > 0 ? 6 : 12;
        const allowEdge =
          state.phase === 'SET_PIECE_CORNER' || state.phase === 'SET_PIECE_THROWIN';
        const minX = allowEdge ? 48 : 54;
        const maxX = allowEdge ? 952 : 946;
        const minY = allowEdge ? 46 : 50;
        const maxY = allowEdge ? 554 : 550;
        return {
          x: Math.max(minX, Math.min(maxX, state.targetBallX + (isHome ? -ctrlOffset : ctrlOffset))),
          y: Math.max(minY, Math.min(maxY, state.targetBallY)),
          player,
          slotIdx: idx,
        };
      }

      const coords = getSlotCoordinates(
        team,
        player,
        idx,
        isHome,
        hasBall,
        state.targetBallX,
        state.targetBallY,
        state.phase,
        state.minuteFloat,
        state.triangleReturnId,
        state.throwInSideY,
        state.duelDefenderId,
        state.motionKind,
        state.playerLivePos,
        oppLineX
      );
      return { ...coords, player, slotIdx: idx };
    });
  };

  return {
    homePositions: buildFor(state.home, true),
    awayPositions: buildFor(state.away, false),
  };
}

export function performTacticalSubstitution(
  team: LiveTeamState,
  outIndex: number,
  inPlayerId: string,
  minute: number
): { team: LiveTeamState; event: MatchEvent | null } {
  const isFutsal = team.onPitchIds.length === 5;
  if (!isFutsal && team.subsUsed >= 5) return { team, event: null };
  const outId = team.onPitchIds[outIndex];
  if (!outId || !team.benchIds.includes(inPlayerId)) return { team, event: null };

  const outPlayer = team.club.players.find((p) => p.id === outId);
  const inPlayer = team.club.players.find((p) => p.id === inPlayerId);
  if (!outPlayer || !inPlayer) return { team, event: null };
  if (outIndex > 0 && inPlayer.position === 'GOL') return { team, event: null };

  const slots = FORMATIONS[team.tactics.formation];
  const slot = slots?.[outIndex];
  if (slot && !canPlayerPlaySlot(inPlayer, slot, outIndex)) {
    return { team, event: null };
  }

  const nextPitch = [...team.onPitchIds];
  nextPitch[outIndex] = inPlayerId;

  let nextBench = team.benchIds.filter((id) => id !== inPlayerId);
  // No futsal as trocas são volantes e ilimitadas: quem sai volta ao banco e descansa
  if (isFutsal && !team.redCards[outId] && !team.injuredIds[outId]) {
    nextBench = [...nextBench, outId];
  }

  return {
    team: {
      ...team,
      onPitchIds: nextPitch,
      benchIds: nextBench,
      subsUsed: team.subsUsed + 1,
    },
    event: {
      minute,
      type: 'SUBSTITUTION',
      teamId: team.club.id,
      playerName: inPlayer.shortName,
      description: isFutsal
        ? `Troca volante (${team.club.identity.sigla}): entra ${inPlayer.shortName} no lugar de ${outPlayer.shortName}.`
        : `Substituição (${team.club.identity.sigla}): entra ${inPlayer.shortName} no lugar de ${outPlayer.shortName}.`,
    },
  };
}

export interface QueuedSubstitution {
  outIndex: number;
  inPlayerId: string;
}

export type HalftimePepTalkKind = 'ENERGY_CALM' | 'ALL_OUT_FIRE' | 'DEFENSE_FOCUS';

export interface HalftimeTeamDraft {
  tacticsPatch?: Partial<TeamTactics>;
  substitutions?: QueuedSubstitution[];
  pepTalk?: HalftimePepTalkKind;
}

export function cloneLiveTeamState(team: LiveTeamState): LiveTeamState {
  return {
    ...team,
    tactics: {
      ...team.tactics,
      playerInstructions: team.tactics.playerInstructions
        ? { ...team.tactics.playerInstructions }
        : undefined,
      opponentPlan: team.tactics.opponentPlan
        ? {
            ...team.tactics.opponentPlan,
            manMarks: team.tactics.opponentPlan.manMarks
              ? [...team.tactics.opponentPlan.manMarks]
              : undefined,
            hardTacklePlayerIds: team.tactics.opponentPlan.hardTacklePlayerIds
              ? [...team.tactics.opponentPlan.hardTacklePlayerIds]
              : undefined,
          }
        : undefined,
    },
    onPitchIds: [...team.onPitchIds],
    benchIds: [...team.benchIds],
    liveEnergy: { ...team.liveEnergy },
    liveConfidence: { ...(team.liveConfidence || {}) },
    liveNervousness: { ...(team.liveNervousness || {}) },
    yellowCards: { ...team.yellowCards },
    redCards: { ...team.redCards },
    injuredIds: { ...team.injuredIds },
    stats: { ...team.stats },
  };
}

export function previewTeamWithHalftimeDraft(
  baseTeam: LiveTeamState,
  draft?: HalftimeTeamDraft,
  minute = 46
): {
  team: LiveTeamState;
  events: MatchEvent[];
  appliedSubCount: number;
  tacticSummary: string | null;
} {
  let team = cloneLiveTeamState(baseTeam);
  const events: MatchEvent[] = [];
  const tacticChanges: string[] = [];

  if (draft?.tacticsPatch) {
    const patch = draft.tacticsPatch;
    const prevT = team.tactics;
    const nextT = { ...prevT, ...patch };
    const ts: 5 | 11 = team.onPitchIds.length === 5 ? 5 : 11;
    const stylesList = getPlayStylesForTeamSize(ts);

    if (patch.formation && patch.formation !== prevT.formation) {
      tacticChanges.push(`formação ${patch.formation}`);
    }
    if (patch.playStyle && patch.playStyle !== prevT.playStyle) {
      const stName = stylesList.find((s) => s.id === patch.playStyle)?.name || patch.playStyle;
      tacticChanges.push(stName);
    }
    if (patch.mentality && patch.mentality !== prevT.mentality) {
      tacticChanges.push(`mentalidade ${patch.mentality}`);
    }
    if (patch.pressure && patch.pressure !== prevT.pressure) {
      tacticChanges.push(`pressão ${patch.pressure}`);
    }
    if (patch.defensiveLine && patch.defensiveLine !== prevT.defensiveLine) {
      tacticChanges.push(`linha ${patch.defensiveLine}`);
    }
    if (patch.passingStyle && patch.passingStyle !== prevT.passingStyle) {
      tacticChanges.push(`passe ${patch.passingStyle}`);
    }
    if (patch.attackFocus && patch.attackFocus !== prevT.attackFocus) {
      tacticChanges.push(`foco ${describeTeamTactics(nextT, ts).focusLabel}`);
    }
    if (
      patch.flyingGoalkeeper !== undefined &&
      patch.flyingGoalkeeper !== prevT.flyingGoalkeeper
    ) {
      tacticChanges.push(
        patch.flyingGoalkeeper ? 'Goleiro-Linha (5x4)' : 'Goleiro fixo'
      );
    }

    team = { ...team, tactics: nextT };
  }

  let appliedSubCount = 0;
  if (draft?.substitutions && draft.substitutions.length > 0) {
    for (const sub of draft.substitutions) {
      const res = performTacticalSubstitution(team, sub.outIndex, sub.inPlayerId, minute);
      if (res.event) {
        team = res.team;
        events.push(res.event);
        appliedSubCount += 1;
      }
    }
  }

  let tacticSummary: string | null = null;
  if (tacticChanges.length > 0) {
    tacticSummary = `Ajuste no intervalo (${team.club.identity.sigla}): ${tacticChanges.join(' · ')}.`;
    events.push({
      minute,
      type: 'SUBSTITUTION',
      teamId: team.club.id,
      description: tacticSummary,
    });
  }

  return { team, events, appliedSubCount, tacticSummary };
}

export function buildAiHalftimeDraft(
  team: LiveTeamState,
  ownGoals: number,
  oppGoals: number,
  isFutsal: boolean
): HalftimeTeamDraft {
  if (team.club.isUser) return {};
  const diff = ownGoals - oppGoals;
  const tacticsPatch: Partial<TeamTactics> = {};
  const substitutions: QueuedSubstitution[] = [];
  const isSmallSided = team.onPitchIds.length === 5 || isFutsal;

  if (diff < 0) {
    tacticsPatch.mentality = diff <= -2 ? 'ULTRAOFENSIVO' : 'OFENSIVO';
    tacticsPatch.pressure = 'ALTA';
    tacticsPatch.defensiveLine = 'ADIANTADA';
    tacticsPatch.playStyle = diff <= -2 ? 'PRESSAO_ALTA' : 'TRANSICAO_RAPIDA';
    if (isSmallSided && diff <= -2) {
      tacticsPatch.formation = '1-1-2 Pressão (Futsal)';
    } else if (!isSmallSided && diff <= -2) {
      tacticsPatch.formation = '4-3-3 Ofensivo';
    }
  } else if (diff > 0) {
    tacticsPatch.mentality = diff === 1 ? 'DEFENSIVO' : 'EQUILIBRADO';
    tacticsPatch.defensiveLine = 'RECUADA';
    tacticsPatch.playStyle = 'CONTRA_ATAQUE_RAPIDO';
    tacticsPatch.attackFocus = 'COUNTER';
  }

  const maxSubs = isSmallSided ? 2 : Math.min(2, Math.max(0, 5 - team.subsUsed));
  if (maxSubs > 0 && team.benchIds.length > 0) {
    let working = cloneLiveTeamState({
      ...team,
      tactics: { ...team.tactics, ...tacticsPatch },
    });
    const candidates = working.onPitchIds
      .map((pid, idx) => {
        if (!pid || idx === 0) return null;
        const en = working.liveEnergy[pid] ?? 80;
        const ylw = working.yellowCards[pid] ?? 0;
        const score = en - (ylw > 0 ? 16 : 0);
        return { pid, idx, score };
      })
      .filter((c): c is { pid: string; idx: number; score: number } => Boolean(c))
      .filter((c) => c.score < (isSmallSided ? 78 : 74))
      .sort((a, b) => a.score - b.score);

    for (const cand of candidates) {
      if (substitutions.length >= maxSubs) break;
      const targetSlot = FORMATIONS[working.tactics.formation]?.[cand.idx];
      const benchPlayers = working.benchIds
        .map((id) => working.club.players.find((p) => p.id === id))
        .filter((p): p is Player => Boolean(p))
        .filter((p) =>
          targetSlot ? canPlayerPlaySlot(p, targetSlot, cand.idx) : p.position !== 'GOL'
        )
        .filter((p) => (working.liveEnergy[p.id] ?? 95) > cand.score + 6)
        .sort(
          (a, b) =>
            (working.liveEnergy[b.id] ?? 95) + b.ovr - ((working.liveEnergy[a.id] ?? 95) + a.ovr)
        );
      const pick = benchPlayers[0];
      if (pick) {
        const res = performTacticalSubstitution(working, cand.idx, pick.id, isSmallSided ? 21 : 46);
        if (res.event) {
          working = res.team;
          substitutions.push({ outIndex: cand.idx, inPlayerId: pick.id });
        }
      }
    }
  }

  return { tacticsPatch, substitutions };
}

export function applyHalftimeCommitAndStartSecondHalf(
  prev: TacticalMatchState,
  homeDraft?: HalftimeTeamDraft,
  awayDraft?: HalftimeTeamDraft
): TacticalMatchState {
  const isFutsal = prev.isFutsal || prev.home.onPitchIds.length === 5;
  const fullTime: 40 | 90 = prev.fullTimeMinutes || (isFutsal ? 40 : 90);
  const halftimeMin = isFutsal ? 20 : 45;
  const secondHalfStartMin = halftimeMin + 1;

  let home = cloneLiveTeamState(prev.home);
  let away = cloneLiveTeamState(prev.away);

  if (isFutsal) {
    home.stats.foulsInHalf = 0;
    away.stats.foulsInHalf = 0;
  }

  for (const pid of home.onPitchIds) {
    if (pid && !home.injuredIds[pid]) {
      home.liveEnergy[pid] = Math.min(96, (home.liveEnergy[pid] ?? 75) + 10);
    }
  }
  for (const bid of home.benchIds) {
    if (!home.injuredIds[bid]) {
      home.liveEnergy[bid] = Math.min(98, (home.liveEnergy[bid] ?? 85) + 16);
    }
  }
  for (const pid of away.onPitchIds) {
    if (pid && !away.injuredIds[pid]) {
      away.liveEnergy[pid] = Math.min(96, (away.liveEnergy[pid] ?? 75) + 10);
    }
  }
  for (const bid of away.benchIds) {
    if (!away.injuredIds[bid]) {
      away.liveEnergy[bid] = Math.min(98, (away.liveEnergy[bid] ?? 85) + 16);
    }
  }

  const applyPepTalkToTeam = (team: LiveTeamState, pepTalk?: HalftimePepTalkKind) => {
    if (!pepTalk) return;
    team.onPitchIds.forEach((pid) => {
      if (!pid || team.injuredIds[pid]) return;
      if (pepTalk === 'ENERGY_CALM') {
        team.liveEnergy[pid] = Math.min(99, (team.liveEnergy[pid] ?? 80) + 6);
        team.liveNervousness[pid] = Math.max(5, (team.liveNervousness[pid] ?? 16) - 8);
        team.liveConfidence[pid] = Math.min(99, (team.liveConfidence[pid] ?? 68) + 4);
      } else if (pepTalk === 'ALL_OUT_FIRE') {
        team.liveConfidence[pid] = Math.min(99, (team.liveConfidence[pid] ?? 68) + 10);
        team.liveNervousness[pid] = Math.max(5, (team.liveNervousness[pid] ?? 16) - 3);
      } else if (pepTalk === 'DEFENSE_FOCUS') {
        team.liveConfidence[pid] = Math.min(99, (team.liveConfidence[pid] ?? 68) + 6);
        team.liveNervousness[pid] = Math.max(5, (team.liveNervousness[pid] ?? 16) - 6);
      }
    });
  };
  applyPepTalkToTeam(home, homeDraft?.pepTalk);
  applyPepTalkToTeam(away, awayDraft?.pepTalk);

  const pepTalkLabel = (pepTalk?: HalftimePepTalkKind) =>
    pepTalk === 'ENERGY_CALM'
      ? 'Preleção calma & fôlego (+Energia/+Calma)'
      : pepTalk === 'ALL_OUT_FIRE'
      ? 'Preleção de raça máxima (+Confiança ofensiva)'
      : pepTalk === 'DEFENSE_FOCUS'
      ? 'Preleção foco defensivo (+Concentração)'
      : null;

  const homeApplied = previewTeamWithHalftimeDraft(home, homeDraft, secondHalfStartMin);
  const awayApplied = previewTeamWithHalftimeDraft(away, awayDraft, secondHalfStartMin);
  home = homeApplied.team;
  away = awayApplied.team;

  const homePep = pepTalkLabel(homeDraft?.pepTalk);
  const awayPep = pepTalkLabel(awayDraft?.pepTalk);
  if (homePep) {
    homeApplied.events.push({
      minute: secondHalfStartMin,
      type: 'SUBSTITUTION',
      teamId: home.club.id,
      description: `${home.club.identity.sigla}: ${homePep}.`,
    });
  }
  if (awayPep) {
    awayApplied.events.push({
      minute: secondHalfStartMin,
      type: 'SUBSTITUTION',
      teamId: away.club.id,
      description: `${away.club.identity.sigla}: ${awayPep}.`,
    });
  }

  if (homeApplied.tacticSummary) home.lastAiDecision = homeApplied.tacticSummary;
  if (awayApplied.tacticSummary) away.lastAiDecision = awayApplied.tacticSummary;

  const newEvents = [...prev.events];
  [...homeApplied.events, ...awayApplied.events].forEach((ev) => {
    newEvents.unshift(ev);
  });

  const totalAppliedChanges =
    homeApplied.events.length + awayApplied.events.length;
  newEvents.unshift({
    minute: secondHalfStartMin,
    type: 'KICKOFF',
    teamId: away.club.id,
    description: isFutsal
      ? `Bola rolando no 2º tempo de Futsal (20')! Faltas zeradas${totalAppliedChanges > 0 ? ' e ajustes do intervalo em quadra' : ''}.`
      : `Começa o 2º tempo (45')! ${away.club.identity.shortName} dá a saída${totalAppliedChanges > 0 ? ' com as mudanças do intervalo em campo' : ''}.`,
  });

  const kickoffAway =
    away.onPitchIds[away.onPitchIds.length - 1] ||
    away.onPitchIds[1] ||
    away.onPitchIds[0];

  const nextState: TacticalMatchState = {
    ...prev,
    isFutsal,
    fullTimeMinutes: fullTime,
    half: 2,
    halftimeCompleted: true,
    minuteFloat: halftimeMin,
    phase: 'KICKOFF',
    possessionSide: 'AWAY',
    carrierId: kickoffAway,
    duelDefenderId: null,
    lastAssisterId: null,
    triangleReturnId: null,
    controlSettleTicks: 0,
    ballX: 500,
    ballY: 300,
    targetBallX: 500,
    targetBallY: 300,
    ballArcHeight: 0,
    motionKind: 'KICKOFF',
    motionFromX: 500,
    motionFromY: 300,
    motionDurationSec: 1.15,
    home,
    away,
    events: newEvents,
    lastActionLabel: isFutsal
      ? '2º Tempo (20\') · Faltas zeradas e ajustes aplicados'
      : '2º Tempo (45\') · Bola rolando!',
  };

  const nextPositions = computeTargetPositions(nextState);
  const updatedLivePos: Record<string, { x: number; y: number }> = { ...prev.playerLivePos };
  nextPositions.homePositions.forEach((p) => {
    if (p) updatedLivePos[p.player.id] = { x: p.x, y: p.y };
  });
  nextPositions.awayPositions.forEach((p) => {
    if (p) updatedLivePos[p.player.id] = { x: p.x, y: p.y };
  });
  nextState.playerLivePos = updatedLivePos;

  return nextState;
}

function evaluateAiManager(
  team: LiveTeamState,
  isHome: boolean,
  ownGoals: number,
  oppGoals: number,
  minute: number,
  events: MatchEvent[],
  isFutsal = false
): LiveTeamState {
  if (team.club.isUser) return team;

  let next = { ...team, tactics: { ...team.tactics } };
  const diff = ownGoals - oppGoals;
  let decision: string | undefined;

  const isSmallSided = next.onPitchIds.length === 5 || isFutsal;
  const trailingMin = isSmallSided ? 16 : 42;
  const desperateMin = isSmallSided ? 31 : 74;
  const leadMin = isSmallSided ? 25 : 62;
  const lockMin = isSmallSided ? 33 : 77;
  const drawPushMin = isSmallSided ? 28 : 68;
  const subStartMin = isSmallSided ? 7 : 48;
  const maxSubs = isSmallSided ? 30 : 5;
  const fatigueCutoff = isSmallSided ? 67 : 58;

  // Resposta tática proativa quando sofre pressão ou desvantagem cedo
  if (diff <= -2 && minute >= (isSmallSided ? 10 : 28) && next.tactics.playStyle !== 'CONTRA_ATAQUE_RAPIDO' && next.tactics.mentality === 'EQUILIBRADO') {
    next.tactics.mentality = 'OFENSIVO';
    next.tactics.pressure = 'ALTA';
    next.tactics.playStyle = 'PRESSAO_ALTA';
    decision = `Técnico adversário sobe a marcação (${next.tactics.playStyle}) para tentar reagir ainda cedo!`;
  } else if (diff < 0 && minute >= trailingMin && next.tactics.mentality !== 'ULTRAOFENSIVO') {
    next.tactics.mentality = minute >= desperateMin ? 'ULTRAOFENSIVO' : 'OFENSIVO';
    next.tactics.pressure = 'ALTA';
    next.tactics.defensiveLine = 'ADIANTADA';
    next.tactics.playStyle = minute >= desperateMin ? 'TUDO_OU_NADA' : 'PRESSAO_ALTA';
    next.tactics.passingStyle = minute >= desperateMin ? (isSmallSided ? 'CURTO' : 'LONGO') : 'MISTO';
    if (next.tactics.opponentPlan && minute >= desperateMin) {
      next.tactics.opponentPlan = { ...next.tactics.opponentPlan, tackleIntensity: 'HARD' };
    }
    if (isSmallSided && minute >= desperateMin) {
      next.tactics.flyingGoalkeeper = true;
    }
    const atkForm: FormationId = isSmallSided ? '1-1-2 Pressão (Futsal)' : '4-3-3 Ofensivo';
    if (minute >= desperateMin && next.tactics.formation !== atkForm) {
      next.tactics.formation = atkForm;
    }
    decision =
      isSmallSided && minute >= desperateMin
        ? `Adversário lançou Goleiro-Linha (${next.tactics.formation} · 5 na linha) buscando o empate!`
        : `Adversário adiantou tudo (${next.tactics.formation} · PRESSÃO ALTA) buscando o empate!`;
  } else if (diff > 0 && minute >= leadMin && (!isHome || diff === 1)) {
    if (next.tactics.mentality !== 'RETRANCA' && next.tactics.mentality !== 'DEFENSIVO') {
      next.tactics.mentality = minute >= lockMin ? 'RETRANCA' : 'DEFENSIVO';
      next.tactics.pressure = 'BAIXA';
      next.tactics.defensiveLine = 'RECUADA';
      next.tactics.passingStyle = minute >= lockMin ? 'LONGO' : 'CURTO';
      next.tactics.playStyle = minute >= lockMin ? 'LINHA_BAIXA' : 'CONTRA_ATAQUE_RAPIDO';
      next.tactics.attackFocus = 'COUNTER';
      if (isSmallSided) next.tactics.flyingGoalkeeper = false;
      const defForm: FormationId = isSmallSided ? '3-1 Compacto (Futsal)' : '5-3-2';
      if (minute >= lockMin && next.tactics.formation !== defForm) {
        next.tactics.formation = defForm;
      }
      decision = isSmallSided
        ? `Adversário compactou nos 6m (${next.tactics.formation}) apostando no contra-ataque!`
        : `Adversário fechou a casinha (${next.tactics.formation} · ${next.tactics.mentality}) esperando o contra-ataque!`;
    }
  } else if (diff === 0 && minute >= drawPushMin && isHome && next.tactics.mentality === 'EQUILIBRADO') {
    next.tactics.mentality = 'OFENSIVO';
    next.tactics.attackFocus = Math.random() < 0.5 ? 'LEFT' : 'RIGHT';
    next.tactics.playStyle = 'ALAS_OFENSIVOS';
    decision = isSmallSided
      ? `Mandante passou a acelerar pelas alas (${next.tactics.attackFocus === 'LEFT' ? 'Ala Esquerda' : 'Ala Direita'}).`
      : `Mandante passou a explorar os lados (${next.tactics.attackFocus === 'LEFT' ? 'Ponta Esquerda' : 'Ponta Direita'}).`;
  }

  if (next.subsUsed < maxSubs && next.benchIds.length > 0 && minute >= subStartMin) {
    let subSlotIdx = -1;
    let lowestScore = 999;

    next.onPitchIds.forEach((pid, idx) => {
      if (!pid || idx === 0) return;
      const energy = next.liveEnergy[pid] ?? 80;
      const hasYellow = (next.yellowCards[pid] ?? 0) > 0;
      const isInjured = Boolean(next.injuredIds[pid]);
      const score = energy - (hasYellow ? 18 : 0) - (isInjured ? 38 : 0);
      if ((score < fatigueCutoff || isInjured) && score < lowestScore) {
        lowestScore = score;
        subSlotIdx = idx;
      }
    });

    if (subSlotIdx !== -1) {
      const targetSlot = FORMATIONS[next.tactics.formation]?.[subSlotIdx];
      const benchPlayers = next.benchIds
        .map((id) => next.club.players.find((p) => p.id === id))
        .filter((p): p is Player => Boolean(p))
        .filter((p) =>
          targetSlot ? canPlayerPlaySlot(p, targetSlot, subSlotIdx) : p.position !== 'GOL'
        )
        .filter((p) => (next.liveEnergy[p.id] ?? 95) > (lowestScore + (isSmallSided ? 8 : 0)))
        .sort((a, b) => (next.liveEnergy[b.id] ?? 95) + b.ovr - ((next.liveEnergy[a.id] ?? 95) + a.ovr));
      const pick = benchPlayers[0];
      if (pick) {
        const subResult = performTacticalSubstitution(next, subSlotIdx, pick.id, minute);
        next = subResult.team;
        if (subResult.event) {
          events.unshift(subResult.event);
        }
      }
    }
  }

  if (decision) {
    next.lastAiDecision = decision;
  }
  return next;
}

export function stepTacticalMatchTick(
  prev: TacticalMatchState,
  minutesDelta: number,
  syncLivePos = true,
  skipHalftimePause = false
): TacticalMatchState {
  if (prev.phase === 'FULLTIME' || prev.phase === 'PENALTY_SHOOTOUT') {
    return prev;
  }
  if (prev.phase === 'HALFTIME') {
    if (!skipHalftimePause) return prev;
    const isFut = prev.isFutsal || prev.home.onPitchIds.length === 5;
    const homeDraft = prev.home.club.isUser
      ? undefined
      : buildAiHalftimeDraft(prev.home, prev.homeGoals, prev.awayGoals, isFut);
    const awayDraft = prev.away.club.isUser
      ? undefined
      : buildAiHalftimeDraft(prev.away, prev.awayGoals, prev.homeGoals, isFut);
    const resumed = applyHalftimeCommitAndStartSecondHalf(prev, homeDraft, awayDraft);
    return stepTacticalMatchTick(resumed, minutesDelta, syncLivePos, true);
  }

  const isFutsal = prev.isFutsal || prev.home.onPitchIds.length === 5;
  const fullTime = prev.fullTimeMinutes || (isFutsal ? 40 : 90);
  const nextMinuteFloat = Math.min(fullTime, prev.minuteFloat + minutesDelta);
  const minute = Math.max(1, Math.floor(nextMinuteFloat));
  let half: 1 | 2 = prev.half || 1;
  let redCardPenalties: FutsalRedCardPenalty[] = [...(prev.redCardPenalties || [])];

  const newEvents = [...prev.events];
  const newScorers = [...prev.scorers];
  const newYellows = [...prev.yellows];
  const newReds = [...prev.reds];
  const newInjuries = [...prev.injuries];

  let home = {
    ...prev.home,
    onPitchIds: [...prev.home.onPitchIds],
    benchIds: [...prev.home.benchIds],
    liveEnergy: { ...prev.home.liveEnergy },
    liveConfidence: { ...(prev.home.liveConfidence || {}) },
    liveNervousness: { ...(prev.home.liveNervousness || {}) },
    yellowCards: { ...prev.home.yellowCards },
    redCards: { ...prev.home.redCards },
    injuredIds: { ...prev.home.injuredIds },
    stats: { ...prev.home.stats },
  };
  let away = {
    ...prev.away,
    onPitchIds: [...prev.away.onPitchIds],
    benchIds: [...prev.away.benchIds],
    liveEnergy: { ...prev.away.liveEnergy },
    liveConfidence: { ...(prev.away.liveConfidence || {}) },
    liveNervousness: { ...(prev.away.liveNervousness || {}) },
    yellowCards: { ...prev.away.yellowCards },
    redCards: { ...prev.away.redCards },
    injuredIds: { ...prev.away.injuredIds },
    stats: { ...prev.away.stats },
  };

  const restoreFutsalPenalty = (targetSide: 'HOME' | 'AWAY', reason: 'TIME' | 'GOAL') => {
    const idx = redCardPenalties.findIndex((p) => p.teamSide === targetSide);
    if (idx === -1) return;
    const pen = redCardPenalties[idx];
    const team = targetSide === 'HOME' ? home : away;
    if (team.onPitchIds[pen.slotIndex] === null) {
      const replacementId = team.benchIds.find((bid) => {
        const bp = team.club.players.find((p) => p.id === bid);
        return bp && (pen.slotIndex === 0 ? bp.position === 'GOL' : bp.position !== 'GOL');
      }) || team.benchIds[0];

      if (replacementId) {
        team.onPitchIds[pen.slotIndex] = replacementId;
        team.benchIds = team.benchIds.filter((id) => id !== replacementId);
        const rp = team.club.players.find((p) => p.id === replacementId);
        newEvents.unshift({
          minute,
          type: 'SUBSTITUTION',
          teamId: team.club.id,
          playerName: rp?.shortName,
          description:
            reason === 'GOAL'
              ? `Regra do Futsal! Após sofrer o gol, ${team.club.identity.shortName} recompõe a quadra com ${rp?.shortName || 'um reserva'} (4+1).`
              : `Fim dos 2 minutos de punição! ${team.club.identity.shortName} recompõe o quarteto com ${rp?.shortName || 'um reserva'} (4+1).`,
        });
      }
    }
    redCardPenalties.splice(idx, 1);
  };

  if (isFutsal && redCardPenalties.length > 0) {
    for (const pen of [...redCardPenalties]) {
      if (nextMinuteFloat >= pen.restoreAtMinute) {
        restoreFutsalPenalty(pen.teamSide, 'TIME');
      }
    }
  }

  // Proportional fatigue drain scaled cleanly by minutesDelta + full tactical loadout
  const drainScale = Math.max(0.25, minutesDelta / 0.45);
  const drainTeamEnergy = (team: LiveTeamState, isDefending: boolean) => {
    const styleP = getPlayStyleProfile(team.tactics.playStyle);
    const formP = FORMATION_PROFILES[team.tactics.formation];
    const pressP = getPressureProfile(team.tactics.pressure);
    const mentP = getMentalityProfile(team.tactics.mentality);

    const styleDrain = styleP.staminaCost;
    const formDrain = formP?.staminaMult ?? 1.0;
    const pressureDrain = isDefending ? pressP.staminaMult : 1 + (pressP.staminaMult - 1) * 0.45;
    const mentDrain = mentP.staminaMult;

    const missingPlayers = team.onPitchIds.filter((id) => id === null).length;
    const redCardDrain = 1 + missingPlayers * 0.14;
    const futsalIntensityScale = isFutsal ? 1.45 : 1.0;

    const oppPlan = team.tactics.opponentPlan;
    const tackleDrain =
      oppPlan?.tackleIntensity === 'HARD'
        ? 1.07
        : oppPlan?.tackleIntensity === 'CAUTIOUS'
        ? 0.94
        : 1.0;

    team.onPitchIds.forEach((pid, idx) => {
      if (!pid || idx === 0) return;
      const player = team.club.players.find((p) => p.id === pid);
      if (!player) return;
      const isManMarker = oppPlan?.manMarks?.some((m) => m.markerPlayerId === pid);
      const markerDrain = isManMarker ? 1.09 : 1.0;
      const fisResistance = 0.65 + (100 - player.stats.fis) * 0.008;
      const drop =
        0.35 *
        drainScale *
        futsalIntensityScale *
        styleDrain *
        formDrain *
        pressureDrain *
        mentDrain *
        tackleDrain *
        markerDrain *
        redCardDrain *
        fisResistance;
      team.liveEnergy[pid] = Math.max(20, (team.liveEnergy[pid] ?? 95) - drop);
    });

    // Bench players recover energy while resting for futsal rolling rotations
    if (isFutsal) {
      team.benchIds.forEach((bid) => {
        if (team.injuredIds[bid] || team.redCards[bid]) return;
        team.liveEnergy[bid] = Math.min(97, (team.liveEnergy[bid] ?? 85) + 1.35 * drainScale);
      });
    }
  };

  drainTeamEnergy(home, prev.possessionSide === 'AWAY');
  drainTeamEnergy(away, prev.possessionSide === 'HOME');

  // Halftime break at 45' (11v11) or 20' (Futsal 5x5)
  const halftimeMinute = isFutsal ? 20 : 45;
  if (
    half === 1 &&
    !prev.halftimeCompleted &&
    nextMinuteFloat >= halftimeMinute &&
    nextMinuteFloat < fullTime
  ) {
    if (skipHalftimePause) {
      const homeDraft = home.club.isUser
        ? undefined
        : buildAiHalftimeDraft(home, prev.homeGoals, prev.awayGoals, isFutsal);
      const awayDraft = away.club.isUser
        ? undefined
        : buildAiHalftimeDraft(away, prev.awayGoals, prev.homeGoals, isFutsal);
      const preHalftime: TacticalMatchState = {
        ...prev,
        isFutsal,
        fullTimeMinutes: fullTime,
        half: 1,
        redCardPenalties,
        minuteFloat: halftimeMinute,
        home,
        away,
        events: newEvents,
      };
      return applyHalftimeCommitAndStartSecondHalf(preHalftime, homeDraft, awayDraft);
    }

    newEvents.unshift({
      minute: halftimeMinute,
      type: 'HALFTIME',
      teamId: home.club.id,
      description: isFutsal
        ? `Intervalo (20')! ${home.club.identity.shortName} ${prev.homeGoals} x ${prev.awayGoals} ${away.club.identity.shortName}. Técnicos ajustam o time para o 2º tempo.`
        : `Fim do 1º tempo (45')! ${home.club.identity.shortName} ${prev.homeGoals} x ${prev.awayGoals} ${away.club.identity.shortName}. Intervalo aberto para alterações.`,
    });

    const pausedState: TacticalMatchState = {
      ...prev,
      isFutsal,
      fullTimeMinutes: fullTime,
      half: 1,
      halftimeCompleted: false,
      redCardPenalties,
      minuteFloat: halftimeMinute,
      phase: 'HALFTIME',
      carrierId: null,
      duelDefenderId: null,
      lastAssisterId: null,
      triangleReturnId: null,
      controlSettleTicks: 0,
      ballX: 500,
      ballY: 300,
      targetBallX: 500,
      targetBallY: 300,
      ballArcHeight: 0,
      motionKind: 'SET_PIECE',
      motionFromX: 500,
      motionFromY: 300,
      motionDurationSec: 0.6,
      home,
      away,
      events: newEvents,
      lastActionLabel: `Intervalo (${halftimeMinute}') · Ajustes táticos abertos`,
    };

    const nextPositions = computeTargetPositions(pausedState);
    const updatedLivePos: Record<string, { x: number; y: number }> = { ...prev.playerLivePos };
    nextPositions.homePositions.forEach((p) => {
      if (p) updatedLivePos[p.player.id] = { x: p.x, y: p.y };
    });
    nextPositions.awayPositions.forEach((p) => {
      if (p) updatedLivePos[p.player.id] = { x: p.x, y: p.y };
    });
    pausedState.playerLivePos = updatedLivePos;

    return pausedState;
  }

  if (nextMinuteFloat >= fullTime) {
    newEvents.unshift({
      minute: fullTime,
      type: 'FULLTIME',
      teamId: home.club.id,
      description: isFutsal
        ? `Fim dos 40 minutos de Futsal! ${home.club.identity.shortName} ${prev.homeGoals} x ${prev.awayGoals} ${away.club.identity.shortName}.`
        : `Fim dos 90 minutos! ${home.club.identity.shortName} ${prev.homeGoals} x ${prev.awayGoals} ${away.club.identity.shortName}.`,
    });

    if (prev.isKnockout && prev.homeGoals === prev.awayGoals) {
      newEvents.unshift({
        minute: fullTime,
        type: 'SHOOTOUT',
        teamId: home.club.id,
        description: 'Empate no mata-mata! A vaga será decidida na Disputa de Pênaltis!',
      });
      return {
        ...prev,
        isFutsal,
        fullTimeMinutes: fullTime,
        half,
        redCardPenalties,
        minuteFloat: fullTime,
        phase: 'PENALTY_SHOOTOUT',
        motionKind: 'SET_PIECE',
        motionDurationSec: 0.9,
        home,
        away,
        events: newEvents,
        lastActionLabel: 'Disputa de Pênaltis',
        shootout: {
          ...prev.shootout,
          active: true,
          turnSide: 'HOME',
        },
      };
    }

    return {
      ...prev,
      isFutsal,
      fullTimeMinutes: fullTime,
      half,
      redCardPenalties,
      minuteFloat: fullTime,
      phase: 'FULLTIME',
      motionKind: 'SET_PIECE',
      motionDurationSec: 0.5,
      home,
      away,
      events: newEvents,
      lastActionLabel: 'Partida Encerrada',
    };
  }

  let aiLastCheckMinute = prev.aiLastCheckMinute;
  const aiInterval = isFutsal ? 4 : 10;
  if (minute - aiLastCheckMinute >= aiInterval) {
    aiLastCheckMinute = minute;
    home = evaluateAiManager(home, true, prev.homeGoals, prev.awayGoals, minute, newEvents, isFutsal);
    away = evaluateAiManager(away, false, prev.awayGoals, prev.homeGoals, minute, newEvents, isFutsal);
  }

  let possessionSide = prev.possessionSide;
  const atkTeam = possessionSide === 'HOME' ? home : away;
  const defTeam = possessionSide === 'HOME' ? away : home;
  const isHomeAtk = possessionSide === 'HOME';

  if (isHomeAtk) home.stats.possessionTicks += 1;
  else away.stats.possessionTicks += 1;

  const atkPlayers = getOnPitchPlayers(atkTeam);
  const defPlayers = getOnPitchPlayers(defTeam);
  const defGk = getGoalkeeper(defTeam);

  const carrier =
    atkPlayers.find((p) => p.id === prev.carrierId) ||
    atkPlayers[Math.min(atkPlayers.length - 1, 6)] ||
    atkPlayers[0];

  const fromX = prev.targetBallX;
  const fromY = prev.targetBallY;

  let nextPhase: MatchPhase = prev.phase;
  let nextCarrierId: string | null = carrier?.id ?? null;
  let lastAssisterId = prev.lastAssisterId;
  let triangleReturnId = prev.triangleReturnId;
  let controlSettleTicks = prev.controlSettleTicks;
  let lastDecisionKind = prev.lastDecisionKind;
  let throwInSideY = prev.throwInSideY;
  let motionKind: MotionKind = 'PASS_FLIGHT';
  let motionDurationSec = 0.52;
  let duelDefenderId: string | null = prev.duelDefenderId;
  let dribbleChainCount = prev.dribbleChainCount;
  let postDribbleBoost = prev.postDribbleBoost;
  let targetBallX = prev.targetBallX;
  let targetBallY = prev.targetBallY;
  let ballArcHeight = 0;
  let homeGoals = prev.homeGoals;
  let awayGoals = prev.awayGoals;
  let lastActionLabel = prev.lastActionLabel;
  let lastGoalSide: 'HOME' | 'AWAY' | null =
    prev.phase === 'GOAL_SCORED' ? prev.lastGoalSide ?? null : null;
  let woodworkHitAt: TacticalMatchState['woodworkHitAt'] = null;
  let shotVisualTarget: TacticalMatchState['shotVisualTarget'] = null;
  let lastFoulClash: FoulClashVisual | null = null;
  let controversialMoment: ControversialMoment | null = null;
  let refereeErrors = prev.refereeErrors ?? 0;
  let lastShotPower = prev.lastShotPower;
  let lastShotAccuracy = prev.lastShotAccuracy;
  const lastShotWasUser = false;

  const refStrictness: RefereeStrictness = prev.refereeStrictness || 'EQUILIBRADO';
  const refFoulScale =
    refStrictness === 'RIGOROSO' ? 1.28 : refStrictness === 'PERMISSIVO' ? 0.78 : 1.0;
  const refCardScale =
    refStrictness === 'RIGOROSO' ? 1.35 : refStrictness === 'PERMISSIVO' ? 0.72 : 1.0;
  const refErrorChance =
    refStrictness === 'RIGOROSO' ? 0.19 : refStrictness === 'PERMISSIVO' ? 0.15 : 0.16;

  // Evolução orgânica de confiança e nervosismo conforme placar, minuto e cansaço
  const isLateDrama = nextMinuteFloat >= fullTime * 0.76 && Math.abs(homeGoals - awayGoals) <= 1;
  const updateEmotionTeam = (team: LiveTeamState, diff: number) => {
    const missing = team.onPitchIds.filter((id) => id === null).length;
    team.onPitchIds.forEach((pid) => {
      if (!pid) return;
      const curConf = team.liveConfidence[pid] ?? 68;
      const curNerv = team.liveNervousness[pid] ?? 14;
      const energy = team.liveEnergy[pid] ?? 85;
      const hasYellow = (team.yellowCards[pid] ?? 0) > 0;
      const nervDelta =
        (isLateDrama && diff <= 0 ? 0.38 : -0.14) +
        (missing > 0 ? 0.25 : 0) +
        (hasYellow ? 0.16 : 0) +
        (energy < 48 ? 0.22 : 0) +
        (prev.isKnockout && diff <= 0 ? 0.18 : 0);
      const confDelta = (diff > 0 ? 0.12 : diff < 0 ? -0.1 : 0.02) + (energy > 75 ? 0.04 : -0.05);
      team.liveConfidence[pid] = Math.max(30, Math.min(99, curConf + confDelta));
      team.liveNervousness[pid] = Math.max(6, Math.min(95, curNerv + nervDelta));
    });
  };
  updateEmotionTeam(home, homeGoals - awayGoals);
  updateEmotionTeam(away, awayGoals - homeGoals);

  const getInstr = (team: LiveTeamState, p: Player) =>
    resolveEffectivePlayerInstruction(p, team.tactics.playerInstructions?.[p.id]);

  const teamEffStat = (team: LiveTeamState, p: Player, key: keyof PlayerStats) => {
    const base = effStat(
      p,
      key,
      team.liveEnergy[p.id] ?? 85,
      team.club.morale,
      team.liveConfidence[p.id] ?? 68,
      team.liveNervousness[p.id] ?? 14,
      Boolean(team.injuredIds[p.id])
    );
    const instr = getInstr(team, p);
    const boost =
      key === 'vel'
        ? instr.velBoost
        : key === 'fin'
        ? instr.finBoost
        : key === 'pas'
        ? instr.pasBoost
        : key === 'dri'
        ? instr.driBoost
        : key === 'def'
        ? instr.defBoost
        : instr.fisBoost;
    return Math.min(99, base + boost);
  };

  let crowdMood: TacticalMatchState['crowdMood'] =
    prev.controversialMoment ? 'ANGRY_BOO' : prev.crowdMood || 'CALM';
  if (isLateDrama || prev.phase === 'PENALTY_KICK' || prev.phase === 'TEN_METER_KICK') {
    if (crowdMood !== 'ANGRY_BOO') crowdMood = 'TENSE';
  } else if (homeGoals > awayGoals || prev.phase === 'GOAL_SCORED') {
    crowdMood = 'ELECTRIC';
  } else if (crowdMood === 'ANGRY_BOO' && Math.random() < 0.22) {
    crowdMood = isLateDrama ? 'TENSE' : 'CALM';
  }

  const atkZone = isHomeAtk ? fromX / 10 : (1000 - fromX) / 10;
  const stylesForMatch = getPlayStylesForTeamSize(prev.isFutsal ? 5 : 11);
  const atkStyle = stylesForMatch.find((s) => s.id === atkTeam.tactics.playStyle);
  const defStyle = stylesForMatch.find((s) => s.id === defTeam.tactics.playStyle);

  const activeShout =
    prev.shoutBoost && prev.shoutBoost.expiresAtMinute > nextMinuteFloat
      ? prev.shoutBoost
      : null;
  const activeBenchOrder =
    prev.activeBenchOrder && prev.activeBenchOrder.expiresAtMinute > nextMinuteFloat
      ? prev.activeBenchOrder
      : null;
  const atkShout = activeShout?.side === (isHomeAtk ? 'HOME' : 'AWAY') ? activeShout.kind : null;
  const defShout = activeShout?.side === (isHomeAtk ? 'AWAY' : 'HOME') ? activeShout.kind : null;
  const atkOrder = activeBenchOrder?.side === (isHomeAtk ? 'HOME' : 'AWAY') ? activeBenchOrder.kind : null;
  const defOrder = activeBenchOrder?.side === (isHomeAtk ? 'AWAY' : 'HOME') ? activeBenchOrder.kind : null;

  const atkStylePRaw = getPlayStyleProfile(atkTeam.tactics.playStyle);
  const atkStyleP: PlayStyleProfile = {
    ...atkStylePRaw,
    passAccBonus:
      atkStylePRaw.passAccBonus +
      (atkShout === 'CALM' ? 6.5 : 0) +
      (atkOrder === 'POSSESSION_CALM' ? 7.0 : 0),
    controlBonus:
      atkStylePRaw.controlBonus + (atkOrder === 'POSSESSION_CALM' ? 6.0 : 0),
    shotQualityBonus:
      atkStylePRaw.shotQualityBonus +
      (atkShout === 'ROAR' ? 3.2 : atkShout === 'SHOOT_ON_SIGHT' ? 2.6 : atkShout === 'COUNTER' ? 1.8 : 0) +
      (atkOrder === 'LONG_SHOTS_NOW' ? 2.2 : atkOrder === 'BOX_CROSSES' ? 1.6 : 0),
    counterBonus:
      atkStylePRaw.counterBonus +
      (atkShout === 'COUNTER' ? 0.16 : 0) +
      (atkOrder === 'COUNTER_TRAP' ? 0.2 : 0),
    crossBonus:
      atkStylePRaw.crossBonus + (atkOrder === 'BOX_CROSSES' ? 0.28 : 0),
    triangleMult:
      atkStylePRaw.triangleMult *
      (atkShout === 'CALM' ? 1.25 : 1) *
      (atkOrder === 'POSSESSION_CALM' ? 1.38 : 1),
    forwardMult:
      atkStylePRaw.forwardMult *
      (atkShout === 'COUNTER' ? 1.32 : 1) *
      (atkOrder === 'COUNTER_TRAP' ? 1.4 : 1),
    tempoMult:
      atkStylePRaw.tempoMult *
      (atkShout === 'CALM' || atkOrder === 'POSSESSION_CALM'
        ? 1.07
        : atkShout === 'COUNTER' || atkOrder === 'COUNTER_TRAP'
        ? 0.88
        : 1),
  };

  const defStylePRaw = getPlayStyleProfile(defTeam.tactics.playStyle);
  const defStyleP: PlayStyleProfile = {
    ...defStylePRaw,
    pressBonus:
      defStylePRaw.pressBonus +
      (defShout === 'PRESSURE' ? 10 : defShout === 'ROAR' ? 5 : defShout === 'LOCK_BOX' ? 4 : 0) +
      (defOrder === 'BLITZ_PRESS' ? 12 : 0),
    boxDefBonus:
      defStylePRaw.boxDefBonus +
      (defShout === 'CALM' ? 0.06 : defShout === 'LOCK_BOX' ? 0.18 : 0) +
      (defOrder === 'LOCK_DEFENSE' ? 0.16 : 0),
    throughBallBlock:
      defStylePRaw.throughBallBlock + (defShout === 'LOCK_BOX' ? 0.18 : 0),
  };

  const atkFormP = FORMATION_PROFILES[atkTeam.tactics.formation];
  const defFormP = FORMATION_PROFILES[defTeam.tactics.formation];
  const atkMentP = getMentalityProfile(atkTeam.tactics.mentality);
  const defMentPRaw = getMentalityProfile(defTeam.tactics.mentality);
  const defMentP =
    defOrder === 'LOCK_DEFENSE' || defShout === 'LOCK_BOX'
      ? {
          ...defMentPRaw,
          boxDefBonus:
            defMentPRaw.boxDefBonus +
            (defOrder === 'LOCK_DEFENSE' ? 0.12 : 0) +
            (defShout === 'LOCK_BOX' ? 0.12 : 0),
        }
      : defMentPRaw;
  const defPressPRaw = getPressureProfile(defTeam.tactics.pressure);
  const defPressP =
    defShout === 'PRESSURE' || defOrder === 'BLITZ_PRESS'
      ? {
          ...defPressPRaw,
          pressMod:
            defPressPRaw.pressMod +
            (defShout === 'PRESSURE' ? 7 : 0) +
            (defOrder === 'BLITZ_PRESS' ? 9 : 0),
        }
      : defPressPRaw;
  const defLineP = getDefensiveLineProfile(defTeam.tactics.defensiveLine);
  const atkPassP = getPassingProfile(atkTeam.tactics.passingStyle);
  const atkFocusPRaw = getAttackFocusProfile(atkTeam.tactics.attackFocus);
  const atkFocusP =
    atkOrder === 'BOX_CROSSES'
      ? { ...atkFocusPRaw, crossMult: atkFocusPRaw.crossMult * 1.48 }
      : atkFocusPRaw;

  const liveMatchup = evaluateTacticalMatchup(
    atkTeam.tactics,
    defTeam.tactics,
    atkTeam.onPitchIds.length === 5 ? 5 : 11,
    atkTeam.club,
    defTeam.club
  );
  const atkChem = evaluateSquadChemistry(atkTeam.club);
  const defChem = evaluateSquadChemistry(defTeam.club);

  const defPlan = defTeam.tactics.opponentPlan;
  const atkPlan = atkTeam.tactics.opponentPlan;
  const carrierPlanRule =
    carrier && defPlan?.manMarks
      ? defPlan.manMarks.find(
          (m) => m.targetPlayerId === carrier.id && defTeam.onPitchIds.includes(m.markerPlayerId)
        )
      : undefined;
  const assignedMarkerPlayer = carrierPlanRule
    ? defPlayers.find((p) => p.id === carrierPlanRule.markerPlayerId)
    : undefined;
  const assignedMarkerDist = assignedMarkerPlayer
    ? Math.hypot(
        getLiveCoord(prev, assignedMarkerPlayer.id, fromX, fromY).x - fromX,
        getLiveCoord(prev, assignedMarkerPlayer.id, fromX, fromY).y - fromY
      )
    : Infinity;

  // Closest defender physically near the ball right now (man-marker steps in whenever close enough!)
  const closestDefInfo = findClosestFieldPlayer(prev, defPlayers, fromX, fromY);
  const useAssignedMarker = Boolean(assignedMarkerPlayer && assignedMarkerDist < 235);
  const closestDef = useAssignedMarker && assignedMarkerPlayer ? assignedMarkerPlayer : closestDefInfo.player;
  const effectiveDefDist = useAssignedMarker ? Math.min(closestDefInfo.dist, assignedMarkerDist * 0.85) : closestDefInfo.dist;
  duelDefenderId = closestDef.id;

  const isManMarked = Boolean(carrierPlanRule);
  const isTargetedHard = Boolean(
    carrier &&
      (carrierPlanRule?.intensity === 'HARD_TACKLE' ||
        defPlan?.hardTacklePlayerIds?.includes(carrier.id))
  );
  const defTackleMode = defPlan?.tackleIntensity || 'NORMAL';
  const defChannelLock = defPlan?.lockChannel || 'NONE';
  const isAtkLeftChannel = isHomeAtk ? fromY < 215 : fromY > 385;
  const isAtkRightChannel = isHomeAtk ? fromY > 385 : fromY < 215;
  const isAtkCenterChannel = fromY >= 200 && fromY <= 400;
  const inLockedChannel =
    (defChannelLock === 'LEFT' && isAtkLeftChannel) ||
    (defChannelLock === 'RIGHT' && isAtkRightChannel) ||
    (defChannelLock === 'CENTER' && isAtkCenterChannel);

  const pickTaker = (team: LiveTeamState, list: Player[]) => {
    const chosenId = team.tactics.setPieceTakerId;
    const chosen = chosenId ? list.find((p) => p.id === chosenId) : undefined;
    if (chosen) return chosen;
    return [...list].sort(
      (a, b) =>
        effStat(b, 'fin', team.liveEnergy[b.id] ?? 85, team.club.morale) +
        effStat(b, 'pas', team.liveEnergy[b.id] ?? 85, team.club.morale) -
        (effStat(a, 'fin', team.liveEnergy[a.id] ?? 85, team.club.morale) +
          effStat(a, 'pas', team.liveEnergy[a.id] ?? 85, team.club.morale))
    )[0];
  };

  // --- HANDLE SET PIECES & SPECIAL PHASES ---
  if (prev.phase === 'GOAL_SCORED') {
    possessionSide =
      prev.lastGoalSide === 'HOME'
        ? 'AWAY'
        : prev.lastGoalSide === 'AWAY'
        ? 'HOME'
        : prev.possessionSide === 'HOME'
        ? 'AWAY'
        : 'HOME';
    const restartTeam = possessionSide === 'HOME' ? home : away;
    const kickoffPlayer =
      restartTeam.onPitchIds[restartTeam.onPitchIds.length - 1] ||
      restartTeam.onPitchIds[Math.floor(restartTeam.onPitchIds.length / 2)] ||
      restartTeam.onPitchIds[1] ||
      restartTeam.onPitchIds[0];
    nextPhase = 'KICKOFF';
    nextCarrierId = kickoffPlayer;
    duelDefenderId = null;
    lastAssisterId = null;
    triangleReturnId = null;
    controlSettleTicks = 0;
    dribbleChainCount = 0;
    postDribbleBoost = false;
    targetBallX = 500;
    targetBallY = 300;
    ballArcHeight = 0;
    motionKind = 'KICKOFF';
    motionDurationSec = 1.55;
    lastGoalSide = null;
    lastActionLabel = `Formação recomposta · Saída no meio para ${restartTeam.club.identity.shortName}`;
  } else if (prev.phase === 'KICKOFF' && carrier) {
    // Realistic center-circle kickoff tap to a supporting teammate in own half
    const ownHalfTargets = atkPlayers.filter(
      (p) => p.id !== carrier.id && p.position !== 'GOL'
    );
    const receiver = pickWeightedPlayer(
      ownHalfTargets.length > 0 ? ownHalfTargets : atkPlayers.filter((p) => p.id !== carrier.id),
      (p) => {
        if (['MC', 'MEI', 'VOL'].includes(p.position)) return p.stats.pas * 2.2;
        if (['LE', 'LD', 'ZAG'].includes(p.position)) return p.stats.pas * 1.1;
        return p.stats.pas * 0.9;
      }
    );
    const aim = aimPassAtReceiver(prev, receiver, 500, 300, isHomeAtk, -14, 0.95);
    atkTeam.stats.passesAttempted += 1;
    atkTeam.stats.passesCompleted += 1;
    nextPhase = 'BUILD_UP';
    nextCarrierId = receiver.id;
    lastAssisterId = carrier.id;
    triangleReturnId = carrier.position !== 'ZAG' ? carrier.id : null;
    controlSettleTicks = 1;
    duelDefenderId = null;
    targetBallX = Math.max(95, Math.min(905, isHomeAtk ? Math.min(478, aim.x) : Math.max(522, aim.x)));
    targetBallY = aim.y;
    ballArcHeight = 2;
    motionKind = 'PASS_FLIGHT';
    motionDurationSec = Math.max(0.36, aim.durationSec);
    lastActionLabel = `Saída de bola: ${carrier.shortName} toca para ${receiver.shortName} iniciar o jogo`;
  } else if (prev.phase === 'OFFSIDE') {
    const restartDef = atkTeam;
    const starter =
      restartDef.club.players.find((p) => p.id === prev.carrierId) ||
      atkPlayers.find((p) => p.position === 'ZAG') ||
      getGoalkeeper(restartDef);
    const passTargets = atkPlayers.filter((p) => p.id !== starter.id && p.position !== 'GOL');
    const receiver =
      passTargets.length > 0
        ? pickWeightedPlayer(passTargets, (p) =>
            ['VOL', 'MC', 'LE', 'LD', 'MEI'].includes(p.position)
              ? p.stats.pas * 2
              : p.stats.pas
          )
        : starter;
    const aim = aimPassAtReceiver(prev, receiver, fromX, fromY, isHomeAtk, 10, 0.95);
    atkTeam.stats.passesAttempted += 1;
    atkTeam.stats.passesCompleted += 1;
    nextPhase = 'BUILD_UP';
    nextCarrierId = receiver.id;
    lastAssisterId = starter.id;
    triangleReturnId = null;
    controlSettleTicks = 1;
    targetBallX = aim.x;
    targetBallY = aim.y;
    ballArcHeight = 6;
    motionKind = 'PASS_FLIGHT';
    motionDurationSec = aim.durationSec;
    lastActionLabel = `${starter.shortName} ajeita a bola e cobra o impedimento para ${receiver.shortName}`;
  } else if (prev.phase === 'PENALTY_KICK') {
    const taker = pickTaker(atkTeam, atkPlayers);
    const takerEnergy = atkTeam.liveEnergy[taker.id] ?? 80;
    const gkEnergy = defTeam.liveEnergy[defGk.id] ?? 90;

    const takerFin = effStat(taker, 'fin', takerEnergy, atkTeam.club.morale);
    const gkAbility =
      effStat(defGk, 'def', gkEnergy, defTeam.club.morale) * 0.55 + defGk.ovr * 0.45;

    atkTeam.stats.shots += 1;
    const convProb = Math.max(0.55, Math.min(0.91, 0.74 + (takerFin - gkAbility) * 0.008));

    targetBallX = isHomeAtk ? 986 : 14;
    targetBallY = 262 + Math.random() * 76;
    ballArcHeight = 11;
    motionKind = 'SHOT_FLIGHT';
    motionDurationSec = 0.52;
    postDribbleBoost = false;
    dribbleChainCount = 0;

    if (Math.random() < convProb) {
      atkTeam.stats.shotsOnTarget += 1;
      if (isHomeAtk) homeGoals += 1;
      else awayGoals += 1;
      if (isFutsal) restoreFutsalPenalty(isHomeAtk ? 'AWAY' : 'HOME', 'GOAL');
      newScorers.push({ clubId: atkTeam.club.id, playerId: taker.id });
      newEvents.unshift({
        minute,
        type: 'GOAL',
        teamId: atkTeam.club.id,
        playerName: taker.shortName,
        description: `GOOOOL de PÊNALTI! ${taker.name} desloca ${defGk.shortName} e marca para o ${atkTeam.club.identity.shortName}!`,
      });
      lastActionLabel = `Gol de Pênalti · ${taker.shortName}`;
      nextPhase = 'GOAL_SCORED';
      lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
      crowdMood = 'ELECTRIC';
      targetBallX = isHomeAtk ? 986 : 14;
      shotVisualTarget = { x: targetBallX, y: targetBallY, outcome: 'GOAL' };
      motionDurationSec = 1.05;
    } else {
      atkTeam.stats.shotsOnTarget += 1;
      defTeam.stats.saves += 1;
      newEvents.unshift({
        minute,
        type: 'SAVE',
        teamId: defTeam.club.id,
        playerName: defGk.shortName,
        description: `DEFENDEU ${defGk.shortName}! O goleiro pega o pênalti batido por ${taker.shortName}!`,
      });
      lastActionLabel = `Pênalti defendido por ${defGk.shortName}!`;
      possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
      nextPhase = 'BUILD_UP';
      nextCarrierId = defGk.id;
      controlSettleTicks = 1;
      targetBallX = isHomeAtk ? 940 : 60;
      targetBallY = 300;
    }
  } else if (prev.phase === 'TEN_METER_KICK') {
    const taker = pickTaker(atkTeam, atkPlayers);
    const takerEnergy = atkTeam.liveEnergy[taker.id] ?? 80;
    const gkEnergy = defTeam.liveEnergy[defGk.id] ?? 90;

    const takerFin = effStat(taker, 'fin', takerEnergy, atkTeam.club.morale);
    const gkAbility =
      effStat(defGk, 'def', gkEnergy, defTeam.club.morale) * 0.58 + defGk.ovr * 0.42;

    atkTeam.stats.shots += 1;
    const convProb = Math.max(0.45, Math.min(0.8, 0.62 + (takerFin - gkAbility) * 0.008));

    targetBallX = isHomeAtk ? 986 : 14;
    targetBallY = 266 + Math.random() * 68;
    ballArcHeight = 7;
    motionKind = 'SHOT_FLIGHT';
    motionDurationSec = 0.44;
    postDribbleBoost = false;
    dribbleChainCount = 0;

    if (Math.random() < convProb) {
      atkTeam.stats.shotsOnTarget += 1;
      if (isHomeAtk) homeGoals += 1;
      else awayGoals += 1;
      if (isFutsal) restoreFutsalPenalty(isHomeAtk ? 'AWAY' : 'HOME', 'GOAL');
      newScorers.push({ clubId: atkTeam.club.id, playerId: taker.id });
      newEvents.unshift({
        minute,
        type: 'TEN_METER',
        teamId: atkTeam.club.id,
        playerName: taker.shortName,
        description: `GOOOOL DE TIRO DE 10M! ${taker.name} solta a bomba sem barreira e vence ${defGk.shortName}!`,
      });
      lastActionLabel = `Gol de tiro livre de 10m · ${taker.shortName}!`;
      nextPhase = 'GOAL_SCORED';
      lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
      motionDurationSec = 1.1;
    } else {
      atkTeam.stats.shotsOnTarget += 1;
      defTeam.stats.saves += 1;
      newEvents.unshift({
        minute,
        type: 'SAVE',
        teamId: defTeam.club.id,
        playerName: defGk.shortName,
        description: `DEFENDEU ${defGk.shortName}! Goleiro fecha o ângulo e pega o tiro de 10m de ${taker.shortName}!`,
      });
      lastActionLabel = `Tiro de 10m defendido por ${defGk.shortName}!`;
      possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
      nextPhase = 'BUILD_UP';
      nextCarrierId = defGk.id;
      controlSettleTicks = 1;
      targetBallX = isHomeAtk ? 940 : 60;
      targetBallY = 300;
    }
  } else if (prev.phase === 'SET_PIECE_FREEKICK') {
    const taker = pickTaker(atkTeam, atkPlayers);
    const takerEnergy = atkTeam.liveEnergy[taker.id] ?? 80;
    const takerFin = effStat(taker, 'fin', takerEnergy, atkTeam.club.morale);
    const takerPas = effStat(taker, 'pas', takerEnergy, atkTeam.club.morale);
    const gkAbility = defGk.ovr * 0.95;

    postDribbleBoost = false;
    dribbleChainCount = 0;

    if (atkZone >= 70 && Math.random() < 0.72) {
      atkTeam.stats.shots += 1;
      const aimMouthY = 256 + Math.random() * 88;
      ballArcHeight = 20;
      motionKind = 'SHOT_FLIGHT';
      const goalProb = Math.max(0.03, Math.min(0.14, 0.06 + (takerFin - gkAbility) * 0.0045));
      const saveProb = Math.max(0.24, Math.min(0.42, 0.32 + (gkAbility - takerFin) * 0.004));
      const fkRoll = Math.random();

      if (fkRoll < goalProb) {
        atkTeam.stats.shotsOnTarget += 1;
        if (isHomeAtk) homeGoals += 1;
        else awayGoals += 1;
        newScorers.push({ clubId: atkTeam.club.id, playerId: taker.id });
        newEvents.unshift({
          minute,
          type: 'GOAL',
          teamId: atkTeam.club.id,
          playerName: taker.shortName,
          description: `GOLAÇO DE FALTA! ${taker.name} acerta o ângulo de ${defGk.shortName}!`,
        });
        lastActionLabel = `Golaço de falta · ${taker.shortName}`;
        nextPhase = 'GOAL_SCORED';
        lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
        targetBallX = isHomeAtk ? 986 : 14;
        targetBallY = 262 + Math.random() * 76;
        shotVisualTarget = { x: targetBallX, y: targetBallY, outcome: 'GOAL' };
        motionDurationSec = 1.35;
      } else if (fkRoll < goalProb + saveProb) {
        atkTeam.stats.shotsOnTarget += 1;
        defTeam.stats.saves += 1;
        newEvents.unshift({
          minute,
          type: 'SAVE',
          teamId: defTeam.club.id,
          playerName: defGk.shortName,
          description: `Cobrança perigosa de ${taker.shortName}, mas ${defGk.shortName} voa e espalma!`,
        });
        lastActionLabel = `Falta defendida por ${defGk.shortName}`;
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'BUILD_UP';
        nextCarrierId = defGk.id;
        controlSettleTicks = 1;
        targetBallX = isHomeAtk ? 945 : 55;
        targetBallY = 300;
        shotVisualTarget = { x: isHomeAtk ? 954 : 46, y: aimMouthY, outcome: 'SAVE' };
        motionDurationSec = 0.68;
      } else if (Math.random() < 0.35) {
        const blockerWall =
          defPlayers.find((p) => p.position !== 'GOL') || defGk;
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'TRANSITION';
        nextCarrierId = blockerWall.id;
        controlSettleTicks = 1;
        targetBallX = isHomeAtk ? 840 : 160;
        targetBallY = 285 + Math.random() * 30;
        shotVisualTarget = { x: isHomeAtk ? 840 : 160, y: aimMouthY, outcome: 'SAVE' };
        motionDurationSec = 0.5;
        lastActionLabel = `Falta de ${taker.shortName} explode na barreira!`;
      } else {
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'BUILD_UP';
        nextCarrierId = defGk.id;
        controlSettleTicks = 1;
        targetBallX = isHomeAtk ? 945 : 55;
        targetBallY = 300;
        shotVisualTarget = { x: isHomeAtk ? 980 : 20, y: Math.random() < 0.5 ? 202 : 398, outcome: 'MISS' };
        motionDurationSec = 0.56;
        lastActionLabel = `${taker.shortName} bate falta colocada, mas a bola passa sobre o travessão`;
      }
    } else {
      const receiver = pickWeightedPlayer(
        atkPlayers.filter((p) => p.id !== taker.id && p.position !== 'GOL'),
        (p) => {
          if (p.position === 'ZAG' && atkZone >= 45) return 0.01;
          const base = ['ATA', 'PE', 'PD', 'MEI', 'MC'].includes(p.position)
            ? p.stats.pas + p.stats.fis
            : p.stats.pas * 0.5;
          return base * (isCandidateOffsideNow(prev, defPlayers, p, fromX, isHomeAtk) ? 0.03 : 1);
        }
      );
      const aim = aimPassAtReceiver(prev, receiver, fromX, fromY, isHomeAtk, 14);
      const passOk = Math.random() < Math.min(0.93, 0.76 + (takerPas - 70) * 0.01);
      atkTeam.stats.passesAttempted += 1;
      motionKind = 'PASS_FLIGHT';
      motionDurationSec = aim.durationSec;

      const fkOffside = checkOffsideOnPass(
        prev,
        defPlayers,
        taker,
        receiver,
        fromX,
        aim.x,
        isHomeAtk,
        defTeam
      );

      if (!isFutsal && fkOffside.offside) {
        atkTeam.stats.offsides += 1;
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        const spotY = Math.max(58, Math.min(542, aim.y));
        const defOutfield = defPlayers.filter(
          (p) => p.position !== 'GOL' && ['ZAG', 'LE', 'LD', 'VOL'].includes(p.position)
        );
        const fetcher =
          (isHomeAtk && fkOffside.spotX > 880) || (!isHomeAtk && fkOffside.spotX < 120)
            ? defGk
            : findClosestFieldPlayer(
                prev,
                defOutfield.length > 0 ? defOutfield : defPlayers,
                fkOffside.spotX,
                spotY
              ).player;
        nextCarrierId = fetcher.id;
        duelDefenderId = fetcher.id;
        controlSettleTicks = 0;
        lastAssisterId = null;
        triangleReturnId = null;
        targetBallX = fkOffside.spotX;
        targetBallY = spotY;
        ballArcHeight = 4;
        motionKind = 'SET_PIECE';
        motionDurationSec = 1.3;
        nextPhase = 'OFFSIDE';
        newEvents.unshift({
          minute,
          type: 'OFFSIDE',
          teamId: atkTeam.club.id,
          playerName: receiver.shortName,
          description: `Impedimento na bola parada! Bandeira levantada para ${receiver.shortName} (${atkTeam.club.identity.sigla}).`,
        });
        lastActionLabel = `IMPEDIMENTO! ${receiver.shortName} partiu antes na cobrança de falta`;
      } else if (passOk) {
        atkTeam.stats.passesCompleted += 1;
        nextCarrierId = receiver.id;
        lastAssisterId = taker.id;
        controlSettleTicks = 1;
        targetBallX = aim.x;
        targetBallY = aim.y;
        ballArcHeight = 10;
        const nextZone = isHomeAtk ? targetBallX / 10 : (1000 - targetBallX) / 10;
        nextPhase = nextZone >= 70 ? 'ATTACK_BOX' : 'BUILD_UP';
        lastActionLabel = `Falta cobrada por ${taker.shortName} para ${receiver.shortName}`;
      } else {
        const interceptor = findClosestToSegment(prev, defPlayers, fromX, fromY, aim.x, aim.y);
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextCarrierId = interceptor.player.id;
        duelDefenderId = interceptor.player.id;
        controlSettleTicks = 1;
        targetBallX = interceptor.projX;
        targetBallY = interceptor.projY;
        motionKind = 'INTERCEPT_CUT';
        nextPhase = 'TRANSITION';
        lastActionLabel = `${interceptor.player.shortName} intercepta a cobrança de ${taker.shortName}`;
      }
    }
  } else if (prev.phase === 'SET_PIECE_CORNER') {
    const taker = pickTaker(atkTeam, atkPlayers);
    const header = pickWeightedPlayer(
      atkPlayers.filter((p) => p.id !== taker.id && p.position !== 'GOL'),
      (p) => p.stats.fis * 0.5 + p.stats.fin * 0.5
    );

    // Mostra o cruzamento alto do escanteio entrando na área ANTES da cabeçada/chute!
    ballArcHeight = isFutsal ? 8 : 34;
    targetBallX = isHomeAtk ? (isFutsal ? 872 : 896) : (isFutsal ? 128 : 104);
    targetBallY = 248 + Math.random() * 104;
    motionKind = 'CROSS_FLIGHT';
    motionDurationSec = 0.78;
    nextPhase = 'CROSS_IN_BOX';
    nextCarrierId = header.id;
    lastAssisterId = taker.id;
    controlSettleTicks = 0;
    postDribbleBoost = false;
    dribbleChainCount = 0;
    lastActionLabel = isFutsal
      ? `${taker.shortName} cobra escanteio forte na área buscando ${header.shortName}!`
      : `Escanteio alto de ${taker.shortName} viajando na área para ${header.shortName}!`;
  } else if (prev.phase === 'SET_PIECE_THROWIN') {
    const thrower = pickWeightedPlayer(
      atkPlayers.filter((p) => p.position !== 'GOL'),
      (p) => (['LD', 'LE', 'PE', 'PD'].includes(p.position) ? 3.5 : 1)
    );
    const supportList = atkPlayers.filter((p) => p.id !== thrower.id && p.position !== 'GOL');
    const receiver = pickWeightedPlayer(supportList, (p) => {
      const rPos = getLiveCoord(prev, p.id, fromX, fromY);
      const proximity = Math.max(0.3, 2.2 - Math.hypot(rPos.x - fromX, rPos.y - fromY) / 180);
      return (p.stats.pas + p.stats.dri) * proximity;
    });
    const aim = aimPassAtReceiver(prev, receiver, fromX, fromY, isHomeAtk, 8);

    const throwPas = effStat(thrower, 'pas', atkTeam.liveEnergy[thrower.id] ?? 85, atkTeam.club.morale);
    const keepProb = Math.max(0.8, Math.min(0.96, 0.88 + (throwPas - closestDef.stats.def) * 0.006));

    atkTeam.stats.passesAttempted += 1;
    motionKind = 'PASS_FLIGHT';
    motionDurationSec = aim.durationSec;
    postDribbleBoost = false;
    dribbleChainCount = 0;

    if (Math.random() < keepProb) {
      atkTeam.stats.passesCompleted += 1;
      nextCarrierId = receiver.id;
      lastAssisterId = thrower.id;
      triangleReturnId = null;
      controlSettleTicks = 1;
      targetBallX = aim.x;
      targetBallY = aim.y;
      ballArcHeight = isFutsal ? 3 : 10;
      nextPhase = 'BUILD_UP';
      lastDecisionKind = 'THROWIN';
      lastActionLabel = isFutsal
        ? `Tiro lateral com os pés: ${thrower.shortName} toca para ${receiver.shortName}`
        : `Lateral cobrado por ${thrower.shortName} para apoio de ${receiver.shortName}`;
    } else {
      const interceptor = findClosestToSegment(prev, defPlayers, fromX, fromY, aim.x, aim.y);
      possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
      nextCarrierId = interceptor.player.id;
      duelDefenderId = interceptor.player.id;
      lastAssisterId = null;
      triangleReturnId = null;
      controlSettleTicks = 1;
      targetBallX = interceptor.projX;
      targetBallY = interceptor.projY;
      motionKind = 'INTERCEPT_CUT';
      nextPhase = 'TRANSITION';
      lastActionLabel = isFutsal
        ? `${interceptor.player.shortName} corta a cobrança de lateral com os pés!`
        : `${interceptor.player.shortName} intercepta a cobrança de lateral!`;
    }
  } else if (prev.phase === 'CROSS_IN_BOX') {
    const crosser = carrier;
    const targets = atkPlayers.filter((p) => p.id !== crosser.id && p.position !== 'GOL');
    const attacker = pickWeightedPlayer(targets, (p) => {
      if (p.position === 'ZAG') return 0.01;
      const pInstr = getInstr(atkTeam, p);
      let w = (p.stats.fin * 0.55 + p.stats.fis * 0.45) * pInstr.boxTargetMult;
      if (['ATA', 'MEI'].includes(p.position)) w *= 1.95;
      if (['PE', 'PD'].includes(p.position)) w *= 1.3;
      return w;
    });
    const attackerInstr = getInstr(atkTeam, attacker);
    const defender = pickWeightedPlayer(
      defPlayers.filter((p) => p.position !== 'GOL'),
      (p) => {
        const dInstr = getInstr(defTeam, p);
        const mult = (p.position === 'ZAG' ? 1.6 : 1) * dInstr.tacklePowerMult;
        return (p.stats.def + p.stats.fis) * mult;
      }
    );
    const defenderInstr = getInstr(defTeam, defender);

    const atkAerial =
      teamEffStat(atkTeam, attacker, 'fin') * 0.52 +
      teamEffStat(atkTeam, attacker, 'fis') * 0.48 +
      (prev.postDribbleBoost ? 4 : 0) +
      (attackerInstr.campInBox ? 4.5 : 0) +
      atkFormP.twinStrikerSynergy * 18 +
      atkFormP.lateMidRunBonus * 16 +
      atkStyleP.crossBonus * 14;
    const defAerial =
      teamEffStat(defTeam, defender, 'def') * 0.54 +
      teamEffStat(defTeam, defender, 'fis') * 0.46 +
      (defenderInstr.tightMark ? 3.5 : 0) +
      defFormP.boxAerialDef * 28 +
      defStyleP.boxDefBonus * 24 +
      defMentP.boxDefBonus * 18;
    const gkEnergy = defTeam.liveEnergy[defGk.id] ?? 90;

    const headerMouthY = 260 + Math.random() * 80;
    postDribbleBoost = false;
    dribbleChainCount = 0;

    if (atkAerial + (Math.random() * 24 - 11) > defAerial) {
      atkTeam.stats.shots += 1;
      const gkAbility =
        effStat(defGk, 'def', gkEnergy, defTeam.club.morale) * 0.58 + defGk.ovr * 0.42;
      const goalProb = Math.max(
        0.06,
        Math.min(isFutsal ? 0.28 : 0.22, (isFutsal ? 0.14 : 0.095) + (atkAerial - gkAbility) * 0.0055)
      );
      const saveProb = Math.max(0.22, Math.min(0.42, 0.31 + (gkAbility - atkAerial) * 0.004));
      const headRoll = Math.random();

      if (headRoll < goalProb) {
        atkTeam.stats.shotsOnTarget += 1;
        if (isHomeAtk) homeGoals += 1;
        else awayGoals += 1;
        if (isFutsal) restoreFutsalPenalty(isHomeAtk ? 'AWAY' : 'HOME', 'GOAL');
        newScorers.push({
          clubId: atkTeam.club.id,
          playerId: attacker.id,
          assistId: crosser.id,
        });
        newEvents.unshift({
          minute,
          type: 'GOAL',
          teamId: atkTeam.club.id,
          playerName: attacker.shortName,
          assistName: crosser.shortName,
          description: isFutsal
            ? `GOOOOL NA SEGUNDA TRAVE! ${crosser.shortName} cruza rasteiro e ${attacker.name} só empurra para o gol!`
            : `GOOOOL! Cruzamento preciso de ${crosser.shortName} e ${attacker.name} completa para a rede!`,
        });
        lastActionLabel = isFutsal
          ? `Gol na 2ª trave · ${attacker.shortName}`
          : `Gol de cruzamento · ${attacker.shortName}`;
        nextPhase = 'GOAL_SCORED';
        lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
        targetBallX = isHomeAtk ? 986 : 14;
        targetBallY = 264 + Math.random() * 72;
        shotVisualTarget = { x: targetBallX, y: targetBallY, outcome: 'GOAL' };
        ballArcHeight = isFutsal ? 7 : 13;
        motionKind = 'SHOT_FLIGHT';
        motionDurationSec = 1.35;
        lastAssisterId = null;
        triangleReturnId = null;
      } else if (headRoll < goalProb + saveProb) {
        atkTeam.stats.shotsOnTarget += 1;
        defTeam.stats.saves += 1;
        const cornerWon = Math.random() < 0.48;
        ballArcHeight = isFutsal ? 6 : 12;
        motionKind = 'SHOT_FLIGHT';
        motionDurationSec = 0.64;
        if (cornerWon) {
          atkTeam.stats.corners += 1;
          nextPhase = 'SET_PIECE_CORNER';
          targetBallX = isHomeAtk ? 975 : 25;
          targetBallY = Math.random() < 0.5 ? 30 : 570;
          shotVisualTarget = { x: isHomeAtk ? 955 : 45, y: headerMouthY, outcome: 'CORNER' };
          newEvents.unshift({
            minute,
            type: 'CORNER',
            teamId: atkTeam.club.id,
            playerName: defGk.shortName,
            description: `DEFESAÇA DE ${defGk.shortName}! Goleiro salva o desvio à queima-roupa de ${attacker.shortName}!`,
          });
          lastActionLabel = `${defGk.shortName} espalma o desvio de ${attacker.shortName}! Escanteio`;
        } else {
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          nextPhase = 'BUILD_UP';
          nextCarrierId = defGk.id;
          controlSettleTicks = 1;
          targetBallX = isHomeAtk ? 945 : 55;
          targetBallY = 300;
          shotVisualTarget = { x: isHomeAtk ? 952 : 48, y: headerMouthY, outcome: 'SAVE' };
          newEvents.unshift({
            minute,
            type: 'SAVE',
            teamId: defTeam.club.id,
            playerName: defGk.shortName,
            description: `${defGk.shortName} encaixa firme o cabeceio perigoso de ${attacker.shortName}!`,
          });
          lastActionLabel = isFutsal
            ? `${defGk.shortName} defende e já prepara reposição com as mãos`
            : `${defGk.shortName} segura a finalização após cruzamento`;
        }
      } else {
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'BUILD_UP';
        nextCarrierId = defGk.id;
        controlSettleTicks = 1;
        targetBallX = isHomeAtk ? 945 : 55;
        targetBallY = 300;
        ballArcHeight = isFutsal ? 8 : 16;
        motionKind = 'SHOT_FLIGHT';
        motionDurationSec = 0.56;
        shotVisualTarget = { x: isHomeAtk ? 980 : 20, y: Math.random() < 0.5 ? 205 : 395, outcome: 'MISS' };
        lastActionLabel = `${attacker.shortName} desvia de primeira, mas manda pra fora!`;
      }
    } else {
      const midRebound = atkPlayers.find((p) => p.position === 'MEI' || p.position === 'MC');
      if (midRebound && Math.random() < 0.42) {
        const rebPos = getLiveCoord(prev, midRebound.id, isHomeAtk ? 765 : 235, 300);
        nextCarrierId = midRebound.id;
        controlSettleTicks = 1;
        targetBallX = Math.max(95, Math.min(905, rebPos.x));
        targetBallY = Math.max(70, Math.min(530, rebPos.y));
        motionKind = 'PASS_FLIGHT';
        motionDurationSec = 0.5;
        nextPhase = 'ATTACK_BOX';
        lastActionLabel = `${defender.shortName} intercepta o passe, e ${midRebound.shortName} fica com a sobra!`;
      } else {
        const clrPos = getLiveCoord(prev, defender.id, isHomeAtk ? 840 : 160, 300);
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'TRANSITION';
        nextCarrierId = defender.id;
        controlSettleTicks = 1;
        targetBallX = Math.max(95, Math.min(905, clrPos.x));
        targetBallY = Math.max(70, Math.min(530, clrPos.y));
        motionKind = 'PASS_FLIGHT';
        motionDurationSec = 0.5;
        lastActionLabel = isFutsal
          ? `${defender.shortName} trava o passe na 2ª trave de ${crosser.shortName}`
          : `${defender.shortName} afasta o cruzamento de ${crosser.shortName}`;
      }
    }
  } else if (prev.controlSettleTicks > 0 && carrier) {
    // --- DOMÍNIO / CONTROLE DA BOLA ---
    const carrierEnergy = atkTeam.liveEnergy[carrier.id] ?? 85;
    const ctrlSkill =
      effStat(carrier, 'dri', carrierEnergy, atkTeam.club.morale) * 0.58 +
      effStat(carrier, 'pas', carrierEnergy, atkTeam.club.morale) * 0.42 +
      atkStyleP.controlBonus +
      atkFormP.midfieldCtrl * 12;

    const defenderIsClose =
      effectiveDefDist < (defTeam.tactics.pressure === 'ALTA' ? 120 : 92) ||
      defTeam.tactics.playStyle === 'PRESSAO_ALTA' ||
      (isManMarked && effectiveDefDist < 145);
    const pressPressure =
      defPressP.pressMod +
      defStyleP.pressBonus +
      defLineP.compactPressMod +
      (isManMarked ? 5.5 : 0) +
      (isTargetedHard ? 4.5 : 0) +
      (inLockedChannel ? 3.5 : 0) +
      (effStat(closestDef, 'def', defTeam.liveEnergy[closestDef.id] ?? 85, defTeam.club.morale) - ctrlSkill) * 0.24;

    const badTouchChance = defenderIsClose
      ? Math.max(
          0.012,
          Math.min(
            0.22,
            0.042 +
              pressPressure * 0.0045 +
              (isManMarked ? 0.025 : 0) +
              (isTargetedHard ? 0.018 : 0) -
              liveMatchup.possessionEdge * 0.12
          )
        )
      : 0;

    if (Math.random() < badTouchChance) {
      possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
      nextCarrierId = closestDef.id;
      duelDefenderId = closestDef.id;
      controlSettleTicks = 0;
      triangleReturnId = null;
      lastAssisterId = null;
      dribbleChainCount = 0;
      postDribbleBoost = false;
      targetBallX = Math.max(60, Math.min(940, fromX + (isHomeAtk ? 18 : -18)));
      targetBallY = Math.max(50, Math.min(550, fromY + (Math.random() * 24 - 12)));
      motionKind = 'TACKLE_CLASH';
      motionDurationSec = 0.42 * defStyleP.tempoMult;
      nextPhase = 'TRANSITION';
      lastActionLabel = `Pressão força erro na pisada! ${closestDef.shortName} toma a bola de ${carrier.shortName}`;
    } else {
      const dir = isHomeAtk ? 1 : -1;
      controlSettleTicks = 0;
      motionKind = 'SETTLE_TOUCH';
      motionDurationSec = Math.max(0.24, Math.min(0.46, 0.34 * atkStyleP.tempoMult));
      targetBallX = Math.max(85, Math.min(915, fromX + dir * (12 + Math.random() * 14)));
      targetBallY = Math.max(55, Math.min(545, fromY + (Math.random() * 24 - 12)));
      lastActionLabel = `${carrier.shortName} domina com firmeza e observa as opções`;
    }
  } else if (atkZone >= (isFutsal ? 64 : 70) && carrier) {
    // --- FINAL THIRD / ZONA DE FINALIZAÇÃO ---
    if (carrier.position === 'ZAG' || (carrier.position === 'GOL' && !(isFutsal && (atkTeam.tactics.flyingGoalkeeper || atkTeam.tactics.playStyle === 'TUDO_OU_NADA')))) {
      const fwdTarget = pickWeightedPlayer(
        atkPlayers.filter((p) => p.id !== carrier.id && p.position !== 'GOL' && p.position !== 'ZAG'),
        (p) => (['ATA', 'MEI', 'PE', 'PD'].includes(p.position) ? p.stats.fin + p.stats.pas : p.stats.pas * 0.5)
      );
      const aim = aimPassAtReceiver(prev, fwdTarget, fromX, fromY, isHomeAtk, 12);
      atkTeam.stats.passesAttempted += 1;
      atkTeam.stats.passesCompleted += 1;
      nextCarrierId = fwdTarget.id;
      lastAssisterId = carrier.id;
      triangleReturnId = null;
      controlSettleTicks = 1;
      targetBallX = aim.x;
      targetBallY = aim.y;
      motionKind = 'PASS_FLIGHT';
      motionDurationSec = aim.durationSec;
      nextPhase = 'ATTACK_BOX';
      lastActionLabel = `${carrier.shortName} aciona ${fwdTarget.shortName} no ataque e recompõe a defesa`;
    } else {
    const shooter = carrier;
    const shooterPers = getPlayerPersonality(shooter);
    const shooterInstr = getInstr(atkTeam, shooter);

    const shooterDri = teamEffStat(atkTeam, shooter, 'dri');
    const shooterVel = teamEffStat(atkTeam, shooter, 'vel');
    const blocker = closestDef;
    const blockerPers = getPlayerPersonality(blocker);
    const blockerInstr = getInstr(defTeam, blocker);
    const blockerEnergy = defTeam.liveEnergy[blocker.id] ?? 85;
    const blockerDef = teamEffStat(defTeam, blocker, 'def');
    const blockerFis = teamEffStat(defTeam, blocker, 'fis');

    const isWideBall = fromY < 168 || fromY > 432;
    const isWingerOrBack = ['PE', 'PD', 'LE', 'LD'].includes(shooter.position);

    const maxBoxDribbles = shooterPers.id === 'DRIBLADOR' || shooterInstr.dribbleMult > 1.25 ? 3 : 2;
    const baseBoxDriChance =
      shooterDri >= 84 && prev.dribbleChainCount < maxBoxDribbles
        ? 0.38
        : shooterDri >= 76 && prev.dribbleChainCount === 0
        ? 0.16
        : shooterPers.id === 'DRIBLADOR' && prev.dribbleChainCount < 2
        ? 0.24
        : 0;
    const boxDribbleAttemptChance =
      (baseBoxDriChance *
        atkStyleP.dribbleAttemptMult *
        shooterPers.dribbleBias *
        shooterInstr.dribbleMult *
        (isTargetedHard ? 0.78 : isManMarked ? 0.86 : 1) *
        (inLockedChannel ? 0.84 : 1)) /
      (shooterInstr.boxShotMult > 1.15 ? 1.35 : 1);

    if (Math.random() < boxDribbleAttemptChance) {
      const dir = isHomeAtk ? 1 : -1;
      const flankOpenBonus = isWideBall ? defFormP.flankVulnerability * 18 : 0;
      const personalityDuelEdge =
        (shooterPers.id === 'DRIBLADOR' ? 4 : 0) -
        (blockerPers.id === 'XERIFE' ? 3.5 : 0) -
        (blockerInstr.tightMark ? 3.0 : 0) -
        (blockerInstr.tackleHard ? 2.0 : 0) -
        (isManMarked ? 3.2 : 0) -
        (isTargetedHard ? 3.0 : 0) -
        (inLockedChannel ? 2.5 : 0);
      const duelProb = Math.max(
        0.34,
        Math.min(
          0.92,
          0.56 +
            (shooterDri * 0.72 +
              shooterVel * 0.28 +
              flankOpenBonus +
              personalityDuelEdge -
              (blockerDef * 0.58 + blockerFis * 0.42)) *
              0.014
        )
      );

      if (Math.random() < duelProb) {
        const cutY =
          fromY < 260
            ? 28 + Math.random() * 25
            : fromY > 340
            ? -(28 + Math.random() * 25)
            : Math.random() * 44 - 22;
        targetBallX = Math.max(85, Math.min(915, fromX + dir * (34 + Math.random() * 24)));
        targetBallY = Math.max(60, Math.min(540, fromY + cutY));
        motionKind = 'DRIBBLE_RUN';
        motionDurationSec = 0.52 * atkStyleP.tempoMult;
        dribbleChainCount = prev.dribbleChainCount + 1;
        postDribbleBoost = true;
        lastDecisionKind = 'CARRY';
        lastActionLabel =
          shooterPers.id === 'DRIBLADOR'
            ? `${shooter.shortName} ginga no 1x1, entorta ${blocker.shortName} e abre o chute!`
            : `${shooter.shortName} entorta ${blocker.shortName} no drible e abre espaço!`;
      } else {
        const tackleMult =
          (isTargetedHard ? 1.65 : 1) *
          blockerInstr.foulRiskMult *
          (defTackleMode === 'HARD' ? 1.32 : defTackleMode === 'CAUTIOUS' ? 0.62 : 1) *
          refFoulScale;
        const foulOnBeat =
          Math.random() <
          Math.max(
            0.1,
            Math.min(
              0.72,
              (0.24 +
                (blockerFis > 79 ? 0.08 : 0) +
                defPressP.foulMod * 3.0 +
                defStyleP.foulRiskBonus * 2.3) *
                (0.72 + blockerPers.foulBias * 0.35) *
                tackleMult
            )
          );
        if (foulOnBeat) {
          // Ocasionalmente o árbitro erra e manda seguir gerando revolta e polêmica!
          const missedCall = Math.random() < (refStrictness === 'PERMISSIVO' ? 0.16 : 0.09);
          if (missedCall) {
            refereeErrors += 1;
            crowdMood = 'ANGRY_BOO';
            lastFoulClash = {
              id: nextMatchEventSeq++,
              x: fromX,
              y: fromY,
              fouledPlayerId: shooter.id,
              fouledSide: isHomeAtk ? 'HOME' : 'AWAY',
              isControversial: true,
              isCard: 'NONE',
              protestLabel: 'NADA?! O JUIZ MANDOU SEGUIR!',
            };
            controversialMoment = {
              id: nextMatchEventSeq++,
              kind: 'MISSED_FOUL',
              minute,
              x: fromX,
              y: fromY,
              headline: 'LANCE POLÊMICO! Árbitro ignora queda na área!',
              detail: `${shooter.shortName} cai após dividida com ${blocker.shortName}, mas ${prev.refereeName || 'o árbitro'} manda o jogo seguir!`,
            };
            possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
            nextCarrierId = blocker.id;
            duelDefenderId = blocker.id;
            controlSettleTicks = 1;
            dribbleChainCount = 0;
            postDribbleBoost = false;
            motionKind = 'TACKLE_CLASH';
            motionDurationSec = 0.52;
            nextPhase = 'TRANSITION';
            newEvents.unshift({
              minute,
              type: 'FOUL',
              teamId: atkTeam.club.id,
              playerName: shooter.shortName,
              description: `POLÊMICA! ${shooter.shortName} cai pedindo falta de ${blocker.shortName}, mas o árbitro manda seguir sob vaias!`,
            });
            lastActionLabel = `POLÊMICA! ${shooter.shortName} cai e reclama com o árbitro!`;
          } else {
            defTeam.stats.foulsCommitted += 1;
            if (isFutsal) defTeam.stats.foulsInHalf += 1;
            const inBox = isInsideDefendingPenaltyBox(isHomeAtk, fromX, fromY, isFutsal);
            const cardProb = Math.max(
              0.14,
              Math.min(
                0.86,
                (0.38 +
                  (blockerFis >= 80 || blockerPers.id === 'XERIFE' ? 0.16 : 0) +
                  (isTargetedHard ? 0.14 : 0) +
                  (defTackleMode === 'HARD' ? 0.1 : defTackleMode === 'CAUTIOUS' ? -0.1 : 0) +
                  defPressP.yellowMod +
                  defStyleP.yellowBias) *
                  refCardScale
              )
            );
            let cardIssued: 'YELLOW' | 'RED' | 'NONE' = 'NONE';
            if (Math.random() < cardProb) {
              defTeam.yellowCards[blocker.id] = (defTeam.yellowCards[blocker.id] ?? 0) + 1;
              defTeam.stats.yellowCards += 1;
              newYellows.push({ clubId: defTeam.club.id, playerId: blocker.id });
              if (defTeam.yellowCards[blocker.id] >= 2) {
                cardIssued = 'RED';
                defTeam.redCards[blocker.id] = true;
                defTeam.stats.redCards += 1;
                newReds.push({ clubId: defTeam.club.id, playerId: blocker.id });
                const idx = defTeam.onPitchIds.indexOf(blocker.id);
                if (idx !== -1) {
                  defTeam.onPitchIds[idx] = null;
                  if (isFutsal) {
                    redCardPenalties.push({
                      teamSide: isHomeAtk ? 'AWAY' : 'HOME',
                      slotIndex: idx,
                      restoreAtMinute: nextMinuteFloat + 2,
                    });
                  }
                }
                newEvents.unshift({
                  minute,
                  type: 'RED',
                  teamId: defTeam.club.id,
                  playerName: blocker.shortName,
                  description: isFutsal
                    ? `EXPULSO NO FUTSAL! ${blocker.shortName} leva o 2º amarelo! ${defTeam.club.identity.shortName} joga 2 min (ou até sofrer gol) com 1 a menos.`
                    : `EXPULSO! ${blocker.shortName} leva o 2º amarelo ao parar o drible de ${shooter.shortName}!`,
                });
              } else {
                cardIssued = 'YELLOW';
                newEvents.unshift({
                  minute,
                  type: 'YELLOW',
                  teamId: defTeam.club.id,
                  playerName: blocker.shortName,
                  description:
                    blockerPers.id === 'XERIFE'
                      ? `Amarelo para o xerife ${blocker.shortName} por chegada dura no drible de ${shooter.shortName}.`
                      : `Amarelo para ${blocker.shortName} por falta no drible de ${shooter.shortName}.`,
                });
              }
            }
            const isControversialCall = Math.random() < refErrorChance && (inBox || cardIssued !== 'NONE');
            if (isControversialCall) {
              refereeErrors += 1;
              crowdMood = 'ANGRY_BOO';
              controversialMoment = {
                id: nextMatchEventSeq++,
                kind: inBox ? 'DOUBTFUL_PENALTY' : 'HARSH_CARD',
                minute,
                x: fromX,
                y: fromY,
                headline: inBox ? 'PÊNALTI DUVIDOSO! Muita reclamação!' : 'CARTÃO CONTESTADO! Jogadores cercam o juiz!',
                detail: `${defTeam.club.identity.shortName} se revolta com a marcação sobre ${shooter.shortName}!`,
              };
            }
            lastFoulClash = {
              id: nextMatchEventSeq++,
              x: fromX,
              y: fromY,
              fouledPlayerId: shooter.id,
              fouledSide: isHomeAtk ? 'HOME' : 'AWAY',
              isControversial: isControversialCall,
              isCard: cardIssued,
              protestLabel: isControversialCall ? 'FOI NA BOLA! ABSURDO!' : cardIssued !== 'NONE' ? 'RECLAMAÇÃO!' : 'FALTA!',
            };
            defTeam.liveNervousness[blocker.id] = Math.min(95, (defTeam.liveNervousness[blocker.id] ?? 18) + 12);
            motionKind = 'TACKLE_CLASH';
            motionDurationSec = isControversialCall || cardIssued !== 'NONE' ? 1.32 : 1.12;
            dribbleChainCount = 0;
            postDribbleBoost = false;
            if (inBox) {
              const spot = getPenaltySpot(isHomeAtk, isFutsal);
              nextPhase = 'PENALTY_KICK';
              targetBallX = spot.x;
              targetBallY = spot.y;
              crowdMood = 'TENSE';
              newEvents.unshift({
                minute,
                type: 'PENALTY',
                teamId: atkTeam.club.id,
                playerName: shooter.shortName,
                description: isFutsal
                  ? `PÊNALTI NOS 6 METROS! ${shooter.shortName} é derrubado dentro da área por ${blocker.shortName}!`
                  : `PÊNALTI${isControversialCall ? ' MUITO RECLAMADO' : ''}! ${shooter.shortName} dribla dentro da área e é derrubado por ${blocker.shortName}!`,
              });
              lastActionLabel = `Pênalti sofrido por ${shooter.shortName}!`;
            } else if (isFutsal && defTeam.stats.foulsInHalf >= 6) {
              atkTeam.stats.tenMeterKicks += 1;
              const spot10 = getTenMeterSpot(isHomeAtk);
              nextPhase = 'TEN_METER_KICK';
              targetBallX = spot10.x;
              targetBallY = spot10.y;
              crowdMood = 'TENSE';
              newEvents.unshift({
                minute,
                type: 'TEN_METER',
                teamId: atkTeam.club.id,
                playerName: shooter.shortName,
                description: `${defTeam.stats.foulsInHalf}ª FALTA ACUMULADA (${defTeam.club.identity.sigla})! Tiro livre direto dos 10 metros sem barreira para ${atkTeam.club.identity.shortName}!`,
              });
              lastActionLabel = `ESTOUROU FALTAS! Tiro livre dos 10m para ${atkTeam.club.identity.sigla}!`;
            } else {
              nextPhase = 'SET_PIECE_FREEKICK';
              lastActionLabel =
                isFutsal && defTeam.stats.foulsInHalf === 5
                  ? `5ª falta acumulada (${defTeam.club.identity.sigla})! Próxima dá tiro de 10m`
                  : `Falta sofrida por ${shooter.shortName} perto da área`;
            }
          }
        } else {
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          nextCarrierId = blocker.id;
          duelDefenderId = blocker.id;
          controlSettleTicks = 1;
          dribbleChainCount = 0;
          postDribbleBoost = false;
          triangleReturnId = null;
          motionKind = 'TACKLE_CLASH';
          motionDurationSec = 0.45;
          nextPhase = 'TRANSITION';
          lastActionLabel = `Bote limpo de ${blocker.shortName}, que desarma ${shooter.shortName} na dividida!`;
        }
      }
    } else if (
      isWideBall &&
      isWingerOrBack &&
      Math.random() <
        Math.max(
          0.18,
          Math.min(0.84, (0.48 + atkStyleP.crossBonus) * atkFocusP.crossMult)
        )
    ) {
      if (Math.random() < (atkTeam.tactics.playStyle === 'TIKI_TAKA' ? 0.35 : 0.65)) {
        const boxReceiver = pickWeightedPlayer(
          atkPlayers.filter((p) => p.id !== shooter.id && p.position !== 'GOL'),
          (p) => {
            const pInstr = getInstr(atkTeam, p);
            const baseW = ['ATA', 'MEI', 'PD', 'PE'].includes(p.position)
              ? p.stats.fin + p.stats.fis
              : 15;
            const onsideMult = isCandidateOffsideNow(prev, defPlayers, p, fromX, isHomeAtk)
              ? 0.05
              : 1;
            return baseW * pInstr.boxTargetMult * onsideMult;
          }
        );
        const crossAimX = isHomeAtk ? (isFutsal ? 870 : 898) : (isFutsal ? 130 : 102);
        const crossAimY = 248 + Math.random() * 104;
        const crossOffside = checkOffsideOnPass(
          prev,
          defPlayers,
          shooter,
          boxReceiver,
          fromX,
          crossAimX,
          isHomeAtk,
          defTeam
        );
        if (!isFutsal && crossOffside.offside) {
          atkTeam.stats.offsides += 1;
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          const defOutfield = defPlayers.filter(
            (p) => p.position !== 'GOL' && ['ZAG', 'LE', 'LD', 'VOL'].includes(p.position)
          );
          const fetcher =
            (isHomeAtk && crossOffside.spotX > 880) || (!isHomeAtk && crossOffside.spotX < 120)
              ? defGk
              : findClosestFieldPlayer(
                  prev,
                  defOutfield.length > 0 ? defOutfield : defPlayers,
                  crossOffside.spotX,
                  crossAimY
                ).player;
          nextCarrierId = fetcher.id;
          duelDefenderId = fetcher.id;
          controlSettleTicks = 0;
          lastAssisterId = null;
          triangleReturnId = null;
          postDribbleBoost = false;
          targetBallX = crossOffside.spotX;
          targetBallY = crossAimY;
          ballArcHeight = 4;
          motionKind = 'SET_PIECE';
          motionDurationSec = 1.3;
          nextPhase = 'OFFSIDE';
          newEvents.unshift({
            minute,
            type: 'OFFSIDE',
            teamId: atkTeam.club.id,
            playerName: boxReceiver.shortName,
            description: `Impedimento na área! ${boxReceiver.shortName} estava adiantado no cruzamento de ${shooter.shortName}.`,
          });
          lastActionLabel = `IMPEDIMENTO! ${boxReceiver.shortName} à frente da bola no cruzamento`;
        } else {
          nextPhase = 'CROSS_IN_BOX';
          nextCarrierId = boxReceiver.id;
          lastAssisterId = shooter.id;
          controlSettleTicks = 0;
          targetBallX = crossAimX;
          targetBallY = crossAimY;
          ballArcHeight = isFutsal ? 7 : 32;
          motionKind = 'CROSS_FLIGHT';
          motionDurationSec = Math.max(0.68, 0.76 * atkStyleP.tempoMult);
          lastDecisionKind = 'CROSS';
          newEvents.unshift({
            minute,
            type: 'CROSS',
            teamId: atkTeam.club.id,
            playerName: shooter.shortName,
            description: isFutsal
              ? `${shooter.shortName} abre na ala e bate forte buscando a 2ª trave!`
              : `${shooter.shortName} vai à linha de fundo e cruza alto na área para ${boxReceiver.shortName}!`,
          });
          lastActionLabel = isFutsal
            ? `${shooter.shortName} busca passe na 2ª trave!`
            : `Cruzamento alto de ${shooter.shortName} na área!`;
        }
      } else {
        const target = pickWeightedPlayer(
          atkPlayers.filter((p) => p.id !== shooter.id && p.position !== 'GOL'),
          (p) => {
            const base = ['MEI', 'ATA', 'MC'].includes(p.position)
              ? p.stats.pas + p.stats.fin
              : 20;
            return base * (isCandidateOffsideNow(prev, defPlayers, p, fromX, isHomeAtk) ? 0.04 : 1);
          }
        );
        const aim = aimPassAtReceiver(prev, target, fromX, fromY, isHomeAtk, 10, atkStyleP.tempoMult);
        const cutOffside = checkOffsideOnPass(
          prev,
          defPlayers,
          shooter,
          target,
          fromX,
          aim.x,
          isHomeAtk,
          defTeam
        );
        atkTeam.stats.passesAttempted += 1;
        if (!isFutsal && cutOffside.offside) {
          atkTeam.stats.offsides += 1;
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          const spotY = Math.max(58, Math.min(542, aim.y));
          const defOutfield = defPlayers.filter(
            (p) => p.position !== 'GOL' && ['ZAG', 'LE', 'LD', 'VOL'].includes(p.position)
          );
          const fetcher =
            (isHomeAtk && cutOffside.spotX > 880) || (!isHomeAtk && cutOffside.spotX < 120)
              ? defGk
              : findClosestFieldPlayer(
                  prev,
                  defOutfield.length > 0 ? defOutfield : defPlayers,
                  cutOffside.spotX,
                  spotY
                ).player;
          nextCarrierId = fetcher.id;
          duelDefenderId = fetcher.id;
          controlSettleTicks = 0;
          lastAssisterId = null;
          triangleReturnId = null;
          postDribbleBoost = false;
          targetBallX = cutOffside.spotX;
          targetBallY = spotY;
          ballArcHeight = 4;
          motionKind = 'SET_PIECE';
          motionDurationSec = 1.3;
          nextPhase = 'OFFSIDE';
          newEvents.unshift({
            minute,
            type: 'OFFSIDE',
            teamId: atkTeam.club.id,
            playerName: target.shortName,
            description: `Impedimento! ${target.shortName} recebe à frente da linha no passe de ${shooter.shortName}.`,
          });
          lastActionLabel = `IMPEDIMENTO! ${target.shortName} flagrado dentro da área`;
        } else {
          atkTeam.stats.passesCompleted += 1;
          nextCarrierId = target.id;
          lastAssisterId = shooter.id;
          controlSettleTicks = 1;
          targetBallX = aim.x;
          targetBallY = aim.y;
          motionKind = 'PASS_FLIGHT';
          motionDurationSec = aim.durationSec;
          nextPhase = 'ATTACK_BOX';
          lastDecisionKind = 'CUTBACK';
          lastActionLabel = `${shooter.shortName} rola atrás para ${target.shortName} na entrada da área`;
        }
      }
    } else {
      const isClearGoalChance =
        prev.postDribbleBoost ||
        prev.phase === 'TRANSITION' ||
        atkZone >= 82 ||
        shooter.stats.fin >= 82;

      const isAggressiveStrongDefender =
        blockerPers.id === 'XERIFE' ||
        blockerFis >= 80 ||
        (blockerFis >= 76 &&
          (defTeam.tactics.pressure === 'ALTA' ||
            defTeam.tactics.playStyle === 'PRESSAO_ALTA' ||
            blockerDef >= 82));

      const clearGoalTacticalFoulProb =
        isClearGoalChance && (isAggressiveStrongDefender || isTargetedHard) && effectiveDefDist < 155
          ? Math.min(
              0.24,
              (0.045 +
                (blockerFis >= 85 ? 0.03 : 0.012) +
                (defTeam.tactics.pressure === 'ALTA' ? 0.028 : 0) +
                (defTeam.tactics.playStyle === 'PRESSAO_ALTA' ? 0.015 : 0) +
                (isTargetedHard ? 0.05 : 0)) *
                (blockerPers.id === 'XERIFE' ? 1.35 : 1.0) *
                (defTackleMode === 'CAUTIOUS' ? 0.55 : defTackleMode === 'HARD' ? 1.25 : 1) *
                refFoulScale
            )
          : 0;

      const ordinaryFoulRisk = Math.max(
        0.005,
        (0.015 +
          (blockerFis >= 81 ? 0.01 : 0) +
          defPressP.foulMod * 0.55 +
          defStyleP.foulRiskBonus * 0.55 +
          (blockerEnergy < 50 ? 0.014 : 0)) *
          blockerPers.foulBias *
          blockerInstr.foulRiskMult *
          (isTargetedHard ? 1.85 : 1) *
          (defTackleMode === 'HARD' ? 1.35 : defTackleMode === 'CAUTIOUS' ? 0.6 : 1) *
          refFoulScale
      );

      const isTacticalDogsoFoul = Math.random() < clearGoalTacticalFoulProb;
      const isOrdinaryFoul = !isTacticalDogsoFoul && Math.random() < ordinaryFoulRisk;

      if (isTacticalDogsoFoul || isOrdinaryFoul) {
        defTeam.stats.foulsCommitted += 1;
        if (isFutsal) defTeam.stats.foulsInHalf += 1;
        const inBox = isInsideDefendingPenaltyBox(isHomeAtk, fromX, fromY, isFutsal);
        const cardRoll = Math.random();
        const yellowChance = isTacticalDogsoFoul
          ? Math.min(0.97, 0.88 * refCardScale)
          : Math.max(
              0.12,
              Math.min(
                0.82,
                (0.32 +
                  (isTargetedHard ? 0.14 : 0) +
                  (defTackleMode === 'HARD' ? 0.1 : defTackleMode === 'CAUTIOUS' ? -0.1 : 0) +
                  defPressP.yellowMod +
                  defStyleP.yellowBias) *
                  refCardScale
              )
            );

        const straightRed =
          isTacticalDogsoFoul && !inBox && blockerFis >= 82 && Math.random() < 0.18 * refCardScale;
        let cardIssued: 'YELLOW' | 'RED' | 'NONE' = 'NONE';

        if (straightRed) {
          cardIssued = 'RED';
          defTeam.redCards[blocker.id] = true;
          defTeam.stats.redCards += 1;
          newReds.push({ clubId: defTeam.club.id, playerId: blocker.id });
          const idx = defTeam.onPitchIds.indexOf(blocker.id);
          if (idx !== -1) {
            defTeam.onPitchIds[idx] = null;
            if (isFutsal) {
              redCardPenalties.push({
                teamSide: isHomeAtk ? 'AWAY' : 'HOME',
                slotIndex: idx,
                restoreAtMinute: nextMinuteFloat + 2,
              });
            }
          }
          newEvents.unshift({
            minute,
            type: 'RED',
            teamId: defTeam.club.id,
            playerName: blocker.shortName,
            description: isFutsal
              ? `VERMELHO DIRETO! ${blocker.shortName} expulso! Time joga 2 min (ou até sofrer gol) com 1 a menos.`
              : `VERMELHO DIRETO! ${shooter.shortName} ia sair na cara do gol e ${blocker.shortName} comete falta tática por trás!`,
          });
        } else if (cardRoll < yellowChance) {
          defTeam.yellowCards[blocker.id] = (defTeam.yellowCards[blocker.id] ?? 0) + 1;
          defTeam.stats.yellowCards += 1;
          newYellows.push({ clubId: defTeam.club.id, playerId: blocker.id });
          if (defTeam.yellowCards[blocker.id] >= 2) {
            cardIssued = 'RED';
            defTeam.redCards[blocker.id] = true;
            defTeam.stats.redCards += 1;
            newReds.push({ clubId: defTeam.club.id, playerId: blocker.id });
            const idx = defTeam.onPitchIds.indexOf(blocker.id);
            if (idx !== -1) {
              defTeam.onPitchIds[idx] = null;
              if (isFutsal) {
                redCardPenalties.push({
                  teamSide: isHomeAtk ? 'AWAY' : 'HOME',
                  slotIndex: idx,
                  restoreAtMinute: nextMinuteFloat + 2,
                });
              }
            }
            newEvents.unshift({
              minute,
              type: 'RED',
              teamId: defTeam.club.id,
              playerName: blocker.shortName,
              description: isFutsal
                ? `EXPULSO NO FUTSAL! 2º amarelo para ${blocker.shortName} (${defTeam.club.identity.sigla})! Time fica com 1 a menos por 2 min.`
                : `EXPULSO! 2º amarelo para ${blocker.shortName} (${defTeam.club.identity.sigla}) após falta ${isTacticalDogsoFoul ? 'tática impedindo gol claro de ' : 'em '}${shooter.shortName}!`,
            });
          } else {
            cardIssued = 'YELLOW';
            newEvents.unshift({
              minute,
              type: 'YELLOW',
              teamId: defTeam.club.id,
              playerName: blocker.shortName,
              description: isTacticalDogsoFoul
                ? `Amarelo para ${blocker.shortName} por falta tática travando chance clara de gol de ${shooter.shortName}!`
                : `Cartão amarelo para ${blocker.shortName} por falta em ${shooter.shortName}.`,
            });
          }
        } else {
          newEvents.unshift({
            minute,
            type: 'FOUL',
            teamId: defTeam.club.id,
            playerName: blocker.shortName,
            description: `Falta de ${blocker.shortName} em ${shooter.shortName}${inBox ? ' DENTRO DA ÁREA (6m)!' : ' na entrada da área!'}`,
          });
        }

        const isControversialCall = Math.random() < refErrorChance && (inBox || cardIssued !== 'NONE');
        if (isControversialCall) {
          refereeErrors += 1;
          crowdMood = 'ANGRY_BOO';
          controversialMoment = {
            id: nextMatchEventSeq++,
            kind: inBox ? 'DOUBTFUL_PENALTY' : 'HARSH_CARD',
            minute,
            x: fromX,
            y: fromY,
            headline: inBox ? 'PÊNALTI DUVIDOSO! Torcida explode em vaias!' : 'CARTÃO POLÊMICO! Jogadores cercam o árbitro!',
            detail: `${blocker.shortName} gesticula revoltado após o apito sobre ${shooter.shortName}.`,
          };
        }

        lastFoulClash = {
          id: nextMatchEventSeq++,
          x: fromX,
          y: fromY,
          fouledPlayerId: shooter.id,
          fouledSide: isHomeAtk ? 'HOME' : 'AWAY',
          isControversial: isControversialCall,
          isCard: cardIssued,
          protestLabel: isControversialCall
            ? 'ABSURDO! FOI NADA!'
            : cardIssued === 'RED'
            ? 'EXPULSÃO RECLAMADA!'
            : cardIssued === 'YELLOW'
            ? 'RECLAMAÇÃO!'
            : 'FALTA!',
        };

        motionKind = 'TACKLE_CLASH';
        motionDurationSec = 0.52;
        dribbleChainCount = 0;
        postDribbleBoost = false;

        if (inBox) {
          const spot = getPenaltySpot(isHomeAtk, isFutsal);
          nextPhase = 'PENALTY_KICK';
          targetBallX = spot.x;
          targetBallY = spot.y;
          crowdMood = 'TENSE';
          newEvents.unshift({
            minute,
            type: 'PENALTY',
            teamId: atkTeam.club.id,
            playerName: shooter.shortName,
            description: isTacticalDogsoFoul
              ? `PÊNALTI! Ia sair gol claro de ${shooter.shortName}, mas ${blocker.shortName} faz a falta dentro da área!`
              : `PÊNALTI para o ${atkTeam.club.identity.shortName}! ${shooter.shortName} sofreu a falta dentro da área!`,
          });
          lastActionLabel = `Pênalti marcado para ${atkTeam.club.identity.shortName}!`;
        } else if (isFutsal && defTeam.stats.foulsInHalf >= 6) {
          atkTeam.stats.tenMeterKicks += 1;
          const spot10 = getTenMeterSpot(isHomeAtk);
          nextPhase = 'TEN_METER_KICK';
          targetBallX = spot10.x;
          targetBallY = spot10.y;
          crowdMood = 'TENSE';
          newEvents.unshift({
            minute,
            type: 'TEN_METER',
            teamId: atkTeam.club.id,
            playerName: shooter.shortName,
            description: `${defTeam.stats.foulsInHalf}ª FALTA ACUMULADA (${defTeam.club.identity.sigla})! Tiro livre direto dos 10 metros sem barreira para ${atkTeam.club.identity.shortName}!`,
          });
          lastActionLabel = `ESTOUROU FALTAS! Tiro livre dos 10m para ${atkTeam.club.identity.sigla}!`;
        } else {
          nextPhase = 'SET_PIECE_FREEKICK';
          targetBallX = Math.max(95, Math.min(905, fromX));
          targetBallY = Math.max(70, Math.min(530, fromY));
          lastActionLabel =
            isFutsal && defTeam.stats.foulsInHalf === 5
              ? `5ª falta acumulada (${defTeam.club.identity.sigla})! Próxima dá tiro de 10m`
              : isTacticalDogsoFoul
              ? `Falta tática! ${blocker.shortName} para chance clara de ${shooter.shortName}`
              : `Falta perigosa para ${atkTeam.club.identity.shortName}`;
        }
      } else {
        const fin = teamEffStat(atkTeam, shooter, 'fin');
        const pow = teamEffStat(atkTeam, shooter, 'fis');
        const postDribbleBonus = prev.postDribbleBoost ? 7.5 : 0;

        const defSpaceBehind =
          defStyleP.spaceBehindVulnerability +
          defMentP.spaceBehindRisk +
          defPressP.spaceBehindRisk +
          (defTeam.tactics.defensiveLine === 'ADIANTADA' ? 0.16 : 0) +
          (isWideBall ? defFormP.flankVulnerability : 0);
        const speedCounterMatchup =
          prev.phase === 'TRANSITION' || atkFocusP.id === 'COUNTER' || atkTeam.tactics.playStyle === 'CONTRA_ATAQUE_RAPIDO'
            ? Math.max(0, (shooterVel - 72) * 0.28) * (1 + defSpaceBehind * 2.2)
            : Math.max(0, defSpaceBehind * 14);
        const centralShieldPenalty =
          !isWideBall && atkFocusP.id === 'CENTER' ? defFormP.centralShield * 20 : 0;

        const shotInstructionEdge =
          atkPlan?.shotInstruction === 'INSIDE_BOX'
            ? 3.8
            : atkPlan?.shotInstruction === 'LONG_SHOTS'
            ? -1.4
            : 0;
        const markedShotPressure = (isManMarked ? 2.8 : 0) + (isTargetedHard ? 2.2 : 0) + (inLockedChannel ? 2.0 : 0);

        const flyingGkAtkBonus =
          isFutsal && (atkTeam.tactics.flyingGoalkeeper || atkTeam.tactics.playStyle === 'TUDO_OU_NADA')
            ? 4.6
            : 0;
        const flyingGkEmptyNetPenalty =
          isFutsal && (defTeam.tactics.flyingGoalkeeper || defTeam.tactics.playStyle === 'TUDO_OU_NADA')
            ? 8.5
            : 0;

        const shotQuality =
          fin * 0.72 +
          pow * 0.16 +
          shooterDri * 0.12 +
          postDribbleBonus +
          flyingGkAtkBonus +
          shotInstructionEdge +
          (shooterPers.finishingBias - 1) * 16 +
          (shooterInstr.boxShotMult - 1) * 8 +
          ((atkStyle?.attackMod ?? 1) - 1) * 34 +
          atkStyleP.shotQualityBonus +
          atkMentP.shotBonus +
          atkFormP.positionalAttack * 18 +
          atkFormP.twinStrikerSynergy * 14 +
          atkFormP.lateMidRunBonus * 14 +
          speedCounterMatchup +
          liveMatchup.attackEdge * 38 +
          atkChem.attackBonus * 26 -
          centralShieldPenalty;

        const defResist =
          teamEffStat(defTeam, defGk, 'def') * 0.54 +
          defGk.ovr * 0.3 +
          blockerDef * 0.16 +
          markedShotPressure +
          (blockerPers.tackleAggression - 1) * 9 +
          (blockerInstr.tacklePowerMult - 1) * 10 +
          (blockerInstr.tightMark ? 2.6 : 0) +
          ((defStyle?.defenseMod ?? 1) - 1) * 28 +
          defStyleP.boxDefBonus * 26 +
          defMentP.boxDefBonus * 20 +
          defFormP.boxAerialDef * 16 +
          defLineP.throughBallBlock * 14 -
          liveMatchup.defenseEdge * 22 +
          defChem.defenseBonus * 24 -
          flyingGkEmptyNetPenalty;

        const missingDefenders = defTeam.onPitchIds.filter((id) => id === null).length;
        const manAdvantageBonus = missingDefenders * 4.5;

        atkTeam.stats.shots += 1;
        const shotAimY = 252 + Math.random() * 96;
        targetBallX = isHomeAtk ? 975 : 25;
        targetBallY = shotAimY;
        ballArcHeight = isFutsal ? 5 : shooterPers.id === 'BOMBARDEIRO' ? 9 : 12;
        motionKind = 'SHOT_FLIGHT';
        motionDurationSec = shooterPers.id === 'BOMBARDEIRO' ? 0.56 : 0.64;
        dribbleChainCount = 0;
        postDribbleBoost = false;
        lastShotPower = Math.max(0.55, Math.min(0.95, 0.58 + (pow - 70) * 0.008));
        lastShotAccuracy = Math.max(0.45, Math.min(0.95, 0.62 + (fin - 70) * 0.008));

        const blockChance =
          effectiveDefDist < 95 && !prev.postDribbleBoost
            ? Math.max(0.08, Math.min(0.28, (0.14 + (blockerDef - fin) * 0.004) * blockerInstr.tacklePowerMult))
            : 0;

        if (Math.random() < blockChance) {
          const toCorner = Math.random() < 0.42;
          if (toCorner) {
            atkTeam.stats.corners += 1;
            nextPhase = 'SET_PIECE_CORNER';
            targetBallX = isHomeAtk ? 975 : 25;
            targetBallY = Math.random() < 0.5 ? 30 : 570;
          } else {
            possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
            nextPhase = 'TRANSITION';
            nextCarrierId = blocker.id;
            controlSettleTicks = 1;
            const bPos = getLiveCoord(prev, blocker.id, isHomeAtk ? 840 : 160, 300);
            targetBallX = Math.max(90, Math.min(910, bPos.x));
            targetBallY = Math.max(70, Math.min(530, bPos.y));
          }
          motionKind = 'INTERCEPT_CUT';
          motionDurationSec = 0.48;
          lastActionLabel = `${blocker.shortName} se joga na frente e trava o chute de ${shooter.shortName}!`;
        } else {
          const delta = shotQuality + manAdvantageBonus - defResist;
          const futsalGoalBoost = isFutsal ? 0.045 : 0;
          const boxGoalX = isHomeAtk ? 958 : 42;
          const boxDist = Math.hypot(boxGoalX - fromX, 300 - fromY);
          const boxDistScale = isFutsal
            ? Math.max(0.35, Math.min(1.05, 1.05 - Math.max(0, boxDist - 120) / 420))
            : Math.max(0.22, Math.min(1.02, 1.02 - Math.max(0, boxDist - 130) / 380));
          const boxFinScale =
            (shooter.position === 'GOL' && !(isFutsal && boxDist < 240) ? 0.24 : 1) *
            Math.max(0.18, Math.min(1.32, Math.pow(Math.max(0, fin - 18) / 56, 1.25)));
          const goalProb = Math.max(
            0.012,
            Math.min(
              isFutsal ? 0.34 : 0.26,
              (0.105 + futsalGoalBoost + delta * 0.006) * boxDistScale * (0.55 + boxFinScale * 0.45)
            )
          );
          const gkBonus = (teamEffStat(defTeam, defGk, 'def') - 74) * 0.004;
          const saveProb = Math.max(
            0.12,
            Math.min(0.5, (0.36 + gkBonus - delta * 0.003) * (0.5 + boxDistScale * 0.5) * (0.45 + Math.min(1.15, boxFinScale) * 0.55))
          );

          const roll = Math.random();
          if (roll < goalProb) {
            atkTeam.stats.shotsOnTarget += 1;
            if (isHomeAtk) homeGoals += 1;
            else awayGoals += 1;
            if (isFutsal) restoreFutsalPenalty(isHomeAtk ? 'AWAY' : 'HOME', 'GOAL');
            atkTeam.liveConfidence[shooter.id] = Math.min(99, (atkTeam.liveConfidence[shooter.id] ?? 68) + 12);
            defTeam.liveConfidence[defGk.id] = Math.max(32, (defTeam.liveConfidence[defGk.id] ?? 68) - 6);
            const assister = atkPlayers.find((p) => p.id === lastAssisterId && p.id !== shooter.id);
            newScorers.push({
              clubId: atkTeam.club.id,
              playerId: shooter.id,
              assistId: assister?.id,
            });
            newEvents.unshift({
              minute,
              type: 'GOAL',
              teamId: atkTeam.club.id,
              playerName: shooter.shortName,
              assistName: assister?.shortName,
              description: `GOOOOL do ${atkTeam.club.identity.shortName}! ${shooter.name} finaliza com categoria (${Math.round(fin)} FIN)${prev.postDribbleBoost ? ' após belo drible' : ''}${assister ? ` · passe de ${assister.shortName}` : ''}!`,
            });
            lastActionLabel = `GOOOOL de ${shooter.shortName}!`;
            nextPhase = 'GOAL_SCORED';
            lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
            crowdMood = 'ELECTRIC';
            targetBallX = isHomeAtk ? 986 : 14;
            targetBallY = 264 + Math.random() * 72;
            shotVisualTarget = { x: targetBallX, y: targetBallY, outcome: 'GOAL' };
            ballArcHeight = isFutsal ? 6 : 13;
            motionKind = 'SHOT_FLIGHT';
            motionDurationSec = 1.35;
            lastAssisterId = null;
            triangleReturnId = null;
          } else if (roll < goalProb + saveProb) {
            atkTeam.stats.shotsOnTarget += 1;
            defTeam.stats.saves += 1;
            defTeam.liveConfidence[defGk.id] = Math.min(99, (defTeam.liveConfidence[defGk.id] ?? 68) + 7);
            const cornerWon = Math.random() < 0.45;
            if (cornerWon) {
              atkTeam.stats.corners += 1;
              nextPhase = 'SET_PIECE_CORNER';
              targetBallX = isHomeAtk ? 975 : 25;
              targetBallY = Math.random() < 0.5 ? 30 : 570;
              shotVisualTarget = { x: isHomeAtk ? 954 : 46, y: shotAimY, outcome: 'CORNER' };
              newEvents.unshift({
                minute,
                type: 'CORNER',
                teamId: atkTeam.club.id,
                playerName: defGk.shortName,
                description: `DEFENDEU ${defGk.shortName}! Salva no reflexo o chute de ${shooter.shortName} e manda pra escanteio!`,
              });
              lastActionLabel = `Defesaça de ${defGk.shortName} · Escanteio`;
            } else {
              newEvents.unshift({
                minute,
                type: 'SAVE',
                teamId: defTeam.club.id,
                playerName: defGk.shortName,
                description: isFutsal
                  ? `${defGk.shortName} fecha o ângulo no chute de ${shooter.shortName} e repõe com as mãos!`
                  : `${defGk.shortName} voa no canto e encaixa firme a finalização de ${shooter.shortName}!`,
              });
              lastActionLabel = isFutsal
                ? `${defGk.shortName} defende e repõe com as mãos`
                : `${defGk.shortName} segura o chute de ${shooter.shortName}`;
              possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
              nextPhase = 'BUILD_UP';
              nextCarrierId = defGk.id;
              controlSettleTicks = 1;
              targetBallX = isHomeAtk ? 945 : 55;
              targetBallY = 300;
              shotVisualTarget = { x: isHomeAtk ? 952 : 48, y: shotAimY, outcome: 'SAVE' };
            }
          } else if (Math.random() < (shooterPers.id === 'BOMBARDEIRO' ? 0.14 : 0.08)) {
            const postY = Math.random() < 0.5 ? 256 : 344;
            const postX = isHomeAtk ? 958 : 42;
            woodworkHitAt = { x: postX, y: postY, side: isHomeAtk ? 'RIGHT' : 'LEFT' };
            newEvents.unshift({
              minute,
              type: 'SAVE',
              teamId: atkTeam.club.id,
              playerName: shooter.shortName,
              description: `NA TRAVE! ${shooter.shortName} solta a finalização e carimba o poste de ${defGk.shortName}!`,
            });
            lastActionLabel = `NA TRAVE! Quase golaço de ${shooter.shortName}!`;
            possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
            nextPhase = 'BUILD_UP';
            nextCarrierId = defGk.id;
            controlSettleTicks = 1;
            targetBallX = isHomeAtk ? 945 : 55;
            targetBallY = 300;
            shotVisualTarget = { x: postX, y: postY, outcome: 'WOODWORK' };
          } else {
            const missWide = Math.random() < 0.55;
            lastActionLabel = missWide
              ? `${shooter.shortName} bate colocado, mas tira demais e sai pra fora!`
              : `${shooter.shortName} pega embaixo da bola e isola por cima do travessão!`;
            possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
            nextPhase = 'BUILD_UP';
            nextCarrierId = defGk.id;
            controlSettleTicks = 1;
            targetBallX = isHomeAtk ? 945 : 55;
            targetBallY = 300;
            shotVisualTarget = {
              x: isHomeAtk ? 982 : 18,
              y: Math.random() < 0.5 ? 188 + Math.random() * 35 : 377 + Math.random() * 35,
              outcome: 'MISS',
            };
          }
        }
      }
    }
    }
  } else if (carrier) {
    // --- ORGANIC MIDFIELD / BUILD-UP CIRCULATION ---
    const passer = carrier;
    const passerPers = getPlayerPersonality(passer);
    const passerInstr = getInstr(atkTeam, passer);
    const passerEnergy = atkTeam.liveEnergy[passer.id] ?? 85;
    const pasStat = teamEffStat(atkTeam, passer, 'pas');
    const driStat = teamEffStat(atkTeam, passer, 'dri');
    const velStat = teamEffStat(atkTeam, passer, 'vel');

    const marker = closestDef;
    const markerPers = getPlayerPersonality(marker);
    const markerInstr = getInstr(defTeam, marker);
    const markerEnergy = defTeam.liveEnergy[marker.id] ?? 85;
    const markerDef = teamEffStat(defTeam, marker, 'def');
    const markerFis = teamEffStat(defTeam, marker, 'fis');

    const foulChance =
      effectiveDefDist < 128
        ? Math.max(
            0.004,
            Math.min(
              0.28,
              (0.012 +
                (isFutsal ? 0.01 : 0) +
                (markerFis >= 81 ? 0.011 : 0) +
                defPressP.foulMod * 0.5 +
                defStyleP.foulRiskBonus * 0.5 +
                (markerEnergy < 50 ? 0.012 : 0)) *
                markerPers.foulBias *
                markerInstr.foulRiskMult *
                (isTargetedHard ? 2.1 : 1) *
                (defTackleMode === 'HARD' ? 1.4 : defTackleMode === 'CAUTIOUS' ? 0.58 : 1) *
                refFoulScale
            )
          )
        : 0.004;

    if (Math.random() < foulChance) {
      defTeam.stats.foulsCommitted += 1;
      if (isFutsal) defTeam.stats.foulsInHalf += 1;
      const cardChance = Math.max(
        0.1,
        Math.min(
          0.8,
          (0.25 +
            (markerPers.id === 'XERIFE' ? 0.14 : 0) +
            (isTargetedHard ? 0.15 : 0) +
            (defTackleMode === 'HARD' ? 0.1 : defTackleMode === 'CAUTIOUS' ? -0.1 : 0) +
            defPressP.yellowMod +
            defStyleP.yellowBias) *
            refCardScale
        )
      );
      let midCard: 'YELLOW' | 'RED' | 'NONE' = 'NONE';

      if (Math.random() < cardChance) {
        defTeam.yellowCards[marker.id] = (defTeam.yellowCards[marker.id] ?? 0) + 1;
        defTeam.stats.yellowCards += 1;
        newYellows.push({ clubId: defTeam.club.id, playerId: marker.id });

        if (defTeam.yellowCards[marker.id] >= 2) {
          midCard = 'RED';
          defTeam.redCards[marker.id] = true;
          defTeam.stats.redCards += 1;
          newReds.push({ clubId: defTeam.club.id, playerId: marker.id });
          const idx = defTeam.onPitchIds.indexOf(marker.id);
          if (idx !== -1) {
            defTeam.onPitchIds[idx] = null;
            if (isFutsal) {
              redCardPenalties.push({
                teamSide: isHomeAtk ? 'AWAY' : 'HOME',
                slotIndex: idx,
                restoreAtMinute: nextMinuteFloat + 2,
              });
            }
          }
          newEvents.unshift({
            minute,
            type: 'RED',
            teamId: defTeam.club.id,
            playerName: marker.shortName,
            description: isFutsal
              ? `CARTÃO VERMELHO NO FUTSAL! ${marker.shortName} recebe o 2º amarelo e ${defTeam.club.identity.shortName} joga 2 min com 1 a menos.`
              : `CARTÃO VERMELHO! ${marker.shortName} recebe o 2º amarelo e deixa o ${defTeam.club.identity.shortName} com um a menos!`,
          });
        } else {
          midCard = 'YELLOW';
          newEvents.unshift({
            minute,
            type: 'YELLOW',
            teamId: defTeam.club.id,
            playerName: marker.shortName,
            description: isTargetedHard
              ? `Amarelo para ${marker.shortName} (${defTeam.club.identity.sigla}) após cumprir ordem de entrada mais forte em ${passer.shortName}!`
              : markerPers.id === 'XERIFE'
              ? `Amarelo para o xerife ${marker.shortName} (${defTeam.club.identity.sigla}) por entrada firme em ${passer.shortName}!`
              : `Amarelo para ${marker.shortName} (${defTeam.club.identity.sigla}) por entrada dura em ${passer.shortName}.`,
          });
        }
      } else {
        newEvents.unshift({
          minute,
          type: 'FOUL',
          teamId: defTeam.club.id,
          playerName: marker.shortName,
          description: isTargetedHard
            ? `${marker.shortName} entra mais forte para intimidar ${passer.shortName} e o árbitro marca falta!`
            : markerPers.id === 'XERIFE'
            ? `Falta tática de ${marker.shortName} travando a saída de ${passer.shortName}.`
            : `Falta de ${marker.shortName} em ${passer.shortName} ${isFutsal ? 'na meia quadra.' : 'no meio-campo.'}`,
        });
      }

      const midControversy = midCard !== 'NONE' && Math.random() < refErrorChance * 0.85;
      if (midControversy) {
        refereeErrors += 1;
        crowdMood = 'ANGRY_BOO';
        controversialMoment = {
          id: nextMatchEventSeq++,
          kind: 'HARSH_CARD',
          minute,
          x: fromX,
          y: fromY,
          headline: midCard === 'RED' ? 'EXPULSÃO POLÊMICA! Muita revolta em campo!' : 'AMARELO RIGOROSO! Torcida vaia o árbitro!',
          detail: `${marker.shortName} reclama muito do critério de ${prev.refereeName || 'arbitragem'} no lance com ${passer.shortName}.`,
        };
      }
      lastFoulClash = {
        id: nextMatchEventSeq++,
        x: fromX,
        y: fromY,
        fouledPlayerId: passer.id,
        fouledSide: isHomeAtk ? 'HOME' : 'AWAY',
        isControversial: midControversy,
        isCard: midCard,
        protestLabel: midControversy ? 'EXAGERO! NÃO ERA CARTÃO!' : midCard !== 'NONE' ? 'RECLAMAÇÃO!' : 'FALTA!',
      };

      if (Math.random() < (passerEnergy < 45 ? 0.16 : 0.04) && !atkTeam.injuredIds[passer.id]) {
        atkTeam.injuredIds[passer.id] = true;
        newInjuries.push({ clubId: atkTeam.club.id, playerId: passer.id });
        newEvents.unshift({
          minute,
          type: 'INJURY',
          teamId: atkTeam.club.id,
          playerName: passer.shortName,
          description: `Lesão! ${passer.shortName} sente dores após a dividida (Energia ${Math.round(passerEnergy)}%).`,
        });
        atkTeam.liveEnergy[passer.id] = 22;
      }

      motionKind = 'TACKLE_CLASH';
      motionDurationSec = midControversy || midCard !== 'NONE' ? 1.28 : 1.08;
      triangleReturnId = null;
      dribbleChainCount = 0;
      postDribbleBoost = false;
      if (isFutsal && defTeam.stats.foulsInHalf >= 6) {
        atkTeam.stats.tenMeterKicks += 1;
        const spot10 = getTenMeterSpot(isHomeAtk);
        nextPhase = 'TEN_METER_KICK';
        targetBallX = spot10.x;
        targetBallY = spot10.y;
        crowdMood = 'TENSE';
        newEvents.unshift({
          minute,
          type: 'TEN_METER',
          teamId: atkTeam.club.id,
          playerName: passer.shortName,
          description: `${defTeam.stats.foulsInHalf}ª FALTA ACUMULADA (${defTeam.club.identity.sigla})! Tiro livre direto dos 10 metros sem barreira para ${atkTeam.club.identity.shortName}!`,
        });
        lastActionLabel = `ESTOUROU FALTAS! Tiro livre dos 10m para ${atkTeam.club.identity.sigla}!`;
      } else {
        nextPhase = 'SET_PIECE_FREEKICK';
        lastActionLabel =
          isFutsal && defTeam.stats.foulsInHalf === 5
            ? `5ª falta acumulada (${defTeam.club.identity.sigla})! Próxima dá tiro de 10m`
            : `Falta cobrada por ${atkTeam.club.identity.shortName}`;
      }
    } else if (
      atkZone >= (isFutsal ? 45 : 50) &&
      atkZone < (isFutsal ? 64 : 70) &&
      (passer.position !== 'ZAG' || isFutsal) &&
      (passer.position !== 'GOL' || (isFutsal && (atkTeam.tactics.flyingGoalkeeper || atkTeam.tactics.playStyle === 'TUDO_OU_NADA'))) &&
      Math.random() <
        Math.max(
          0.012,
          (0.032 +
            (isFutsal ? 0.045 : 0) +
            defStyleP.concedeLongShots +
            defLineP.longShotAllow +
            (atkTeam.tactics.playStyle === 'TUDO_OU_NADA' || atkTeam.tactics.mentality === 'ULTRAOFENSIVO'
              ? 0.05
              : 0)) *
            passerPers.longShotBias *
            passerInstr.longShotMult *
            (atkShout === 'SHOOT_ON_SIGHT' ? 2.0 : 1) *
            (atkOrder === 'LONG_SHOTS_NOW' ? 1.95 : 1) *
            (atkPlan?.shotInstruction === 'LONG_SHOTS'
              ? 2.25
              : atkPlan?.shotInstruction === 'INSIDE_BOX'
              ? 0.4
              : 1)
        )
    ) {
      const fin = teamEffStat(atkTeam, passer, 'fin');
      const pow = teamEffStat(atkTeam, passer, 'fis');
      const gkAbility =
        teamEffStat(defTeam, defGk, 'def') * 0.62 +
        defGk.ovr * 0.38;
      atkTeam.stats.shots += 1;
      const longAimY = 246 + Math.random() * 108;
      targetBallX = isHomeAtk ? 975 : 25;
      targetBallY = longAimY;
      ballArcHeight = passerPers.id === 'BOMBARDEIRO' ? 11 : 15;
      motionKind = 'SHOT_FLIGHT';
      motionDurationSec = passerPers.id === 'BOMBARDEIRO' ? 0.54 : 0.62;
      dribbleChainCount = 0;
      postDribbleBoost = false;

      const longGoalX = isHomeAtk ? 958 : 42;
      const longDist = Math.hypot(longGoalX - fromX, 300 - fromY);
      const longDistScale = isFutsal
        ? Math.max(0.2, Math.min(0.82, 1.0 - (longDist / 520) * 0.72))
        : Math.max(0.06, Math.min(0.68, 0.88 - (longDist / 560) * 0.78));
      const longFinScale =
        (passer.position === 'GOL' && !(isFutsal && longDist < 240) ? 0.2 : 1) *
        Math.max(0.14, Math.min(1.3, Math.pow(Math.max(0, fin - 18) / 56, 1.3)));

      const longGoalProb = Math.max(
        0.002,
        Math.min(
          isFutsal && (defTeam.tactics.flyingGoalkeeper || defTeam.tactics.playStyle === 'TUDO_OU_NADA')
            ? 0.2
            : 0.11,
          (0.04 +
            (isFutsal ? 0.03 : 0) +
            (isFutsal && (defTeam.tactics.flyingGoalkeeper || defTeam.tactics.playStyle === 'TUDO_OU_NADA') ? 0.09 : 0) +
            (fin * 0.68 + pow * 0.32 - gkAbility) * 0.0036 +
            (passerPers.id === 'BOMBARDEIRO' ? 0.025 : 0)) *
            longDistScale *
            longFinScale
        )
      );
      const longSaveProb = Math.max(
        0.08,
        Math.min(0.4, (0.34 + (gkAbility - fin) * 0.003) * (0.4 + longDistScale * 0.6) * (0.35 + Math.min(1.1, longFinScale) * 0.65))
      );
      const longRoll = Math.random();
      if (longRoll < longGoalProb) {
        atkTeam.stats.shotsOnTarget += 1;
        if (isHomeAtk) homeGoals += 1;
        else awayGoals += 1;
        if (isFutsal) restoreFutsalPenalty(isHomeAtk ? 'AWAY' : 'HOME', 'GOAL');
        newScorers.push({ clubId: atkTeam.club.id, playerId: passer.id });
        newEvents.unshift({
          minute,
          type: 'GOAL',
          teamId: atkTeam.club.id,
          playerName: passer.shortName,
          description:
            passerPers.id === 'BOMBARDEIRO'
              ? `GOLAÇO DE LONGE! ${passer.name} solta um foguete característico de fora da área no ângulo de ${defGk.shortName}!`
              : `GOLAÇO DE FORA DA ÁREA! ${passer.name} aproveita o espaço na intermediária e solta uma bomba no ângulo de ${defGk.shortName}!`,
        });
        lastActionLabel = `Golaço de longe · ${passer.shortName}!`;
        nextPhase = 'GOAL_SCORED';
        lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
        targetBallX = isHomeAtk ? 986 : 14;
        targetBallY = 264 + Math.random() * 72;
        shotVisualTarget = { x: targetBallX, y: targetBallY, outcome: 'GOAL' };
        motionDurationSec = 1.35;
      } else if (longRoll < longGoalProb + longSaveProb) {
        atkTeam.stats.shotsOnTarget += 1;
        defTeam.stats.saves += 1;
        newEvents.unshift({
          minute,
          type: 'SAVE',
          teamId: defTeam.club.id,
          playerName: defGk.shortName,
          description: `Bomba de longa distância de ${passer.shortName}, mas ${defGk.shortName} espalma seguro!`,
        });
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'BUILD_UP';
        nextCarrierId = defGk.id;
        controlSettleTicks = 1;
        targetBallX = isHomeAtk ? 945 : 55;
        targetBallY = 300;
        shotVisualTarget = { x: isHomeAtk ? 952 : 48, y: longAimY, outcome: 'SAVE' };
        lastActionLabel = `${defGk.shortName} defende bomba de fora de ${passer.shortName}`;
      } else if (Math.random() < (passerPers.id === 'BOMBARDEIRO' ? 0.14 : 0.07)) {
        const postY = Math.random() < 0.5 ? 252 : 348;
        const postX = isHomeAtk ? 958 : 42;
        woodworkHitAt = { x: postX, y: postY, side: isHomeAtk ? 'RIGHT' : 'LEFT' };
        newEvents.unshift({
          minute,
          type: 'SAVE',
          teamId: atkTeam.club.id,
          playerName: passer.shortName,
          description: `NA TRAVE! Foguete de longe de ${passer.shortName} explode no travessão!`,
        });
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'BUILD_UP';
        nextCarrierId = defGk.id;
        controlSettleTicks = 1;
        targetBallX = isHomeAtk ? 945 : 55;
        targetBallY = 300;
        shotVisualTarget = { x: postX, y: postY, outcome: 'WOODWORK' };
        lastActionLabel = `NA TRAVE! Foguete de ${passer.shortName}!`;
      } else {
        possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
        nextPhase = 'BUILD_UP';
        nextCarrierId = defGk.id;
        controlSettleTicks = 1;
        targetBallX = isHomeAtk ? 945 : 55;
        targetBallY = 300;
        shotVisualTarget = {
          x: isHomeAtk ? 982 : 18,
          y: Math.random() < 0.5 ? 185 + Math.random() * 35 : 380 + Math.random() * 35,
          outcome: 'MISS',
        };
        lastActionLabel = `${passer.shortName} arrisca de longe, mas manda pra fora do gol`;
      }
    } else {
      const isTransitionCounter =
        prev.phase === 'TRANSITION' &&
        (atkTeam.tactics.playStyle === 'CONTRA_ATAQUE_RAPIDO' ||
          atkTeam.tactics.playStyle === 'TRANSICAO_RAPIDA' ||
          atkFocusP.id === 'COUNTER');

      // ATTRIBUTE + PERSONALITY DRIVEN DRIBBLE PROPENSITY
      const isDefenderOrLowDri = passer.position === 'ZAG' || passer.position === 'GOL' || driStat < 72;
      const maxChains =
        passerPers.id === 'DRIBLADOR'
          ? 3
          : driStat >= 85
          ? 3
          : driStat >= 77
          ? 2
          : 1;
      let wCarry = 0;
      if (prev.dribbleChainCount < maxChains) {
        if (isDefenderOrLowDri) {
          wCarry = 5;
        } else if (driStat >= 86) {
          wCarry = 42;
        } else if (driStat >= 80) {
          wCarry = 28;
        } else {
          wCarry = 15;
        }
        wCarry =
          wCarry *
          atkStyleP.carryMult *
          atkFocusP.carryMult *
          passerPers.dribbleBias *
          passerInstr.dribbleMult;
        if (isTransitionCounter && (velStat >= 78 || passerPers.id === 'VELOCISTA' || passerInstr.infiltrateSpeed)) {
          wCarry *= 1.35 * passerPers.sprintBias;
        }
        if (prev.lastDecisionKind === 'CARRY' && driStat < 84 && passerPers.id !== 'DRIBLADOR') {
          wCarry = Math.max(3, wCarry - 10);
        }
      }

      // PASSING CIRCULATION vs SWITCH vs RECYCLE vs PROGRESSIVE FORWARD PASSES
      const baseTriangle =
        (36 + (isDefenderOrLowDri ? 16 : 0) + (prev.triangleReturnId ? 10 : 0)) *
        atkStyleP.triangleMult *
        atkPassP.triangleMult *
        passerPers.passVisionBias *
        (passerInstr.freePlaymaker ? 1.32 : 1) *
        (atkPlan?.shotInstruction === 'INSIDE_BOX' ? 1.24 : 1) *
        (1 + atkFormP.midfieldCtrl * 0.45);
      const wTriangle = isTransitionCounter ? baseTriangle * 0.58 : baseTriangle;

      const wSwitch = Math.max(
        2,
        ((pasStat > 77 ? 16 : 8) +
          (fromY < 180 || fromY > 420 ? 8 : 0) +
          (prev.lastDecisionKind === 'SWITCH' ? -10 : 0)) *
          atkStyleP.switchMult *
          atkPassP.switchMult *
          atkFocusP.switchMult *
          passerPers.switchBias *
          (1 + atkFormP.wingTransition * 0.6)
      );

      const underTightPressure = closestDefInfo.dist < 85 && atkZone < 45;
      const wRecycle =
        prev.lastDecisionKind === 'RECYCLE' || isTransitionCounter
          ? 0
          : (underTightPressure ? 14 : atkZone < 35 ? 6 : 2) *
            atkStyleP.recycleMult *
            atkMentP.recycleMult;

      const wForward =
        28 *
        atkStyleP.forwardMult *
        atkMentP.forwardMult *
        atkPassP.forwardMult *
        atkFocusP.forwardMult *
        (passerInstr.freePlaymaker ? 1.24 : 1) *
        (atkOrder === 'COUNTER_TRAP' ? 1.35 : 1) *
        (isTransitionCounter ? 1.45 : 1.0) *
        (1 + atkFormP.counterLaunchBonus * 0.8);

      const totalW = wCarry + wTriangle + wSwitch + wRecycle + wForward;
      let pickR = Math.random() * totalW;
      const dir = isHomeAtk ? 1 : -1;

      if ((pickR -= wCarry) <= 0) {
        // --- DRIBLE & CONDUÇÃO PROPORCIONAL AO ATRIBUTO DRI, VEL & PERSONALIDADE ---
        const spaceBehindDef =
          defStyleP.spaceBehindVulnerability +
          defMentP.spaceBehindRisk +
          (defTeam.tactics.defensiveLine === 'ADIANTADA' ? 0.14 : 0);
        const speedBreakawayBonus =
          (isTransitionCounter || atkFocusP.id === 'COUNTER' || passerPers.id === 'VELOCISTA' || passerInstr.infiltrateSpeed) &&
          velStat >= 76
            ? (velStat - 72) * 0.48 * passerPers.sprintBias * (1 + spaceBehindDef * 2)
            : 0;
        const persDribbleEdge =
          (passerPers.id === 'DRIBLADOR' ? 4.5 : 0) -
          (markerPers.tackleAggression - 1) * 10 -
          (markerInstr.tacklePowerMult - 1) * 11 -
          (markerInstr.tightMark ? 3.2 : 0) -
          (isManMarked ? 3.5 : 0) -
          (isTargetedHard ? 3.0 : 0) -
          (inLockedChannel ? 2.8 : 0);

        const duelProb = Math.max(
          0.32,
          Math.min(
            0.93,
            0.58 +
              (driStat * 0.72 +
                velStat * 0.28 +
                speedBreakawayBonus +
                persDribbleEdge -
                (markerDef * 0.58 + markerFis * 0.42)) *
                0.015
          )
        );
        const contested = effectiveDefDist < 135 || isManMarked || Math.random() < 0.45;
        const dribbleOk = !contested || Math.random() < duelProb;

        if (dribbleOk) {
          const carryX = isDefenderOrLowDri
            ? 32 + Math.random() * 24
            : ((isTransitionCounter || passerPers.id === 'VELOCISTA' ? 74 : 56) +
                Math.random() * 52) *
              (passerPers.id === 'VELOCISTA' ? 1.12 : 1.0);
          const isWinger = passer.position === 'PE' || passer.position === 'PD';
          const driftY = isWinger
            ? fromY < 300
              ? Math.random() < 0.62 ? -30 : 38
              : Math.random() < 0.62 ? 30 : -38
            : Math.random() * 64 - 32;

          targetBallX = Math.max(95, Math.min(905, fromX + dir * carryX));
          targetBallY = Math.max(54, Math.min(546, fromY + driftY));
          ballArcHeight = 1.5;
          motionKind = 'DRIBBLE_RUN';
          motionDurationSec = Math.max(
            0.36,
            (driStat >= 85 || passerPers.id === 'VELOCISTA' ? 0.5 : 0.62) * atkStyleP.tempoMult
          );
          lastDecisionKind = 'CARRY';
          triangleReturnId = null;
          dribbleChainCount = prev.dribbleChainCount + 1;
          postDribbleBoost =
            driStat >= 82 || passerPers.id === 'DRIBLADOR' || isTransitionCounter;

          if ((targetBallY <= 56 || targetBallY >= 544) && Math.random() < 0.24) {
            throwInSideY = targetBallY <= 56 ? 'TOP' : 'BOTTOM';
            targetBallY = throwInSideY === 'TOP' ? 30 : 570;
            nextPhase = 'SET_PIECE_THROWIN';
            motionKind = 'SET_PIECE';
            dribbleChainCount = 0;
            postDribbleBoost = false;
            newEvents.unshift({
              minute,
              type: 'THROWIN',
              teamId: atkTeam.club.id,
              playerName: passer.shortName,
              description: isFutsal
                ? `Bola pela linha lateral! Tiro lateral com os pés após disputa de ${passer.shortName} com ${marker.shortName}.`
                : `Bola pela linha lateral após disputa de ${passer.shortName} com ${marker.shortName}.`,
            });
            lastActionLabel = isFutsal
              ? `Tiro lateral (pés) para ${atkTeam.club.identity.shortName}`
              : `Lateral para ${atkTeam.club.identity.shortName}`;
          } else {
            const nextZone = isHomeAtk ? targetBallX / 10 : (1000 - targetBallX) / 10;
            nextPhase = nextZone >= 70 ? 'ATTACK_BOX' : 'TRANSITION';
            lastActionLabel = isTransitionCounter
              ? `Contra-ataque veloz! ${passer.shortName} arranca em velocidade no espaço aberto!`
              : driStat >= 84
              ? `${passer.shortName} acelera no drible, deixa ${marker.shortName} para trás e quebra a linha!`
              : `${passer.shortName} conduz a bola buscando linha de passe`;
          }
        } else {
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          nextCarrierId = marker.id;
          duelDefenderId = marker.id;
          controlSettleTicks = 1;
          triangleReturnId = null;
          dribbleChainCount = 0;
          postDribbleBoost = false;
          targetBallX = fromX;
          targetBallY = fromY;
          motionKind = 'TACKLE_CLASH';
          motionDurationSec = 0.45;
          nextPhase = 'TRANSITION';
          lastActionLabel = `${marker.shortName} dá o bote certeiro na dividida e desarma ${passer.shortName}!`;
        }
      } else if ((pickR -= wTriangle) <= 0) {
        // --- TROCA DE PASSES CURTOS & TRIANGULAÇÕES ---
        const candidates = atkPlayers.filter((p) => p.id !== passer.id && p.position !== 'GOL');
        const returnPartner = prev.triangleReturnId
          ? candidates.find((p) => {
              if (p.id !== prev.triangleReturnId) return false;
              if (isCandidateOffsideNow(prev, defPlayers, p, fromX, isHomeAtk)) return false;
              const retPos = getLiveCoord(prev, p.id, fromX, fromY);
              return isHomeAtk ? retPos.x > fromX + 12 : retPos.x < fromX - 12;
            })
          : undefined;

        const receiver =
          returnPartner && Math.random() < (atkStyleP.oneTouchCapable ? 0.56 : 0.42)
            ? returnPartner
            : pickWeightedPlayer(candidates, (p) => {
                if (p.position === 'ZAG' && atkZone >= 45) return 0.01;
                if (p.id === prev.lastAssisterId && candidates.length > 3) return 0.08;
                const rPos = getLiveCoord(prev, p.id, fromX, fromY);
                const dist = Math.hypot(rPos.x - fromX, rPos.y - fromY);
                const prox = dist < 245 ? 2.35 : dist < 395 ? 1.25 : 0.4;
                const forwardBonus = (isHomeAtk ? rPos.x > fromX - 20 : rPos.x < fromX + 20) ? 1.7 : 0.42;
                const openSpace = findClosestFieldPlayer(prev, defPlayers, rPos.x, rPos.y).dist;
                const spaceBonus = openSpace > 110 ? 1.55 : openSpace > 65 ? 1.15 : 0.72;
                let w = (p.stats.pas + p.stats.dri) * prox * forwardBonus * spaceBonus;
                if (['MC', 'MEI', 'VOL'].includes(p.position)) w *= 1.55;
                if (['PE', 'PD', 'ATA'].includes(p.position) && atkZone > 42) w *= 1.45;
                if (atkFocusP.id === 'LEFT' && (p.position === 'PE' || p.position === 'LE')) w *= 1.75;
                if (atkFocusP.id === 'RIGHT' && (p.position === 'PD' || p.position === 'LD')) w *= 1.75;
                if (atkFocusP.id === 'CENTER' && (p.position === 'MEI' || p.position === 'MC' || p.position === 'ATA')) w *= 1.75;
                if (p.position === 'ZAG' && atkZone >= 38) w *= 0.2;
                if (isCandidateOffsideNow(prev, defPlayers, p, fromX, isHomeAtk)) w *= 0.02;
                return w;
              });

        const aim = aimPassAtReceiver(
          prev,
          receiver,
          fromX,
          fromY,
          isHomeAtk,
          atkPassP.leadPx,
          atkStyleP.tempoMult
        );
        atkTeam.stats.passesAttempted += 1;
        const missingDefBonus = defTeam.onPitchIds.filter((id) => id === null).length * 4;
        // Tiki-Taka fragility if passer lacks technical skill/stamina against strong compact block
        const tikiFragilityPenalty =
          atkTeam.tactics.playStyle === 'TIKI_TAKA' && (pasStat < 73 || passerEnergy < 54)
            ? -6
            : 0;
        const pressCutPenalty =
          defPressP.pressMod * 0.4 +
          defStyleP.pressBonus * 0.35 +
          defFormP.centralShield * 10 +
          (isManMarked ? 4.5 : 0) +
          (inLockedChannel ? 3.5 : 0);

        const shortProb = Math.max(
          0.8,
          Math.min(
            0.98,
            0.9 +
              (pasStat +
                atkStyleP.passAccBonus +
                atkPassP.passAccBonus +
                (passerPers.id === 'MAESTRO' ? 4.5 : 0) +
                tikiFragilityPenalty -
                markerDef -
                pressCutPenalty +
                missingDefBonus) *
                0.0048
          )
        );

        dribbleChainCount = 0;
        const triOffside = checkOffsideOnPass(
          prev,
          defPlayers,
          passer,
          receiver,
          fromX,
          aim.x,
          isHomeAtk,
          defTeam
        );
        if (!isFutsal && triOffside.offside) {
          atkTeam.stats.offsides += 1;
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          const spotY = Math.max(58, Math.min(542, aim.y));
          const defOutfield = defPlayers.filter(
            (p) => p.position !== 'GOL' && ['ZAG', 'LE', 'LD', 'VOL'].includes(p.position)
          );
          const fetcher =
            (isHomeAtk && triOffside.spotX > 880) || (!isHomeAtk && triOffside.spotX < 120)
              ? defGk
              : findClosestFieldPlayer(
                  prev,
                  defOutfield.length > 0 ? defOutfield : defPlayers,
                  triOffside.spotX,
                  spotY
                ).player;
          nextCarrierId = fetcher.id;
          duelDefenderId = fetcher.id;
          controlSettleTicks = 0;
          lastAssisterId = null;
          triangleReturnId = null;
          postDribbleBoost = false;
          targetBallX = triOffside.spotX;
          targetBallY = spotY;
          ballArcHeight = 4;
          motionKind = 'SET_PIECE';
          motionDurationSec = 1.3;
          nextPhase = 'OFFSIDE';
          newEvents.unshift({
            minute,
            type: 'OFFSIDE',
            teamId: atkTeam.club.id,
            playerName: receiver.shortName,
            description: `Impedimento na tabela! ${receiver.shortName} se adiantou no passe de ${passer.shortName}.`,
          });
          lastActionLabel = `IMPEDIMENTO! Bandeirinha flagra ${receiver.shortName} na tabela`;
        } else if (Math.random() < shortProb) {
          atkTeam.stats.passesCompleted += 1;
          targetBallX = aim.x;
          targetBallY = aim.y;
          ballArcHeight = 2.5;
          motionKind = 'PASS_FLIGHT';
          motionDurationSec = aim.durationSec;
          lastAssisterId = passer.id;
          triangleReturnId =
            passer.position === 'ZAG' || passer.position === 'GOL' ? null : passer.id;
          nextCarrierId = receiver.id;
          controlSettleTicks =
            atkStyleP.oneTouchCapable || passerPers.id === 'MAESTRO' ? 0 : 1;
          lastDecisionKind = 'TRIANGLE';
          const nextZone = isHomeAtk ? targetBallX / 10 : (1000 - targetBallX) / 10;
          nextPhase = nextZone >= 70 ? 'ATTACK_BOX' : 'BUILD_UP';
          lastActionLabel = returnPartner
            ? `Tabela rápida! ${passer.shortName} devolve de primeira para ${receiver.shortName}`
            : `Circulação: ${passer.shortName} toca curto para ${receiver.shortName}`;
        } else {
          const interceptor = findClosestToSegment(prev, defPlayers, fromX, fromY, aim.x, aim.y);
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          nextCarrierId = interceptor.player.id;
          duelDefenderId = interceptor.player.id;
          controlSettleTicks = 1;
          triangleReturnId = null;
          postDribbleBoost = false;
          targetBallX = interceptor.projX;
          targetBallY = interceptor.projY;
          motionKind = 'INTERCEPT_CUT';
          motionDurationSec = 0.48;
          nextPhase = 'TRANSITION';
          lastActionLabel = `${interceptor.player.shortName} lê a linha de passe e intercepta!`;
        }
      } else if ((pickR -= wSwitch) <= 0) {
        const targetSideTop = fromY > 300;
        const wingTargets = atkPlayers.filter(
          (p) => p.id !== passer.id && p.position !== 'GOL' && p.position !== 'ZAG'
        );
        const receiver = pickWeightedPlayer(
          wingTargets.length > 0 ? wingTargets : atkPlayers.filter((p) => p.id !== passer.id),
          (p) => {
            const rPos = getLiveCoord(prev, p.id, fromX, targetSideTop ? 120 : 480);
            const onOppositeFlank = targetSideTop ? rPos.y < 270 : rPos.y > 330;
            const flankWeight = onOppositeFlank ? 3.2 : 0.4;
            let w = (['PE', 'PD', 'LE', 'LD'].includes(p.position) ? p.stats.vel * 2.0 : p.stats.pas) * flankWeight;
            if (atkFocusP.id === 'LEFT' && (p.position === 'PE' || p.position === 'LE')) w *= 1.95;
            if (atkFocusP.id === 'RIGHT' && (p.position === 'PD' || p.position === 'LD')) w *= 1.95;
            if (isCandidateOffsideNow(prev, defPlayers, p, fromX, isHomeAtk)) w *= 0.03;
            return w;
          }
        );
        const aim = aimPassAtReceiver(
          prev,
          receiver,
          fromX,
          fromY,
          isHomeAtk,
          18,
          atkStyleP.tempoMult
        );
        atkTeam.stats.passesAttempted += 1;
        const switchProb = Math.max(
          0.74,
          Math.min(
            0.94,
            0.84 + (pasStat + atkStyleP.passAccBonus - markerDef) * 0.0055
          )
        );

        dribbleChainCount = 0;
        postDribbleBoost = false;
        const switchOffside = checkOffsideOnPass(
          prev,
          defPlayers,
          passer,
          receiver,
          fromX,
          aim.x,
          isHomeAtk,
          defTeam
        );
        if (!isFutsal && switchOffside.offside) {
          atkTeam.stats.offsides += 1;
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          const spotY = Math.max(58, Math.min(542, aim.y));
          const defOutfield = defPlayers.filter(
            (p) => p.position !== 'GOL' && ['ZAG', 'LE', 'LD', 'VOL'].includes(p.position)
          );
          const fetcher =
            (isHomeAtk && switchOffside.spotX > 880) || (!isHomeAtk && switchOffside.spotX < 120)
              ? defGk
              : findClosestFieldPlayer(
                  prev,
                  defOutfield.length > 0 ? defOutfield : defPlayers,
                  switchOffside.spotX,
                  spotY
                ).player;
          nextCarrierId = fetcher.id;
          duelDefenderId = fetcher.id;
          controlSettleTicks = 0;
          lastAssisterId = null;
          triangleReturnId = null;
          targetBallX = switchOffside.spotX;
          targetBallY = spotY;
          ballArcHeight = 4;
          motionKind = 'SET_PIECE';
          motionDurationSec = 1.3;
          nextPhase = 'OFFSIDE';
          newEvents.unshift({
            minute,
            type: 'OFFSIDE',
            teamId: atkTeam.club.id,
            playerName: receiver.shortName,
            description: `Impedimento na virada de jogo! ${receiver.shortName} arrancou adiantado no lançamento de ${passer.shortName}.`,
          });
          lastActionLabel = `IMPEDIMENTO! ${receiver.shortName} flagrado na inversão de bola`;
        } else if (Math.random() < switchProb) {
          atkTeam.stats.passesCompleted += 1;
          targetBallX = aim.x;
          targetBallY = aim.y;
          ballArcHeight = 14;
          motionKind = 'PASS_FLIGHT';
          motionDurationSec = aim.durationSec;
          lastAssisterId = passer.id;
          triangleReturnId = null;
          nextCarrierId = receiver.id;
          controlSettleTicks = 1;
          lastDecisionKind = 'SWITCH';
          const nextZone = isHomeAtk ? targetBallX / 10 : (1000 - targetBallX) / 10;
          nextPhase = nextZone >= 70 ? 'ATTACK_BOX' : 'TRANSITION';
          lastActionLabel = `${passer.shortName} inverte o jogo com precisão para ${receiver.shortName}`;
        } else {
          const interceptor = findClosestToSegment(prev, defPlayers, fromX, fromY, aim.x, aim.y);
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          nextCarrierId = interceptor.player.id;
          duelDefenderId = interceptor.player.id;
          controlSettleTicks = 1;
          triangleReturnId = null;
          targetBallX = interceptor.projX;
          targetBallY = interceptor.projY;
          motionKind = 'INTERCEPT_CUT';
          motionDurationSec = 0.52;
          nextPhase = 'TRANSITION';
          lastActionLabel = `${interceptor.player.shortName} antecipa e corta a inversão de ${passer.shortName}`;
        }
      } else if ((pickR -= wRecycle) <= 0) {
        const backCandidates = atkPlayers.filter(
          (p) => p.id !== passer.id && p.id !== prev.lastAssisterId && p.position !== 'GOL'
        );
        const pool = backCandidates.length > 0 ? backCandidates : atkPlayers.filter((p) => p.id !== passer.id);
        const receiver = pickWeightedPlayer(pool, (p) =>
          ['VOL', 'MC', 'ZAG'].includes(p.position) ? p.stats.pas * 2 : 12
        );
        const aim = aimPassAtReceiver(prev, receiver, fromX, fromY, isHomeAtk, 0, atkStyleP.tempoMult);
        atkTeam.stats.passesAttempted += 1;
        atkTeam.stats.passesCompleted += 1;
        targetBallX = aim.x;
        targetBallY = aim.y;
        ballArcHeight = 2.5;
        motionKind = 'PASS_FLIGHT';
        motionDurationSec = aim.durationSec;
        lastAssisterId = passer.id;
        triangleReturnId = null;
        dribbleChainCount = 0;
        postDribbleBoost = false;
        nextCarrierId = receiver.id;
        controlSettleTicks = 1;
        lastDecisionKind = 'RECYCLE';
        nextPhase = 'BUILD_UP';
        lastActionLabel = `${passer.shortName} recua com paciência para ${receiver.shortName} reorganizar`;
      } else {
        // Progressive Medium/Long Pass or Counter Launch
        const useLongPass =
          Math.random() < atkPassP.longPassProb ||
          atkTeam.tactics.playStyle === 'JOGO_DIRETO' ||
          isTransitionCounter;
        const missingDefBonus = defTeam.onPitchIds.filter((id) => id === null).length * 4;

        const receiver = pickWeightedPlayer(
          atkPlayers.filter((p) => p.id !== passer.id && p.position !== 'GOL'),
          (p) => {
            if (p.position === 'ZAG') return 0.01;
            const rPos = getLiveCoord(prev, p.id, fromX + dir * 100, fromY);
            const isAhead = isHomeAtk ? rPos.x > fromX + 15 : rPos.x < fromX - 15;
            const openSpace = findClosestFieldPlayer(prev, defPlayers, rPos.x, rPos.y).dist;
            const laneBonus = openSpace > 115 ? 1.5 : openSpace > 68 ? 1.12 : 0.72;
            let w =
              (p.stats.pas + p.stats.vel * (isTransitionCounter ? 1.45 : 1.0)) *
              (isAhead ? 2.25 : 0.42) *
              laneBonus;
            if (['ATA', 'PE', 'PD', 'MEI'].includes(p.position)) w *= 1.6;
            if (atkFocusP.id === 'LEFT' && (p.position === 'PE' || p.position === 'LE')) w *= 2.05;
            if (atkFocusP.id === 'RIGHT' && (p.position === 'PD' || p.position === 'LD')) w *= 2.05;
            if (atkFocusP.id === 'CENTER' && (p.position === 'MEI' || p.position === 'ATA')) w *= 1.95;
            if (atkFocusP.id === 'COUNTER' && ['ATA', 'PE', 'PD'].includes(p.position)) w *= 1.85;
            if (isCandidateOffsideNow(prev, defPlayers, p, fromX, isHomeAtk)) {
              w *= passerPers.id === 'MAESTRO' || pasStat >= 76 ? 0.015 : 0.03;
            }
            return w;
          }
        );

        const aim = aimPassAtReceiver(
          prev,
          receiver,
          fromX,
          fromY,
          isHomeAtk,
          useLongPass ? Math.max(22, atkPassP.leadPx) : atkPassP.leadPx,
          atkStyleP.tempoMult
        );

        atkTeam.stats.passesAttempted += 1;
        const postDribbleKeyPassBonus = prev.postDribbleBoost ? 7 : 0;
        const throughBallBlockPenalty =
          (defLineP.throughBallBlock + defStyleP.throughBallBlock + defFormP.centralShield * 0.45) * 18;
        const speedCounterPassBonus =
          isTransitionCounter && receiver.stats.vel >= 78 && defTeam.tactics.defensiveLine === 'ADIANTADA'
            ? 8
            : 0;

        const successProb = Math.max(
          0.65,
          Math.min(
            0.96,
            0.81 +
              (pasStat * 0.72 +
                driStat * 0.28 +
                atkPassP.passAccBonus +
                atkStyleP.passAccBonus +
                (passerPers.id === 'MAESTRO' ? 5.5 : 0) +
                speedCounterPassBonus -
                markerDef -
                defPressP.pressMod * 0.45 -
                (isManMarked ? 4.5 : 0) -
                (inLockedChannel ? 4.0 : 0) -
                throughBallBlockPenalty +
                missingDefBonus +
                postDribbleKeyPassBonus) *
                0.0055
          )
        );

        dribbleChainCount = 0;
        const offsideCheck = checkOffsideOnPass(
          prev,
          defPlayers,
          passer,
          receiver,
          fromX,
          aim.x,
          isHomeAtk,
          defTeam
        );

        if (!isFutsal && offsideCheck.offside) {
          atkTeam.stats.offsides += 1;
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          const spotY = Math.max(58, Math.min(542, aim.y));
          const defOutfield = defPlayers.filter(
            (p) => p.position !== 'GOL' && ['ZAG', 'LE', 'LD', 'VOL'].includes(p.position)
          );
          const fetcher =
            (isHomeAtk && offsideCheck.spotX > 880) || (!isHomeAtk && offsideCheck.spotX < 120)
              ? defGk
              : findClosestFieldPlayer(
                  prev,
                  defOutfield.length > 0 ? defOutfield : defPlayers,
                  offsideCheck.spotX,
                  spotY
                ).player;

          nextCarrierId = fetcher.id;
          duelDefenderId = fetcher.id;
          controlSettleTicks = 0;
          lastAssisterId = null;
          triangleReturnId = null;
          postDribbleBoost = false;
          targetBallX = offsideCheck.spotX;
          targetBallY = spotY;
          ballArcHeight = 4;
          motionKind = 'SET_PIECE';
          motionDurationSec = 1.35;
          nextPhase = 'OFFSIDE';
          newEvents.unshift({
            minute,
            type: 'OFFSIDE',
            teamId: atkTeam.club.id,
            playerName: receiver.shortName,
            description: `Impedimento! Bandeira levantada para ${receiver.shortName} (${atkTeam.club.identity.sigla}). ${fetcher.shortName} busca a bola para cobrar.`,
          });
          lastActionLabel = `IMPEDIMENTO! Bandeirinha ergue a bandeira e ${fetcher.shortName} vai buscar a bola`;
        } else if (Math.random() < successProb) {
          atkTeam.stats.passesCompleted += 1;
          targetBallX = aim.x;
          targetBallY = aim.y;
          ballArcHeight = isFutsal
            ? 2.5
            : useLongPass
            ? Math.max(11, atkPassP.arcBonus)
            : 4 + atkPassP.arcBonus * 0.5;
          motionKind = 'PASS_FLIGHT';
          motionDurationSec = aim.durationSec;
          lastAssisterId = passer.id;
          triangleReturnId = null;
          nextCarrierId = receiver.id;
          controlSettleTicks = isTransitionCounter ? 0 : 1;
          lastDecisionKind = 'FORWARD';
          const nextZone = isHomeAtk ? targetBallX / 10 : (1000 - targetBallX) / 10;
          nextPhase = nextZone >= (isFutsal ? 64 : 70) ? 'ATTACK_BOX' : 'TRANSITION';
          lastActionLabel = isTransitionCounter
            ? `Ligação rápida de ${passer.shortName} lançando ${receiver.shortName} no espaço!`
            : prev.postDribbleBoost
            ? `${passer.shortName} limpa o marcador e acha belo passe para ${receiver.shortName}!`
            : useLongPass
            ? `${passer.shortName} lança buscando ${receiver.shortName}`
            : `${passer.shortName} aciona ${receiver.shortName} entrelinhas`;
        } else {
          const interceptor = findClosestToSegment(prev, defPlayers, fromX, fromY, aim.x, aim.y);
          possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
          nextCarrierId = interceptor.player.id;
          duelDefenderId = interceptor.player.id;
          controlSettleTicks = 1;
          lastAssisterId = null;
          triangleReturnId = null;
          postDribbleBoost = false;
          targetBallX = interceptor.projX;
          targetBallY = interceptor.projY;
          motionKind = 'INTERCEPT_CUT';
          motionDurationSec = 0.5;
          nextPhase = 'TRANSITION';
          lastActionLabel = `${interceptor.player.shortName} fecha a linha de passe e intercepta!`;
        }
      }
    }
  }

  // Compute live offside lines (second-to-last opponent overall incl. GK for 11v11 linesmen)
  const computeLineX = (
    team: LiveTeamState,
    isHomeDef: boolean,
    posMap: Record<string, { x: number; y: number }>
  ) => {
    const activePlayers = getOnPitchPlayers(team);
    if (activePlayers.length === 0) return isHomeDef ? 250 : 750;
    const xs = activePlayers
      .map((d) => posMap[d.id]?.x ?? (d.position === 'GOL' ? (isHomeDef ? 52 : 948) : isHomeDef ? 250 : 750))
      .sort((a, b) => (isHomeDef ? a - b : b - a));
    const secondLast = xs[1] ?? xs[0];
    return Math.max(55, Math.min(945, secondLast));
  };

  const nextState: TacticalMatchState = {
    ...prev,
    isFutsal,
    fullTimeMinutes: fullTime,
    half,
    redCardPenalties,
    minuteFloat: nextMinuteFloat,
    phase: nextPhase,
    possessionSide,
    carrierId: nextCarrierId,
    lastAssisterId,
    triangleReturnId,
    controlSettleTicks,
    lastDecisionKind,
    throwInSideY,
    motionKind,
    motionFromX: fromX,
    motionFromY: fromY,
    motionDurationSec,
    duelDefenderId,
    dribbleChainCount,
    postDribbleBoost,
    targetBallX,
    targetBallY,
    ballArcHeight,
    offsideLineHomeX: computeLineX(home, true, prev.playerLivePos),
    offsideLineAwayX: computeLineX(away, false, prev.playerLivePos),
    lastGoalSide,
    woodworkHitAt,
    shotVisualTarget,
    refereeStrictness: refStrictness,
    refereeName: prev.refereeName,
    refereeErrors,
    lastShotPower,
    lastShotAccuracy,
    lastShotWasUser,
    lastFoulClash,
    controversialMoment,
    shoutBoost: activeShout,
    activeBenchOrder,
    crowdMood,
    homeGoals,
    awayGoals,
    home,
    away,
    events: newEvents,
    scorers: newScorers,
    yellows: newYellows,
    reds: newReds,
    injuries: newInjuries,
    lastActionLabel,
    aiLastCheckMinute,
  };

  // Refresh canonical player coordinates when running instant simulation without 3D physics
  if (syncLivePos) {
    const nextPositions = computeTargetPositions(nextState);
    const updatedLivePos: Record<string, { x: number; y: number }> = { ...prev.playerLivePos };
    nextPositions.homePositions.forEach((p) => {
      if (p) updatedLivePos[p.player.id] = { x: p.x, y: p.y };
    });
    nextPositions.awayPositions.forEach((p) => {
      if (p) updatedLivePos[p.player.id] = { x: p.x, y: p.y };
    });
    nextState.playerLivePos = updatedLivePos;
    nextState.offsideLineHomeX = computeLineX(home, true, updatedLivePos);
    nextState.offsideLineAwayX = computeLineX(away, false, updatedLivePos);
  }

  return nextState;
}

export function resolveNextShootoutKick(
  prev: TacticalMatchState
): TacticalMatchState {
  if (!prev.shootout.active || prev.shootout.finished) return prev;

  const side = prev.shootout.turnSide;
  const atkTeam = side === 'HOME' ? prev.home : prev.away;
  const defTeam = side === 'HOME' ? prev.away : prev.home;

  const attemptsList =
    side === 'HOME' ? prev.shootout.homeAttempts : prev.shootout.awayAttempts;
  const round = attemptsList.length + 1;

  const kickers = getOnPitchPlayers(atkTeam)
    .filter((p) => p.position !== 'GOL')
    .sort(
      (a, b) =>
        effStat(b, 'fin', atkTeam.liveEnergy[b.id] ?? 80, atkTeam.club.morale) -
        effStat(a, 'fin', atkTeam.liveEnergy[a.id] ?? 80, atkTeam.club.morale)
    );
  const kicker =
    kickers[(round - 1) % Math.max(1, kickers.length)] || getOnPitchPlayers(atkTeam)[0];
  const gk = getGoalkeeper(defTeam);

  const kickerFin = effStat(
    kicker,
    'fin',
    atkTeam.liveEnergy[kicker.id] ?? 75,
    atkTeam.club.morale
  );
  const gkAbility =
    effStat(gk, 'def', defTeam.liveEnergy[gk.id] ?? 90, defTeam.club.morale) * 0.55 +
    gk.ovr * 0.45;

  const convProb = Math.max(0.54, Math.min(0.9, 0.75 + (kickerFin - gkAbility) * 0.009));
  const roll = Math.random();
  const scored = roll < convProb;
  const saved = !scored && Math.random() < 0.72;
  const corners: ('LEFT' | 'CENTER' | 'RIGHT')[] = ['LEFT', 'CENTER', 'RIGHT'];
  const targetCorner = corners[Math.floor(Math.random() * corners.length)];

  const attempt: ShootoutAttempt = {
    round,
    teamSide: side,
    kickerName: kicker.shortName,
    gkName: gk.shortName,
    scored,
    saved,
    targetCorner,
  };

  const nextHomeAttempts =
    side === 'HOME' ? [...prev.shootout.homeAttempts, attempt] : prev.shootout.homeAttempts;
  const nextAwayAttempts =
    side === 'AWAY' ? [...prev.shootout.awayAttempts, attempt] : prev.shootout.awayAttempts;

  const nextHomeScore = prev.shootout.homeScore + (side === 'HOME' && scored ? 1 : 0);
  const nextAwayScore = prev.shootout.awayScore + (side === 'AWAY' && scored ? 1 : 0);

  let finished = false;
  let winnerSide: 'HOME' | 'AWAY' | null = null;
  const hLen = nextHomeAttempts.length;
  const aLen = nextAwayAttempts.length;

  if (hLen <= 5 && aLen <= 5) {
    const hRem = 5 - hLen;
    const aRem = 5 - aLen;
    if (nextHomeScore > nextAwayScore + aRem) {
      finished = true;
      winnerSide = 'HOME';
    } else if (nextAwayScore > nextHomeScore + hRem) {
      finished = true;
      winnerSide = 'AWAY';
    } else if (hLen === 5 && aLen === 5 && nextHomeScore !== nextAwayScore) {
      finished = true;
      winnerSide = nextHomeScore > nextAwayScore ? 'HOME' : 'AWAY';
    }
  } else if (hLen === aLen && nextHomeScore !== nextAwayScore) {
    finished = true;
    winnerSide = nextHomeScore > nextAwayScore ? 'HOME' : 'AWAY';
  }

  const eventDesc = scored
    ? `Pênalti (${atkTeam.club.identity.sigla}): ${kicker.shortName} CONVERTE! (${nextHomeScore} x ${nextAwayScore})`
    : saved
    ? `Pênalti (${atkTeam.club.identity.sigla}): ${gk.shortName} DEFENDE a cobrança de ${kicker.shortName}!`
    : `Pênalti (${atkTeam.club.identity.sigla}): ${kicker.shortName} manda para fora!`;

  const nextEvents: MatchEvent[] = [
    {
      minute: prev.fullTimeMinutes || (prev.isFutsal ? 40 : 90),
      type: 'SHOOTOUT',
      teamId: atkTeam.club.id,
      playerName: kicker.shortName,
      description: eventDesc,
    },
    ...prev.events,
  ];

  return {
    ...prev,
    events: nextEvents,
    lastActionLabel: eventDesc,
    shootout: {
      active: true,
      finished,
      turnSide: side === 'HOME' ? 'AWAY' : 'HOME',
      homeScore: nextHomeScore,
      awayScore: nextAwayScore,
      homeAttempts: nextHomeAttempts,
      awayAttempts: nextAwayAttempts,
      winnerSide,
    },
  };
}

export function computePenaltyPressure(
  state: TacticalMatchState,
  kickerId: string,
  side: 'HOME' | 'AWAY'
): number {
  const full = state.fullTimeMinutes || (state.isFutsal ? 40 : 90);
  const minuteRatio = Math.min(1, state.minuteFloat / Math.max(1, full));
  const diff = Math.abs(state.homeGoals - state.awayGoals);
  const closeScoreFactor = diff === 0 ? 0.3 : diff === 1 ? 0.2 : 0.06;
  const knockoutFactor = state.isKnockout ? 0.22 : 0.05;
  const shootoutFactor = state.phase === 'PENALTY_SHOOTOUT' ? 0.16 : 0;
  const team = side === 'HOME' ? state.home : state.away;
  const energy = team.liveEnergy[kickerId] ?? 80;
  const nerv = team.liveNervousness?.[kickerId] ?? 18;
  const fatigueFactor = Math.max(0, (80 - energy) / 100) * 0.22;
  const nervFactor = (nerv / 100) * 0.25;
  return Math.max(
    0.16,
    Math.min(0.96, 0.16 + minuteRatio * 0.24 + closeScoreFactor + knockoutFactor + shootoutFactor + fatigueFactor + nervFactor)
  );
}

export function executeUserTimedShot(
  prev: TacticalMatchState,
  power01: number,
  timingAccuracy01: number
): TacticalMatchState {
  if (
    prev.phase === 'HALFTIME' ||
    prev.phase === 'FULLTIME' ||
    prev.phase === 'PENALTY_SHOOTOUT' ||
    prev.phase === 'GOAL_SCORED'
  ) {
    return prev;
  }

  const userSide: 'HOME' | 'AWAY' = prev.home.club.isUser ? 'HOME' : 'AWAY';
  if (prev.possessionSide !== userSide) return prev;

  const isHomeAtk = userSide === 'HOME';
  const isFutsal = prev.isFutsal || prev.home.onPitchIds.length === 5;
  const fullTime = prev.fullTimeMinutes || (isFutsal ? 40 : 90);
  const minute = Math.max(1, Math.floor(prev.minuteFloat));

  const home = {
    ...prev.home,
    onPitchIds: [...prev.home.onPitchIds],
    benchIds: [...prev.home.benchIds],
    liveEnergy: { ...prev.home.liveEnergy },
    liveConfidence: { ...(prev.home.liveConfidence || {}) },
    liveNervousness: { ...(prev.home.liveNervousness || {}) },
    stats: { ...prev.home.stats },
  };
  const away = {
    ...prev.away,
    onPitchIds: [...prev.away.onPitchIds],
    benchIds: [...prev.away.benchIds],
    liveEnergy: { ...prev.away.liveEnergy },
    liveConfidence: { ...(prev.away.liveConfidence || {}) },
    liveNervousness: { ...(prev.away.liveNervousness || {}) },
    stats: { ...prev.away.stats },
  };

  const atkTeam = isHomeAtk ? home : away;
  const defTeam = isHomeAtk ? away : home;
  const atkPlayers = getOnPitchPlayers(atkTeam);
  const defGk = getGoalkeeper(defTeam);
  const rawCarrier = atkPlayers.find((p) => p.id === prev.carrierId);
  const shooter =
    rawCarrier ||
    atkPlayers.find((p) => ['ATA', 'MEI', 'PE', 'PD'].includes(p.position)) ||
    atkPlayers.find((p) => p.position !== 'GOL') ||
    atkPlayers[0];
  if (!shooter) return prev;

  const fromX = prev.targetBallX;
  const fromY = prev.targetBallY;
  const fin = effStat(
    shooter,
    'fin',
    atkTeam.liveEnergy[shooter.id] ?? 82,
    atkTeam.club.morale,
    atkTeam.liveConfidence[shooter.id] ?? 70,
    atkTeam.liveNervousness[shooter.id] ?? 15,
    Boolean(atkTeam.injuredIds[shooter.id])
  );
  const gkAbility =
    effStat(defGk, 'def', defTeam.liveEnergy[defGk.id] ?? 88, defTeam.club.morale) * 0.56 +
    defGk.ovr * 0.44;

  const clampedPower = Math.max(0.15, Math.min(1, power01));
  const clampedAcc = Math.max(0.15, Math.min(1, timingAccuracy01));

  // Real Euclidean distance to defending goal + nonlinear finishing & GK penalty
  const goalCenterX = isHomeAtk ? 958 : 42;
  const rawDist = Math.hypot(goalCenterX - fromX, 300 - fromY);
  const effDist = isFutsal ? rawDist * 0.72 : rawDist;
  const distFactor =
    effDist <= 135
      ? 1.0
      : effDist <= 260
      ? 1.0 - ((effDist - 135) / 125) * 0.48
      : effDist <= 460
      ? 0.52 - ((effDist - 260) / 200) * 0.39
      : Math.max(0.012, 0.13 - ((effDist - 460) / 440) * 0.118);
  const baseFinFactor = Math.max(0.12, Math.min(1.4, Math.pow(Math.max(0, fin - 18) / 56, 1.3)));
  const isGkShooter = shooter.position === 'GOL' && !(isFutsal && effDist < 240);
  const finFactor = isGkShooter ? baseFinFactor * 0.2 : baseFinFactor;

  atkTeam.stats.shots += 1;
  const newEvents = [...prev.events];
  const newScorers = [...prev.scorers];
  let homeGoals = prev.homeGoals;
  let awayGoals = prev.awayGoals;
  let nextPhase: MatchPhase = 'BUILD_UP';
  let possessionSide = prev.possessionSide;
  let nextCarrierId: string | null = defGk.id;
  let lastGoalSide: 'HOME' | 'AWAY' | null = null;
  let woodworkHitAt: TacticalMatchState['woodworkHitAt'] = null;
  let lastActionLabel = '';
  const targetBallXGoal = isHomeAtk ? 975 : 25;
  let targetBallX = targetBallXGoal;
  const shotMouthY = 252 + Math.random() * 96;
  let targetBallY = shotMouthY;
  let shotVisualTarget: TacticalMatchState['shotVisualTarget'] = null;
  const ballArcHeight = Math.round(6 + clampedPower * 12);
  let motionDurationSec = Math.max(0.46, 0.62 - clampedPower * 0.16);

  // Distance & player finishing drastically constrain both goal chance and on-target precision
  const rawGoalBase =
    0.055 +
    clampedAcc * 0.145 +
    (clampedPower > 0.88 && clampedAcc < 0.5 ? -0.07 : clampedPower * 0.04) +
    Math.max(-0.08, (fin - gkAbility) * 0.0042);
  const goalProb = Math.max(
    0.001,
    Math.min(0.32, rawGoalBase * distFactor * Math.min(1.25, finFactor))
  );
  const onTargetPrecision = Math.max(
    0.05,
    Math.min(1.12, (0.3 + distFactor * 0.7) * Math.min(1.12, 0.2 + finFactor * 0.8))
  );
  const saveProb = Math.max(
    0.025,
    Math.min(0.48, (0.43 - clampedAcc * 0.09 + Math.max(-0.06, (gkAbility - 74) * 0.003)) * onTargetPrecision)
  );
  const woodworkProb =
    clampedAcc > 0.55 ? Math.min(0.16, 0.2 * distFactor * Math.min(1.1, finFactor)) : 0;
  const roll = Math.random();

  if (roll < goalProb) {
    atkTeam.stats.shotsOnTarget += 1;
    if (isHomeAtk) homeGoals += 1;
    else awayGoals += 1;
    atkTeam.liveConfidence[shooter.id] = Math.min(99, (atkTeam.liveConfidence[shooter.id] ?? 68) + 14);
    const assister = atkPlayers.find((p) => p.id === prev.lastAssisterId && p.id !== shooter.id);
    newScorers.push({ clubId: atkTeam.club.id, playerId: shooter.id, assistId: assister?.id });
    newEvents.unshift({
      minute,
      type: 'GOAL',
      teamId: atkTeam.club.id,
      playerName: shooter.shortName,
      assistName: assister?.shortName,
      description: `CHUTAÇO NO TIMING CERTO! ${shooter.name} solta a pancada e faz um GOLAÇO para o ${atkTeam.club.identity.shortName}!`,
    });
    nextPhase = 'GOAL_SCORED';
    lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
    targetBallX = isHomeAtk ? 988 : 12;
    targetBallY = 262 + Math.random() * 76;
    shotVisualTarget = { x: targetBallX, y: targetBallY, outcome: 'GOAL' };
    motionDurationSec = 1.35;
    lastActionLabel = `GOLAÇO NO CHUTE MANUAL! ${shooter.shortName}!`;
  } else if (roll < goalProb + saveProb) {
    atkTeam.stats.shotsOnTarget += 1;
    defTeam.stats.saves += 1;
    defTeam.liveConfidence[defGk.id] = Math.min(99, (defTeam.liveConfidence[defGk.id] ?? 68) + 8);
    if (clampedPower > 0.65 && distFactor > 0.45 && Math.random() < 0.5) {
      atkTeam.stats.corners += 1;
      nextPhase = 'SET_PIECE_CORNER';
      nextCarrierId = shooter.id;
      targetBallX = isHomeAtk ? 975 : 25;
      targetBallY = Math.random() < 0.5 ? 30 : 570;
      shotVisualTarget = { x: isHomeAtk ? 954 : 46, y: shotMouthY, outcome: 'CORNER' };
      newEvents.unshift({
        minute,
        type: 'CORNER',
        teamId: atkTeam.club.id,
        playerName: defGk.shortName,
        description: `Foguete de ${shooter.shortName}! ${defGk.shortName} espalma de ponta de dedos para escanteio!`,
      });
      lastActionLabel = `Escanteio! ${defGk.shortName} espalma bomba de ${shooter.shortName}!`;
    } else {
      possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
      nextPhase = 'BUILD_UP';
      nextCarrierId = defGk.id;
      targetBallX = isHomeAtk ? 945 : 55;
      targetBallY = 300;
      shotVisualTarget = { x: isHomeAtk ? 952 : 48, y: shotMouthY, outcome: 'SAVE' };
      newEvents.unshift({
        minute,
        type: 'SAVE',
        teamId: defTeam.club.id,
        playerName: defGk.shortName,
        description: `${defGk.shortName} voa no canto e segura a finalização de ${shooter.shortName}!`,
      });
      lastActionLabel = `Defesaça de ${defGk.shortName} no chute de ${shooter.shortName}!`;
    }
  } else if (Math.random() < woodworkProb) {
    const postY = Math.random() < 0.5 ? 256 : 344;
    const postX = isHomeAtk ? 958 : 42;
    woodworkHitAt = { x: postX, y: postY, side: isHomeAtk ? 'RIGHT' : 'LEFT' };
    possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
    nextPhase = 'BUILD_UP';
    nextCarrierId = defGk.id;
    targetBallX = isHomeAtk ? 945 : 55;
    targetBallY = 300;
    shotVisualTarget = { x: postX, y: postY, outcome: 'WOODWORK' };
    newEvents.unshift({
      minute,
      type: 'SAVE',
      teamId: atkTeam.club.id,
      playerName: shooter.shortName,
      description: `EXPLODE NO TRAVESSÃO! ${shooter.shortName} por centímetros não marca um golaço!`,
    });
    lastActionLabel = `NA TRAVE! Pancada de ${shooter.shortName} explode no ferro!`;
  } else {
    possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
    nextPhase = 'BUILD_UP';
    nextCarrierId = defGk.id;
    targetBallX = isHomeAtk ? 945 : 55;
    targetBallY = 300;
    const wideOffset = Math.random() < 0.5 ? 165 + Math.random() * 45 : 390 + Math.random() * 45;
    shotVisualTarget = { x: isHomeAtk ? 980 : 20, y: wideOffset, outcome: 'MISS' };
    lastActionLabel = isGkShooter
      ? `${shooter.shortName} arrisca lá de trás e manda sem direção alguma!`
      : effDist > 340
      ? `${shooter.shortName} tenta de muito longe (${Math.round(fin)} FIN) e isola longe do gol!`
      : fin < 55
      ? `${shooter.shortName} pega mal na bola (${Math.round(fin)} FIN) e manda pra fora!`
      : `${shooter.shortName} pega forte demais e manda por cima do gol`;
  }

  return {
    ...prev,
    isFutsal,
    fullTimeMinutes: fullTime,
    phase: nextPhase,
    possessionSide,
    carrierId: nextCarrierId,
    motionKind: 'SHOT_FLIGHT',
    motionFromX: fromX,
    motionFromY: fromY,
    motionDurationSec,
    targetBallX,
    targetBallY,
    ballArcHeight,
    woodworkHitAt,
    shotVisualTarget,
    lastGoalSide,
    lastShotPower: clampedPower,
    lastShotAccuracy: clampedAcc,
    lastShotWasUser: true,
    crowdMood: nextPhase === 'GOAL_SCORED' ? 'ELECTRIC' : prev.crowdMood,
    homeGoals,
    awayGoals,
    home,
    away,
    events: newEvents,
    scorers: newScorers,
    lastActionLabel,
  };
}

export function resolveInteractivePenaltyKick(
  prev: TacticalMatchState,
  params: {
    corner: 'LEFT' | 'CENTER' | 'RIGHT';
    precision01: number;
    power01: number;
    height?: 'LOW' | 'MID' | 'TOP';
    gkDiveChoice?: 'LEFT' | 'CENTER' | 'RIGHT';
    gkBluff?: boolean;
    userSide: 'HOME' | 'AWAY';
  }
): {
  state: TacticalMatchState;
  outcome: 'GOAL' | 'SAVED' | 'MISS';
  gkDive: 'LEFT' | 'CENTER' | 'RIGHT';
  kickerCorner: 'LEFT' | 'CENTER' | 'RIGHT';
} {
  const isHomeAtk = prev.possessionSide === 'HOME';
  const atkTeam = isHomeAtk ? prev.home : prev.away;
  const defTeam = isHomeAtk ? prev.away : prev.home;
  const atkPlayers = getOnPitchPlayers(atkTeam);
  const defGk = getGoalkeeper(defTeam);
  const chosenId = atkTeam.tactics.setPieceTakerId;
  const taker =
    (chosenId ? atkPlayers.find((p) => p.id === chosenId) : undefined) ||
    [...atkPlayers]
      .filter((p) => p.position !== 'GOL')
      .sort((a, b) => b.stats.fin - a.stats.fin)[0] ||
    atkPlayers[0];

  const isUserKicking = prev.possessionSide === params.userSide;
  const pressure = computePenaltyPressure(prev, taker.id, prev.possessionSide);
  const gkAbility =
    effStat(defGk, 'def', defTeam.liveEnergy[defGk.id] ?? 90, defTeam.club.morale) * 0.58 + defGk.ovr * 0.42;
  const takerFin = effStat(
    taker,
    'fin',
    atkTeam.liveEnergy[taker.id] ?? 78,
    atkTeam.club.morale,
    atkTeam.liveConfidence?.[taker.id] ?? 68,
    atkTeam.liveNervousness?.[taker.id] ?? 20
  );

  const corners: ('LEFT' | 'CENTER' | 'RIGHT')[] = ['LEFT', 'CENTER', 'RIGHT'];
  const kickerCorner = isUserKicking
    ? params.corner
    : corners[Math.floor(Math.random() * corners.length)];

  // Goleiro lê o batedor quando IA defende (baseado em def/OVR + leitura)
  const gkReadChance = Math.max(0.24, Math.min(0.52, 0.27 + (gkAbility - 70) * 0.008));
  let gkDive: 'LEFT' | 'CENTER' | 'RIGHT';
  if (!isUserKicking && params.gkDiveChoice) {
    gkDive = params.gkDiveChoice;
  } else if (Math.random() < gkReadChance) {
    gkDive = kickerCorner;
  } else {
    const others = corners.filter((c) => c !== kickerCorner);
    gkDive = others[Math.floor(Math.random() * others.length)];
  }

  const precision = Math.max(0.1, Math.min(1, params.precision01));
  const power = Math.max(0.2, Math.min(1, params.power01));
  const height = params.height ?? 'MID';
  const heightMissMod = height === 'LOW' ? 0.72 : height === 'TOP' ? 1.24 : 1;
  const bluffMissBonus = !isUserKicking && params.gkBluff ? 0.055 : 0;
  const missRisk = Math.max(
    0.03,
    ((1 - precision) * 0.3 + pressure * 0.12 - (takerFin - 72) * 0.003) * heightMissMod +
      bluffMissBonus
  );

  let outcome: 'GOAL' | 'SAVED' | 'MISS' = 'GOAL';
  if (Math.random() < missRisk) {
    outcome = 'MISS';
  } else if (gkDive === kickerCorner) {
    // Se o goleiro acertou o canto, defender deve ser a regra (só bola perfeita no ângulo vence)
    const userGuessedRight = !isUserKicking && Boolean(params.gkDiveChoice);
    let beatGkProb: number;
    if (kickerCorner === 'CENTER') {
      beatGkProb = userGuessedRight ? 0.04 : 0.08;
    } else if (userGuessedRight) {
      beatGkProb = Math.max(
        0.04,
        Math.min(
          0.15,
          0.06 + (takerFin - gkAbility) * 0.004 + (height === 'TOP' ? 0.04 : 0)
        )
      );
    } else {
      beatGkProb = Math.max(
        0.08,
        Math.min(
          0.25,
          0.11 +
            (precision - 0.5) * 0.14 +
            (power - 0.6) * 0.1 +
            (height === 'TOP' ? 0.06 : 0) -
            (gkAbility - 74) * 0.008
        )
      );
    }
    outcome = Math.random() < beatGkProb ? 'GOAL' : 'SAVED';
  }

  const home = {
    ...prev.home,
    liveConfidence: { ...(prev.home.liveConfidence || {}) },
    liveNervousness: { ...(prev.home.liveNervousness || {}) },
    stats: { ...prev.home.stats },
  };
  const away = {
    ...prev.away,
    liveConfidence: { ...(prev.away.liveConfidence || {}) },
    liveNervousness: { ...(prev.away.liveNervousness || {}) },
    stats: { ...prev.away.stats },
  };
  const aTeam = isHomeAtk ? home : away;
  const dTeam = isHomeAtk ? away : home;

  const minute = Math.max(1, Math.floor(prev.minuteFloat));
  const newEvents = [...prev.events];
  const newScorers = [...prev.scorers];
  let homeGoals = prev.homeGoals;
  let awayGoals = prev.awayGoals;
  let nextPhase: MatchPhase = 'BUILD_UP';
  let possessionSide = prev.possessionSide;
  let nextCarrierId: string | null = defGk.id;
  let lastGoalSide: 'HOME' | 'AWAY' | null = null;
  let lastActionLabel = '';

  aTeam.stats.shots += 1;
  const cornerY = kickerCorner === 'LEFT' ? 256 : kickerCorner === 'RIGHT' ? 344 : 300;

  if (outcome === 'GOAL') {
    aTeam.stats.shotsOnTarget += 1;
    if (isHomeAtk) homeGoals += 1;
    else awayGoals += 1;
    aTeam.liveConfidence[taker.id] = Math.min(99, (aTeam.liveConfidence[taker.id] ?? 68) + 15);
    newScorers.push({ clubId: aTeam.club.id, playerId: taker.id });
    newEvents.unshift({
      minute,
      type: 'GOAL',
      teamId: aTeam.club.id,
      playerName: taker.shortName,
      description: `GOOOOL DE PÊNALTI! ${taker.name} vence a pressão e desloca ${defGk.shortName}!`,
    });
    nextPhase = 'GOAL_SCORED';
    lastGoalSide = isHomeAtk ? 'HOME' : 'AWAY';
    lastActionLabel = `GOOOOL DE PÊNALTI · ${taker.shortName}!`;
  } else if (outcome === 'SAVED') {
    aTeam.stats.shotsOnTarget += 1;
    dTeam.stats.saves += 1;
    dTeam.liveConfidence[defGk.id] = Math.min(99, (dTeam.liveConfidence[defGk.id] ?? 68) + 16);
    aTeam.liveConfidence[taker.id] = Math.max(30, (aTeam.liveConfidence[taker.id] ?? 68) - 12);
    newEvents.unshift({
      minute,
      type: 'SAVE',
      teamId: dTeam.club.id,
      playerName: defGk.shortName,
      description: `MILAGRE DE ${defGk.shortName}! O goleiro lê a cobrança e pega o pênalti de ${taker.shortName}!`,
    });
    possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
    lastActionLabel = `DEFENDEU ${defGk.shortName}! Pênalti desperdiçado!`;
  } else {
    aTeam.liveConfidence[taker.id] = Math.max(30, (aTeam.liveConfidence[taker.id] ?? 68) - 14);
    newEvents.unshift({
      minute,
      type: 'SAVE',
      teamId: dTeam.club.id,
      playerName: taker.shortName,
      description: `PRA FORA! ${taker.shortName} sente a pressão do momento e isola a cobrança!`,
    });
    possessionSide = isHomeAtk ? 'AWAY' : 'HOME';
    lastActionLabel = `ISOLOU! ${taker.shortName} manda o pênalti para fora!`;
  }

  return {
    outcome,
    gkDive,
    kickerCorner,
    state: {
      ...prev,
      phase: nextPhase,
      possessionSide,
      carrierId: nextCarrierId,
      targetBallX: outcome === 'GOAL' ? (isHomeAtk ? 986 : 14) : isHomeAtk ? 940 : 60,
      targetBallY: outcome === 'GOAL' ? cornerY : 300,
      ballArcHeight: outcome === 'MISS' ? 18 : 9,
      motionKind: 'SHOT_FLIGHT',
      motionDurationSec: outcome === 'GOAL' ? 1.15 : 0.6,
      lastGoalSide,
      lastShotPower: power,
      lastShotAccuracy: precision,
      lastShotWasUser: isUserKicking,
      crowdMood: outcome === 'GOAL' ? 'ELECTRIC' : 'ANGRY_BOO',
      homeGoals,
      awayGoals,
      home,
      away,
      events: newEvents,
      scorers: newScorers,
      lastActionLabel,
    },
  };
}

export function resolveInteractiveShootoutKick(
  prev: TacticalMatchState,
  params: {
    corner: 'LEFT' | 'CENTER' | 'RIGHT';
    precision01: number;
    power01: number;
    height?: 'LOW' | 'MID' | 'TOP';
    gkDiveChoice?: 'LEFT' | 'CENTER' | 'RIGHT';
    gkBluff?: boolean;
    userSide: 'HOME' | 'AWAY';
  }
): {
  state: TacticalMatchState;
  outcome: 'GOAL' | 'SAVED' | 'MISS';
  gkDive: 'LEFT' | 'CENTER' | 'RIGHT';
  kickerCorner: 'LEFT' | 'CENTER' | 'RIGHT';
} {
  if (!prev.shootout.active || prev.shootout.finished) {
    return { state: prev, outcome: 'SAVED', gkDive: 'CENTER', kickerCorner: 'CENTER' };
  }

  const side = prev.shootout.turnSide;
  const atkTeam = side === 'HOME' ? prev.home : prev.away;
  const defTeam = side === 'HOME' ? prev.away : prev.home;
  const attemptsList = side === 'HOME' ? prev.shootout.homeAttempts : prev.shootout.awayAttempts;
  const round = attemptsList.length + 1;

  const kickers = getOnPitchPlayers(atkTeam)
    .filter((p) => p.position !== 'GOL')
    .sort((a, b) => b.stats.fin - a.stats.fin);
  const kicker = kickers[(round - 1) % Math.max(1, kickers.length)] || getOnPitchPlayers(atkTeam)[0];
  const gk = getGoalkeeper(defTeam);

  const isUserKicking = side === params.userSide;
  const corners: ('LEFT' | 'CENTER' | 'RIGHT')[] = ['LEFT', 'CENTER', 'RIGHT'];
  const kickerCorner = isUserKicking
    ? params.corner
    : corners[Math.floor(Math.random() * corners.length)];

  const gkAbility =
    effStat(gk, 'def', defTeam.liveEnergy[gk.id] ?? 90, defTeam.club.morale) * 0.55 + gk.ovr * 0.45;
  const gkReadChance = Math.max(0.24, Math.min(0.5, 0.26 + (gkAbility - 70) * 0.0075));

  let gkDive: 'LEFT' | 'CENTER' | 'RIGHT';
  if (!isUserKicking && params.gkDiveChoice) {
    gkDive = params.gkDiveChoice;
  } else if (Math.random() < gkReadChance) {
    gkDive = kickerCorner;
  } else {
    const others = corners.filter((c) => c !== kickerCorner);
    gkDive = others[Math.floor(Math.random() * others.length)];
  }

  const pressure = Math.min(0.96, computePenaltyPressure(prev, kicker.id, side) + 0.14);
  const precision = Math.max(0.1, Math.min(1, params.precision01));
  const power = Math.max(0.2, Math.min(1, params.power01));
  const height = params.height ?? 'MID';
  const heightMissMod = height === 'LOW' ? 0.72 : height === 'TOP' ? 1.24 : 1;
  const bluffMissBonus = !isUserKicking && params.gkBluff ? 0.055 : 0;
  const missRisk = Math.max(
    0.03,
    ((1 - precision) * 0.28 + pressure * 0.11 - (kicker.stats.fin - 72) * 0.003) * heightMissMod +
      bluffMissBonus
  );

  let outcome: 'GOAL' | 'SAVED' | 'MISS' = 'GOAL';
  if (Math.random() < missRisk) {
    outcome = 'MISS';
  } else if (gkDive === kickerCorner) {
    const userGuessedRight = !isUserKicking && Boolean(params.gkDiveChoice);
    let beatProb: number;
    if (kickerCorner === 'CENTER') {
      beatProb = userGuessedRight ? 0.04 : 0.08;
    } else if (userGuessedRight) {
      beatProb = Math.max(
        0.04,
        Math.min(
          0.15,
          0.06 + (kicker.stats.fin - gkAbility) * 0.004 + (height === 'TOP' ? 0.04 : 0)
        )
      );
    } else {
      beatProb = Math.max(
        0.08,
        Math.min(
          0.25,
          0.11 +
            (precision - 0.5) * 0.14 +
            (power - 0.6) * 0.1 +
            (height === 'TOP' ? 0.06 : 0) -
            (gkAbility - 74) * 0.008
        )
      );
    }
    outcome = Math.random() < beatProb ? 'GOAL' : 'SAVED';
  }

  const scored = outcome === 'GOAL';
  const saved = outcome === 'SAVED';
  const attempt: ShootoutAttempt = {
    round,
    teamSide: side,
    kickerName: kicker.shortName,
    gkName: gk.shortName,
    scored,
    saved,
    targetCorner: kickerCorner,
  };

  const nextHomeAttempts =
    side === 'HOME' ? [...prev.shootout.homeAttempts, attempt] : prev.shootout.homeAttempts;
  const nextAwayAttempts =
    side === 'AWAY' ? [...prev.shootout.awayAttempts, attempt] : prev.shootout.awayAttempts;
  const nextHomeScore = prev.shootout.homeScore + (side === 'HOME' && scored ? 1 : 0);
  const nextAwayScore = prev.shootout.awayScore + (side === 'AWAY' && scored ? 1 : 0);

  let finished = false;
  let winnerSide: 'HOME' | 'AWAY' | null = null;
  const hLen = nextHomeAttempts.length;
  const aLen = nextAwayAttempts.length;
  if (hLen <= 5 && aLen <= 5) {
    const hRem = 5 - hLen;
    const aRem = 5 - aLen;
    if (nextHomeScore > nextAwayScore + aRem) {
      finished = true;
      winnerSide = 'HOME';
    } else if (nextAwayScore > nextHomeScore + hRem) {
      finished = true;
      winnerSide = 'AWAY';
    } else if (hLen === 5 && aLen === 5 && nextHomeScore !== nextAwayScore) {
      finished = true;
      winnerSide = nextHomeScore > nextAwayScore ? 'HOME' : 'AWAY';
    }
  } else if (hLen === aLen && nextHomeScore !== nextAwayScore) {
    finished = true;
    winnerSide = nextHomeScore > nextAwayScore ? 'HOME' : 'AWAY';
  }

  const eventDesc = scored
    ? `Pênalti (${atkTeam.club.identity.sigla}): ${kicker.shortName} CONVERTE! (${nextHomeScore} x ${nextAwayScore})`
    : saved
    ? `Pênalti (${atkTeam.club.identity.sigla}): ${gk.shortName} DEFENDE a cobrança de ${kicker.shortName}!`
    : `Pênalti (${atkTeam.club.identity.sigla}): ${kicker.shortName} manda para fora!`;

  return {
    outcome,
    gkDive,
    kickerCorner,
    state: {
      ...prev,
      events: [
        {
          minute: prev.fullTimeMinutes || (prev.isFutsal ? 40 : 90),
          type: 'SHOOTOUT',
          teamId: atkTeam.club.id,
          playerName: kicker.shortName,
          description: eventDesc,
        },
        ...prev.events,
      ],
      lastActionLabel: eventDesc,
      shootout: {
        active: true,
        finished,
        turnSide: side === 'HOME' ? 'AWAY' : 'HOME',
        homeScore: nextHomeScore,
        awayScore: nextAwayScore,
        homeAttempts: nextHomeAttempts,
        awayAttempts: nextAwayAttempts,
        winnerSide,
      },
    },
  };
}

export interface BroadcastCommentaryLine {
  speaker: 'NARRADOR' | 'COMENTARISTA';
  name: string;
  line: string;
  tone: 'NORMAL' | 'EXCITED' | 'ANGRY' | 'TENSE';
}

export function pickBroadcastCommentary(
  prev: TacticalMatchState | null,
  next: TacticalMatchState,
  _userClubId: string
): BroadcastCommentaryLine | null {
  if (!prev) {
    return {
      speaker: 'NARRADOR',
      name: 'Milton Silva',
      line: `Tudo pronto no gramado! Árbitro ${next.refereeName || 'principal'} autoriza e a emoção começa!`,
      tone: 'EXCITED',
    };
  }

  if (next.phase === 'GOAL_SCORED' && prev.phase !== 'GOAL_SCORED') {
    const lines = [
      'NO FUNDO DA REDE! Que batida espetacular para explodir a arquibancada!',
      'É GOL! GOOOOOOL! O estádio vem abaixo com essa pintura dentro da área!',
      'OLHA A BOLA BALANÇANDO A REDE! Que momento gigante na partida!',
    ];
    return {
      speaker: 'NARRADOR',
      name: 'Milton Silva',
      line: lines[Math.floor(Math.random() * lines.length)],
      tone: 'EXCITED',
    };
  }

  if (next.controversialMoment && (!prev.controversialMoment || next.controversialMoment.id !== prev.controversialMoment.id)) {
    const lines = [
      'Polêmica gigantesca em campo! Os jogadores cercam o árbitro e a torcida não perdoa!',
      'Olha o replay desse lance! Vai render muito debate na mesa-redonda depois do apito final!',
      'Que tensão! A arquibancada inteira vaia a decisão da arbitragem!',
    ];
    return {
      speaker: 'COMENTARISTA',
      name: 'Caio Mendes',
      line: lines[Math.floor(Math.random() * lines.length)],
      tone: 'ANGRY',
    };
  }

  if (next.woodworkHitAt && !prev.woodworkHitAt) {
    return {
      speaker: 'NARRADOR',
      name: 'Milton Silva',
      line: 'NO FERRO! O travessão ainda está tremendo depois dessa pancada!',
      tone: 'EXCITED',
    };
  }

  if ((next.phase === 'PENALTY_KICK' || next.phase === 'TEN_METER_KICK') && prev.phase !== next.phase) {
    return {
      speaker: 'COMENTARISTA',
      name: 'Caio Mendes',
      line: 'Silêncio total no estádio agora... coração a mil por hora na marca da cal!',
      tone: 'TENSE',
    };
  }

  if (next.phase === 'OFFSIDE' && prev.phase !== 'OFFSIDE') {
    return {
      speaker: 'NARRADOR',
      name: 'Milton Silva',
      line: 'Sobe a bandeira! Impedimento bem marcado pela arbitragem na linha de defesa!',
      tone: 'TENSE',
    };
  }

  if (next.events.length > prev.events.length) {
    const topEv = next.events[0];
    if (topEv?.type === 'RED') {
      return {
        speaker: 'COMENTARISTA',
        name: 'Caio Mendes',
        line: 'Cartão vermelho pesado! Agora o time vai ter que se reorganizar na raça com um a menos!',
        tone: 'ANGRY',
      };
    }
    if (topEv?.type === 'SAVE') {
      return {
        speaker: 'NARRADOR',
        name: 'Milton Silva',
        line: 'SALVA O GOLEIRO! Reflexo impressionante para evitar o gol certo!',
        tone: 'EXCITED',
      };
    }
    if (topEv?.type === 'YELLOW') {
      return {
        speaker: 'COMENTARISTA',
        name: 'Caio Mendes',
        line: `Amarelo mostrado! Arbitragem no estilo ${next.refereeStrictness.toLowerCase()} segurando o ímpeto do jogo.`,
        tone: 'TENSE',
      };
    }
  }

  if (
    next.home.lastAiDecision &&
    next.home.lastAiDecision !== prev.home.lastAiDecision
  ) {
    return {
      speaker: 'COMENTARISTA',
      name: 'Caio Mendes',
      line: `Olha a leitura do banco: ${next.home.lastAiDecision}`,
      tone: 'NORMAL',
    };
  }
  if (
    next.away.lastAiDecision &&
    next.away.lastAiDecision !== prev.away.lastAiDecision
  ) {
    return {
      speaker: 'COMENTARISTA',
      name: 'Caio Mendes',
      line: `Mudança tática do adversário: ${next.away.lastAiDecision}`,
      tone: 'NORMAL',
    };
  }

  const full = next.fullTimeMinutes || (next.isFutsal ? 40 : 90);
  if (Math.floor(next.minuteFloat) >= full - 8 && Math.floor(prev.minuteFloat) < full - 8 && Math.abs(next.homeGoals - next.awayGoals) <= 1) {
    return {
      speaker: 'NARRADOR',
      name: 'Milton Silva',
      line: 'Reta final eletrizante! Qualquer erro agora decide a história do jogo!',
      tone: 'TENSE',
    };
  }

  return null;
}

export type InteractivePlayChoice =
  | 'THROUGH_BALL'
  | 'FIRST_TIME_SHOT'
  | 'SWITCH_WING'
  | 'HIGH_PRESS'
  | 'OFFSIDE_TRAP_NOW'
  | 'LOCK_BOX'
  | 'SET_PIECE_CURVE'
  | 'SET_PIECE_LOW';

export function executeInteractivePlayCall(
  prev: TacticalMatchState,
  userSide: 'HOME' | 'AWAY',
  choice: InteractivePlayChoice
): { state: TacticalMatchState; success: boolean; feedback: string; didScore: boolean; cancelled?: boolean } {
  if (
    prev.phase === 'HALFTIME' ||
    prev.phase === 'FULLTIME' ||
    prev.phase === 'GOAL_SCORED' ||
    prev.phase === 'PENALTY_KICK' ||
    prev.phase === 'TEN_METER_KICK' ||
    prev.phase === 'PENALTY_SHOOTOUT'
  ) {
    return { state: prev, success: false, feedback: 'Lance mudou antes do comando', didScore: false, cancelled: true };
  }

  const isAttackChoice =
    choice === 'FIRST_TIME_SHOT' ||
    choice === 'SET_PIECE_CURVE' ||
    choice === 'THROUGH_BALL' ||
    choice === 'SWITCH_WING' ||
    choice === 'SET_PIECE_LOW';
  const isDefenseChoice =
    choice === 'HIGH_PRESS' ||
    choice === 'OFFSIDE_TRAP_NOW' ||
    choice === 'LOCK_BOX';

  if (isAttackChoice && prev.possessionSide !== userSide) {
    return { state: prev, success: false, feedback: 'Posse mudou para o rival!', didScore: false, cancelled: true };
  }
  if (isDefenseChoice && prev.possessionSide === userSide) {
    return { state: prev, success: false, feedback: 'Time já recuperou a bola!', didScore: false, cancelled: true };
  }

  const isUserHome = userSide === 'HOME';
  const minute = Math.max(1, Math.floor(prev.minuteFloat));
  const home = cloneLiveTeamState(prev.home);
  const away = cloneLiveTeamState(prev.away);
  const userTeam = isUserHome ? home : away;
  const oppTeam = isUserHome ? away : home;
  const userPlayers = getOnPitchPlayers(userTeam);
  const oppPlayers = getOnPitchPlayers(oppTeam);
  const dir = isUserHome ? 1 : -1;

  // Quick finish choices reuse realistic shot calculation
  if (
    (choice === 'FIRST_TIME_SHOT' || choice === 'SET_PIECE_CURVE') &&
    prev.possessionSide === userSide
  ) {
    const atkZoneNow = isUserHome ? prev.targetBallX / 10 : (1000 - prev.targetBallX) / 10;
    const activeCarrier = userPlayers.find((p) => p.id === prev.carrierId);
    if (
      (activeCarrier?.position === 'GOL' && !(prev.isFutsal && atkZoneNow >= 55)) ||
      (choice === 'FIRST_TIME_SHOT' && atkZoneNow < 45)
    ) {
      return {
        state: prev,
        success: false,
        didScore: false,
        cancelled: true,
        feedback: 'Longe demais para finalizar!',
      };
    }

    const pwr = choice === 'SET_PIECE_CURVE' ? 0.78 : 0.74;
    const acc = choice === 'SET_PIECE_CURVE' ? 0.86 : 0.8;
    const shotState = executeUserTimedShot(prev, pwr, acc);
    const scored =
      isUserHome
        ? shotState.homeGoals > prev.homeGoals
        : shotState.awayGoals > prev.awayGoals;
    const wonCorner = shotState.phase === 'SET_PIECE_CORNER';
    const hitWoodwork = Boolean(shotState.woodworkHitAt);
    const gkHeld =
      (shotState.away.stats.saves > prev.away.stats.saves ||
        shotState.home.stats.saves > prev.home.stats.saves) &&
      !wonCorner;
    const realSuccess = scored || hitWoodwork || wonCorner;
    return {
      state: shotState,
      success: realSuccess,
      didScore: scored,
      feedback: scored
        ? 'GOOOOL! Finalização letal!'
        : hitWoodwork
        ? 'NA TRAVE! Por centímetros!'
        : wonCorner
        ? 'Goleiro espalmou! Escanteio conquistado!'
        : gkHeld
        ? 'Goleiro encaixou firme o chute!'
        : 'Chute saiu sem direção!',
    };
  }

  // Attacking pass / build-up choices when user has the ball
  if (
    (choice === 'THROUGH_BALL' || choice === 'SWITCH_WING' || choice === 'SET_PIECE_LOW') &&
    prev.possessionSide === userSide
  ) {
    const carrier =
      userPlayers.find((p) => p.id === prev.carrierId) ||
      userPlayers.find((p) => p.position !== 'GOL') ||
      userPlayers[0];
    if (!carrier) return { state: prev, success: false, feedback: 'Sem opção', didScore: false };

    const targets = userPlayers
      .filter((p) => p.id !== carrier.id && p.position !== 'GOL')
      .sort((a, b) => {
        const aOff = isCandidateOffsideNow(prev, oppPlayers, a, prev.targetBallX, isUserHome) ? 1 : 0;
        const bOff = isCandidateOffsideNow(prev, oppPlayers, b, prev.targetBallX, isUserHome) ? 1 : 0;
        if (aOff !== bOff) return aOff - bOff;
        const aPos = getLiveCoord(prev, a.id, 500, 300);
        const bPos = getLiveCoord(prev, b.id, 500, 300);
        if (choice === 'SWITCH_WING') {
          return Math.abs(bPos.y - prev.targetBallY) - Math.abs(aPos.y - prev.targetBallY);
        }
        return isUserHome ? bPos.x - aPos.x : aPos.x - bPos.x;
      });
    const receiver = targets[0] || carrier;
    const rPos = getLiveCoord(prev, receiver.id, isUserHome ? 760 : 240, 300);

    const pas = effStat(
      carrier,
      'pas',
      userTeam.liveEnergy[carrier.id] ?? 85,
      userTeam.club.morale
    );
    const passProb = Math.max(0.54, Math.min(0.92, 0.58 + (pas - 65) * 0.008));

    userTeam.stats.passesAttempted += 1;

    if (Math.random() < passProb) {
      userTeam.stats.passesCompleted += 1;
      userTeam.liveConfidence[receiver.id] = Math.min(
        99,
        (userTeam.liveConfidence[receiver.id] ?? 72) + 5
      );
      const aimX = Math.max(
        90,
        Math.min(
          910,
          choice === 'THROUGH_BALL'
            ? rPos.x + dir * 48
            : choice === 'SET_PIECE_LOW'
            ? (isUserHome ? 845 : 155)
            : rPos.x + dir * 18
        )
      );
      const aimY =
        choice === 'SET_PIECE_LOW'
          ? 272 + Math.random() * 56
          : Math.max(78, Math.min(522, rPos.y));

      const nextPhase: MatchPhase =
        choice === 'THROUGH_BALL' || choice === 'SET_PIECE_LOW'
          ? 'ATTACK_BOX'
          : 'TRANSITION';

      return {
        state: {
          ...prev,
          phase: nextPhase,
          carrierId: receiver.id,
          lastAssisterId: carrier.id,
          motionKind: choice === 'SWITCH_WING' ? 'CROSS_FLIGHT' : 'PASS_FLIGHT',
          motionFromX: prev.targetBallX,
          motionFromY: prev.targetBallY,
          motionDurationSec: 0.42,
          targetBallX: aimX,
          targetBallY: aimY,
          ballArcHeight: choice === 'SWITCH_WING' ? 22 : 4,
          crowdMood: 'ELECTRIC',
          home,
          away,
          lastActionLabel:
            choice === 'THROUGH_BALL'
              ? `Enfiada genial de ${carrier.shortName} para ${receiver.shortName}!`
              : choice === 'SET_PIECE_LOW'
              ? `Jogada ensaiada rasteira para ${receiver.shortName} na área!`
              : `Inversão rápida de ${carrier.shortName} para ${receiver.shortName}!`,
          events: [
            {
              minute,
              type: choice === 'SWITCH_WING' ? 'CROSS' : 'SUBSTITUTION',
              teamId: userTeam.club.id,
              description:
                choice === 'THROUGH_BALL'
                  ? `Comando ao vivo: ${carrier.shortName} acerta linda enfiada para ${receiver.shortName}!`
                  : choice === 'SET_PIECE_LOW'
                  ? `Jogada ensaiada surpreende a zaga e acha ${receiver.shortName}!`
                  : `Virada de jogo de ${carrier.shortName} abre a defesa rival!`,
            },
            ...prev.events,
          ],
        },
        success: true,
        didScore: false,
        feedback:
          choice === 'THROUGH_BALL'
            ? `Bela enfiada! +Confiança`
            : choice === 'SET_PIECE_LOW'
            ? `Ensaiada perfeita!`
            : `Campo aberto!`,
      };
    }

    const oppStealer =
      oppPlayers.find((p) => p.position !== 'GOL') || oppPlayers[0];
    return {
      state: {
        ...prev,
        phase: 'TRANSITION',
        possessionSide: isUserHome ? 'AWAY' : 'HOME',
        carrierId: oppStealer.id,
        duelDefenderId: carrier.id,
        motionKind: 'INTERCEPT_CUT',
        motionFromX: prev.targetBallX,
        motionFromY: prev.targetBallY,
        motionDurationSec: 0.42,
        targetBallX: Math.max(120, Math.min(880, prev.targetBallX + dir * 24)),
        targetBallY: prev.targetBallY,
        home,
        away,
        lastActionLabel: `${oppStealer.shortName} corta a tentativa de passe!`,
      },
      success: false,
      didScore: false,
      feedback: 'Interceptado pelo rival!',
    };
  }

  // Defending choices when opponent has the ball
  if (prev.possessionSide !== userSide) {
    const oppCarrier =
      oppPlayers.find((p) => p.id === prev.carrierId) ||
      oppPlayers.find((p) => p.position !== 'GOL') ||
      oppPlayers[0];

    if (choice === 'OFFSIDE_TRAP_NOW' && !prev.isFutsal) {
      const ballSafeZoneForTrap = isUserHome
        ? prev.targetBallX > 165 && prev.targetBallX < 520
        : prev.targetBallX < 835 && prev.targetBallX > 480;
      if (!ballSafeZoneForTrap) {
        return {
          state: prev,
          success: false,
          didScore: false,
          feedback: 'Tarde para subir a linha — bola fora da zona de impedimento!',
        };
      }
      if (Math.random() < 0.6) {
        const taker =
          userPlayers.find((p) => p.position === 'ZAG') ||
          userPlayers.find((p) => p.position !== 'GOL') ||
          userPlayers[0];
        oppTeam.stats.offsides += 1;
        return {
          state: {
            ...prev,
            phase: 'OFFSIDE',
            possessionSide: userSide,
            carrierId: taker.id,
            duelDefenderId: null,
            motionKind: 'SETTLE_TOUCH',
            motionFromX: prev.targetBallX,
            motionFromY: prev.targetBallY,
            motionDurationSec: 0.72,
            targetBallX: Math.max(85, Math.min(915, prev.targetBallX)),
            targetBallY: Math.max(70, Math.min(530, prev.targetBallY)),
            home,
            away,
            lastActionLabel: `Linha perfeita! ${oppCarrier?.shortName || 'Atacante'} pego em impedimento!`,
            events: [
              {
                minute,
                type: 'OFFSIDE',
                teamId: oppTeam.club.id,
                playerName: oppCarrier?.shortName,
                description: `Linha de impedimento acionada na hora H! ${oppCarrier?.shortName || 'Atacante'} em posição irregular!`,
              },
              ...prev.events,
            ],
          },
          success: true,
          didScore: false,
          feedback: 'Impedimento provocado!',
        };
      }
      return {
        state: {
          ...prev,
          home,
          away,
          lastActionLabel: 'Linha subiu, mas o atacante escapou em posição legal!',
        },
        success: false,
        didScore: false,
        feedback: 'Atacante escapou no limite!',
      };
    }

    if (choice === 'HIGH_PRESS') {
      const presser =
        userPlayers
          .filter((p) => p.position !== 'GOL')
          .sort((a, b) => b.stats.def - a.stats.def)[0] || userPlayers[0];
      const defStat = effStat(
        presser,
        'def',
        userTeam.liveEnergy[presser.id] ?? 85,
        userTeam.club.morale
      );
      const stealProb = Math.max(0.45, Math.min(0.84, 0.48 + (defStat - 68) * 0.008));
      if (Math.random() < stealProb) {
        userTeam.liveConfidence[presser.id] = Math.min(
          99,
          (userTeam.liveConfidence[presser.id] ?? 72) + 6
        );
        return {
          state: {
            ...prev,
            phase: 'TRANSITION',
            possessionSide: userSide,
            carrierId: presser.id,
            duelDefenderId: oppCarrier?.id || null,
            motionKind: 'TACKLE_CLASH',
            motionFromX: prev.targetBallX,
            motionFromY: prev.targetBallY,
            motionDurationSec: 0.45,
            targetBallX: Math.max(95, Math.min(905, prev.targetBallX + dir * 28)),
            targetBallY: prev.targetBallY,
            crowdMood: 'ELECTRIC',
            home,
            away,
            lastActionLabel: `BOTOU PRESSÃO! ${presser.shortName} rouba a bola no bote!`,
            events: [
              {
                minute,
                type: 'SUBSTITUTION',
                teamId: userTeam.club.id,
                description: `Pressão imediata! ${presser.shortName} desarma ${oppCarrier?.shortName || 'o adversário'} e puxa o contra-ataque!`,
              },
              ...prev.events,
            ],
          },
          success: true,
          didScore: false,
          feedback: `Roubada de ${presser.shortName}!`,
        };
      }
      return {
        state: {
          ...prev,
          home,
          away,
          lastActionLabel: `${oppCarrier?.shortName || 'Rival'} gira rápido e escapa da pressão!`,
        },
        success: false,
        didScore: false,
        feedback: 'Rival escapou da marcação!',
      };
    }

    // LOCK_BOX: real defensive duel check against opponent attacker
    const boxDefenders = userPlayers.filter(
      (p) => p.position === 'GOL' || p.position === 'ZAG' || p.position === 'VOL'
    );
    const avgBoxDef =
      boxDefenders.length > 0
        ? boxDefenders.reduce(
            (sum, p) => sum + effStat(p, 'def', userTeam.liveEnergy[p.id] ?? 84, userTeam.club.morale),
            0
          ) / boxDefenders.length
        : 68;
    const oppThreat = oppCarrier
      ? effStat(oppCarrier, 'dri', oppTeam.liveEnergy[oppCarrier.id] ?? 84, oppTeam.club.morale) * 0.55 +
        effStat(oppCarrier, 'fin', oppTeam.liveEnergy[oppCarrier.id] ?? 84, oppTeam.club.morale) * 0.45
      : 72;
    const lockProb = Math.max(0.42, Math.min(0.84, 0.55 + (avgBoxDef - oppThreat) * 0.009));

    if (Math.random() < lockProb) {
      boxDefenders.forEach((p) => {
        userTeam.liveConfidence[p.id] = Math.min(99, (userTeam.liveConfidence[p.id] ?? 72) + 5);
      });
      const clearer =
        boxDefenders.find((p) => p.position !== 'GOL') || boxDefenders[0] || userPlayers[0];
      return {
        state: {
          ...prev,
          phase: 'TRANSITION',
          possessionSide: userSide,
          carrierId: clearer.id,
          duelDefenderId: oppCarrier?.id || null,
          motionKind: 'INTERCEPT_CUT',
          motionFromX: prev.targetBallX,
          motionFromY: prev.targetBallY,
          motionDurationSec: 0.45,
          targetBallX: Math.max(120, Math.min(880, prev.targetBallX + dir * 65)),
          targetBallY: Math.max(90, Math.min(510, prev.targetBallY)),
          home,
          away,
          lastActionLabel: `${clearer.shortName} fecha a área e afasta o perigo!`,
        },
        success: true,
        didScore: false,
        feedback: 'Área blindada e bola afastada!',
      };
    }

    return {
      state: {
        ...prev,
        home,
        away,
        lastActionLabel: `${oppCarrier?.shortName || 'Rival'} acha brecha na marcação da área!`,
      },
      success: false,
      didScore: false,
      feedback: 'Rival achou espaço na marcação!',
    };
  }

  return { state: prev, success: false, feedback: 'Lance seguiu', didScore: false, cancelled: true };
}

export const BENCH_ORDER_CATALOG: Record<
  BenchOrderKind,
  {
    label: string;
    shortHint: string;
    logText: string;
    feedbackText: string;
  }
> = {
  BLITZ_PRESS: {
    label: 'Pressão Blitz',
    shortHint: 'Abafar saída 8 min',
    logText: 'Ordem do banco: pressão alta intensa para sufocar a saída adversária!',
    feedbackText: 'Pressão Blitz ativada por 8 min!',
  },
  BOX_CROSSES: {
    label: 'Bolas na Área',
    shortHint: 'Cruzamentos 8 min',
    logText: 'Ordem do banco: explorar pontas e alçar bolas na área para os atacantes!',
    feedbackText: 'Foco em Cruzamentos ativado por 8 min!',
  },
  LONG_SHOTS_NOW: {
    label: 'Chutar de Fora',
    shortHint: 'Bombas de longe',
    logText: 'Ordem do banco: arriscar mais chutes de média e longa distância!',
    feedbackText: 'Chute de Fora liberado por 8 min!',
  },
  LOCK_DEFENSE: {
    label: 'Trancar a Área',
    shortHint: 'Cadeado 8 min',
    logText: 'Ordem do banco: fechar espaços na entrada da área e proteger o resultado!',
    feedbackText: 'Defesa blindada pelos próximos 8 min!',
  },
  COUNTER_TRAP: {
    label: 'Contra-Golpe',
    shortHint: 'Vertical & veloz',
    logText: 'Ordem do banco: atrair o rival e acelerar em ligação direta nas costas da zaga!',
    feedbackText: 'Contra-Golpe veloz ativado por 8 min!',
  },
  POSSESSION_CALM: {
    label: 'Tiki-Taka & Calma',
    shortHint: 'Girar a bola',
    logText: 'Ordem do banco: valorizar a posse com passes curtos e paciência!',
    feedbackText: 'Posse & Triangulações ativada por 8 min!',
  },
};

export function applyBenchOrderCall(
  prev: TacticalMatchState,
  userSide: 'HOME' | 'AWAY',
  kind: BenchOrderKind
): { state: TacticalMatchState; applied: boolean; title: string; feedback: string } {
  if (prev.phase === 'FULLTIME' || prev.phase === 'PENALTY_SHOOTOUT') {
    return {
      state: prev,
      applied: false,
      title: 'Partida encerrada',
      feedback: 'Não foi possível aplicar após o apito final.',
    };
  }

  const meta = BENCH_ORDER_CATALOG[kind];
  const isUserHome = userSide === 'HOME';
  const minute = Math.max(1, Math.floor(prev.minuteFloat));
  const home = cloneLiveTeamState(prev.home);
  const away = cloneLiveTeamState(prev.away);
  const userTeam = isUserHome ? home : away;

  userTeam.onPitchIds.forEach((pid) => {
    if (!pid) return;
    userTeam.liveConfidence[pid] = Math.min(99, (userTeam.liveConfidence[pid] ?? 70) + 4);
    userTeam.liveNervousness[pid] = Math.max(5, (userTeam.liveNervousness[pid] ?? 15) - 3);
  });

  const expiresAtMinute = Math.min(prev.fullTimeMinutes, prev.minuteFloat + 8);
  const sigla = userTeam.club.identity.sigla;

  return {
    state: {
      ...prev,
      crowdMood: kind === 'BLITZ_PRESS' || kind === 'COUNTER_TRAP' ? 'ELECTRIC' : prev.crowdMood,
      activeBenchOrder: {
        side: userSide,
        kind,
        label: meta.label,
        summary: meta.shortHint,
        expiresAtMinute,
      },
      lastActionLabel: `${sigla} · Ordem do Banco: ${meta.label}!`,
      home,
      away,
      events: [
        {
          minute,
          type: 'SUBSTITUTION',
          teamId: userTeam.club.id,
          description: `${meta.logText} (${sigla})`,
        },
        ...prev.events,
      ],
    },
    applied: true,
    title: meta.label,
    feedback: meta.feedbackText,
  };
}



