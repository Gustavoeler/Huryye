export type Position =
  | 'GOL'
  | 'ZAG'
  | 'LD'
  | 'LE'
  | 'VOL'
  | 'MC'
  | 'MEI'
  | 'PD'
  | 'PE'
  | 'ATA';

export type PositionGroup = 'GOL' | 'DEF' | 'MEI' | 'ATA';

export type CompetitionType = 'BRASILEIRAO' | 'CHAMPIONS' | 'LIBERTADORES';

export type RoomFormat =
  | 'PONTOS_CORRIDOS'
  | 'MATA_MATA'
  | 'PONTOS_CORRIDOS_G4_MATA_MATA';

export type ScheduleMode = 'FIXED_TIMES' | 'TRAINING_3MIN';

export type MatchEntryMode = 'IMMEDIATE' | 'SCHEDULED';

export type MarketRule = 'EVERY_3_ROUNDS_20_TO_09' | 'ALWAYS_OPEN';

export type ShieldShape =
  | 'classic'
  | 'crest'
  | 'diamond'
  | 'round'
  | 'crown_shield'
  | 'hexagon'
  | 'banner'
  | 'modern_v';

export type ShieldIcon =
  | 'crown'
  | 'star'
  | 'bolt'
  | 'trophy'
  | 'ball'
  | 'stripes'
  | 'shield_cross'
  | 'eagle'
  | 'lion'
  | 'flame'
  | 'anchor'
  | 'sword'
  | 'wings'
  | 'none';

export type ShieldPattern =
  | 'diagonal'
  | 'solid'
  | 'half_vertical'
  | 'half_horizontal'
  | 'stripes_vertical'
  | 'stripes_horizontal'
  | 'sash'
  | 'chevron'
  | 'quartered';

export type ShieldBorderStyle = 'single' | 'double' | 'thick' | 'minimal';
export type ShieldBannerStyle = 'ribbon' | 'pill' | 'top_arch' | 'none';
export type ShieldTopOrnament = 'none' | 'crown' | 'laurel';

export type KitPattern = 'solid' | 'diagonal' | 'vertical_stripes' | 'hoops' | 'shoulders';

export interface ClubIdentity {
  fullName: string;   // 1º nome completo (ex: Champions Futebol Clube)
  shortName: string;  // 2º nome na tabela (ex: CHAMPIONS)
  sigla: string;      // Sigla 3 letras (ex: CHA)
  crest: {
    shape: ShieldShape;
    icon: ShieldIcon;
    primaryColor: string;
    secondaryColor: string;
    accentColor: string;
    pattern?: ShieldPattern;
    borderStyle?: ShieldBorderStyle;
    bannerStyle?: ShieldBannerStyle;
    bannerColor?: string;
    siglaColor?: string;
    starsCount?: number;
    topOrnament?: ShieldTopOrnament;
  };
  homeKit: {
    shirtPrimary: string;
    shirtSecondary: string;
    shortsColor: string;
    pattern: KitPattern;
  };
  awayKit: {
    shirtPrimary: string;
    shirtSecondary: string;
    shortsColor: string;
    pattern: KitPattern;
  };
}

export interface PlayerStats {
  vel: number;
  fin: number;
  pas: number;
  dri: number;
  def: number;
  fis: number;
}

export interface Player {
  id: string;
  name: string;
  shortName: string;
  number: number;
  nationality: string;
  realClub: string;
  realClubCode: string;
  competition: 'BRASILEIRAO' | 'CHAMPIONS';
  position: Position;
  secondaryPositions?: Position[];
  ovr: number;
  age: number;
  energy: number; // 0-100
  morale: number; // 0-100
  valueM: number; // R$ in millions
  stats: PlayerStats;
  yellowCards: number;
  redCards: number;
  suspendedRounds: number;
  injuredRounds: number;
  goalsScored: number;
  assists: number;
  isYouthProspect?: boolean;
  prospectRoundsLeft?: number;
  prospectTargetOvr?: number;
  prospectTotalRounds?: number;
  trainingRoundsLeft?: number;
  trainingTotalRounds?: number;
  trainingPendingOvrBoost?: number;
}

