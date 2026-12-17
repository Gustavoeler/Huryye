import React, { useCallback, useEffect, useRef, useState } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import {
  Calendar,
  Crown,
  Gavel,
  Home,
  Layers,
  LogOut,
  Menu,
  Palette,
  Play,
  PlayCircle,
  Store,
  Table2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { AuctionView } from './components/AuctionView';
import { ClubCrest } from './components/ClubCrest';
import { CrestKitStudioView } from './components/CrestKitStudioView';
import { DemoVideoModal } from './components/DemoVideoModal';
import { FirestoreErrorBoundary } from './components/FirestoreErrorBoundary';
import { HomeView } from './components/HomeView';
import { LibertadoresView } from './components/LibertadoresView';
import {
  LobbyHubView,
  LoginView,
  SelectedRoomSession,
} from './components/LoginAndLobbyViews';
import { MarketView } from './components/MarketView';
import { Match25DView } from './components/Match25DView';
import { MatchesFilterMode, MatchesView } from './components/MatchesView';
import { MoneyRainOverlay } from './components/MoneyRainOverlay';
import { OnboardingWizard } from './components/OnboardingWizard';
import { AdminOwnerView, RoomsView } from './components/RoomsAndAdminViews';
import { SquadTacticsView } from './components/SquadTacticsView';
import { TableView } from './components/TableView';
import {
  RemoteRoomDoc,
  auth,
  isVerifiedAdminUser,
  saveAppConfig,
  signOutUser,
  subscribeAppConfig,
  subscribeMyRooms,
  subscribePublicRooms,
  syncUserProfileDocs,
  testConnection,
  updateRemoteRoomStatus,
  updateRoomMemberClub,
} from './lib/firebase';
import {
  AdminSettings,
  Club,
  ClubIdentity,
  LibertadoresMatch,
  LibertadoresState,
  MainTab,
  MarketListing,
  MatchEvent,
  MatchFixture,
  Player,
  Room,
  SubView,
  UserProfile,
} from './types/game';
import {
  DEFAULT_ADMIN_SETTINGS,
  DEFAULT_USER_IDENTITY,
  advanceLibertadoresAutoStep,
  advanceLibertadoresKnockout,
  advanceRoomRound,
  applyLibertadoresMatchResult,
  applyMatchResultToRoom,
  autoSetLineup,
  buildLibertadoresFromRooms,
  createAuctionState,
  createInitialRooms,
  createRoom,
  fillRemainingSquadIfNeeded,
  finalizeAuctionRosters,
  getLibertadoresBonuses,
  getRoomTeamSize,
  getSortedStandings,
  isMarketOpenForRoom,
  sanitizeClubLineup,
  sanitizeMarketListingsForRoom,
  simulateLibertadoresGroupRound,
  simulateLibertadoresGroups,
  simulateToEndOfRoom,
} from './utils/engine';
import { formatMoneyM, generateUserCode, uid } from './utils/formatters';
import { playRewardChimeFx } from './utils/sound';
import { CoachMissionStatus, calculateMatchPayout } from './utils/tacticsCoach';

interface PersistedState {
  hasJoinedSeason: boolean;
  userProfile: UserProfile;
  userClubIdentity: ClubIdentity;
  rooms: Room[];
  activeRoomId: string;
  libertadores: LibertadoresState;
  adminSettings: AdminSettings;
}

const STORAGE_KEY = 'copamanager_state_v3';

function createFreshState(
  profile?: UserProfile,
  identity?: ClubIdentity,
  hasJoinedSeason = false
): PersistedState {
  const userProfile: UserProfile = profile ?? {
    name: 'Técnico Campeão',
    userCode: 'CM-7429-BR',
    isOwner: false,
    email: '',
  };
  const userClubIdentity = identity ?? DEFAULT_USER_IDENTITY;
  const rooms = createInitialRooms(userClubIdentity, userProfile);

  return {
    hasJoinedSeason,
    userProfile,
    userClubIdentity,
    rooms,
    activeRoomId: rooms[0].id,
    libertadores: {
      active: false,
      phase: 'WAITING_QUALIFIERS',
      groups: [],
      groupMatches: [],
      knockoutMatches: [],
      champion: null,
    },
    adminSettings: DEFAULT_ADMIN_SETTINGS,
  };
}

function loadInitialState(): PersistedState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PersistedState;
      if (parsed && Array.isArray(parsed.rooms) && parsed.rooms.length > 0) {
        const normalizedRooms = parsed.rooms.map((r) => {
          const finalized = Boolean(r.auction?.finalized);
          const rTeamSize = getRoomTeamSize(r);
          const expectedCardsPerClub = rTeamSize === 5 ? 4 : 12;
          let nextAuction = r.auction;

          if (!finalized) {
            if (!nextAuction || !Array.isArray(nextAuction.cardLots) || nextAuction.cardLots.length === 0) {
              nextAuction = createAuctionState(
                r.competition,
                r.startingBudgetM ?? 500,
                r.clubs.length,
                rTeamSize
              );
            } else {
              const firstUnresolved = nextAuction.cardLots.findIndex((c) => !c.resolved);
              const rawIdx = typeof nextAuction.activeCardIndex === 'number' ? nextAuction.activeCardIndex : 0;
              const safeIdx =
                nextAuction.cardLots[rawIdx] && !nextAuction.cardLots[rawIdx].resolved
                  ? rawIdx
                  : firstUnresolved >= 0
                  ? firstUnresolved
                  : Math.max(0, nextAuction.cardLots.length - 1);

              nextAuction = {
                ...nextAuction,
                isOpen: true,
                mode: 'CARD_1V1' as const,
                expressMode: Boolean(nextAuction.expressMode),
                durationMinutes: 0,
                secondsRemaining: 0,
                activeCardIndex: safeIdx,
                cardLots: nextAuction.cardLots.map((c, idx) =>
                  idx === safeIdx && !c.resolved
                    ? {
                        ...c,
                        secondsLeft:
                          !c.secondsLeft || c.secondsLeft <= 0
                            ? 3
                            : Math.min(3, c.secondsLeft),
                      }
                    : !c.resolved && c.secondsLeft > 3
                    ? { ...c, secondsLeft: 3 }
                    : c
                ),
              };
            }
          } else {
            nextAuction = {
              ...nextAuction,
              mode: 'CARD_1V1' as const,
              cardLots: Array.isArray(nextAuction?.cardLots) ? nextAuction.cardLots : [],
            };
          }

          // Upgrade untouched legacy rooms that started at old 180M default or old card pool size
          const userClubInRoom = r.clubs.find((c) => c.isUser);
          const noCardsResolvedYet =
            !finalized &&
            Array.isArray(nextAuction.cardLots) &&
            nextAuction.cardLots.every((c) => !c.resolved);
          const untouchedLegacyBudget =
            noCardsResolvedYet &&
            userClubInRoom &&
            userClubInRoom.players.length === 0 &&
            userClubInRoom.budgetM === 180;

          const effectiveStartingBudget =
            r.startingBudgetM ?? (untouchedLegacyBudget ? 500 : userClubInRoom?.budgetM ?? 500);

          const expectedLegacyCards = nextAuction.expressMode
            ? rTeamSize === 5
              ? 24
              : 40
            : expectedCardsPerClub * r.clubs.length;

          const hasCrossCompetitionCard = nextAuction.cardLots.some(
            (c) => c.player.competition !== r.competition
          );

          if (
            noCardsResolvedYet &&
            userClubInRoom &&
            userClubInRoom.players.length === 0 &&
            (nextAuction.cardLots.length !== expectedLegacyCards || hasCrossCompetitionCard)
          ) {
            nextAuction = createAuctionState(
              r.competition,
              effectiveStartingBudget,
              r.clubs.length,
              rTeamSize,
              Boolean(nextAuction.expressMode)
            );
          }

          const normalizedClubs = noCardsResolvedYet && userClubInRoom && userClubInRoom.players.length === 0
            ? r.clubs.map((c) => ({
                ...c,
                budgetM: untouchedLegacyBudget ? 500 : c.budgetM,
                players: c.isUser ? c.players : [],
                starterIds: c.isUser ? c.starterIds : new Array(rTeamSize).fill(''),
                benchIds: c.isUser ? c.benchIds : [],
                reserveIds: c.isUser ? c.reserveIds : [],
              }))
            : finalized
            ? r.clubs.map((c) => sanitizeClubLineup(c, rTeamSize))
            : r.clubs;

          const normalizedTotalRounds =
            r.status !== 'FINISHED' && r.totalRounds > 12 && r.currentRound <= 12
              ? 12
              : r.totalRounds;
          const normalizedFixtures =
            normalizedTotalRounds < r.totalRounds && Array.isArray(r.fixtures)
              ? r.fixtures.filter((f) => f.round <= normalizedTotalRounds)
              : r.fixtures;

          const sanitizedRoom: Room = {
            ...r,
            totalRounds: normalizedTotalRounds,
            fixtures: normalizedFixtures,
            teamSize: rTeamSize,
            startingBudgetM: effectiveStartingBudget,
            clubs: normalizedClubs,
            auction: nextAuction,
          };
          return {
            ...sanitizedRoom,
            marketListings: sanitizeMarketListingsForRoom(sanitizedRoom),
          };
        });
        return {
          ...parsed,
          userProfile: {
            ...parsed.userProfile,
            isOwner: false,
          },
          rooms: normalizedRooms,
          adminSettings: {
            ...DEFAULT_ADMIN_SETTINGS,
            ...(parsed.adminSettings || {}),
          },
        };
      }
    }
  } catch {
    // ignore corrupted storage
  }
  return createFreshState();
}

