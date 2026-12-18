import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Clock,
  Crown,
  FastForward,
  Flame,
  Play,
  ShieldCheck,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { ClubIdentity, LibertadoresMatch, LibertadoresState } from '../types/game';
import { formatTimerSeconds, getGoalDiff } from '../utils/formatters';
import { ClubCrest } from './ClubCrest';

interface LibertadoresViewProps {
  libertadores: LibertadoresState;
  countdownSeconds?: number;
  userQualified?: boolean;
  isMainLayout?: boolean;
  isOnlineRoom?: boolean;
  onGenerateFromRooms: () => void;
  onSimulateGroupRound?: () => void;
  onSimulateGroups: () => void;
  onAdvanceKnockout: () => void;
  onPlayKnockoutMatch?: (match: LibertadoresMatch) => void;
  onOpenDraw?: () => void;
  onBack: () => void;
}

const STAGE_LABELS: Record<string, string> = {
  WAITING_QUALIFIERS: 'Aguardando Classificados',
  GROUPS: 'Fase de Grupos',
  PLAYOFF_16: 'Oitavas de Final',
  QUARTAS: 'Quartas de Final',
  SEMI: 'Semifinal',
  FINAL: 'Grande Final',
  FINISHED: 'Campeão Coroado',
};

function getMatchWinnerSide(m?: LibertadoresMatch): 'HOME' | 'AWAY' | null {
  if (!m || !m.played || m.homeGoals === null || m.awayGoals === null) return null;
  if (m.homeGoals > m.awayGoals) return 'HOME';
  if (m.awayGoals > m.homeGoals) return 'AWAY';
  if (m.penaltyHomeGoals != null && m.penaltyAwayGoals != null) {
    return m.penaltyHomeGoals >= m.penaltyAwayGoals ? 'HOME' : 'AWAY';
  }
  return 'HOME';
}

interface BracketSlotData {
  identity?: ClubIdentity;
  shortName?: string;
  sigla?: string;
  score?: number | null;
  isWinner?: boolean;
  isEliminated?: boolean;
  isUser?: boolean;
  match?: LibertadoresMatch;
}

function getSlotFromMatch(
  match: LibertadoresMatch | undefined,
  side: 'HOME' | 'AWAY',
  userClubIds: Set<string>
): BracketSlotData {
  if (!match) return {};
  const winner = getMatchWinnerSide(match);
  const isHome = side === 'HOME';
  const clubId = isHome ? match.homeClubId : match.awayClubId;
  return {
    identity: isHome ? match.homeIdentity : match.awayIdentity,
    shortName: isHome ? match.homeName : match.awayName,
    sigla: isHome ? match.homeSigla : match.awaySigla,
    score: match.played ? (isHome ? match.homeGoals : match.awayGoals) : null,
    isWinner: winner === side,
    isEliminated: winner !== null && winner !== side,
    isUser: userClubIds.has(clubId),
    match,
  };
}

function getWinnerSlotFromMatch(
  match: LibertadoresMatch | undefined,
  userClubIds: Set<string>
): BracketSlotData {
  const winner = getMatchWinnerSide(match);
  if (!match || !winner) return {};
  return getSlotFromMatch(match, winner, userClubIds);
}