export type PlayStyleId =
  | 'CONTRA_ATAQUE_RAPIDO'
  | 'POSSE_DE_BOLA'
  | 'PRESSAO_ALTA'
  | 'TIKI_TAKA'
  | 'JOGO_DIRETO'
  | 'LINHA_BAIXA'
  | 'ALAS_OFENSIVOS'
  | 'TRANSICAO_RAPIDA'
  | 'CONTROLE_DE_RITMO'
  | 'TUDO_OU_NADA';

export type Mentality = 'RETRANCA' | 'DEFENSIVO' | 'EQUILIBRADO' | 'OFENSIVO' | 'ULTRAOFENSIVO';
export type PressureLevel = 'BAIXA' | 'MEDIA' | 'ALTA';
export type DefensiveLine = 'RECUADA' | 'EQUILIBRADA' | 'ADIANTADA';
export type PassingStyle = 'CURTO' | 'MISTO' | 'LONGO';

export type TeamSizeMode = 5 | 11;

export type FormationId =
  | '4-3-3 Ofensivo'
  | '4-4-2 Clássico'
  | '4-2-3-1'
  | '3-5-2'
  | '5-3-2'
  | '4-1-4-1'
  | '1-2-1 Losango (Futsal)'
  | '2-2 Quadrado (Futsal)'
  | '3-1 Compacto (Futsal)'
  | '4-0 Rodízio (Futsal)'
  | '1-1-2 Pressão (Futsal)'
  | '2-1-1 (4+1)'
  | '1-2-1 (4+1)'
  | '2-2 (4+1)'
  | '1-1-2 (4+1)'
  | '3-1 (4+1)';

export type AttackFocus = 'BALANCED' | 'LEFT' | 'RIGHT' | 'CENTER' | 'COUNTER';
export type SetPieceMode = 'NORMAL' | 'AERIAL' | 'SHORT';

export type ManMarkIntensity = 'PRESS_ALL_GAME' | 'HARD_TACKLE';
export type ChannelLock = 'NONE' | 'LEFT' | 'CENTER' | 'RIGHT';
export type ShotInstruction = 'BALANCED' | 'LONG_SHOTS' | 'INSIDE_BOX';
export type TeamTackleIntensity = 'CAUTIOUS' | 'NORMAL' | 'HARD';

export type PlayerInstructionId =
  | 'NONE'
  | 'FICAR_NO_ATAQUE'
  | 'ESPERAR_NA_AREA'
  | 'INFILTRAR_VELOCIDADE'
  | 'CHUTAR_MAIS'
  | 'QUEBRAR_NA_MARCACAO'
  | 'MARCACAO_CERRADA'
  | 'ARMADOR_LIVRE'
  | 'APOIO_OFENSIVO'
  | 'GUARDAR_POSICAO'
  | 'SIGNATURE_STAR';

export interface OpponentManMarkRule {
  targetPlayerId: string;
  markerPlayerId: string;
  intensity: ManMarkIntensity;
}

export interface OpponentTacticalPlan {
  targetOpponentId?: string;
  manMarks?: OpponentManMarkRule[];
  hardTacklePlayerIds?: string[];
  lockChannel?: ChannelLock;
  shotInstruction?: ShotInstruction;
  tackleIntensity?: TeamTackleIntensity;
  offsideTrap?: boolean;
}

export interface TeamTactics {
  formation: FormationId;
  playStyle: PlayStyleId;
  mentality: Mentality;
  pressure: PressureLevel;
  defensiveLine: DefensiveLine;
  passingStyle: PassingStyle;
  attackFocus?: AttackFocus;
  setPieceMode?: SetPieceMode;
  setPieceTakerId?: string;
  flyingGoalkeeper?: boolean;
  opponentPlan?: OpponentTacticalPlan;
  playerInstructions?: Record<string, PlayerInstructionId>;
}

export interface ScoutAssignment {
  id: string;
  scoutName: string;
  tier: 'REGIONAL' | 'NACIONAL' | 'INTERNACIONAL';
  costM: number;
  roundsRemaining: number;
  totalRounds: number;
  targetPosition: PositionGroup | 'ALL';
  completed: boolean;
  discoveredPlayerId?: string;
}