function CopaManagerApp() {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [flowStage, setFlowStage] = useState<'LOBBY' | 'CREATE_CLUB' | 'SEASON'>('LOBBY');
  const [selectedSession, setSelectedSession] = useState<SelectedRoomSession | null>(null);

  const [publicRooms, setPublicRooms] = useState<RemoteRoomDoc[]>([]);
  const [myRooms, setMyRooms] = useState<RemoteRoomDoc[]>([]);

  const [state, setState] = useState<PersistedState>(() => loadInitialState());
  const [activeTab, setActiveTab] = useState<MainTab>('INICIO');
  const [subView, setSubView] = useState<SubView>('NONE');
  const [liveFixtureId, setLiveFixtureId] = useState<string | null>(null);
  const [liveLibMatchId, setLiveLibMatchId] = useState<string | null>(null);
  const [moreOpen, setMoreOpen] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState(180);
  const [libCountdownSeconds, setLibCountdownSeconds] = useState(90);
  const [libMatchAlertOpen, setLibMatchAlertOpen] = useState(false);
  const [libQualifyPrompt, setLibQualifyPrompt] = useState<{
    rank: number;
    bonusM: number;
  } | null>(null);
  const [hasEnteredLibertadores, setHasEnteredLibertadores] = useState(false);
  const [rainLabel, setRainLabel] = useState<string | null>(null);
  const [marketPurchaseNotice, setMarketPurchaseNotice] = useState<{
    id: string;
    text: string;
    subtext: string;
  } | null>(null);

  const syncedUidRef = useRef<string | null>(null);
  const lastMarketTransferIdRef = useRef<string | null>(null);
  const marketNoticeInitializedRef = useRef<boolean>(false);
  const isAdmin = isVerifiedAdminUser(firebaseUser);

  // 1. Auth readiness gate
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (!user) {
        syncedUidRef.current = null;
        setFlowStage('LOBBY');
        setPublicRooms([]);
        setMyRooms([]);
      } else {
        const verifiedAdmin = isVerifiedAdminUser(user);
        setState((prev) => {
          const fallbackName = prev.userProfile.name || 'Técnico Campeão';
          const fallbackCode =
            prev.userProfile.userCode || generateUserCode(fallbackName);
          return {
            ...prev,
            userProfile: {
              ...prev.userProfile,
              name: fallbackName,
              userCode: fallbackCode,
              email: undefined,
              isOwner: verifiedAdmin,
            },
          };
        });
      }
    });
    return unsubscribe;
  }, []);

  // 2. Sync authenticated profile + probe connection + subscribe Firestore appConfig & rooms (only when signed in)
  useEffect(() => {
    if (!authReady || !firebaseUser) return;

    void testConnection();

    if (syncedUidRef.current !== firebaseUser.uid) {
      syncedUidRef.current = firebaseUser.uid;
      const displayName = state.userProfile.name || 'Técnico Campeão';
      const userCode =
        state.userProfile.userCode || generateUserCode(displayName);
      void syncUserProfileDocs(
        firebaseUser,
        displayName,
        userCode,
        state.userClubIdentity.shortName
      );
    }

    const unsubConfig = subscribeAppConfig(
      (remoteConfig) => {
        if (!remoteConfig) return;
        setState((prev) => ({
          ...prev,
          adminSettings: {
            ...prev.adminSettings,
            prizeButtonValueText:
              remoteConfig.prizeValueText || prev.adminSettings.prizeButtonValueText,
            prizeHeadline:
              remoteConfig.prizeHeadline || prev.adminSettings.prizeHeadline,
            whatsappGroupUrl: remoteConfig.whatsappGroupUrl ?? '',
            whatsappLabel:
              remoteConfig.whatsappLabel || prev.adminSettings.whatsappLabel,
            libertadoresBonusBaseM:
              typeof remoteConfig.libertadoresBonusBaseM === 'number'
                ? remoteConfig.libertadoresBonusBaseM
                : prev.adminSettings.libertadoresBonusBaseM,
            libertadoresBonusStepXM:
              typeof remoteConfig.libertadoresBonusStepXM === 'number'
                ? remoteConfig.libertadoresBonusStepXM
                : prev.adminSettings.libertadoresBonusStepXM,
          },
        }));
      },
      (err) => {
        console.warn('Falha temporária ao sincronizar appConfig:', err.message);
      }
    );

    const unsubPublic = subscribePublicRooms(
      (rooms) => {
        setPublicRooms(rooms);
      },
      (err) => {
        console.warn('Falha temporária ao listar salas públicas:', err.message);
      }
    );

    const unsubMine = subscribeMyRooms(
      firebaseUser.uid,
      (rooms) => {
        setMyRooms(rooms);
      },
      (err) => {
        console.warn('Falha temporária ao listar minhas salas:', err.message);
      }
    );

    return () => {
      unsubConfig();
      unsubPublic();
      unsubMine();
    };
  }, [authReady, firebaseUser]);

  // Persist local season state
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore quota issues
    }
  }, [state]);

  const activeRoom =
    state.rooms.find((r) => r.id === state.activeRoomId) || state.rooms[0];

  const userClub: Club =
    activeRoom.clubs.find((c) => c.isUser) || activeRoom.clubs[0];

  const nextUserFixture: MatchFixture | undefined = activeRoom.fixtures.find(
    (f) =>
      f.round === activeRoom.currentRound &&
      (f.homeClubId === userClub.id || f.awayClubId === userClub.id)
  );

  const nextUserFixtureId = nextUserFixture?.id ?? null;
  const nextUserFixtureStatus = nextUserFixture?.status ?? null;
  const subViewRef = useRef(subView);
  subViewRef.current = subView;
  const activeTabRef = useRef(activeTab);
  activeTabRef.current = activeTab;

  // 3-minute countdown after auction ends (and between rounds in TRAINING_3MIN)
  useEffect(() => {
    if (flowStage !== 'SEASON') return;
    if (!activeRoom.auction.finalized || activeRoom.status === 'FINISHED') {
      setCountdownSeconds(0);
      return;
    }
    const uses3MinCountdown =
      activeRoom.scheduleMode === 'TRAINING_3MIN' || activeRoom.currentRound === 1;
    if (!uses3MinCountdown) {
      setCountdownSeconds(0);
      return;
    }

    const syncTick = () => {
      const diffSec = Math.max(0, Math.ceil((activeRoom.nextTickAt - Date.now()) / 1000));
      setCountdownSeconds(diffSec);
      if (diffSec === 0 && !activeRoom.matchAlertActive) {
        setState((prev) => ({
          ...prev,
          rooms: prev.rooms.map((r) =>
            r.id === activeRoom.id ? { ...r, matchAlertActive: true } : r
          ),
        }));
        if (
          nextUserFixtureId &&
          nextUserFixtureStatus !== 'FINISHED' &&
          subViewRef.current === 'NONE' &&
          (activeTabRef.current === 'INICIO' || activeTabRef.current === 'JOGOS')
        ) {
          setLiveLibMatchId(null);
          setLiveFixtureId(nextUserFixtureId);
          setSubView('PARTIDA_25D');
        }
      }
    };

    syncTick();
    const timer = setInterval(syncTick, 1000);
    return () => clearInterval(timer);
  }, [
    flowStage,
    activeRoom.id,
    activeRoom.auction.finalized,
    activeRoom.currentRound,
    activeRoom.matchAlertActive,
    activeRoom.nextTickAt,
    activeRoom.scheduleMode,
    activeRoom.status,
    nextUserFixtureId,
    nextUserFixtureStatus,
  ]);

  // Safety guarantee: if active room is already FINISHED and Libertadores hasn't been generated yet, generate automatically
  useEffect(() => {
    if (flowStage !== 'SEASON') return;
    if (activeRoom.status === 'FINISHED' && !state.libertadores.active) {
      let promptInfo: { rank: number; bonusM: number } | null = null;
      setState((prev) => {
        if (prev.libertadores.active) return prev;
        const { libertadores, updatedRooms } = buildLibertadoresFromRooms(
          prev.rooms,
          prev.adminSettings,
          prev.activeRoomId
        );
        const curRoom = updatedRooms.find((r) => r.id === prev.activeRoomId);
        if (curRoom) {
          const standings = getSortedStandings(curRoom.clubs);
          const idx = standings.findIndex((c) => c.isUser);
          if (idx >= 0 && idx < 4) {
            const bonuses = getLibertadoresBonuses(prev.adminSettings);
            promptInfo = { rank: idx + 1, bonusM: bonuses[idx] ?? bonuses[3] };
          }
        }
        return {
          ...prev,
          rooms: updatedRooms,
          libertadores,
        };
      });
      if (promptInfo) {
        setLibQualifyPrompt(promptInfo);
      }
    }
  }, [flowStage, activeRoom.status, state.libertadores.active]);

  // 1:30 (90s) auto-tick countdown for active Copa Libertadora rounds & knockout stages
  useEffect(() => {
    if (flowStage !== 'SEASON') return;
    if (!state.libertadores.active || state.libertadores.phase === 'FINISHED' || state.libertadores.phase === 'WAITING_QUALIFIERS') {
      setLibCountdownSeconds(0);
      setLibMatchAlertOpen(false);
      return;
    }

    const targetTick = state.libertadores.nextTickAt;
    if (!targetTick) {
      setState((prev) =>
        prev.libertadores.active && !prev.libertadores.nextTickAt
          ? {
              ...prev,
              libertadores: {
                ...prev.libertadores,
                nextTickAt: Date.now() + 90_000,
              },
            }
          : prev
      );
      return;
    }

    const syncLibTick = () => {
      const diffSec = Math.max(0, Math.ceil((targetTick - Date.now()) / 1000));
      setLibCountdownSeconds(diffSec);
      if (diffSec === 0) {
        const curGroupRound = state.libertadores.currentGroupRound ?? 1;
        const pendingUserLibMatch =
          state.libertadores.phase === 'GROUPS'
            ? state.libertadores.groupMatches.find(
                (m) => m.isUserMatch && !m.played && (m.round ?? 1) === curGroupRound
              )
            : state.libertadores.knockoutMatches.find(
                (m) => m.isUserMatch && !m.played && m.stage === state.libertadores.phase
              );

        if (pendingUserLibMatch) {
          setLibMatchAlertOpen(true);
          if (
            subViewRef.current === 'LIBERTADORES' ||
            (subViewRef.current === 'NONE' && activeTabRef.current === 'INICIO' && hasEnteredLibertadores)
          ) {
            setLiveFixtureId(null);
            setLiveLibMatchId(pendingUserLibMatch.id);
            setSubView('PARTIDA_25D');
          }
        } else if (subViewRef.current !== 'PARTIDA_25D') {
          setLibMatchAlertOpen(false);
          setState((prev) => ({
            ...prev,
            libertadores: advanceLibertadoresAutoStep(prev.libertadores),
          }));
        }
      } else {
        setLibMatchAlertOpen(false);
      }
    };

    syncLibTick();
    const timer = setInterval(syncLibTick, 1000);
    return () => clearInterval(timer);
  }, [
    flowStage,
    state.libertadores.active,
    state.libertadores.phase,
    state.libertadores.nextTickAt,
    state.libertadores.currentGroupRound,
    state.libertadores.groupMatches,
    state.libertadores.knockoutMatches,
    hasEnteredLibertadores,
  ]);

  const triggerMoneyRain = (label: string) => {
    setRainLabel(label);
    setTimeout(() => setRainLabel(null), 2800);
  };

  useEffect(() => {
    const transfer = activeRoom.lastMarketTransfer;
    if (!marketNoticeInitializedRef.current) {
      marketNoticeInitializedRef.current = true;
      lastMarketTransferIdRef.current = transfer?.id ?? null;
      return;
    }
    if (!transfer || transfer.id === lastMarketTransferIdRef.current) {
      return;
    }
    lastMarketTransferIdRef.current = transfer.id;
    if (Date.now() - transfer.at > 15_000) {
      return;
    }
    setMarketPurchaseNotice({
      id: transfer.id,
      text: `${transfer.playerName} foi comprado por ${formatMoneyM(transfer.priceM)} no mercado`,
      subtext: `${transfer.buyerName} · ${transfer.sellerName} · OVR ${transfer.ovr} (${transfer.position})`,
    });
  }, [activeRoom.id, activeRoom.lastMarketTransfer]);

  useEffect(() => {
    if (!marketPurchaseNotice) return;
    const t = setTimeout(() => setMarketPurchaseNotice(null), 4500);
    return () => clearTimeout(t);
  }, [marketPurchaseNotice]);

  const activeRoomIdRef = useRef(activeRoom.id);
  activeRoomIdRef.current = activeRoom.id;

  const updateActiveRoom = useCallback((updater: (r: Room) => Room) => {
    const targetId = activeRoomIdRef.current;
    setState((prev) => ({
      ...prev,
      rooms: prev.rooms.map((r) => (r.id === targetId ? updater(r) : r)),
    }));
  }, []);

  const updateUserClub = (updater: (c: Club) => Club) => {
    updateActiveRoom((r) => ({
      ...r,
      clubs: r.clubs.map((c) => (c.id === userClub.id ? updater(c) : c)),
    }));
  };

  const handleClaimMission = (mission: CoachMissionStatus) => {
    if (!mission.completed || mission.claimed) return;
    updateUserClub((c) => {
      if ((c.claimedMissionIds || []).includes(mission.id)) return c;
      return {
        ...c,
        budgetM: c.budgetM + mission.rewardCashM,
        morale: Math.min(100, c.morale + mission.rewardMorale),
        managerXp: (c.managerXp ?? 0) + mission.rewardXp,
        claimedMissionIds: [...(c.claimedMissionIds || []), mission.id],
      };
    });
    playRewardChimeFx(false);
    triggerMoneyRain(
      `${mission.title}: +${formatMoneyM(mission.rewardCashM)} & +${mission.rewardMorale}% Moral!`
    );
  };

  const [matchesInitialFilter, setMatchesInitialFilter] =
    useState<MatchesFilterMode>('ATUAL');

  const handleOpenMatch = (fixture: MatchFixture, bypassWait = false) => {
    if (!activeRoom.auction.finalized) {
      setSubView('LEILAO');
      setMoreOpen(false);
      return;
    }
    if (fixture.round > activeRoom.currentRound) {
      return;
    }
    const waiting3Min =
      !bypassWait &&
      (activeRoom.scheduleMode === 'TRAINING_3MIN' || activeRoom.currentRound === 1) &&
      !activeRoom.matchAlertActive &&
      activeRoom.nextTickAt > Date.now();
    if (waiting3Min) {
      return;
    }
    const targetSize = getRoomTeamSize(activeRoom);
    if (userClub.players.length < targetSize) {
      updateActiveRoom((room) => ({
        ...room,
        clubs: room.clubs.map((c) =>
          c.id === userClub.id
            ? fillRemainingSquadIfNeeded(c, room.competition, targetSize)
            : c
        ),
      }));
    }
    setLiveLibMatchId(null);
    setLiveFixtureId(fixture.id);
    setSubView('PARTIDA_25D');
    setMoreOpen(false);
  };

  const handleOpenLibMatch = (libMatch: LibertadoresMatch) => {
    setLiveFixtureId(null);
    setLiveLibMatchId(libMatch.id);
    setSubView('PARTIDA_25D');
    setMoreOpen(false);
  };

  const handleFinish25DMatch = (result: {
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
  }) => {
    if (liveLibMatchId) {
      const libMatch =
        state.libertadores.knockoutMatches.find((m) => m.id === liveLibMatchId) ||
        state.libertadores.groupMatches.find((m) => m.id === liveLibMatchId);

      const userWonLib =
        libMatch &&
        ((libMatch.homeClubId === userClub.id &&
          (result.homeGoals > result.awayGoals ||
            (result.homeGoals === result.awayGoals &&
              (result.penaltyHomeGoals ?? 0) > (result.penaltyAwayGoals ?? 0)))) ||
          (libMatch.awayClubId === userClub.id &&
            (result.awayGoals > result.homeGoals ||
              (result.homeGoals === result.awayGoals &&
                (result.penaltyAwayGoals ?? 0) > (result.penaltyHomeGoals ?? 0)))));

      let nextLibWasActive = false;
      setState((prev) => {
        const nextLib = applyLibertadoresMatchResult(
          prev.libertadores,
          liveLibMatchId,
          result.homeGoals,
          result.awayGoals,
          result.penaltyHomeGoals,
          result.penaltyAwayGoals
        );
        nextLibWasActive =
          nextLib.active &&
          nextLib.groups.some((g) => g.entries.some((e) => e.isUser));
        const bonusM = result.missionBonusM ?? 0;
        const roomsAfterMission =
          bonusM > 0
            ? prev.rooms.map((r) =>
                r.id !== activeRoomIdRef.current
                  ? r
                  : {
                      ...r,
                      clubs: r.clubs.map((c) =>
                        c.isUser
                          ? { ...c, budgetM: Number((c.budgetM + bonusM).toFixed(2)) }
                          : c
                      ),
                    }
              )
            : prev.rooms;
        return {
          ...prev,
          rooms: roomsAfterMission,
          libertadores: nextLib,
        };
      });
      setLiveLibMatchId(null);
      setLibMatchAlertOpen(false);
      if (activeRoom.status === 'FINISHED' && nextLibWasActive) {
        setHasEnteredLibertadores(true);
        setSubView('LIBERTADORES');
      } else {
        setSubView('LIBERTADORES');
      }
      if (userWonLib) {
        triggerMoneyRain(
          result.missionBonusM && result.missionLabel
            ? `Classificado! Missão "${result.missionLabel}" (+${formatMoneyM(result.missionBonusM)})`
            : 'Classificação garantida na Libertadora!'
        );
      } else if (result.missionBonusM && result.missionLabel) {
        triggerMoneyRain(`Missão concluída: ${result.missionLabel} (+${formatMoneyM(result.missionBonusM)})`);
      }
      return;
    }

    const fix = activeRoom.fixtures.find((f) => f.id === result.fixtureId);
    const userWon =
      fix &&
      ((fix.homeClubId === userClub.id &&
        (result.homeGoals > result.awayGoals ||
          (result.homeGoals === result.awayGoals &&
            (result.penaltyHomeGoals ?? 0) > (result.penaltyAwayGoals ?? 0)))) ||
        (fix.awayClubId === userClub.id &&
          (result.awayGoals > result.homeGoals ||
            (result.homeGoals === result.awayGoals &&
              (result.penaltyAwayGoals ?? 0) > (result.penaltyHomeGoals ?? 0)))));

    let seasonCompletedNow = false;
    let userQualifiedNow = false;
    let qualifyInfo: { rank: number; bonusM: number } | null = null;
    let soldPlayerToast: string | null = null;
    let trainedPlayerToast: string | null = null;

    setState((prev) => {
      const targetId = activeRoomIdRef.current;
      const prevActive =
        prev.rooms.find((r) => r.id === targetId) || prev.rooms[0];
      const prevUserClub = prevActive?.clubs.find((c) => c.isUser);
      const prevUserListings =
        prevActive && prevUserClub
          ? prevActive.marketListings.filter(
              (l) => l.sellerClubId === prevUserClub.id
            )
          : [];

      const roomsWithMatch = prev.rooms.map((r) => {
        if (r.id !== targetId) return r;
        const withMatch = applyMatchResultToRoom(
          r,
          result.fixtureId,
          result.homeGoals,
          result.awayGoals,
          result.events,
          result.scorers,
          result.yellows,
          {
            penaltyHomeGoals: result.penaltyHomeGoals,
            penaltyAwayGoals: result.penaltyAwayGoals,
            reds: result.reds,
            injuries: result.injuries,
          }
        );
        const bonusM = result.missionBonusM ?? 0;
        const clubsAfterMission =
          bonusM > 0
            ? withMatch.clubs.map((c) =>
                c.isUser
                  ? { ...c, budgetM: Number((c.budgetM + bonusM).toFixed(2)) }
                  : c
              )
            : withMatch.clubs;
        return { ...withMatch, clubs: clubsAfterMission, matchAlertActive: false };
      });

      const currentTarget = roomsWithMatch.find((r) => r.id === targetId);
      const isFinalRoundDone =
        Boolean(currentTarget) &&
        currentTarget!.currentRound >= currentTarget!.totalRounds;

      // Advance remaining fixtures of the round, tick 5-round training & bot market sales
      const nextRooms = roomsWithMatch.map((r) => advanceRoomRound(r));
      const nextActive =
        nextRooms.find((r) => r.id === targetId) || nextRooms[0];

      if (nextActive && prevUserClub && prevUserListings.length > 0) {
        const soldListing = prevUserListings.find(
          (l) => !nextActive.marketListings.some((nl) => nl.id === l.id)
        );
        if (soldListing) {
          soldPlayerToast = `${soldListing.player.shortName} vendido por ${formatMoneyM(
            soldListing.priceM
          )} no mercado!`;
        }
      }

      if (nextActive && prevUserClub) {
        const nextUserClub = nextActive.clubs.find(
          (c) => c.id === prevUserClub.id
        );
        if (nextUserClub) {
          const finishedTraining = nextUserClub.players.filter((np) => {
            const prevP = prevUserClub.players.find((pp) => pp.id === np.id);
            return (
              prevP &&
              (prevP.trainingRoundsLeft ?? 0) === 1 &&
              (np.trainingRoundsLeft ?? 0) === 0 &&
              np.ovr > prevP.ovr
            );
          });
          if (finishedTraining.length > 0) {
            trainedPlayerToast = `Treino concluído! ${finishedTraining[0].shortName} subiu para OVR ${finishedTraining[0].ovr}!`;
          }
        }
      }

      if (!isFinalRoundDone && nextActive?.status !== 'FINISHED') {
        return {
          ...prev,
          rooms: nextRooms,
        };
      }

      const { libertadores, updatedRooms } = buildLibertadoresFromRooms(
        nextRooms,
        prev.adminSettings,
        targetId
      );
      seasonCompletedNow = true;
      userQualifiedNow = libertadores.groups.some((g) =>
        g.entries.some((e) => e.isUser)
      );
      const finishedTarget = updatedRooms.find((r) => r.id === targetId);
      if (finishedTarget) {
        const st = getSortedStandings(finishedTarget.clubs);
        const rIdx = st.findIndex((c) => c.isUser);
        if (rIdx >= 0 && rIdx < 4) {
          const bonuses = getLibertadoresBonuses(prev.adminSettings);
          qualifyInfo = { rank: rIdx + 1, bonusM: bonuses[rIdx] ?? bonuses[3] };
        }
      }
      return {
        ...prev,
        rooms: updatedRooms,
        libertadores,
      };
    });

    const userIsHomeFix = fix?.homeClubId === userClub.id;
    const userGf = fix ? (userIsHomeFix ? result.homeGoals : result.awayGoals) : 0;
    const userGa = fix ? (userIsHomeFix ? result.awayGoals : result.homeGoals) : 0;
    const userDraw = Boolean(fix && !userWon && userGf === userGa);
    const matchPayout = fix
      ? calculateMatchPayout({
          goalsFor: userGf,
          goalsAgainst: userGa,
          won: Boolean(userWon),
          draw: userDraw,
          prevWinStreak: userClub.winStreak ?? 0,
        })
      : null;

    setSubView('NONE');
    setLiveFixtureId(null);
    if (seasonCompletedNow) {
      setHasEnteredLibertadores(false);
      if (qualifyInfo) {
        setLibQualifyPrompt(qualifyInfo);
      }
      playRewardChimeFx(false);
      triggerMoneyRain(
        userQualifiedNow
          ? 'Você passou para a Copa Libertadora!'
          : 'Rodadas encerradas! Libertadora iniciada!'
      );
    } else if (trainedPlayerToast) {
      playRewardChimeFx(false);
      triggerMoneyRain(trainedPlayerToast);
    } else if (soldPlayerToast) {
      playRewardChimeFx(false);
      triggerMoneyRain(soldPlayerToast);
    } else if (result.missionBonusM && result.missionLabel) {
      playRewardChimeFx(false);
      triggerMoneyRain(
        userWon && matchPayout
          ? `Vitória + Missão "${result.missionLabel}"! +${formatMoneyM(
              matchPayout.totalCashM + result.missionBonusM
            )}`
          : `Missão concluída: ${result.missionLabel} (+${formatMoneyM(result.missionBonusM)})`
      );
    } else if (userWon && matchPayout) {
      playRewardChimeFx(false);
      triggerMoneyRain(
        `${matchPayout.headline} +${formatMoneyM(matchPayout.totalCashM)} em caixa`
      );
    } else if (userDraw && matchPayout && matchPayout.totalCashM > 0) {
      triggerMoneyRain(`Empate premiado: +${formatMoneyM(matchPayout.totalCashM)} em caixa`);
    }
  };

  const handleAdvanceRound = () => {
    let completedNow = false;
    let userQualifiedNow = false;
    let qualifyInfo: { rank: number; bonusM: number } | null = null;
    let soldPlayerToast: string | null = null;
    let trainedPlayerToast: string | null = null;

    setState((prev) => {
      const prevActive =
        prev.rooms.find((r) => r.id === prev.activeRoomId) || prev.rooms[0];
      const prevUserClub = prevActive?.clubs.find((c) => c.isUser);
      const prevUserListings = prevActive && prevUserClub
        ? prevActive.marketListings.filter((l) => l.sellerClubId === prevUserClub.id)
        : [];

      const nextRooms = prev.rooms.map((r) => advanceRoomRound(r));
      const nextActive =
        nextRooms.find((r) => r.id === prev.activeRoomId) || nextRooms[0];

      if (nextActive && prevUserClub && prevUserListings.length > 0) {
        const soldListing = prevUserListings.find(
          (l) => !nextActive.marketListings.some((nl) => nl.id === l.id)
        );
        if (soldListing) {
          soldPlayerToast = `${soldListing.player.shortName} vendido por ${formatMoneyM(
            soldListing.priceM
          )}! Dinheiro creditado no caixa.`;
        }
      }

      if (nextActive && prevUserClub) {
        const nextUserClub = nextActive.clubs.find((c) => c.id === prevUserClub.id);
        if (nextUserClub) {
          const finishedTraining = nextUserClub.players.filter((np) => {
            const prevP = prevUserClub.players.find((pp) => pp.id === np.id);
            return prevP && (prevP.trainingRoundsLeft ?? 0) === 1 && (np.trainingRoundsLeft ?? 0) === 0 && np.ovr > prevP.ovr;
          });
          if (finishedTraining.length > 0) {
            trainedPlayerToast = `Treino concluído! ${finishedTraining[0].shortName} subiu para OVR ${finishedTraining[0].ovr}!`;
          }
        }
      }

      if (nextActive && nextActive.status === 'FINISHED') {
        const { libertadores, updatedRooms } = buildLibertadoresFromRooms(
          nextRooms,
          prev.adminSettings,
          prev.activeRoomId
        );
        completedNow = true;
        userQualifiedNow = libertadores.groups.some((g) =>
          g.entries.some((e) => e.isUser)
        );
        const finishedTarget = updatedRooms.find((r) => r.id === prev.activeRoomId);
        if (finishedTarget) {
          const st = getSortedStandings(finishedTarget.clubs);
          const rIdx = st.findIndex((c) => c.isUser);
          if (rIdx >= 0 && rIdx < 4) {
            const bonuses = getLibertadoresBonuses(prev.adminSettings);
            qualifyInfo = { rank: rIdx + 1, bonusM: bonuses[rIdx] ?? bonuses[3] };
          }
        }
        return {
          ...prev,
          rooms: updatedRooms,
          libertadores,
        };
      }

      return {
        ...prev,
        rooms: nextRooms,
      };
    });

    if (completedNow) {
      setSubView('NONE');
      setHasEnteredLibertadores(false);
      if (qualifyInfo) {
        setLibQualifyPrompt(qualifyInfo);
      }
      triggerMoneyRain(
        userQualifiedNow
          ? 'Você passou para a Copa Libertadora!'
          : 'Fim das rodadas! Libertadora liberada!'
      );
    } else if (soldPlayerToast) {
      triggerMoneyRain(soldPlayerToast);
    } else if (trainedPlayerToast) {
      triggerMoneyRain(trainedPlayerToast);
    }
  };

  const handleSimulateToEnd = () => {
    let userQualifiedNow = false;
    let qualifyInfo: { rank: number; bonusM: number } | null = null;
    setState((prev) => {
      const simulatedRooms = prev.rooms.map((r) => simulateToEndOfRoom(r));
      const { libertadores, updatedRooms } = buildLibertadoresFromRooms(
        simulatedRooms,
        prev.adminSettings,
        prev.activeRoomId
      );
      userQualifiedNow = libertadores.groups.some((g) =>
        g.entries.some((e) => e.isUser)
      );
      const finishedTarget = updatedRooms.find((r) => r.id === prev.activeRoomId);
      if (finishedTarget) {
        const st = getSortedStandings(finishedTarget.clubs);
        const rIdx = st.findIndex((c) => c.isUser);
        if (rIdx >= 0 && rIdx < 4) {
          const bonuses = getLibertadoresBonuses(prev.adminSettings);
          qualifyInfo = { rank: rIdx + 1, bonusM: bonuses[rIdx] ?? bonuses[3] };
        }
      }
      return {
        ...prev,
        rooms: updatedRooms,
        libertadores,
      };
    });
    setSubView('NONE');
    setHasEnteredLibertadores(false);
    if (qualifyInfo) {
      setLibQualifyPrompt(qualifyInfo);
    }
    triggerMoneyRain(
      userQualifiedNow
        ? 'Você passou para a Copa Libertadora!'
        : 'Rodadas encerradas! Libertadora aberta!'
    );
  };

  const handleBuyMarketListing = (
    listing: MarketListing
  ): { ok: boolean; message: string } => {
    if (!isMarketOpenForRoom(activeRoom)) {
      return { ok: false, message: 'A janela de transferências está fechada.' };
    }
    if (listing.sellerClubId === userClub.id) {
      return { ok: false, message: 'Você não pode contratar um jogador do seu próprio clube.' };
    }
    if (userClub.budgetM < listing.priceM) {
      return {
        ok: false,
        message: `Saldo insuficiente. Precisa de ${formatMoneyM(listing.priceM)}.`,
      };
    }

    updateActiveRoom((room) => ({
      ...room,
      marketListings: room.marketListings.filter((l) => l.id !== listing.id),
      lastMarketTransfer: {
        id: uid('mkt_buy'),
        playerName: listing.player.name,
        ovr: listing.player.ovr,
        position: listing.player.position,
        buyerName: userClub.identity.shortName,
        sellerName: listing.sellerName,
        priceM: listing.priceM,
        at: Date.now(),
      },
      clubs: room.clubs.map((c) => {
        if (c.id === userClub.id) {
          return {
            ...c,
            budgetM: c.budgetM - listing.priceM,
            players: [...c.players, listing.player],
            reserveIds: [...c.reserveIds, listing.player.id],
          };
        }
        if (listing.sellerClubId && c.id === listing.sellerClubId) {
          const remainingPlayers = c.players.filter((p) => p.id !== listing.player.id);
          const lineup = autoSetLineup(remainingPlayers, c.tactics.formation);
          return {
            ...c,
            budgetM: c.budgetM + listing.priceM,
            players: remainingPlayers,
            ...lineup,
          };
        }
        return c;
      }),
    }));

    return {
      ok: true,
      message: `${listing.player.name} contratado por ${formatMoneyM(listing.priceM)}!`,
    };
  };

  const handleSellPlayerToMarket = (player: Player, priceM: number) => {
    const cleanPrice = Math.max(1, Math.min(5000, Math.round(priceM)));
    updateActiveRoom((room) => {
      const alreadyListed = room.marketListings.some(
        (l) => l.sellerClubId === userClub.id && l.player.id === player.id
      );
      if (alreadyListed) return room;

      return {
        ...room,
        marketListings: [
          {
            id: uid('mkt'),
            roomId: room.id,
            player,
            sellerClubId: userClub.id,
            sellerName: userClub.identity.shortName,
            priceM: cleanPrice,
            createdAt: Date.now(),
          },
          ...room.marketListings,
        ],
      };
    });
  };

  const handleCancelMarketListing = (listingId: string) => {
    updateActiveRoom((room) => ({
      ...room,
      marketListings: room.marketListings.filter(
        (l) => !(l.id === listingId && l.sellerClubId === userClub.id)
      ),
    }));
  };

  const handleInstantSellHalfPrice = (player: Player) => {
    const salePriceM = Math.max(1, Math.round(player.valueM / 2));
    updateActiveRoom((room) => {
      const targetSize = getRoomTeamSize(room);
      const seller = room.clubs.find((c) => c.id === userClub.id);
      if (!seller || !seller.players.some((p) => p.id === player.id)) return room;

      const listedIds = new Set(
        room.marketListings
          .filter((l) => l.sellerClubId === seller.id)
          .map((l) => l.player.id)
      );
      if (listedIds.has(player.id)) return room;

      const unlistedPlayers = seller.players.filter((p) => !listedIds.has(p.id));
      const unlistedGkCount = unlistedPlayers.filter((p) => p.position === 'GOL').length;
      if (unlistedPlayers.length <= targetSize) return room;
      if (player.position === 'GOL' && unlistedGkCount <= 1) return room;

      const remainingPlayers = seller.players.filter((p) => p.id !== player.id);
      const wasStarter = seller.starterIds.includes(player.id);
      let lineupPatch: { starterIds: string[]; benchIds: string[]; reserveIds: string[] };
      if (wasStarter) {
        lineupPatch = autoSetLineup(remainingPlayers, seller.tactics.formation);
      } else {
        const nextBench = seller.benchIds.filter((id) => id !== player.id);
        let nextReserve = seller.reserveIds.filter((id) => id !== player.id);
        if (nextBench.length < 7 && nextReserve.length > 0) {
          nextBench.push(nextReserve[0]);
          nextReserve = nextReserve.slice(1);
        }
        lineupPatch = {
          starterIds: seller.starterIds,
          benchIds: nextBench,
          reserveIds: nextReserve,
        };
      }

      return {
        ...room,
        marketListings: room.marketListings.filter(
          (l) => !(l.sellerClubId === seller.id && l.player.id === player.id)
        ),
        clubs: room.clubs.map((c) =>
          c.id === seller.id
            ? {
                ...c,
                budgetM: c.budgetM + salePriceM,
                players: remainingPlayers,
                ...lineupPatch,
              }
            : c
        ),
      };
    });
  };

  const handleFinalizeAuction = (draftForUser = false) => {
    updateActiveRoom((room) => {
      if (room.auction.finalized) return room;

      let updatedClubs = [...room.clubs];
      const targetSize = getRoomTeamSize(room);

      room.auction.cardLots.forEach((card) => {
        if (!card.resolved && card.leadingClubId) {
          updatedClubs = updatedClubs.map((c) => {
            if (
              c.id !== card.leadingClubId ||
              c.players.length >= targetSize ||
              c.budgetM < card.currentBidM
            ) {
              return c;
            }
            if (c.players.some((p) => p.id === card.player.id)) return c;
            const nextPlayers = [...c.players, card.player];
            const lineup = autoSetLineup(nextPlayers, c.tactics.formation);
            return {
              ...c,
              budgetM: c.budgetM - card.currentBidM,
              players: nextPlayers,
              ...lineup,
            };
          });
        }
      });

      updatedClubs = finalizeAuctionRosters(
        updatedClubs,
        room.auction.cardLots,
        room.competition,
        room.startingBudgetM ?? 500,
        targetSize,
        {
          draftForUser,
          expressMode: Boolean(room.auction.expressMode),
        }
      );

      const nextRoom: Room = {
        ...room,
        clubs: updatedClubs,
        matchAlertActive: false,
        nextTickAt: Date.now() + 180_000,
        auction: {
          ...room.auction,
          mode: 'CARD_1V1',
          isOpen: false,
          finalized: true,
          secondsRemaining: 0,
          cardLots: room.auction.cardLots.map((c) => ({ ...c, resolved: true })),
        },
      };

      return {
        ...nextRoom,
        marketListings: sanitizeMarketListingsForRoom(nextRoom),
      };
    });

    if (selectedSession?.remoteRoom && firebaseUser && selectedSession.remoteRoom.hostUid === firebaseUser.uid) {
      void updateRemoteRoomStatus(selectedSession.remoteRoom.roomId, 'IN_PROGRESS');
    }

    setCountdownSeconds(180);
    setSubView('NONE');
    setActiveTab('INICIO');
    triggerMoneyRain(
      draftForUser
        ? 'Auxiliar completou o elenco com base OVR 76! Partidas começam em 3 minutos!'
        : 'Leilão finalizado! Vagas abertas preenchidas com OVR 76. Partidas começam em 3 minutos!'
    );
  };

  const handleSaveIdentity = (updated: ClubIdentity) => {
    setState((prev) => ({
      ...prev,
      userClubIdentity: updated,
      rooms: prev.rooms.map((r) => ({
        ...r,
        clubs: r.clubs.map((c) =>
          c.isUser ? { ...c, identity: updated } : c
        ),
      })),
    }));
  };

  const handleGenerateLibertadores = () => {
    setState((prev) => {
      const { libertadores, updatedRooms } = buildLibertadoresFromRooms(
        prev.rooms,
        prev.adminSettings,
        prev.activeRoomId
      );
      return {
        ...prev,
        rooms: updatedRooms,
        libertadores,
      };
    });
    triggerMoneyRain('24 Clubes Classificados para a Libertadora!');
  };

  const handleSimulateLibGroupRound = () => {
    setLibMatchAlertOpen(false);
    setState((prev) => ({
      ...prev,
      libertadores: simulateLibertadoresGroupRound(prev.libertadores),
    }));
  };

  const handleSimulateLibGroups = () => {
    setLibMatchAlertOpen(false);
    setState((prev) => ({
      ...prev,
      libertadores: simulateLibertadoresGroups(prev.libertadores),
    }));
  };

  const handleAdvanceLibKnockout = () => {
    setLibMatchAlertOpen(false);
    setState((prev) => {
      const nextLib = advanceLibertadoresKnockout(prev.libertadores);
      if (nextLib.phase === 'FINISHED' && nextLib.champion) {
        triggerMoneyRain(`Campeão: ${nextLib.champion.shortName}!`);
      }
      return { ...prev, libertadores: nextLib };
    });
  };

  const handleAddUserToRoom = (
    roomId: string,
    userCode: string,
    userName: string
  ): string => {
    let message = 'Sala não encontrada.';
    setState((prev) => {
      const nextRooms = prev.rooms.map((r) => {
        if (r.id !== roomId) return r;
        const already = r.members.some((m) => m.userCode === userCode);
        if (already) {
          message = `${userName} (${userCode}) já está nesta sala.`;
          return r;
        }
        const botTarget = r.clubs.find((c) => !c.isUser);
        if (!botTarget) {
          message = 'Sala já está completa com técnicos reais.';
          return r;
        }
        message = `${userName} (${userCode}) assumiu o clube ${botTarget.identity.shortName} em ${r.name}!`;
        return {
          ...r,
          members: [
            ...r.members,
            {
              userCode,
              userName,
              clubId: botTarget.id,
              addedDirectlyByOwner: true,
              joinedAt: Date.now(),
            },
          ],
          clubs: r.clubs.map((c) =>
            c.id === botTarget.id
              ? { ...c, managerName: userName, managerCode: userCode }
              : c
          ),
        };
      });
      return { ...prev, rooms: nextRooms };
    });
    return message;
  };

  const [demoOpen, setDemoOpen] = useState(false);
  const [demoScene, setDemoScene] = useState(0);
  const openDemo = (scene = 0) => {
    setDemoScene(scene);
    setMoreOpen(false);
    setDemoOpen(true);
  };

  // STEP 1 GATE: Must log in with Google before anything else
  if (!authReady || !firebaseUser) {
    return (
      <>
        <LoginView loadingAuth={!authReady} onOpenDemo={() => openDemo(0)} />
        <DemoVideoModal
          open={demoOpen}
          initialScene={demoScene}
          onClose={() => setDemoOpen(false)}
        />
      </>
    );
  }

  // STEP 2 GATE: Lobby with Trophy Promo + Falling Money + WhatsApp + Friend Rooms / Random Bot
  if (flowStage === 'LOBBY') {
    return (
      <>
        <LobbyHubView
          firebaseUser={firebaseUser}
          userProfile={state.userProfile}
          isAdmin={isAdmin}
          adminSettings={state.adminSettings}
          publicRooms={publicRooms}
          myRooms={myRooms}
          hasActiveLocalSeason={state.hasJoinedSeason}
          onOpenDemo={() => openDemo(0)}
          onSelectSession={(session) => {
            setSelectedSession(session);
            setFlowStage('CREATE_CLUB');
          }}
          onResumeLocalSeason={() => {
            setFlowStage('SEASON');
            setSubView(!activeRoom.auction.finalized ? 'LEILAO' : 'NONE');
          }}
          onAdminSavedLocal={(next) =>
            setState((prev) => ({ ...prev, adminSettings: next }))
          }
        />
        <DemoVideoModal
          open={demoOpen}
          initialScene={demoScene}
          onClose={() => setDemoOpen(false)}
        />
      </>
    );
  }

  // STEP 3 GATE: Create Club before entering Auction
  if (flowStage === 'CREATE_CLUB') {
    return (
      <OnboardingWizard
        initialProfile={state.userProfile}
        selectedSession={selectedSession}
        isAdmin={isAdmin}
        onBackToLobby={() => setFlowStage('LOBBY')}
        onComplete={(profile, identity) => {
          const roomBudgetM = selectedSession?.startingBudgetM ?? 500;
          const roomTeamSize =
            selectedSession?.teamSize ?? selectedSession?.remoteRoom?.teamSize ?? 11;
          const baseRooms = createInitialRooms(
            identity,
            profile,
            roomBudgetM,
            roomTeamSize
          );

          let chosenRooms = baseRooms;
          let chosenActiveId = baseRooms[0].id;

          if (selectedSession) {
            if (
              selectedSession.mode === 'BOT_RANDOM' &&
              selectedSession.competition === 'BRASILEIRAO'
            ) {
              chosenRooms = baseRooms.map((r, idx) =>
                idx === 0
                  ? {
                      ...r,
                      matchDurationMinutes: selectedSession.matchDurationMinutes,
                    }
                  : r
              );
              chosenActiveId = chosenRooms[0].id;
            } else {
              const customRoom = createRoom({
                name: selectedSession.roomName,
                isOfficialBrasileiraoCycle: false,
                competition: selectedSession.competition,
                format: selectedSession.format,
                scheduleMode: selectedSession.scheduleMode,
                fixedTimes:
                  selectedSession.scheduleMode === 'TRAINING_3MIN'
                    ? ['3 min', '1:30']
                    : ['10:00', '15:00', '19:00'],
                matchEntryMode:
                  selectedSession.scheduleMode === 'TRAINING_3MIN'
                    ? 'IMMEDIATE'
                    : 'SCHEDULED',
                matchDurationMinutes: selectedSession.matchDurationMinutes,
                marketRule: selectedSession.marketRule,
                userClubIdentity: identity,
                userProfile: profile,
                includeUser: true,
                maxClubs: selectedSession.remoteRoom?.maxPlayers ?? 12,
                startingBudgetM: roomBudgetM,
                teamSize: roomTeamSize,
              });
              customRoom.inviteCode = selectedSession.remoteRoom?.inviteCode;
              customRoom.isMultiplayerFriendRoom = Boolean(selectedSession.remoteRoom);
              chosenRooms = [customRoom, ...baseRooms];
              chosenActiveId = customRoom.id;
            }
          }

          if (firebaseUser) {
            void syncUserProfileDocs(
              firebaseUser,
              profile.name,
              profile.userCode,
              identity.shortName
            );
            if (selectedSession?.remoteRoom) {
              void updateRoomMemberClub(selectedSession.remoteRoom.roomId, firebaseUser, {
                displayName: profile.name,
                clubFullName: identity.fullName,
                clubShortName: identity.shortName,
                clubSigla: identity.sigla,
                primaryColor: identity.crest.primaryColor,
                readyForAuction: true,
              });
              if (selectedSession.remoteRoom.hostUid === firebaseUser.uid) {
                void updateRemoteRoomStatus(
                  selectedSession.remoteRoom.roomId,
                  'AUCTION'
                );
              }
            }
          }

          setState((prev) => ({
            ...prev,
            hasJoinedSeason: true,
            userProfile: { ...profile, isOwner: isAdmin },
            userClubIdentity: identity,
            rooms: chosenRooms,
            activeRoomId: chosenActiveId,
            libertadores: {
              active: false,
              phase: 'WAITING_QUALIFIERS',
              groups: [],
              groupMatches: [],
              knockoutMatches: [],
              champion: null,
            },
          }));
          setFlowStage('SEASON');
          setActiveTab('INICIO');
          setSubView('LEILAO');
        }}
      />
    );
  }

  const allClubsAcrossRooms = state.rooms.flatMap((r) => r.clubs);
  const liveLibMatch = liveLibMatchId
    ? state.libertadores.knockoutMatches.find((m) => m.id === liveLibMatchId) ||
      state.libertadores.groupMatches.find((m) => m.id === liveLibMatchId)
    : undefined;

  const liveFixture: MatchFixture | undefined = liveLibMatch
    ? {
        id: liveLibMatch.id,
        roomId: activeRoom.id,
        round: 1,
        stageLabel: liveLibMatch.stage,
        isKnockout: liveLibMatch.stage !== 'GROUPS',
        homeClubId: liveLibMatch.homeClubId,
        awayClubId: liveLibMatch.awayClubId,
        homeGoals: null,
        awayGoals: null,
        status: 'LIVE',
        scheduledTimeLabel: 'Ao Vivo',
        events: [],
      }
    : liveFixtureId
    ? activeRoom.fixtures.find((f) => f.id === liveFixtureId)
    : undefined;

  const liveHome = liveFixture
    ? (liveLibMatch ? allClubsAcrossRooms : activeRoom.clubs).find(
        (c) => c.id === liveFixture.homeClubId
      )
    : undefined;
  const liveAway = liveFixture
    ? (liveLibMatch ? allClubsAcrossRooms : activeRoom.clubs).find(
        (c) => c.id === liveFixture.awayClubId
      )
    : undefined;

  const isAuctionLocked = !activeRoom.auction.finalized;
  const isBrasileiraoFinished = activeRoom.status === 'FINISHED';
  const activeCompLabel =
    activeRoom.competition === 'CHAMPIONS' ? 'Copa dos Campeões' : 'Brasileirão';
  const userQualifiedForLibertadores =
    state.libertadores.active &&
    state.libertadores.groups.some((g) => g.entries.some((e) => e.isUser));
  const finishedStandings = isBrasileiraoFinished
    ? getSortedStandings(activeRoom.clubs)
    : [];
  const finishedUserPos =
    finishedStandings.findIndex((c) => c.id === userClub.id) + 1;
  const finishedChampion = finishedStandings[0];

  const navigateMain = (tab: MainTab) => {
    if (isAuctionLocked) {
      setSubView('LEILAO');
      setMoreOpen(false);
      return;
    }
    setActiveTab(tab);
    setSubView('NONE');
    setMoreOpen(false);
  };

  const openSubView = (view: SubView) => {
    if (view === 'ADMIN_DONO' && !isAdmin) {
      return;
    }
    if (isAuctionLocked && view !== 'LEILAO') {
      setSubView('LEILAO');
      setMoreOpen(false);
      return;
    }
    setSubView(view);
    setMoreOpen(false);
  };

  return (
    <div className={`min-h-screen bg-[#F5F7F6] text-slate-900 ${isAuctionLocked ? 'pb-10' : 'pb-24 lg:pb-10'}`}>
      <MoneyRainOverlay active={Boolean(rainLabel)} label={rainLabel || undefined} />

      {/* Top App Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4 sm:gap-8">
          <button
            type="button"
            onClick={() => navigateMain('INICIO')}
            className="flex items-center gap-2.5 whitespace-nowrap shrink-0 text-left"
          >
            <ClubCrest identity={userClub.identity} size={32} />
            <span className="text-lg font-extrabold tracking-tight text-slate-900">
              Copa<span className="text-emerald-700">Manager</span>
            </span>
          </button>

          {isAuctionLocked ? (
            <div className="hidden lg:flex items-center gap-2 px-3.5 py-1.5 rounded-xl bg-amber-50 border border-amber-200 text-xs font-extrabold text-amber-800">
              <Gavel className="w-3.5 h-3.5 text-amber-600" />
              Leilão em Andamento
            </div>
          ) : (
            <nav className="hidden lg:flex items-center gap-1 text-sm font-semibold text-slate-600">
              <button
                type="button"
                onClick={() => navigateMain('INICIO')}
                className={`px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  subView === 'NONE' && activeTab === 'INICIO'
                    ? 'bg-emerald-50 text-emerald-700 font-bold'
                    : 'hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                {isBrasileiraoFinished && userQualifiedForLibertadores
                  ? 'Libertadora'
                  : 'Início'}
              </button>
              <button
                type="button"
                onClick={() => navigateMain('MEU_TIME')}
                className={`px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  subView === 'NONE' && activeTab === 'MEU_TIME'
                    ? 'bg-emerald-50 text-emerald-700 font-bold'
                    : 'hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                Meu Time
              </button>
              <button
                type="button"
                onClick={() => navigateMain('JOGOS')}
                className={`px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  subView === 'NONE' && activeTab === 'JOGOS'
                    ? 'bg-emerald-50 text-emerald-700 font-bold'
                    : 'hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                Jogos
              </button>
              <button
                type="button"
                onClick={() => navigateMain('TABELA')}
                className={`px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  subView === 'NONE' && activeTab === 'TABELA'
                    ? 'bg-emerald-50 text-emerald-700 font-bold'
                    : 'hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                Tabela
              </button>
              <button
                type="button"
                onClick={() => setMoreOpen(true)}
                className={`px-3 py-1.5 rounded-xl transition-colors whitespace-nowrap shrink-0 ${
                  subView !== 'NONE' && subView !== 'PARTIDA_25D'
                    ? 'bg-emerald-50 text-emerald-700 font-bold'
                    : 'hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                Mais
              </button>
            </nav>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openDemo(isAuctionLocked ? 2 : 0)}
              title="Assistir vídeo tutorial"
              className="inline-flex min-h-[36px] items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-xs font-bold text-emerald-800 whitespace-nowrap"
            >
              <PlayCircle className="w-4 h-4 shrink-0" />
              <span className="hidden sm:inline">Vídeo</span>
            </button>
            <button
              type="button"
              onClick={() => setFlowStage('LOBBY')}
              className="inline-flex min-h-[36px] items-center px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              Salas
            </button>
            <button
              type="button"
              onClick={() => {
                if (!isAuctionLocked) openSubView('MERCADO');
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-mono text-xs font-extrabold tabular-nums transition-colors whitespace-nowrap shrink-0"
            >
              {formatMoneyM(userClub.budgetM)}
            </button>
          </div>
        </div>

        {!isAuctionLocked &&
          activeRoom.matchAlertActive &&
          nextUserFixture &&
          nextUserFixture.status !== 'FINISHED' &&
          subView !== 'PARTIDA_25D' && (
            <div className="bg-[#065F46] text-white px-4 py-2">
              <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
                <span className="text-xs font-bold inline-flex items-center gap-2">
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Sua partida começou!
                </span>
                <button
                  type="button"
                  onClick={() => handleOpenMatch(nextUserFixture)}
                  className="px-3.5 py-1.5 rounded-xl bg-white text-emerald-900 text-xs font-extrabold hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0"
                >
                  Entrar na Partida
                </button>
              </div>
            </div>
          )}

        {!isAuctionLocked &&
          libMatchAlertOpen &&
          state.libertadores.active &&
          subView !== 'PARTIDA_25D' && (() => {
            const curGR = state.libertadores.currentGroupRound ?? 1;
            const pendingLib =
              state.libertadores.phase === 'GROUPS'
                ? state.libertadores.groupMatches.find(
                    (m) => m.isUserMatch && !m.played && (m.round ?? 1) === curGR
                  )
                : state.libertadores.knockoutMatches.find(
                    (m) => m.isUserMatch && !m.played && m.stage === state.libertadores.phase
                  );
            if (!pendingLib) return null;
            return (
              <div className="bg-[#0B0C0F] text-amber-300 border-t border-amber-400/30 px-4 py-2">
                <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
                  <span className="text-xs font-bold inline-flex items-center gap-2">
                    <Trophy className="w-3.5 h-3.5 text-amber-400" />
                    Sua partida na Copa Libertadora começou! ({pendingLib.homeSigla} × {pendingLib.awaySigla})
                  </span>
                  <button
                    type="button"
                    onClick={() => handleOpenLibMatch(pendingLib)}
                    className="px-3.5 py-1.5 rounded-xl bg-amber-400 text-slate-950 text-xs font-extrabold hover:bg-amber-300 transition-colors whitespace-nowrap shrink-0"
                  >
                    Jogar Agora (2.5D)
                  </button>
                </div>
              </div>
            );
          })()}
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 pt-5">
        {isAuctionLocked ? (
          <AuctionView
            room={activeRoom}
            userClub={userClub}
            onUpdateRoom={updateActiveRoom}
            onFinalizeAuction={handleFinalizeAuction}
            onBack={() => setSubView('NONE')}
            onOpenDemo={() => openDemo(2)}
          />
        ) : subView === 'PARTIDA_25D' && liveFixture && liveHome && liveAway ? (
          <Match25DView
            fixture={liveFixture}
            homeClub={liveHome}
            awayClub={liveAway}
            durationMinutes={activeRoom.matchDurationMinutes}
            userClubId={userClub.id}
            isKnockout={Boolean(
              liveFixture.isKnockout || activeRoom.format === 'MATA_MATA'
            )}
            onFinishMatch={handleFinish25DMatch}
            onExitWithoutSave={() => {
              const wasLib = Boolean(liveLibMatchId);
              if (wasLib) {
                setHasEnteredLibertadores(true);
                setSubView('LIBERTADORES');
              } else {
                setSubView('NONE');
              }
              setLiveFixtureId(null);
              setLiveLibMatchId(null);
            }}
          />
        ) : subView === 'MERCADO' ? (
          <MarketView
            room={activeRoom}
            userClub={userClub}
            onBuyListing={handleBuyMarketListing}
            onCancelListing={handleCancelMarketListing}
            onBack={() => setSubView('NONE')}
          />
        ) : subView === 'LEILAO' ? (
          <AuctionView
            room={activeRoom}
            userClub={userClub}
            onUpdateRoom={updateActiveRoom}
            onFinalizeAuction={handleFinalizeAuction}
            onBack={() => setSubView('NONE')}
            onOpenDemo={() => openDemo(2)}
          />
        ) : subView === 'LIBERTADORES' ? (
          <LibertadoresView
            libertadores={state.libertadores}
            countdownSeconds={libCountdownSeconds}
            userQualified={userQualifiedForLibertadores}
            onGenerateFromRooms={handleGenerateLibertadores}
            onSimulateGroupRound={handleSimulateLibGroupRound}
            onSimulateGroups={handleSimulateLibGroups}
            onAdvanceKnockout={handleAdvanceLibKnockout}
            onPlayKnockoutMatch={handleOpenLibMatch}
            onBack={() => setSubView('NONE')}
          />
        ) : subView === 'ESCUDO_UNIFORME' ? (
          <CrestKitStudioView
            identity={userClub.identity}
            onSave={handleSaveIdentity}
            onBack={() => setSubView('NONE')}
          />
        ) : subView === 'SALAS' ? (
          <RoomsView
            rooms={state.rooms}
            activeRoomId={activeRoom.id}
            userClubIdentity={state.userClubIdentity}
            userProfile={state.userProfile}
            onSelectRoom={(id) => {
              const target = state.rooms.find((r) => r.id === id);
              setState((prev) => ({ ...prev, activeRoomId: id }));
              setSubView(target && !target.auction.finalized ? 'LEILAO' : 'NONE');
              setActiveTab('INICIO');
            }}
            onCreateRoom={(newRoom) => {
              setState((prev) => ({
                ...prev,
                rooms: [newRoom, ...prev.rooms],
                activeRoomId: newRoom.id,
              }));
              setSubView('LEILAO');
              setActiveTab('INICIO');
            }}
            onBack={() => setSubView('NONE')}
          />
        ) : subView === 'ADMIN_DONO' && isAdmin ? (
          <AdminOwnerView
            rooms={state.rooms}
            adminSettings={state.adminSettings}
            libertadores={state.libertadores}
            onUpdateSettings={(next) =>
              setState((prev) => ({ ...prev, adminSettings: next }))
            }
            onPersistRemoteSettings={async (next) => {
              if (!firebaseUser) return;
              await saveAppConfig(firebaseUser, {
                prizeValueText: next.prizeButtonValueText,
                prizeHeadline: next.prizeHeadline,
                whatsappGroupUrl: next.whatsappGroupUrl,
                whatsappLabel: next.whatsappLabel,
                libertadoresBonusBaseM: next.libertadoresBonusBaseM,
                libertadoresBonusStepXM: next.libertadoresBonusStepXM,
              });
            }}
            onAddUserToRoom={handleAddUserToRoom}
            onResetCycle={() => {
              const fresh = createFreshState(
                { ...state.userProfile, isOwner: isAdmin, email: undefined },
                state.userClubIdentity,
                true
              );
              setState(fresh);
              setSubView('LEILAO');
              setActiveTab('INICIO');
            }}
            onBack={() => setSubView('NONE')}
          />
        ) : activeTab === 'INICIO' && isBrasileiraoFinished ? (
          userQualifiedForLibertadores && hasEnteredLibertadores ? (
            <LibertadoresView
              libertadores={state.libertadores}
              countdownSeconds={libCountdownSeconds}
              userQualified
              isMainLayout
              onGenerateFromRooms={handleGenerateLibertadores}
              onSimulateGroupRound={handleSimulateLibGroupRound}
              onSimulateGroups={handleSimulateLibGroups}
              onAdvanceKnockout={handleAdvanceLibKnockout}
              onPlayKnockoutMatch={handleOpenLibMatch}
              onBack={() => setSubView('NONE')}
            />
          ) : userQualifiedForLibertadores ? (
            <div className="space-y-5">
              <section className="rounded-3xl bg-[#0B0C0F] text-white p-6 sm:p-8 border border-amber-400/40 shadow-xl space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-amber-400 text-slate-950 flex items-center justify-center shrink-0">
                      <Trophy className="w-8 h-8" />
                    </div>
                    <div className="space-y-1">
                      <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                        {activeCompLabel} Encerrado · {finishedUserPos}º Lugar (G-4)
                      </p>
                      <h2 className="text-2xl sm:text-3xl font-black text-white">
                        Você passou para a Copa Libertadora!
                      </h2>
                      <p className="text-sm text-slate-300">
                        Clique abaixo para entrar no chaveamento oficial. Jogos a cada 1:30.
                      </p>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setHasEnteredLibertadores(true);
                      setLibQualifyPrompt(null);
                      setSubView('LIBERTADORES');
                    }}
                    className="min-h-[46px] px-6 py-3 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 whitespace-nowrap shadow-lg"
                  >
                    <Trophy className="w-4 h-4" />
                    Entrar na Copa Libertadora →
                  </button>
                  <button
                    type="button"
                    onClick={() => navigateMain('TABELA')}
                    className="min-h-[46px] px-5 py-3 rounded-xl border border-white/20 hover:bg-white/10 text-white font-bold text-sm whitespace-nowrap"
                  >
                    Ver Tabela Final
                  </button>
                </div>
              </section>
            </div>
          ) : (
            <div className="space-y-5">
              <section className="rounded-3xl bg-white text-slate-900 p-6 sm:p-8 border border-emerald-200 shadow-xs space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1">
                    <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-700">
                      Temporada Encerrada · {activeRoom.name}
                    </p>
                    <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
                      {finishedUserPos}º lugar (fora do G-4)
                    </h2>
                    <p className="text-sm text-slate-600">
                      Top 4 da sala avançou para a Copa Libertadora.
                    </p>
                  </div>
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-right">
                    <p className="text-xs font-semibold text-emerald-800">Campeão</p>
                    <p className="text-base font-extrabold text-emerald-950">
                      {finishedChampion?.identity.shortName ?? 'Campeão'}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => openSubView('LIBERTADORES')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-sm inline-flex items-center gap-2 whitespace-nowrap"
                  >
                    <Trophy className="w-4 h-4" />
                    Ver Libertadora
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlowStage('LOBBY')}
                    className="min-h-[44px] px-5 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-800 font-bold text-sm whitespace-nowrap"
                  >
                    Lobby / Nova Sala
                  </button>
                </div>
              </section>
            </div>
          )
        ) : activeTab === 'INICIO' ? (
          <HomeView
            room={activeRoom}
            userClub={userClub}
            nextFixture={nextUserFixture}
            countdownSeconds={countdownSeconds}
            adminSettings={state.adminSettings}
            onNavigateTab={(tab) => {
              setMatchesInitialFilter('ATUAL');
              navigateMain(tab);
            }}
            onOpenFutureMatches={() => {
              setMatchesInitialFilter('FUTUROS');
              navigateMain('JOGOS');
            }}
            onOpenSubView={openSubView}
            onPlayMatch={handleOpenMatch}
            onAdvanceRound={handleAdvanceRound}
            onTriggerPrizeCelebration={() =>
              triggerMoneyRain(
                `Prêmio do Ciclo: ${state.adminSettings.prizeButtonValueText}!`
              )
            }
            onClaimMission={handleClaimMission}
            onApplyCounterTactics={(patch) => {
              updateUserClub((c) => ({
                ...c,
                tactics: { ...c.tactics, ...patch },
              }));
            }}
            onOpenDemo={() => openDemo(0)}
          />
        ) : activeTab === 'MEU_TIME' ? (
          <SquadTacticsView
            club={userClub}
            allClubs={activeRoom.clubs}
            marketListings={activeRoom.marketListings}
            startingBudgetM={activeRoom.startingBudgetM ?? 500}
            nextOpponent={
              nextUserFixture
                ? activeRoom.clubs.find(
                    (c) =>
                      c.id ===
                      (nextUserFixture.homeClubId === userClub.id
                        ? nextUserFixture.awayClubId
                        : nextUserFixture.homeClubId)
                  )
                : undefined
            }
            onUpdateClub={updateUserClub}
            onListPlayerForSale={handleSellPlayerToMarket}
            onInstantSellPlayer={handleInstantSellHalfPrice}
            onCancelMarketListing={handleCancelMarketListing}
          />
        ) : activeTab === 'JOGOS' ? (
          <MatchesView
            room={activeRoom}
            userClub={userClub}
            countdownSeconds={countdownSeconds}
            initialFilter={matchesInitialFilter}
            onAdvanceRound={handleAdvanceRound}
            onSimulateToEnd={handleSimulateToEnd}
            onPlayMatch={handleOpenMatch}
            onNavigateTab={navigateMain}
          />
        ) : (
          <TableView
            room={activeRoom}
            userClub={userClub}
            adminSettings={state.adminSettings}
            userQualifiedForLibertadores={userQualifiedForLibertadores}
            onAdvanceRound={handleAdvanceRound}
            onSimulateToEnd={handleSimulateToEnd}
            onNavigateTab={navigateMain}
            onOpenLibertadores={() => {
              setHasEnteredLibertadores(true);
              setLibQualifyPrompt(null);
              setSubView('LIBERTADORES');
            }}
          />
        )}
      </main>

      {/* Mobile Bottom Tab Bar (hidden while mandatory auction is locked) */}
      {!isAuctionLocked && (
        <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200/90">
          <div className="grid grid-cols-5 h-16 items-center">
            {(
              [
                {
                  id: 'INICIO',
                  label:
                    isBrasileiraoFinished && userQualifiedForLibertadores
                      ? 'Libertadora'
                      : 'Início',
                  Icon:
                    isBrasileiraoFinished && userQualifiedForLibertadores
                      ? Trophy
                      : Home,
                },
                { id: 'MEU_TIME', label: 'Meu Time', Icon: Users },
                { id: 'JOGOS', label: 'Jogos', Icon: Calendar },
                { id: 'TABELA', label: 'Tabela', Icon: Table2 },
              ] as const
            ).map(({ id, label, Icon }) => {
              const active = subView === 'NONE' && activeTab === id && !moreOpen;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigateMain(id)}
                  className={`flex flex-col items-center justify-center h-full transition-colors ${
                    active ? 'text-emerald-700' : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  <Icon className="w-5 h-5" />
                  <span className="text-[11px] font-semibold mt-1">{label}</span>
                </button>
              );
            })}

            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              className={`flex flex-col items-center justify-center h-full transition-colors ${
                moreOpen || subView !== 'NONE'
                  ? 'text-emerald-700'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              <Menu className="w-5 h-5" />
              <span className="text-[11px] font-semibold mt-1">Mais</span>
            </button>
          </div>
        </nav>
      )}

      {/* "Mais Opções" Bottom Sheet / Modal */}
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-3 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-1">
              <h3 className="text-lg font-extrabold text-slate-900">Mais Opções</h3>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                aria-label="Fechar menu"
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => openDemo(0)}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-50 text-left"
              >
                <PlayCircle className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-emerald-900">
                  Vídeo Demonstrativo (Como Jogar)
                </span>
              </button>

              <button
                type="button"
                onClick={() => openSubView('MERCADO')}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-slate-200/80 hover:bg-slate-50 text-left"
              >
                <Store className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-slate-900">
                  Mercado de Transferências
                </span>
              </button>

              <button
                type="button"
                onClick={() => openSubView('LEILAO')}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-slate-200/80 hover:bg-slate-50 text-left"
              >
                <Gavel className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-slate-900">
                  Leilão de Jogadores
                </span>
              </button>

              <button
                type="button"
                onClick={() => openSubView('LIBERTADORES')}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-slate-200/80 hover:bg-slate-50 text-left"
              >
                <Trophy className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-slate-900">
                  Copa Libertadora
                </span>
              </button>

              <button
                type="button"
                onClick={() => openSubView('ESCUDO_UNIFORME')}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-slate-200/80 hover:bg-slate-50 text-left"
              >
                <Palette className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-slate-900">
                  Escudo e Uniformes
                </span>
              </button>

              <button
                type="button"
                onClick={() => openSubView('SALAS')}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-slate-200/80 hover:bg-slate-50 text-left"
              >
                <Layers className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-slate-900">
                  Salas & Campeonatos
                </span>
              </button>

              {isAdmin && (
                <button
                  type="button"
                  onClick={() => openSubView('ADMIN_DONO')}
                  className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-amber-200 bg-amber-50/50 hover:bg-amber-50 text-left"
                >
                  <Crown className="w-5 h-5 text-amber-600 shrink-0" />
                  <span className="text-sm font-bold text-slate-900">Painel do Dono</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  setFlowStage('LOBBY');
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-slate-200/80 hover:bg-slate-50 text-left"
              >
                <Trophy className="w-5 h-5 text-emerald-700 shrink-0" />
                <span className="text-sm font-bold text-slate-900">
                  Lobby & Prêmios
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void signOutUser();
                }}
                className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border border-rose-200 bg-rose-50/70 hover:bg-rose-50 text-left"
              >
                <LogOut className="w-5 h-5 text-rose-600 shrink-0" />
                <span className="text-sm font-bold text-rose-700">Sair da Conta</span>
              </button>
            </div>

            <p className="text-center text-xs text-slate-400 pt-1">
              {userClub.identity.shortName} · {state.userProfile.userCode}
            </p>
          </div>
        </div>
      )}

      {marketPurchaseNotice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 lg:bottom-4 left-1/2 -translate-x-1/2 z-50 w-[calc(100%-2rem)] max-w-lg rounded-2xl bg-slate-950/95 text-white border border-emerald-400/50 shadow-2xl px-4 py-3 flex items-center justify-between gap-3 backdrop-blur-md"
        >
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center shrink-0">
              <Store className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <p className="text-xs sm:text-sm font-extrabold text-white truncate">
                {marketPurchaseNotice.text}
              </p>
              <p className="text-[11px] font-semibold text-emerald-300 truncate">
                {marketPurchaseNotice.subtext}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setMarketPurchaseNotice(null)}
            aria-label="Fechar notificação"
            className="text-xs font-bold text-slate-400 hover:text-white px-1.5 py-1 shrink-0"
          >
            ✕
          </button>
        </div>
      )}

      {libQualifyPrompt && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setLibQualifyPrompt(null)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#0B0C0F] text-white border border-amber-400/50 shadow-2xl p-6 sm:p-7 text-center space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-300 to-amber-500 text-slate-950 flex items-center justify-center shadow-lg">
              <Trophy className="w-9 h-9" />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs font-extrabold uppercase tracking-widest text-amber-300">
                {activeCompLabel} Concluído · {libQualifyPrompt.rank}º Lugar (G-4)
              </p>
              <h3 className="text-2xl sm:text-3xl font-black text-white leading-tight">
                Você passou para a Copa Libertadora!
              </h3>
              <p className="text-xs sm:text-sm text-slate-300">
                Bônus de classificação{' '}
                <strong className="text-emerald-300 font-mono">
                  +{formatMoneyM(libQualifyPrompt.bonusM)}
                </strong>{' '}
                creditado. Partidas a cada 1:30.
              </p>
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setLibQualifyPrompt(null);
                  setHasEnteredLibertadores(true);
                  setSubView('LIBERTADORES');
                }}
                className="w-full min-h-[48px] py-3 px-5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg transition-colors"
              >
                <Trophy className="w-4 h-4" />
                Entrar na Copa Libertadora →
              </button>
              <button
                type="button"
                onClick={() => setLibQualifyPrompt(null)}
                className="w-full py-2.5 rounded-xl text-xs font-bold text-slate-400 hover:text-white transition-colors"
              >
                Ver Tabela Final
              </button>
            </div>
          </div>
        </div>
      )}

      <DemoVideoModal
        open={demoOpen}
        initialScene={demoScene}
        onClose={() => setDemoOpen(false)}
      />
    </div>
  );
}

export default function App() {
  return (
    <FirestoreErrorBoundary>
      <CopaManagerApp />
    </FirestoreErrorBoundary>
  );
}