const BracketNodeBox: React.FC<{
  slot: BracketSlotData;
  size?: 'sm' | 'md' | 'lg';
  onClickPlay?: (m: LibertadoresMatch) => void;
}> = ({ slot, size = 'sm', onClickPlay }) => {
  const hasClub = Boolean(slot.identity);
  const canPlay =
    Boolean(onClickPlay && slot.match && !slot.match.played && hasClub);

  const dims =
    size === 'lg'
      ? 'w-[68px] h-[68px]'
      : size === 'md'
      ? 'w-[56px] h-[56px]'
      : 'w-[52px] h-[52px]';

  const crestSize = size === 'lg' ? 38 : size === 'md' ? 32 : 28;

  const Wrapper = canPlay ? 'button' : 'div';

  return (
    <Wrapper
      {...(canPlay
        ? {
            type: 'button' as const,
            onClick: () => slot.match && onClickPlay?.(slot.match),
          }
        : {})}
      title={
        slot.shortName
          ? `${slot.shortName}${slot.score != null ? ` (${slot.score})` : ''}`
          : 'A definir'
      }
      className={`group relative flex flex-col items-center justify-center rounded-xl border transition-all shrink-0 ${dims} ${
        slot.isUser
          ? 'bg-gradient-to-b from-emerald-950/90 to-[#141310] border-emerald-400/80 shadow-[0_0_14px_rgba(16,185,129,0.28)]'
          : slot.isWinner
          ? 'bg-gradient-to-b from-amber-950/70 to-[#141310] border-amber-400/80 shadow-[0_0_14px_rgba(251,191,36,0.22)]'
          : hasClub
          ? 'bg-gradient-to-b from-[#23211D] to-[#12110F] border-amber-300/25'
          : 'bg-gradient-to-b from-[#1A1816] to-[#100F0E] border-amber-200/15'
      } ${slot.isEliminated ? 'opacity-45 grayscale-[40%]' : ''} ${
        canPlay ? 'hover:border-amber-300 hover:scale-105 cursor-pointer' : ''
      }`}
    >
      {hasClub && slot.identity ? (
        <>
          <ClubCrest identity={slot.identity} size={crestSize} />
          <span className="mt-0.5 text-[9px] font-extrabold tracking-tight text-amber-100/90 leading-none truncate max-w-[46px]">
            {slot.sigla || slot.shortName?.slice(0, 3)}
          </span>
          {slot.score != null && (
            <span
              className={`absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-md text-[10px] font-mono font-extrabold tabular-nums flex items-center justify-center border ${
                slot.isWinner
                  ? 'bg-amber-400 text-slate-950 border-amber-200'
                  : 'bg-slate-900 text-slate-200 border-slate-600'
              }`}
            >
              {slot.score}
            </span>
          )}
        </>
      ) : (
        <div className="w-3 h-3 rounded-full border border-amber-300/20 bg-white/[0.02]" />
      )}
    </Wrapper>
  );
};

const GoldenCupTrophySvg: React.FC = () => (
  <svg
    viewBox="0 0 180 260"
    className="w-28 sm:w-36 h-auto drop-shadow-[0_0_26px_rgba(251,191,36,0.42)] select-none"
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="cupGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#FEF08A" />
        <stop offset="38%" stopColor="#F59E0B" />
        <stop offset="72%" stopColor="#D97706" />
        <stop offset="100%" stopColor="#78350F" />
      </linearGradient>
      <linearGradient id="cupSilver" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#CBD5E1" />
        <stop offset="45%" stopColor="#F8FAFC" />
        <stop offset="100%" stopColor="#64748B" />
      </linearGradient>
      <linearGradient id="cupWood" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#451A03" />
        <stop offset="50%" stopColor="#92400E" />
        <stop offset="100%" stopColor="#291202" />
      </linearGradient>
    </defs>

    {/* Top tiny figure finial */}
    <circle cx="90" cy="18" r="5" fill="url(#cupGold)" />
    <path d="M84 24 L96 24 L94 42 L86 42 Z" fill="url(#cupGold)" />
    <rect x="78" y="42" width="24" height="4" rx="2" fill="url(#cupGold)" />

    {/* Handles */}
    <path
      d="M52 72 C34 72, 34 94, 52 94"
      fill="none"
      stroke="url(#cupGold)"
      strokeWidth="6"
      strokeLinecap="round"
    />
    <path
      d="M128 72 C146 72, 146 94, 128 94"
      fill="none"
      stroke="url(#cupGold)"
      strokeWidth="6"
      strokeLinecap="round"
    />

    {/* Sphere bowl */}
    <circle cx="90" cy="84" r="38" fill="url(#cupSilver)" />
    <ellipse cx="90" cy="84" rx="38" ry="11" fill="none" stroke="url(#cupGold)" strokeWidth="4" />
    <path d="M74 52 C68 70, 68 98, 74 116" fill="none" stroke="#F8FAFC" strokeWidth="2.5" opacity="0.7" />

    {/* Stem */}
    <path d="M78 120 L102 120 L95 162 L85 162 Z" fill="url(#cupSilver)" />
    <ellipse cx="90" cy="123" rx="18" ry="5" fill="url(#cupGold)" />
    <ellipse cx="90" cy="162" rx="24" ry="6" fill="url(#cupGold)" />

    {/* Stacked plaque pedestal */}
    <rect x="54" y="168" width="72" height="72" rx="4" fill="url(#cupWood)" />
    <rect x="48" y="238" width="84" height="12" rx="3" fill="#291202" />
    {/* Champion plaques */}
    {[0, 1, 2, 3].map((row) =>
      [0, 1, 2].map((col) => (
        <rect
          key={`${row}-${col}`}
          x={60 + col * 21}
          y={175 + row * 15}
          width="17"
          height="11"
          rx="1.5"
          fill="url(#cupGold)"
          opacity="0.88"
        />
      ))
    )}
  </svg>
);