export interface Club {
  id: string;
  roomId: string;
  ownerUid?: string;
  isUser: boolean;
  managerName: string;
  managerCode: string;
  identity: ClubIdentity;
  budgetM: number; // Caixa em R$ Milhões (compartilhado entre leilão, mercado, treino, olheiros)
  morale: number;
  starterIds: string[]; // 11 ids (or 5 ids in 4+1 mode)
  benchIds: string[];   // up to 7 ids
  reserveIds: string[]; // remaining squad
  players: Player[];
  tactics: TeamTactics;
  scouts: ScoutAssignment[];
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  form: ('V' | 'E' | 'D')[];
  trainedThisRound: number;
  winStreak?: number;
  bestWinStreak?: number;
  cleanSheets?: number;
  managerXp?: number;
  claimedMissionIds?: string[];
  stylesWonWith?: PlayStyleId[];
  sponsorId?: 'BANCO_NACIONAL' | 'BET_GOL' | 'MURALHA_SEGURO';
  sponsorEarnedM?: number;
}

export interface DrawMatchPair {
  id: string;
  stageLabel: string;
  homeClubId: string;
  homeName: string;
  homeShortName: string;
  homeSigla: string;
  homeIdentity: ClubIdentity;
  awayClubId: string;
  awayName: string;
  awayShortName: string;
  awaySigla: string;
  awayIdentity: ClubIdentity;
}

export interface DrawGroupSlot {
  clubId: string;
  shortName: string;
  sigla: string;
  identity: ClubIdentity;
  ovr: number;
  roomOrigin: number;
  potIndex: number; // 1..4
}

export interface DrawGroupTable {
  groupName: string; // 'Grupo A' .. 'Grupo F'
  entries: DrawGroupSlot[];
}

export interface DrawCeremonyState {
  id: string;
  mode?: 'GROUPS' | 'MATCHUPS';
  title: string;
  subtitle: string;
  competitionLabel: string;
  startedAt: number;
  pairs: DrawMatchPair[];
  groupsDraw?: DrawGroupTable[];
}

export interface MatchEvent {
  minute: number;
  type:
    | 'GOAL'
    | 'YELLOW'
    | 'RED'
    | 'INJURY'
    | 'SAVE'
    | 'SUBSTITUTION'
    | 'KICKOFF'
    | 'HALFTIME'
    | 'FULLTIME'
    | 'FOUL'
    | 'PENALTY'
    | 'TEN_METER'
    | 'OFFSIDE'
    | 'CORNER'
    | 'FREE_KICK'
    | 'THROWIN'
    | 'CROSS'
    | 'SHOOTOUT';
  teamId: string;
  playerName?: string;
  assistName?: string;
  description: string;
}

export interface MatchFixture {
  id: string;
  roomId: string;
  round: number;
  stageLabel?: string; // e.g. 'Rodada 2', 'Quartas', 'Semifinal', 'Final'
  isKnockout?: boolean;
  homeClubId: string;
  awayClubId: string;
  homeGoals: number | null;
  awayGoals: number | null;
  penaltyHomeGoals?: number | null;
  penaltyAwayGoals?: number | null;
  status: 'SCHEDULED' | 'READY' | 'LIVE' | 'FINISHED';
  scheduledTimeLabel: string; // e.g. "15:00" or "Em 3 min"
  events: MatchEvent[];
}

export interface MarketListing {
  id: string;
  roomId: string;
  player: Player;
  sellerClubId: string | null; // null = Mercado Aberto
  sellerName: string;
  priceM: number;
  createdAt: number;
}

export interface MarketTransferNotice {
  id: string;
  playerName: string;
  ovr: number;
  position: Position;
  buyerName: string;
  sellerName: string;
  priceM: number;
  at: number;
}

export interface CardAuctionLot {
  id: string;
  tierLabel: 'LENDA' | 'CRAQUE' | 'PROMESSA';
  player: Player;
  currentBidM: number;
  leadingClubId: string | null;
  leadingName: string;
  secondsLeft: number;
  resolved: boolean;
}

export interface AuctionState {
  isOpen: boolean;
  mode: 'CARD_1V1';
  expressMode?: boolean;
  startTimeLabel: string;
  durationMinutes: number; // default 45
  secondsRemaining: number; // 45 * 60 = 2700
  finalized: boolean;
  cardLots: CardAuctionLot[];
  activeCardIndex: number;
  cardEndsAt?: number;
  isStarted?: boolean;
}

export interface RoomMember {
  userCode: string;
  userName: string;
  clubId: string;
  ownerUid?: string;
  addedDirectlyByOwner: boolean;
  joinedAt: number;
}

