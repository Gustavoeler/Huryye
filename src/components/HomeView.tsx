import React, { useState } from 'react';
import {
  Award,
  Briefcase,
  Calendar,
  CheckCircle2,
  Compass,
  FastForward,
  Flame,
  Gavel,
  MessageCircle,
  Pencil,
  Play,
  PlayCircle,
  ShieldAlert,
  Sparkles,
  Store,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { getPlayStylesForTeamSize } from '../data/realPlayers';
import {
  AdminSettings,
  Club,
  MainTab,
  MatchFixture,
  Room,
  SubView,
  TeamTactics,
} from '../types/game';
import { SPONSOR_CONTRACTS, calcClubOvr, getSortedStandings, isMarketOpenForRoom } from '../utils/engine';
import { formatMoneyM, formatTimerSeconds } from '../utils/formatters';
import {
  CoachMissionStatus,
  evaluateCoachMissions,
  evaluateSquadChemistry,
  evaluateTacticalMatchup,
  getCoachRankInfo,
  getOpponentStrategyHistoryNote,
} from '../utils/tacticsCoach';
import { ClubCrest } from './ClubCrest';

interface HomeViewProps {
  room: Room;
  userClub: Club;
  nextFixture: MatchFixture | undefined;
  countdownSeconds: number;
  adminSettings: AdminSettings;
  onNavigateTab: (tab: MainTab) => void;
  onOpenFutureMatches: () => void;
  onOpenSubView: (view: SubView) => void;
  onPlayMatch: (fixture: MatchFixture, bypassWait?: boolean) => void;
  onAdvanceRound: () => void;
  onTriggerPrizeCelebration: () => void;
  onClaimMission: (mission: CoachMissionStatus) => void;
  onApplyCounterTactics: (patch: Partial<TeamTactics>) => void;
  onSelectSponsor: (sponsorId: 'BANCO_NACIONAL' | 'BET_GOL' | 'MURALHA_SEGURO') => void;
  onOpenDemo?: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  room,
  userClub,
  nextFixture,
  countdownSeconds,
  adminSettings,
  onNavigateTab,
  onOpenFutureMatches,
  onOpenSubView,
  onPlayMatch,
  onAdvanceRound,
  onTriggerPrizeCelebration,
  onClaimMission,
  onApplyCounterTactics,
  onSelectSponsor,
  onOpenDemo,
}) => {
  const [counterToast, setCounterToast] = useState<string | null>(null);

  const standings = getSortedStandings(room.clubs);
  const userPos = standings.findIndex((c) => c.id === userClub.id) + 1;
  const leader = standings[0];
  const userOvr = calcClubOvr(userClub);
  const marketOpen = isMarketOpenForRoom(room);

  const homeClub = nextFixture
    ? room.clubs.find((c) => c.id === nextFixture.homeClubId)
    : undefined;
  const awayClub = nextFixture
    ? room.clubs.find((c) => c.id === nextFixture.awayClubId)
    : undefined;
  const opponentClub =
    nextFixture && homeClub && awayClub
      ? homeClub.id === userClub.id
        ? awayClub
        : homeClub
      : undefined;

  const teamSize: 5 | 11 = room.teamSize === 5 ? 5 : 11;
  const chemistry = evaluateSquadChemistry(userClub);
  const matchup = opponentClub
    ? evaluateTacticalMatchup(userClub.tactics, opponentClub.tactics, teamSize)
    : null;

  const playStylesList = getPlayStylesForTeamSize(teamSize);
  const opponentTopPlayer = opponentClub
    ? [...opponentClub.players].sort((a, b) => b.ovr - a.ovr)[0]
    : undefined;
  const opponentStyleName = opponentClub
    ? playStylesList.find((s) => s.id === opponentClub.tactics.playStyle)?.name ||
      opponentClub.tactics.playStyle
    : '';
  const userStyleName =
    playStylesList.find((s) => s.id === userClub.tactics.playStyle)?.name ||
    userClub.tactics.playStyle;

  const coachRank = getCoachRankInfo(userClub.managerXp ?? 0);
  const missions = evaluateCoachMissions(userClub, userPos);
  const claimableCount = missions.filter((m) => m.completed && !m.claimed).length;
  const winStreak = userClub.winStreak ?? 0;

  const isOnlineRoom = Boolean(room.isMultiplayerFriendRoom);
  const waitingPreMatch =
    room.auction.finalized &&
    (room.scheduleMode === 'TRAINING_3MIN' || room.currentRound === 1 || isOnlineRoom) &&
    !room.matchAlertActive &&
    countdownSeconds > 0;
  const pendingHumanFixturesCount = room.fixtures.filter((f) => {
    if (f.round !== room.currentRound || f.status === 'FINISHED') return false;
    const h = room.clubs.find((c) => c.id === f.homeClubId);
    const a = room.clubs.find((c) => c.id === f.awayClubId);
    return Boolean(h?.ownerUid || a?.ownerUid);
  }).length;

  const activeTrainees = userClub.players.filter(
    (p) => (p.trainingRoundsLeft ?? 0) > 0
  );

  const upcomingUserFixtures = room.fixtures
    .filter(
      (f) =>
        (f.homeClubId === userClub.id || f.awayClubId === userClub.id) &&
        f.round > room.currentRound &&
        f.status !== 'FINISHED'
    )
    .sort((a, b) => a.round - b.round)
    .slice(0, 4);

  const getUpcomingLabel = (fix: MatchFixture) => {
    if (room.scheduleMode === 'FIXED_TIMES') {
      return fix.scheduledTimeLabel || room.fixedTimes[0] || 'Agendado';
    }
    const roundsAhead = Math.max(1, fix.round - room.currentRound);
    const totalSec = waitingPreMatch
      ? countdownSeconds + roundsAhead * 90
      : Math.max(0, countdownSeconds) + (roundsAhead - 1) * 90;
    return `~+${Math.max(2, Math.ceil(totalSec / 60))} min`;
  };

  const handleApplyCounter = () => {
    if (!matchup) return;
    const rec = matchup.recommendedCounter;
    onApplyCounterTactics({
      playStyle: rec.playStyle,
      mentality: rec.mentality,
      defensiveLine: rec.defensiveLine,
      passingStyle: rec.passingStyle,
      attackFocus: rec.attackFocus,
    });
    setCounterToast(
      `Contra-tática aplicada: ${rec.playStyleName} · Linha ${rec.defensiveLine} · Passe ${rec.passingStyle}`
    );
    setTimeout(() => setCounterToast(null), 3200);
  };

  return (
    <div className="space-y-5">
      {/* Top Grid: Matchday Hero + Club Overview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Matchday Hero Card */}
        <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold text-emerald-700 tabular-nums">
                Rodada {room.currentRound}/{room.totalRounds} ·{' '}
                {waitingPreMatch
                  ? `Inicia em ${formatTimerSeconds(countdownSeconds)}`
                  : room.scheduleMode === 'TRAINING_3MIN'
                  ? `Próxima em ${formatTimerSeconds(countdownSeconds)}`
                  : room.fixedTimes.join(' · ')}
              </p>
              {!room.auction.finalized && (
                <button
                  type="button"
                  onClick={() => onOpenSubView('LEILAO')}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-amber-400 hover:bg-amber-500 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0"
                >
                  <Gavel className="w-3.5 h-3.5" />
                  Ir ao Leilão
                </button>
              )}
            </div>

            <h2 className="text-2xl font-extrabold text-slate-900 mt-1">
              {teamSize === 5 ? 'Próximo Jogo · Futsal' : 'Próximo Jogo'}
            </h2>

            {/* Stadium Card */}
            {nextFixture && homeClub && awayClub ? (
              <div className="mt-4 rounded-2xl bg-gradient-to-br from-[#064E3B] via-[#065F46] to-[#022C22] text-white p-5 sm:p-6">
                <div className="grid grid-cols-3 items-center text-center gap-2">
                  <div className="flex flex-col items-center">
                    <ClubCrest identity={homeClub.identity} size={52} />
                    <span className="mt-2 font-bold text-sm tracking-wide uppercase truncate max-w-full">
                      {homeClub.identity.shortName}
                    </span>
                    <span className="text-xs text-emerald-200 tabular-nums">
                      Mandante · OVR {calcClubOvr(homeClub)}
                    </span>
                  </div>

                  <div className="flex flex-col items-center justify-center">
                    <span className="text-2xl sm:text-3xl font-extrabold font-display tracking-wider">
                      VS
                    </span>
                    <span className="text-xs font-semibold text-emerald-200 mt-1 tabular-nums">
                      {nextFixture.status === 'FINISHED'
                        ? `${nextFixture.homeGoals} x ${nextFixture.awayGoals}`
                        : waitingPreMatch
                        ? `Inicia em ${formatTimerSeconds(countdownSeconds)}`
                        : 'Pronto para Jogar'}
                    </span>
                  </div>

                  <div className="flex flex-col items-center">
                    <ClubCrest identity={awayClub.identity} size={52} />
                    <span className="mt-2 font-bold text-sm tracking-wide uppercase truncate max-w-full">
                      {awayClub.identity.shortName}
                    </span>
                    <span className="text-xs text-emerald-200 tabular-nums">
                      Visitante · OVR {calcClubOvr(awayClub)}
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-950 p-6 text-center">
                <p className="text-lg font-bold">Temporada da Sala Concluída!</p>
                <p className="text-xs text-emerald-700 mt-1">
                  Confira os classificados do G-4 na Copa Libertadora.
                </p>
              </div>
            )}
          </div>

          <div className="mt-4 space-y-2">
            {nextFixture && nextFixture.status !== 'FINISHED' ? (
              <>
                <button
                  type="button"
                  disabled={waitingPreMatch}
                  onClick={() => onPlayMatch(nextFixture)}
                  className="w-full min-h-[48px] py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-200 disabled:text-slate-600 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <Play className="w-4 h-4 fill-current" />
                  {waitingPreMatch
                    ? `Inicia em ${formatTimerSeconds(countdownSeconds)}`
                    : teamSize === 5
                    ? 'Jogar Futsal Ao Vivo'
                    : 'Jogar Partida Ao Vivo'}
                </button>
                {waitingPreMatch && !isOnlineRoom && (
                  <button
                    type="button"
                    onClick={() => onPlayMatch(nextFixture, true)}
                    className="w-full min-h-[40px] py-2 px-4 rounded-xl border border-emerald-200 bg-emerald-50/70 hover:bg-emerald-100 text-emerald-800 font-bold text-xs inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
                  >
                    <FastForward className="w-3.5 h-3.5" />
                    Pular Espera &amp; Jogar Agora
                  </button>
                )}
                {waitingPreMatch && isOnlineRoom && (
                  <p className="text-center text-xs font-semibold text-emerald-700">
                    Sala Online · Todos iniciam juntos quando o relógio zerar
                  </p>
                )}
              </>
            ) : room.status !== 'FINISHED' ? (
              isOnlineRoom ? (
                <div className="w-full py-3.5 px-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold text-center">
                  Sua partida da Rodada {room.currentRound} terminou! Aguardando{' '}
                  {pendingHumanFixturesCount > 0
                    ? `${pendingHumanFixturesCount} confronto(s) dos amigos`
                    : 'avanço automático sincronizado'}
                  ...
                </div>
              ) : (
                <button
                  type="button"
                  onClick={onAdvanceRound}
                  className="w-full min-h-[48px] py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                >
                  <FastForward className="w-4 h-4" />
                  {room.currentRound < room.totalRounds
                    ? `Avançar Rodada ${room.currentRound + 1}`
                    : `Concluir Temporada`}
                </button>
              )
            ) : (
              <button
                type="button"
                onClick={() => onOpenSubView('LIBERTADORES')}
                className="w-full py-3.5 px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                <Trophy className="w-4 h-4" />
                Abrir Libertadora (G-4)
              </button>
            )}
          </div>
        </section>

        {/* Club Summary & Coach Progression Card */}
        <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 flex flex-col justify-between shadow-xs">
          <div>
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <ClubCrest identity={userClub.identity} size={46} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-emerald-700 truncate">
                    {room.name}
                    {room.inviteCode ? ` · Código ${room.inviteCode}` : ''}
                    {teamSize === 5 ? ' · Futsal 5x5 (4+1)' : ' · 11v11'}
                  </p>
                  <h3 className="text-lg font-extrabold text-slate-900 truncate">
                    {userClub.identity.fullName}
                  </h3>
                  <p className="text-xs text-slate-500">
                    {coachRank.rankTitle} · Nível {coachRank.level} · Entrosamento {chemistry.score}%
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => onOpenSubView('ESCUDO_UNIFORME')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Pencil className="w-3.5 h-3.5" />
                Editar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-4">
              <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3 text-center">
                <p className="text-xs font-medium text-slate-500">Posição</p>
                <p className="text-2xl font-extrabold text-emerald-700 font-display tabular-nums mt-0.5">
                  {userPos}°
                </p>
              </div>
              <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3 text-center">
                <p className="text-xs font-medium text-slate-500">Força · Química</p>
                <p className="text-2xl font-extrabold text-slate-900 font-display tabular-nums mt-0.5">
                  {userOvr} · {chemistry.score}%
                </p>
              </div>
              <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3 text-center">
                <p className="text-xs font-medium text-slate-500">Moral · Sequência</p>
                <p className="text-2xl font-extrabold text-emerald-700 font-display tabular-nums mt-0.5">
                  {userClub.morale}% · {winStreak}V
                </p>
              </div>
              <div className="rounded-xl bg-slate-50/70 border border-slate-200/80 p-3 text-center">
                <p className="text-xs font-medium text-slate-500">Caixa</p>
                <p className="text-2xl font-extrabold text-emerald-700 font-mono tabular-nums mt-0.5">
                  {formatMoneyM(userClub.budgetM)}
                </p>
              </div>
            </div>

            {/* Coach XP progress bar */}
            <div className="mt-3.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600">
                <span>Experiência do Técnico ({coachRank.xp} XP)</span>
                <span className="tabular-nums text-emerald-700">{coachRank.progressPct}%</span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all duration-300"
                  style={{ width: `${coachRank.progressPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="mt-4 pt-3 border-t border-slate-100 space-y-2">
            {activeTrainees.length > 0 && (
              <button
                type="button"
                onClick={() => onNavigateTab('MEU_TIME')}
                className="w-full px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200/80 text-left flex items-center justify-between gap-2 text-xs hover:bg-emerald-100/70 transition-colors"
              >
                <span className="font-bold text-emerald-900 truncate">
                  Em treino: {activeTrainees[0].shortName} (+{activeTrainees[0].trainingPendingOvrBoost ?? 1} OVR)
                </span>
                <span className="font-mono font-extrabold text-emerald-700 shrink-0 tabular-nums">
                  {activeTrainees[0].trainingRoundsLeft} rod.
                </span>
              </button>
            )}
            <div className="flex items-center justify-between text-xs text-slate-600">
              <span>
                Forma:{' '}
                <strong className="text-slate-900">
                  {userClub.form.length > 0 ? userClub.form.join(' · ') : 'Estreia'}
                </strong>
              </span>
              <button
                type="button"
                onClick={() => onOpenSubView('SALAS')}
                className="text-emerald-700 font-semibold hover:underline whitespace-nowrap"
              >
                Trocar Sala
              </button>
            </div>
          </div>
        </section>
      </div>

      {/* Tactical Scouting Dossier + Coach Missions */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Opponent Pre-Match Tactical Dossier */}
        {opponentClub && matchup ? (
          <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between space-y-4">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Compass className="w-4 h-4 text-emerald-700" />
                  <h3 className="text-base font-extrabold text-slate-900">
                    Análise do Rival
                  </h3>
                </div>
                <span
                  className={`text-xs font-extrabold tabular-nums ${
                    matchup.verdict === 'VANTAGEM'
                      ? 'text-emerald-700'
                      : matchup.verdict === 'DESVANTAGEM'
                      ? 'text-rose-600'
                      : 'text-amber-700'
                  }`}
                >
                  {matchup.netAdvantagePct > 0
                    ? `+${matchup.netAdvantagePct}% Vantagem`
                    : matchup.netAdvantagePct < 0
                    ? `${matchup.netAdvantagePct}% Alerta`
                    : 'Equilibrado'}
                </span>
              </div>

              {(() => {
                const oppNote = getOpponentStrategyHistoryNote(opponentClub.played);
                return (
                  <>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <ClubCrest identity={opponentClub.identity} size={30} />
                        <div className="min-w-0">
                          <p className="text-sm font-extrabold text-slate-900 truncate">
                            {opponentClub.identity.shortName}
                          </p>
                          <p className="text-[11px] font-semibold text-emerald-800 truncate">
                            {oppNote.contextLabel}:
                          </p>
                          <p className="text-xs text-slate-700 font-bold truncate">
                            {opponentClub.tactics.formation} · {opponentStyleName}
                          </p>
                        </div>
                      </div>
                      {opponentTopPlayer && (
                        <div className="text-right shrink-0">
                          <p className="text-[11px] text-slate-500">Craque</p>
                          <p className="text-xs font-extrabold text-slate-900 tabular-nums">
                            {opponentTopPlayer.shortName} ({opponentTopPlayer.ovr})
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1">
                      <p
                        className={`text-xs font-bold inline-flex items-center gap-1.5 ${
                          matchup.verdict === 'DESVANTAGEM' ? 'text-rose-700' : 'text-slate-800'
                        }`}
                      >
                        {matchup.verdict === 'DESVANTAGEM' && (
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                        )}
                        {matchup.headline}
                      </p>
                      {matchup.reasons[0] && (
                        <p className="text-xs text-slate-600">{matchup.reasons[0]}</p>
                      )}
                    </div>

                    <div className="rounded-xl bg-slate-100/80 border border-slate-200/80 px-3 py-2 text-[11px] font-medium text-slate-700">
                      {oppNote.warningText}
                    </div>
                  </>
                );
              })()}

              {matchup.verdict !== 'VANTAGEM' && (
                <div className="rounded-xl bg-amber-50/70 border border-amber-200/80 px-3 py-2 text-xs text-amber-950">
                  <strong>Contra-tática:</strong> {matchup.recommendedCounter.playStyleName} —{' '}
                  {matchup.recommendedCounter.reason}
                </div>
              )}

              {counterToast && (
                <p className="text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-xl px-3 py-2">
                  {counterToast}
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              {matchup.verdict !== 'VANTAGEM' && (
                <button
                  type="button"
                  onClick={handleApplyCounter}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap"
                >
                  <Zap className="w-3.5 h-3.5 text-amber-200" />
                  Aplicar Contra-Tática
                </button>
              )}
              <button
                type="button"
                onClick={() => onNavigateTab('MEU_TIME')}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 hover:bg-emerald-50 hover:border-emerald-200 text-slate-800 text-xs font-bold transition-colors whitespace-nowrap"
              >
                Abrir Tática
              </button>
            </div>
          </section>
        ) : (
          <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-center space-y-2.5">
            <div className="flex items-center gap-2">
              <Compass className="w-4 h-4 text-emerald-700" />
              <h3 className="text-base font-extrabold text-slate-900">
                Tática & Entrosamento
              </h3>
            </div>
            <p className="text-xs text-slate-600">
              Entrosamento atual: <strong>{chemistry.score}% ({chemistry.label})</strong>.
            </p>
            <div>
              <button
                type="button"
                onClick={() => onNavigateTab('MEU_TIME')}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors whitespace-nowrap"
              >
                Abrir Meu Time & Táticas →
              </button>
            </div>
          </section>
        )}

        {/* Coach Missions & Rewards Hub */}
        <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Award className="w-4 h-4 text-amber-600" />
                <h3 className="text-base font-extrabold text-slate-900">Desafios</h3>
              </div>
              <span className="text-xs font-bold text-emerald-700 tabular-nums">
                {claimableCount > 0
                  ? `${claimableCount} pronto(s)!`
                  : `${missions.filter((m) => m.claimed).length}/${missions.length}`}
              </span>
            </div>

          <div className="space-y-2 max-h-[268px] overflow-y-auto pr-1">
            {missions.map((mission) => (
              <div
                key={mission.id}
                className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-colors ${
                  mission.claimed
                    ? 'border-slate-100 bg-slate-50/70 opacity-75'
                    : mission.completed
                    ? 'border-emerald-300 bg-emerald-50/50'
                    : 'border-slate-200/80 bg-white'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 truncate">
                    {mission.title}
                  </p>
                  <p className="text-[11px] font-medium text-slate-500 mt-0.5 tabular-nums truncate">
                    {mission.progressText} · +{formatMoneyM(mission.rewardCashM)} · +{mission.rewardMorale}% moral
                  </p>
                </div>

                {mission.claimed ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-500 shrink-0 whitespace-nowrap">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                    OK
                  </span>
                ) : mission.completed ? (
                  <button
                    type="button"
                    onClick={() => onClaimMission(mission)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold transition-colors shrink-0 whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    +{formatMoneyM(mission.rewardCashM)}
                  </button>
                ) : (
                  <span className="text-[11px] font-semibold text-slate-400 shrink-0 whitespace-nowrap">
                    Ativo
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Master Sponsor Contract */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Briefcase className="w-4 h-4 text-emerald-700 shrink-0" />
            <h3 className="text-base font-extrabold text-slate-900">
              Patrocínio Máster do Clube
            </h3>
          </div>
          <span className="text-xs font-bold text-emerald-700 font-mono tabular-nums">
            Arrecadado: {formatMoneyM(userClub.sponsorEarnedM ?? 0)}
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SPONSOR_CONTRACTS.map((sp) => {
            const active = userClub.sponsorId === sp.id;
            return (
              <button
                key={sp.id}
                type="button"
                onClick={() => onSelectSponsor(sp.id)}
                className={`min-h-[76px] rounded-xl border p-3.5 text-left transition-colors flex flex-col justify-between gap-1.5 ${
                  active
                    ? 'border-emerald-600 bg-emerald-50/70'
                    : 'border-slate-200/80 bg-slate-50/60 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-extrabold text-slate-900">
                    {sp.name}
                  </span>
                  <span
                    className={`text-[11px] font-extrabold ${
                      active ? 'text-emerald-700' : 'text-slate-400'
                    }`}
                  >
                    {active ? 'Ativo' : 'Assinar'}
                  </span>
                </div>
                <p className="text-xs font-semibold text-emerald-800">
                  {sp.ruleSummary}
                </p>
                <p className="text-[11px] text-slate-500">{sp.tagline}</p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Upcoming Future Matches */}
      {upcomingUserFixtures.length > 0 && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-base font-extrabold text-slate-900">Próximos Jogos</h3>
            <button
              type="button"
              onClick={onOpenFutureMatches}
              className="text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap"
            >
              Ver Todos →
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {upcomingUserFixtures.map((fix) => {
              const isHome = fix.homeClubId === userClub.id;
              const opp = room.clubs.find(
                (c) => c.id === (isHome ? fix.awayClubId : fix.homeClubId)
              );
              if (!opp) return null;
              const oppStyle =
                playStylesList.find((s) => s.id === opp.tactics.playStyle)?.name ||
                opp.tactics.playStyle;
              return (
                <button
                  key={fix.id}
                  type="button"
                  onClick={onOpenFutureMatches}
                  className="rounded-xl border border-slate-200/80 bg-slate-50/70 hover:border-emerald-300 hover:bg-emerald-50/30 p-3 text-left transition-colors"
                >
                  <div className="flex items-center justify-between text-[11px] font-bold mb-2">
                    <span className="text-emerald-700">Rodada {fix.round}</span>
                    <span className="text-slate-500 font-mono">{getUpcomingLabel(fix)}</span>
                  </div>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ClubCrest identity={opp.identity} size={30} />
                    <div className="min-w-0">
                      <p className="text-xs font-extrabold text-slate-900 truncate">
                        vs {opp.identity.shortName}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {isHome ? 'Casa' : 'Fora'} ·{' '}
                        {getOpponentStrategyHistoryNote(opp.played).shortLabel}:{' '}
                        {opp.tactics.formation} · {oppStyle}
                      </p>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Quick Access */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-lg font-extrabold text-slate-900">Acesso Rápido</h3>
          {onOpenDemo && (
            <button
              type="button"
              onClick={onOpenDemo}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-xs font-bold text-emerald-800 whitespace-nowrap"
            >
              <PlayCircle className="w-4 h-4" />
              Vídeo: Como Jogar
            </button>
          )}
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          <button
            type="button"
            onClick={() => onNavigateTab('MEU_TIME')}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 text-left hover:border-emerald-300 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <Users className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-900">Escalação & Tática</p>
            <p className="text-xs text-slate-500 mt-0.5">Entrosamento {chemistry.score}% e estilos</p>
          </button>

          <button
            type="button"
            onClick={() => onNavigateTab('JOGOS')}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 text-left hover:border-emerald-300 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <Calendar className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-900">
              Jogos ({room.scheduleMode === 'TRAINING_3MIN' ? '1ª 3m · 1:30' : 'Rodadas'})
            </p>
            <p className="text-xs text-slate-500 mt-0.5">
              Rodada {room.currentRound}/{room.totalRounds}
            </p>
          </button>

          <button
            type="button"
            onClick={() => onOpenSubView('LIBERTADORES')}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 text-left hover:border-amber-300 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
              <Trophy className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-900">Libertadora (G-4)</p>
            <p className="text-xs text-slate-500 mt-0.5">6 Grupos + Mata-Mata</p>
          </button>

          <button
            type="button"
            onClick={() => onOpenSubView('MERCADO')}
            className="bg-white rounded-2xl border border-slate-200/80 p-4 text-left hover:border-emerald-300 transition-colors"
          >
            <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center mb-3">
              <Store className="w-5 h-5" />
            </div>
            <p className="text-sm font-bold text-slate-900">Mercado da Bola</p>
            <p className="text-xs text-slate-500 mt-0.5">
              {marketOpen ? 'Aberto agora' : 'Abre a cada 3 rodadas'}
            </p>
          </button>
        </div>
      </section>

      {/* Leader Bar + Prize CTA */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {leader && (
          <div className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 px-4 py-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                <Flame className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900 truncate">
                  Líder: {leader.identity.shortName} ({leader.points} pts)
                </p>
                <p className="text-xs text-slate-500 truncate">
                  G-4 garante vaga na Libertadora
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('TABELA')}
              className="text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap shrink-0"
            >
              Tabela →
            </button>
          </div>
        )}

        <div className="lg:col-span-6 bg-white border border-emerald-200 rounded-2xl px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-emerald-800 truncate">
              {adminSettings.prizeHeadline}
            </p>
            <p className="text-xs text-slate-500 truncate">
              Prêmio: {adminSettings.prizeButtonValueText}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {adminSettings.whatsappGroupUrl && (
              <a
                href={adminSettings.whatsappGroupUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#25D366] hover:bg-[#20BD5A] text-white font-extrabold text-xs inline-flex items-center gap-1.5 whitespace-nowrap transition-colors"
              >
                <MessageCircle className="w-3.5 h-3.5 fill-current" />
                WhatsApp
              </a>
            )}
            <button
              type="button"
              onClick={onTriggerPrizeCelebration}
              className="min-h-[40px] px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs whitespace-nowrap transition-colors"
            >
              {adminSettings.prizeButtonValueText}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