export const LibertadoresView: React.FC<LibertadoresViewProps> = ({
  libertadores,
  countdownSeconds = 0,
  userQualified = false,
  isMainLayout = false,
  isOnlineRoom = false,
  onGenerateFromRooms,
  onSimulateGroupRound,
  onSimulateGroups,
  onAdvanceKnockout,
  onPlayKnockoutMatch,
  onOpenDraw,
  onBack,
}) => {
  const isInGroupsPhase = libertadores.phase === 'GROUPS';
  const [viewMode, setViewMode] = useState<'BRACKET' | 'GROUPS'>(
    isInGroupsPhase ? 'GROUPS' : 'BRACKET'
  );

  // Auto-switch to the symmetrical bracket as soon as Oitavas begins
  useEffect(() => {
    if (libertadores.phase !== 'GROUPS' && libertadores.phase !== 'WAITING_QUALIFIERS') {
      setViewMode('BRACKET');
    }
  }, [libertadores.phase]);

  const userClubIds = new Set<string>();
  libertadores.groups.forEach((g) =>
    g.entries.forEach((e) => {
      if (e.isUser) userClubIds.add(e.clubId);
    })
  );

  const oitavas = libertadores.knockoutMatches.filter((m) => m.stage === 'PLAYOFF_16');
  const quartas = libertadores.knockoutMatches.filter((m) => m.stage === 'QUARTAS');
  const semis = libertadores.knockoutMatches.filter((m) => m.stage === 'SEMI');
  const finalMatch = libertadores.knockoutMatches.find((m) => m.stage === 'FINAL');

  const activeKnockouts = libertadores.knockoutMatches.filter(
    (m) => m.stage === libertadores.phase
  );
  const allCurrentKnockoutsPlayed =
    activeKnockouts.length > 0 && activeKnockouts.every((m) => m.played);

  const currentGroupRound = libertadores.currentGroupRound ?? 1;
  const userPendingGroupMatches = libertadores.groupMatches.filter(
    (m) => m.isUserMatch && !m.played && (m.round ?? 1) === currentGroupRound
  );
  const userActiveKnockoutMatch = activeKnockouts.find(
    (m) => m.isUserMatch && !m.played
  );

  // Build exact 8-4-2-1 Left and 1-2-4-8 Right slot arrays matching the reference image
  const leftOitavasSlots: BracketSlotData[] = [0, 1, 2, 3].flatMap((idx) => [
    getSlotFromMatch(oitavas[idx], 'HOME', userClubIds),
    getSlotFromMatch(oitavas[idx], 'AWAY', userClubIds),
  ]);
  const rightOitavasSlots: BracketSlotData[] = [4, 5, 6, 7].flatMap((idx) => [
    getSlotFromMatch(oitavas[idx], 'HOME', userClubIds),
    getSlotFromMatch(oitavas[idx], 'AWAY', userClubIds),
  ]);

  const leftQuartasSlots: BracketSlotData[] =
    quartas.length >= 2
      ? [
          getSlotFromMatch(quartas[0], 'HOME', userClubIds),
          getSlotFromMatch(quartas[0], 'AWAY', userClubIds),
          getSlotFromMatch(quartas[1], 'HOME', userClubIds),
          getSlotFromMatch(quartas[1], 'AWAY', userClubIds),
        ]
      : [0, 1, 2, 3].map((idx) => getWinnerSlotFromMatch(oitavas[idx], userClubIds));

  const rightQuartasSlots: BracketSlotData[] =
    quartas.length >= 4
      ? [
          getSlotFromMatch(quartas[2], 'HOME', userClubIds),
          getSlotFromMatch(quartas[2], 'AWAY', userClubIds),
          getSlotFromMatch(quartas[3], 'HOME', userClubIds),
          getSlotFromMatch(quartas[3], 'AWAY', userClubIds),
        ]
      : [4, 5, 6, 7].map((idx) => getWinnerSlotFromMatch(oitavas[idx], userClubIds));

  const leftSemiSlots: BracketSlotData[] =
    semis.length >= 1
      ? [
          getSlotFromMatch(semis[0], 'HOME', userClubIds),
          getSlotFromMatch(semis[0], 'AWAY', userClubIds),
        ]
      : [0, 1].map((idx) => getWinnerSlotFromMatch(quartas[idx], userClubIds));

  const rightSemiSlots: BracketSlotData[] =
    semis.length >= 2
      ? [
          getSlotFromMatch(semis[1], 'HOME', userClubIds),
          getSlotFromMatch(semis[1], 'AWAY', userClubIds),
        ]
      : [2, 3].map((idx) => getWinnerSlotFromMatch(quartas[idx], userClubIds));

  const leftFinalistSlot: BracketSlotData = finalMatch
    ? getSlotFromMatch(finalMatch, 'HOME', userClubIds)
    : getWinnerSlotFromMatch(semis[0], userClubIds);

  const rightFinalistSlot: BracketSlotData = finalMatch
    ? getSlotFromMatch(finalMatch, 'AWAY', userClubIds)
    : getWinnerSlotFromMatch(semis[1], userClubIds);

  const finalWinnerSide = getMatchWinnerSide(finalMatch);

  return (
    <div className="space-y-4 pb-10">
      {/* Compact Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {!isMainLayout && (
            <button
              type="button"
              onClick={onBack}
              className="w-9 h-9 rounded-xl border border-slate-200 hover:bg-slate-50 flex items-center justify-center text-slate-700 shrink-0"
              aria-label="Voltar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          )}
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-emerald-700">
              <span>Copa Libertadora</span>
              <span aria-hidden="true" className="text-slate-300">·</span>
              <span>
                {STAGE_LABELS[libertadores.phase] || libertadores.phase}
                {libertadores.phase === 'GROUPS' ? ` (Rodada ${currentGroupRound}/3)` : ''}
              </span>
              {libertadores.active && libertadores.phase !== 'FINISHED' && (
                <>
                  <span aria-hidden="true" className="text-slate-300">·</span>
                  <span className="inline-flex items-center gap-1 font-mono font-bold text-amber-700 tabular-nums">
                    <Clock className="w-3.5 h-3.5" />
                    {formatTimerSeconds(countdownSeconds)}
                  </span>
                </>
              )}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold text-slate-900">
              Chaveamento &amp; Confrontos
            </h2>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {libertadores.active && (
            <div className="inline-flex items-center gap-1 p-1 bg-slate-100 rounded-xl">
              <button
                type="button"
                onClick={() => setViewMode('BRACKET')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  viewMode === 'BRACKET'
                    ? 'bg-slate-900 text-amber-300 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Chaveamento
              </button>
              <button
                type="button"
                onClick={() => setViewMode('GROUPS')}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                  viewMode === 'GROUPS'
                    ? 'bg-white text-slate-900 shadow-2xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                6 Grupos
              </button>
            </div>
          )}

          {libertadores.active &&
            libertadores.drawCeremony?.mode === 'GROUPS' &&
            (libertadores.drawCeremony.groupsDraw?.length ?? 0) > 0 &&
            onOpenDraw && (
              <button
                type="button"
                onClick={onOpenDraw}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-900 text-xs font-extrabold whitespace-nowrap transition-colors"
              >
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Sorteio dos Grupos
              </button>
            )}

          {!isOnlineRoom && !libertadores.active && (
            <button
              type="button"
              onClick={onGenerateFromRooms}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap"
            >
              <Play className="w-3.5 h-3.5 fill-current" />
              Iniciar Copa Libertadora
            </button>
          )}

          {!isOnlineRoom && libertadores.active && libertadores.phase === 'GROUPS' && (
            <>
              {onSimulateGroupRound && (
                <button
                  type="button"
                  onClick={onSimulateGroupRound}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap"
                >
                  <FastForward className="w-3.5 h-3.5" />
                  Avançar Rodada {currentGroupRound}/3
                </button>
              )}
              <button
                type="button"
                onClick={onSimulateGroups}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-800 text-xs font-bold whitespace-nowrap"
              >
                Ir ao Mata-Mata
              </button>
            </>
          )}

          {!isOnlineRoom &&
            libertadores.active &&
            ['PLAYOFF_16', 'QUARTAS', 'SEMI', 'FINAL'].includes(libertadores.phase) && (
              <button
                type="button"
                onClick={onAdvanceKnockout}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap"
              >
                <FastForward className="w-3.5 h-3.5" />
                {libertadores.phase === 'FINAL' && allCurrentKnockoutsPlayed
                  ? 'Coroar Campeão'
                  : allCurrentKnockoutsPlayed
                  ? 'Avançar Fase'
                  : `Simular ${STAGE_LABELS[libertadores.phase]}`}
              </button>
            )}

          {!isOnlineRoom && libertadores.phase === 'FINISHED' && (
            <button
              type="button"
              onClick={onGenerateFromRooms}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap"
            >
              Nova Edição
            </button>
          )}
        </div>
      </div>

      {/* Playable User Match CTA Strip (Groups or Knockout) */}
      {userActiveKnockoutMatch && onPlayKnockoutMatch && (
        <div className="rounded-2xl bg-gradient-to-r from-[#064E3B] to-[#047857] text-white p-4 flex flex-wrap items-center justify-between gap-3 border border-emerald-400/40">
          <div className="flex items-center gap-3">
            <ClubCrest identity={userActiveKnockoutMatch.homeIdentity} size={32} />
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                Seu Confronto · {STAGE_LABELS[userActiveKnockoutMatch.stage]}
              </p>
              <p className="text-sm font-extrabold">
                {userActiveKnockoutMatch.homeName} × {userActiveKnockoutMatch.awayName}
              </p>
            </div>
            <ClubCrest identity={userActiveKnockoutMatch.awayIdentity} size={32} />
          </div>
          <button
            type="button"
            onClick={() => onPlayKnockoutMatch(userActiveKnockoutMatch)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap"
          >
            <Flame className="w-4 h-4" />
            {userActiveKnockoutMatch.stage === 'FINAL'
              ? 'Jogar Grande Final (2.5D)'
              : 'Jogar Ao Vivo (2.5D)'}
          </button>
        </div>
      )}

      {libertadores.phase === 'GROUPS' &&
        userPendingGroupMatches.length > 0 &&
        onPlayKnockoutMatch && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {userPendingGroupMatches.map((m) => (
              <div
                key={m.id}
                className="bg-white rounded-2xl border border-emerald-300 p-4 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <ClubCrest identity={m.homeIdentity} size={28} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-bold text-emerald-700">
                      {m.groupName} · Rodada {m.round ?? currentGroupRound}/3
                    </p>
                    <p className="text-xs font-extrabold text-slate-900 truncate">
                      {m.homeName} × {m.awayName}
                    </p>
                  </div>
                  <ClubCrest identity={m.awayIdentity} size={28} />
                </div>
                <button
                  type="button"
                  onClick={() => onPlayKnockoutMatch(m)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap shrink-0"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  Jogar (2.5D)
                </button>
              </div>
            ))}
          </div>
        )}

      {/* ============================================================
          SYMMETRICAL CHAVEAMENTO BRACKET (Matches Reference Image)
         ============================================================ */}
      {viewMode === 'BRACKET' && (
        <section className="relative overflow-hidden rounded-3xl bg-[#0B0C0F] text-white border border-amber-400/25 shadow-2xl">
          {/* Warm Gold Stadium Spotlight Behind Trophy */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_36%_55%_at_50%_54%,rgba(245,158,11,0.28),transparent_72%)]"
          />

          <div className="relative px-4 pt-6 pb-7 sm:px-7">
            {/* Header matching reference image */}
            <div className="text-center space-y-1 mb-6">
              <h3 className="text-3xl sm:text-5xl font-black tracking-tight uppercase text-white leading-none">
                CHAVEAMENTO
              </h3>
              <p className="text-[11px] sm:text-xs font-bold tracking-[0.38em] text-amber-300/90 uppercase">
                COPA LIBERTADORA
              </p>
            </div>

            {/* Symmetrical 8-4-2-1 [TROPHY] 1-2-4-8 Bracket Tree */}
            <div className="overflow-x-auto pb-2">
              <div className="min-w-[820px] max-w-[1040px] mx-auto flex items-stretch justify-between gap-2">
                {/* LEFT WING: 8 Oitavas -> 4 Quartas -> 2 Semis -> 1 Finalist */}
                <div className="flex items-stretch flex-1">
                  {/* Col L1: 8 slots */}
                  <div className="flex flex-col justify-between gap-2 py-1">
                    {[0, 1, 2, 3].map((pairIdx) => (
                      <div key={`lo-${pairIdx}`} className="flex items-center">
                        <div className="flex flex-col gap-2">
                          <BracketNodeBox
                            slot={leftOitavasSlots[pairIdx * 2]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                          <BracketNodeBox
                            slot={leftOitavasSlots[pairIdx * 2 + 1]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                        </div>
                        {/* Bracket connector arm to Col L2 */}
                        <div className="w-5 h-[62px] border-y border-r border-amber-300/35 rounded-r-sm" />
                      </div>
                    ))}
                  </div>

                  {/* Col L2: 4 slots */}
                  <div className="flex flex-col justify-around py-1">
                    {[0, 1].map((qIdx) => (
                      <div key={`lq-${qIdx}`} className="flex items-center">
                        <div className="w-3 h-px bg-amber-300/35" />
                        <div className="flex flex-col justify-between gap-[76px]">
                          <BracketNodeBox
                            slot={leftQuartasSlots[qIdx * 2]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                          <BracketNodeBox
                            slot={leftQuartasSlots[qIdx * 2 + 1]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                        </div>
                        <div className="w-5 h-[132px] border-y border-r border-amber-300/35 rounded-r-sm" />
                      </div>
                    ))}
                  </div>

                  {/* Col L3: 2 slots */}
                  <div className="flex flex-col justify-center">
                    <div className="flex items-center">
                      <div className="w-3 h-px bg-amber-300/35" />
                      <div className="flex flex-col justify-between gap-[204px]">
                        <BracketNodeBox
                          slot={leftSemiSlots[0]}
                          size="md"
                          onClickPlay={onPlayKnockoutMatch}
                        />
                        <BracketNodeBox
                          slot={leftSemiSlots[1]}
                          size="md"
                          onClickPlay={onPlayKnockoutMatch}
                        />
                      </div>
                      <div className="w-5 h-[264px] border-y border-r border-amber-300/35 rounded-r-sm" />
                    </div>
                  </div>

                  {/* Col L4: 1 Finalist slot */}
                  <div className="flex items-center">
                    <div className="w-3 h-px bg-amber-300/35" />
                    <BracketNodeBox
                      slot={leftFinalistSlot}
                      size="lg"
                      onClickPlay={onPlayKnockoutMatch}
                    />
                  </div>
                </div>

                {/* CENTER AXIS: GOLDEN CUP TROPHY & GRANDE FINAL */}
                <div className="flex flex-col items-center justify-center px-2 sm:px-4 shrink-0 w-[180px] sm:w-[220px] text-center">
                  <GoldenCupTrophySvg />

                  {finalMatch ? (
                    <div className="mt-3 space-y-2 w-full">
                      {finalMatch.played ? (
                        <div className="rounded-xl bg-black/60 border border-amber-400/50 px-3 py-2">
                          <p className="text-[10px] font-bold uppercase tracking-widest text-amber-300">
                            Placar da Final
                          </p>
                          <p className="text-xl font-black font-mono text-white tabular-nums">
                            {finalMatch.homeGoals} × {finalMatch.awayGoals}
                          </p>
                          {finalMatch.penaltyHomeGoals != null &&
                            finalMatch.penaltyAwayGoals != null && (
                              <p className="text-[10px] font-mono text-amber-300">
                                Pên: {finalMatch.penaltyHomeGoals} × {finalMatch.penaltyAwayGoals}
                              </p>
                            )}
                        </div>
                      ) : (
                        onPlayKnockoutMatch && (
                          <button
                            type="button"
                            onClick={() => onPlayKnockoutMatch(finalMatch)}
                            className="w-full py-2 px-3 rounded-xl bg-gradient-to-r from-amber-400 to-amber-300 hover:from-amber-300 hover:to-amber-200 text-slate-950 text-xs font-extrabold inline-flex items-center justify-center gap-1.5 shadow-lg"
                          >
                            <Flame className="w-3.5 h-3.5 shrink-0" />
                            {finalMatch.isUserMatch
                              ? 'Jogar Final (2.5D)'
                              : 'Assistir Final'}
                          </button>
                        )
                      )}
                    </div>
                  ) : (
                    <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200/75">
                      Grande Final
                    </p>
                  )}
                </div>

                {/* RIGHT WING (MIRRORED): 1 Finalist <- 2 Semis <- 4 Quartas <- 8 Oitavas */}
                <div className="flex items-stretch flex-1 justify-end">
                  {/* Col R4: 1 Finalist slot */}
                  <div className="flex items-center">
                    <BracketNodeBox
                      slot={rightFinalistSlot}
                      size="lg"
                      onClickPlay={onPlayKnockoutMatch}
                    />
                    <div className="w-3 h-px bg-amber-300/35" />
                  </div>

                  {/* Col R3: 2 slots */}
                  <div className="flex flex-col justify-center">
                    <div className="flex items-center">
                      <div className="w-5 h-[264px] border-y border-l border-amber-300/35 rounded-l-sm" />
                      <div className="flex flex-col justify-between gap-[204px]">
                        <BracketNodeBox
                          slot={rightSemiSlots[0]}
                          size="md"
                          onClickPlay={onPlayKnockoutMatch}
                        />
                        <BracketNodeBox
                          slot={rightSemiSlots[1]}
                          size="md"
                          onClickPlay={onPlayKnockoutMatch}
                        />
                      </div>
                      <div className="w-3 h-px bg-amber-300/35" />
                    </div>
                  </div>

                  {/* Col R2: 4 slots */}
                  <div className="flex flex-col justify-around py-1">
                    {[0, 1].map((qIdx) => (
                      <div key={`rq-${qIdx}`} className="flex items-center">
                        <div className="w-5 h-[132px] border-y border-l border-amber-300/35 rounded-l-sm" />
                        <div className="flex flex-col justify-between gap-[76px]">
                          <BracketNodeBox
                            slot={rightQuartasSlots[qIdx * 2]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                          <BracketNodeBox
                            slot={rightQuartasSlots[qIdx * 2 + 1]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                        </div>
                        <div className="w-3 h-px bg-amber-300/35" />
                      </div>
                    ))}
                  </div>

                  {/* Col R1: 8 slots */}
                  <div className="flex flex-col justify-between gap-2 py-1">
                    {[0, 1, 2, 3].map((pairIdx) => (
                      <div key={`ro-${pairIdx}`} className="flex items-center">
                        <div className="w-5 h-[62px] border-y border-l border-amber-300/35 rounded-l-sm" />
                        <div className="flex flex-col gap-2">
                          <BracketNodeBox
                            slot={rightOitavasSlots[pairIdx * 2]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                          <BracketNodeBox
                            slot={rightOitavasSlots[pairIdx * 2 + 1]}
                            onClickPlay={onPlayKnockoutMatch}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            {/* Champion Banner at bottom of bracket */}
            {libertadores.champion && (
              <div className="mt-5 max-w-2xl mx-auto rounded-2xl bg-gradient-to-r from-amber-400/20 via-amber-500/30 to-amber-400/20 border-2 border-amber-300/75 px-5 py-4 flex flex-wrap items-center justify-between gap-4 shadow-[0_0_28px_rgba(251,191,36,0.22)]">
                <div className="flex items-center gap-3.5 min-w-0">
                  <ClubCrest identity={libertadores.champion.identity} size={52} />
                  <div className="min-w-0">
                    <p className="text-[11px] font-extrabold uppercase tracking-wider text-amber-300 inline-flex items-center gap-1.5">
                      <Crown className="w-3.5 h-3.5" />
                      {libertadores.champion.isUser
                        ? 'Título Histórico · Você é Campeão!'
                        : 'Campeão da Copa Libertadora'}
                    </p>
                    <p className="text-lg sm:text-2xl font-black text-white truncate">
                      {libertadores.champion.clubName}
                    </p>
                    {finalMatch && (
                      <p className="text-xs text-amber-100/90 font-mono tabular-nums mt-0.5">
                        Final: {finalMatch.homeSigla} {finalMatch.homeGoals} × {finalMatch.awayGoals}{' '}
                        {finalMatch.awaySigla}
                        {finalMatch.penaltyHomeGoals != null && finalMatch.penaltyAwayGoals != null
                          ? ` (${finalMatch.penaltyHomeGoals}×${finalMatch.penaltyAwayGoals} pên.)`
                          : ''}
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={onGenerateFromRooms}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold whitespace-nowrap transition-colors"
                  >
                    Nova Edição
                  </button>
                  <Trophy className="w-8 h-8 text-amber-300 shrink-0 hidden sm:block" />
                </div>
              </div>
            )}

            {/* Quick Clickable Pending Matchups List under the bracket for easy mobile/desktop launch */}
            {activeKnockouts.length > 0 && libertadores.phase !== 'FINISHED' && (
              <div className="mt-6 pt-5 border-t border-white/10">
                <div className="flex items-center justify-between mb-3">
                  <p className="text-xs font-bold uppercase tracking-wider text-amber-300">
                    Confrontos Atuais · {STAGE_LABELS[libertadores.phase]}
                  </p>
                  <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                    {activeKnockouts.filter((m) => m.played).length}/{activeKnockouts.length} encerrados
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {activeKnockouts.map((m) => {
                    const winner = getMatchWinnerSide(m);
                    return (
                      <div
                        key={m.id}
                        className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 ${
                          m.isUserMatch && !m.played
                            ? 'bg-emerald-950/60 border-emerald-400/60'
                            : 'bg-white/[0.04] border-white/10'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5 text-xs">
                          <div className="flex items-center gap-1.5 min-w-0 flex-1">
                            <ClubCrest identity={m.homeIdentity} size={22} />
                            <span
                              className={`truncate ${
                                winner === 'HOME'
                                  ? 'font-extrabold text-amber-300'
                                  : 'font-semibold text-white'
                              }`}
                            >
                              {m.homeSigla}
                            </span>
                          </div>
                          <span className="px-2 py-0.5 rounded bg-black/50 font-mono text-[11px] font-extrabold text-amber-200 tabular-nums shrink-0">
                            {m.played ? `${m.homeGoals}x${m.awayGoals}` : 'VS'}
                          </span>
                          <div className="flex items-center justify-end gap-1.5 min-w-0 flex-1">
                            <span
                              className={`truncate ${
                                winner === 'AWAY'
                                  ? 'font-extrabold text-amber-300'
                                  : 'font-semibold text-white'
                              }`}
                            >
                              {m.awaySigla}
                            </span>
                            <ClubCrest identity={m.awayIdentity} size={22} />
                          </div>
                        </div>

                        {!m.played && onPlayKnockoutMatch && (
                          <button
                            type="button"
                            onClick={() => onPlayKnockoutMatch(m)}
                            className={`w-full py-1.5 rounded-lg text-[11px] font-extrabold inline-flex items-center justify-center gap-1 transition-colors ${
                              m.isUserMatch || finalWinnerSide === null && m.stage === 'FINAL'
                                ? 'bg-amber-400 hover:bg-amber-300 text-slate-950'
                                : 'bg-white/10 hover:bg-white/20 text-white'
                            }`}
                          >
                            <Play className="w-3 h-3 fill-current" />
                            {m.isUserMatch ? 'Jogar (2.5D)' : 'Assistir'}
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* ============================================================
          6 GROUPS TABLES VIEW
         ============================================================ */}
      {viewMode === 'GROUPS' && libertadores.groups.length > 0 && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0" />
              <div>
                <h3 className="text-base font-extrabold text-slate-900">
                  Classificação dos 6 Grupos
                </h3>
                <p className="text-xs text-slate-500">
                  {userQualified
                    ? 'Seu clube está na disputa · Top 2 + 4 melhores 3ºs vão às Oitavas'
                    : 'Top 2 de cada grupo + 4 melhores 3ºs avançam ao Chaveamento'}
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {libertadores.groups.map((grp) => (
              <div
                key={grp.name}
                className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden shadow-xs"
              >
                <div className="bg-[#065F46] text-white px-4 py-2.5 flex items-center justify-between">
                  <h4 className="text-sm font-extrabold">{grp.name}</h4>
                  <span className="text-[11px] font-bold text-emerald-200">
                    Top 2 · Oitavas
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50/70 text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                        <th className="py-2 pl-4 pr-1 w-9 text-center">#</th>
                        <th className="py-2 px-2">Clube</th>
                        <th className="py-2 px-2 text-center bg-emerald-50/60 text-emerald-900">
                          P
                        </th>
                        <th className="py-2 px-1.5 text-center">J</th>
                        <th className="py-2 px-1.5 text-center">V</th>
                        <th className="py-2 pl-1.5 pr-4 text-center">SG</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {grp.entries.map((entry, idx) => {
                        const qualifies = idx < 2;
                        const sg = entry.goalsFor - entry.goalsAgainst;
                        return (
                          <React.Fragment key={entry.clubId}>
                            <tr
                              className={
                                entry.isUser
                                  ? 'bg-emerald-50/80 font-semibold'
                                  : qualifies
                                  ? 'bg-emerald-50/20'
                                  : ''
                              }
                            >
                              <td className="py-2 pl-4 pr-1 text-center">
                                <span
                                  className={`inline-flex items-center justify-center w-5 h-5 rounded-md text-[11px] font-mono font-extrabold tabular-nums ${
                                    qualifies
                                      ? 'bg-emerald-600 text-white'
                                      : 'bg-slate-100 text-slate-500'
                                  }`}
                                >
                                  {idx + 1}
                                </span>
                              </td>
                              <td className="py-2 px-2">
                                <div className="flex items-center gap-2 min-w-0">
                                  <ClubCrest identity={entry.identity} size={22} />
                                  <div className="min-w-0">
                                    <p className="font-extrabold text-slate-900 truncate">
                                      {entry.shortName}
                                      {entry.isUser ? ' · Você' : ''}
                                    </p>
                                  </div>
                                </div>
                              </td>
                              <td className="py-2 px-2 text-center font-mono font-extrabold text-slate-950 bg-emerald-50/40 tabular-nums">
                                {entry.points}
                              </td>
                              <td className="py-2 px-1.5 text-center font-mono text-slate-600 tabular-nums">
                                {entry.played}
                              </td>
                              <td className="py-2 px-1.5 text-center font-mono text-slate-600 tabular-nums">
                                {entry.wins}
                              </td>
                              <td
                                className={`py-2 pl-1.5 pr-4 text-center font-mono font-bold tabular-nums ${
                                  sg > 0
                                    ? 'text-emerald-700'
                                    : sg < 0
                                    ? 'text-rose-600'
                                    : 'text-slate-500'
                                }`}
                              >
                                {getGoalDiff(entry.goalsFor, entry.goalsAgainst)}
                              </td>
                            </tr>
                            {idx === 1 && grp.entries.length > 2 && (
                              <tr>
                                <td
                                  colSpan={6}
                                  className="h-0.5 bg-emerald-200/80 p-0"
                                  aria-hidden="true"
                                />
                              </tr>
                            )}
                          </React.Fragment>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
};