export interface Room {
  id: string;
  onlineRoomId?: string;
  hostUid?: string;
  hostIsPlaying?: boolean;
  syncVersion?: number;
  name: string;
  roomNumber?: number; // 1..6 for official Brasileirão rooms
  isOfficialBrasileiraoCycle: boolean;
  competition: 'BRASILEIRAO' | 'CHAMPIONS';
  format: RoomFormat;
  scheduleMode: ScheduleMode;
  fixedTimes: string[]; // e.g., ["10:00", "15:00", "19:00"]
  matchEntryMode: MatchEntryMode;
  matchDurationMinutes: 5 | 10 | 3; // 5 or 10 normal, 3 training
  marketRule: MarketRule;
  auctionStartTime: string; // e.g., "09:00"
  maxClubs: number;
  teamSize?: TeamSizeMode; // 11 (10+1) default or 5 (4+1)
  startingBudgetM?: number;
  currentRound: number;
  totalRounds: number;
  status: 'AUCTION' | 'IN_PROGRESS' | 'KNOCKOUT' | 'FINISHED';
  nextTickAt: number; // timestamp for 3-min training or scheduled trigger
  roundMatchWindowEndsAt?: number;
  matchAlertActive: boolean; // triggers "Sua partida começou! [Entrar na Partida]"
  createdByCode: string;
  createdByName: string;
  members: RoomMember[];
  clubs: Club[];
  fixtures: MatchFixture[];
  marketListings: MarketListing[];
  auction: AuctionState;
  knockoutRound?: 'QUARTAS' | 'SEMI' | 'FINAL' | 'DONE';
  championClubId?: string;
  inviteCode?: string;
  isMultiplayerFriendRoom?: boolean;
  lastMarketTransfer?: MarketTransferNotice;
  drawCeremony?: DrawCeremonyState;
}

export interface OnlineLiveMatchDoc {
  roomId: string;
  fixtureId: string;
  authorityUid: string;
  awayUid?: string;
  homeClubId: string;
  awayClubId: string;
  phase: string;
  minuteFloat: number;
  homeGoals: number;
  awayGoals: number;
  penaltyHomeGoals?: number | null;
  penaltyAwayGoals?: number | null;
  events: MatchEvent[];
  homeOnPitchIds: string[];
  awayOnPitchIds: string[];
  homeYellowIds: string[];
  awayYellowIds: string[];
  homeRedIds: string[];
  awayRedIds: string[];
  homeSubsUsed: number;
  awaySubsUsed: number;
  homeTactics: TeamTactics;
  awayTactics: TeamTactics;
  awayPendingTactics?: TeamTactics | null;
  awayPendingOnPitchIds?: string[] | null;
  awayPendingSubsUsed?: number | null;
  awayPendingTacticsAt?: number;
  agreed2xHome: boolean;
  agreed2xAway: boolean;
  halftimeReadyHome: boolean;
  halftimeReadyAway: boolean;
  homeShots?: number;
  awayShots?: number;
  homeShotsOnTarget?: number;
  awayShotsOnTarget?: number;
  homePossessionPct?: number;
  finished: boolean;
  seq: number;
  updatedByUid: string;
  updatedAt?: unknown;
}

export interface LibertadoresGroupEntry {
  clubId: string;
  ownerUid?: string;
  roomOrigin: number;
  clubName: string;
  shortName: string;
  sigla: string;
  identity: ClubIdentity;
  isUser: boolean;
  ovr: number;
  points: number;
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  bonusReceivedM: number;
}

export interface LibertadoresMatch {
  id: string;
  groupName?: string;
  stage: 'GROUPS' | 'PLAYOFF_16' | 'QUARTAS' | 'SEMI' | 'FINAL';
  round?: number;
  homeClubId: string;
  awayClubId: string;
  homeName: string;
  awayName: string;
  homeSigla: string;
  awaySigla: string;
  homeIdentity: ClubIdentity;
  awayIdentity: ClubIdentity;
  homeGoals: number | null;
  awayGoals: number | null;
  penaltyHomeGoals?: number | null;
  penaltyAwayGoals?: number | null;
  played: boolean;
  isUserMatch: boolean;
}

export interface LibertadoresState {
  active: boolean;
  phase: 'WAITING_QUALIFIERS' | 'GROUPS' | 'PLAYOFF_16' | 'QUARTAS' | 'SEMI' | 'FINAL' | 'FINISHED';
  currentGroupRound?: number;
  nextTickAt?: number;
  groups: {
    name: string; // 'Grupo A' .. 'Grupo F'
    entries: LibertadoresGroupEntry[];
  }[];
  groupMatches: LibertadoresMatch[];
  knockoutMatches: LibertadoresMatch[];
  champion: LibertadoresGroupEntry | null;
  drawCeremony?: DrawCeremonyState;
}

export interface UserProfile {
  name: string;
  userCode: string; // e.g. CM-7429-BR
  isOwner: boolean;
  email?: string;
  phone?: string;
}

export type FeedbackCategory = 'BUG' | 'FEEDBACK' | 'PROBLEMA' | 'SUGESTAO';
export type FeedbackStatus = 'ABERTO' | 'EM_ANALISE' | 'RESOLVIDO';

export interface PlayerContactDoc {
  uid: string;
  displayName: string;
  userCode: string;
  email: string;
  phone: string;
  favoriteClubName: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminPlayerDoc {
  uid: string;
  displayName: string;
  userCode: string;
  email: string;
  favoriteClubName: string;
  clubOvr: number;
  clubAvgAge: number;
  clubPlayersCount: number;
  clubBudgetM: number;
  activeRoomCode: string;
  activeRoomName: string;
  lastScreen: string;
  loginCount: number;
  firstLoginAt?: unknown;
  lastLoginAt?: unknown;
  updatedAt?: unknown;
}

export type ChampionsFormat = 'GROUPS_AND_KNOCKOUT' | 'KNOCKOUT_ONLY';

export interface PrizeEventDoc {
  eventId: string;
  name: string;
  prizeText: string;
  roomCount: number;
  championsFormat: ChampionsFormat;
  championsStageLabel: string;
  qualifiedPerRoom: number;
  totalQualified: number;
  roomIds: string[];
  roomCodes: string[];
  competition: 'BRASILEIRAO';
  format: RoomFormat;
  scheduleMode: ScheduleMode;
  matchDurationMinutes: 3 | 5 | 10;
  marketRule: MarketRule;
  maxPlayers: number;
  startingBudgetM: number;
  teamSize: TeamSizeMode;
  isPublic: boolean;
  hostUid: string;
  hostName: string;
  status: 'ACTIVE' | 'CHAMPIONS' | 'FINISHED';
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerRegistrationDoc {
  uid: string;
  displayName: string;
  age: number;
  whatsapp: string;
  instagram: string;
  email: string;
  userCode: string;
  roomId: string;
  roomName: string;
  inviteCode: string;
  eventId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface FeedbackReportDoc {
  reportId: string;
  uid: string;
  userName: string;
  userCode: string;
  userPhone: string;
  category: FeedbackCategory;
  title: string;
  description: string;
  screenContext: string;
  status: FeedbackStatus;
  adminNote: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AdminSettings {
  prizeButtonValueText: string; // e.g. "R$ 500,00"
  prizeHeadline: string;        // "Jogue agora, concorrendo a prêmios"
  whatsappGroupUrl: string;     // Official WhatsApp group link set by guhzin75@gmail.com
  whatsappLabel: string;        // CTA button text for WhatsApp group
  libertadoresBonusBaseM: number; // 4th place bonus (default 35)
  libertadoresBonusStepXM: number; // step X between 4th->3rd->2nd->1st (default 15 -> 35, 50, 65, 80)
  registeredPlayersDirectory: {
    userCode: string;
    userName: string;
    favoriteClub: string;
  }[];
}

export interface CycleReport {
  generatedAt: string;
  championClubName: string;
  championManager: string;
  championOriginRoom: string;
  roomWinners: {
    roomName: string;
    top4: { pos: number; shortName: string; points: number; sg: number; bonusM: number }[];
  }[];
  libertadoresStandings: {
    stageReached: string;
    clubName: string;
    origin: string;
  }[];
  topScorer: { name: string; club: string; goals: number };
  summaryText: string;
}

export type MainTab = 'INICIO' | 'MEU_TIME' | 'JOGOS' | 'TABELA' | 'MAIS';
export type SubView =
  | 'NONE'
  | 'MERCADO'
  | 'LEILAO'
  | 'LIBERTADORES'
  | 'ESCUDO_UNIFORME'
  | 'SALAS'
  | 'ADMIN_DONO'
  | 'PARTIDA_25D';
