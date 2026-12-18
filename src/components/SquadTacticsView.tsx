import React, { useState } from 'react';
import {
  ArrowLeftRight,
  Binoculars,
  Compass,
  Crosshair,
  Dumbbell,
  Flame,
  Shield,
  Sliders,
  Sparkles,
  Tag,
  Wand2,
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
  ManMarkIntensity,
  MarketListing,
  Mentality,
  OpponentTacticalPlan,
  PassingStyle,
  Player,
  PlayerInstructionId,
  PositionGroup,
  PressureLevel,
  ShotInstruction,
  TeamTackleIntensity,
  TeamTactics,
} from '../types/game';
import { autoSetLineup, calcClubOvr, getOvrValuation500M } from '../utils/engine';
import { formatMoneyM, getPositionBadgeColor } from '../utils/formatters';
import {
  PLAYER_INSTRUCTION_CATALOG,
  PLAY_STYLE_INTEL,
  analyzeOpponentClub,
  evaluateSquadChemistry,
  evaluateTacticalMatchup,
  getOpponentStrategyHistoryNote,
  getSignatureStarInstruction,
  resolveEffectivePlayerInstruction,
  suggestIndividualInstructions,
} from '../utils/tacticsCoach';

interface SquadTacticsViewProps {
  club: Club;
  allClubs?: Club[];
  marketListings: MarketListing[];
  startingBudgetM?: number;
  nextOpponent?: Club;
  onUpdateClub: (updater: (c: Club) => Club) => void;
  onListPlayerForSale: (player: Player, priceM: number) => void;
  onInstantSellPlayer?: (player: Player) => void;
  onCancelMarketListing: (listingId: string) => void;
}

type InnerTab = 'LINEUP' | 'INSTRUCTIONS' | 'TACTICS' | 'SCOUT_RIVAL' | 'TRAINING_SCOUTS' | 'SQUAD';

export const SquadTacticsView: React.FC<SquadTacticsViewProps> = ({
  club,
  allClubs,
  marketListings,
  startingBudgetM = 500,
  nextOpponent,
  onUpdateClub,
  onListPlayerForSale,
  onInstantSellPlayer,
  onCancelMarketListing,
}) => {
  const [innerTab, setInnerTab] = useState<InnerTab>('LINEUP');
  const [selectedPitchIndex, setSelectedPitchIndex] = useState<number | null>(null);
  const [selectedBenchOrReserve, setSelectedBenchOrReserve] = useState<{
    source: 'BENCH' | 'RESERVE';
    playerId: string;
  } | null>(null);
  const [studiedClubId, setStudiedClubId] = useState<string>(nextOpponent?.id || '');
  const [scoutPos, setScoutPos] = useState<PositionGroup | 'ALL'>('ALL');
  const [sellingPlayerId, setSellingPlayerId] = useState<string | null>(null);
  const [customPriceInput, setCustomPriceInput] = useState<string>('');
  const [feedback, setFeedback] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 2600);
  };

  const teamSize: 5 | 11 =
    FORMATIONS[club.tactics.formation]?.length === 5 || club.starterIds.length === 5
      ? 5
      : 11;
  const activeFormation = normalizeFormationForTeamSize(club.tactics.formation, teamSize);
  const availableFormations = getFormationsForTeamSize(teamSize);
  const playStylesList = getPlayStylesForTeamSize(teamSize);
  const uiLabels = getTacticalUiLabels(teamSize);
  const formationSlots =
    FORMATIONS[activeFormation] || FORMATIONS[availableFormations[0]];
  const starters = club.starterIds.map((id) => club.players.find((p) => p.id === id));
  const bench = club.benchIds
    .map((id) => club.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  const reserves = club.reserveIds
    .map((id) => club.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  const clubOvr = calcClubOvr(club);
  const chemistry = evaluateSquadChemistry(club);
  const opponentPool = (allClubs || []).filter((c) => c.id !== club.id);
  const studiedOpponent =
    opponentPool.find((c) => c.id === studiedClubId) ||
    nextOpponent ||
    opponentPool[0];
  const matchup = nextOpponent
    ? evaluateTacticalMatchup(club.tactics, nextOpponent.tactics, teamSize, club, nextOpponent)
    : null;
  const studiedMatchup = studiedOpponent
    ? evaluateTacticalMatchup(
        club.tactics,
        studiedOpponent.tactics,
        teamSize,
        club,
        studiedOpponent
      )
    : null;
  const scoutReport = studiedOpponent
    ? analyzeOpponentClub(club, studiedOpponent, teamSize)
    : null;

  const activeOppPlan: OpponentTacticalPlan = club.tactics.opponentPlan || {};
  const ownOutfieldStarters = starters
    .filter((p): p is Player => Boolean(p))
    .filter((p) => p.position !== 'GOL');

  const handleSwapWithPitch = (
    targetPlayerId: string,
    sourceList: 'BENCH' | 'RESERVE',
    pitchIdxOverride?: number
  ) => {
    const pitchIdx = pitchIdxOverride ?? selectedPitchIndex;
    if (pitchIdx === null) return;
    const starterId = club.starterIds[pitchIdx];
    if (!starterId) return;
    const targetPlayer = club.players.find((p) => p.id === targetPlayerId);
    if (!targetPlayer) return;

    const targetSlot = formationSlots[pitchIdx];
    if (!targetSlot) return;

    if (!canPlayerPlaySlot(targetPlayer, targetSlot, pitchIdx)) {
      const slotDisplay = getSlotDisplayLabel(targetSlot, teamSize);
      if (pitchIdx === 0 || targetSlot.label === 'GOL') {
        showToast('Goleiro só joga de Goleiro (GOL)!');
      } else if (targetPlayer.position === 'GOL') {
        showToast('Goleiro reserva só pode entrar na vaga GOL!');
      } else if (targetSlot.label === 'ZAG') {
        showToast(`A posição ${slotDisplay} aceita apenas defensores de origem ZAG (${targetPlayer.shortName} é ${targetPlayer.position})!`);
      } else if (targetPlayer.position === 'ZAG') {
        showToast(`Zagueiro só joga de ZAG/FIXO! Não pode atuar como ${slotDisplay}.`);
      } else {
        const playable = getPlayerPlayablePositions(targetPlayer).join('/');
        showToast(`${targetPlayer.shortName} (${playable}) não atua na posição ${slotDisplay}!`);
      }
      return;
    }

    onUpdateClub((prev) => {
      const nextStarters = [...prev.starterIds];
      nextStarters[pitchIdx] = targetPlayerId;

      const nextBench =
        sourceList === 'BENCH'
          ? prev.benchIds.map((id) => (id === targetPlayerId ? starterId : id))
          : [...prev.benchIds];

      const nextReserves =
        sourceList === 'RESERVE'
          ? prev.reserveIds.map((id) => (id === targetPlayerId ? starterId : id))
          : [...prev.reserveIds];

      return {
        ...prev,
        starterIds: nextStarters,
        benchIds: nextBench,
        reserveIds: nextReserves,
      };
    });

    setSelectedPitchIndex(null);
    setSelectedBenchOrReserve(null);
    showToast('Substituição aplicada na escalação!');
  };

  const handleSelectOrSwapBenchReserve = (
    playerId: string,
    sourceList: 'BENCH' | 'RESERVE'
  ) => {
    if (selectedPitchIndex !== null) {
      handleSwapWithPitch(playerId, sourceList);
      return;
    }

    if (!selectedBenchOrReserve) {
      setSelectedBenchOrReserve({ source: sourceList, playerId });
      return;
    }

    if (selectedBenchOrReserve.playerId === playerId) {
      setSelectedBenchOrReserve(null);
      return;
    }

    if (selectedBenchOrReserve.source === sourceList) {
      setSelectedBenchOrReserve({ source: sourceList, playerId });
      return;
    }

    const benchPlayerId =
      sourceList === 'BENCH' ? playerId : selectedBenchOrReserve.playerId;
    const reservePlayerId =
      sourceList === 'RESERVE' ? playerId : selectedBenchOrReserve.playerId;

    onUpdateClub((prev) => ({
      ...prev,
      benchIds: prev.benchIds.map((id) => (id === benchPlayerId ? reservePlayerId : id)),
      reserveIds: prev.reserveIds.map((id) =>
        id === reservePlayerId ? benchPlayerId : id
      ),
    }));

    const benchPlayer = club.players.find((p) => p.id === benchPlayerId);
    const reservePlayer = club.players.find((p) => p.id === reservePlayerId);
    setSelectedBenchOrReserve(null);
    showToast(
      `Troca aplicada: ${reservePlayer?.shortName || 'Suplente'} entrou no banco no lugar de ${benchPlayer?.shortName || 'Reserva'}!`
    );
  };

  const handleAutoLineup = (formation?: FormationId) => {
    const targetFormation = formation ?? club.tactics.formation;
    const lineup = autoSetLineup(club.players, targetFormation);
    onUpdateClub((prev) => ({
      ...prev,
      ...lineup,
      tactics: { ...prev.tactics, formation: targetFormation },
    }));
    setSelectedPitchIndex(null);
    setSelectedBenchOrReserve(null);
    showToast(`Escalação otimizada para ${targetFormation}!`);
  };

  const handleUpdateTactics = (patch: Partial<TeamTactics>) => {
    onUpdateClub((prev) => ({
      ...prev,
      tactics: { ...prev.tactics, ...patch },
    }));
  };

  const activeInstructionsMap = club.tactics.playerInstructions || {};
  const activeInstructionCount = starters.filter(
    (p) => Boolean(p && activeInstructionsMap[p.id] && activeInstructionsMap[p.id] !== 'NONE')
  ).length;

  const handleSetPlayerInstruction = (playerId: string, instruction: PlayerInstructionId) => {
    onUpdateClub((prev) => {
      const nextMap = { ...(prev.tactics.playerInstructions || {}) };
      if (instruction === 'NONE') {
        delete nextMap[playerId];
      } else {
        nextMap[playerId] = instruction;
      }
      return {
        ...prev,
        tactics: {
          ...prev.tactics,
          playerInstructions: nextMap,
        },
      };
    });
  };

  const handleUpdateOpponentPlan = (patch: Partial<OpponentTacticalPlan>) => {
    onUpdateClub((prev) => ({
      ...prev,
      tactics: {
        ...prev.tactics,
        opponentPlan: {
          ...(prev.tactics.opponentPlan || {}),
          ...patch,
        },
      },
    }));
  };

  const handleSetTargetRule = (
    targetPlayerId: string,
    mode: 'FREE' | 'PRESS' | 'HARD',
    preferredMarkerId?: string | null
  ) => {
    onUpdateClub((prev) => {
      const currentPlan = prev.tactics.opponentPlan || {};
      const existingMarks = [...(currentPlan.manMarks || [])];
      const existingHardIds = new Set(currentPlan.hardTacklePlayerIds || []);
      const existingRule = existingMarks.find((m) => m.targetPlayerId === targetPlayerId);

      if (mode === 'FREE') {
        existingHardIds.delete(targetPlayerId);
        return {
          ...prev,
          tactics: {
            ...prev.tactics,
            opponentPlan: {
              ...currentPlan,
              manMarks: existingMarks.filter((m) => m.targetPlayerId !== targetPlayerId),
              hardTacklePlayerIds: Array.from(existingHardIds),
            },
          },
        };
      }

      const markerId =
        preferredMarkerId ||
        existingRule?.markerPlayerId ||
        ownOutfieldStarters.find((p) => !existingMarks.some((m) => m.markerPlayerId === p.id))?.id ||
        ownOutfieldStarters[0]?.id;

      const intensity: ManMarkIntensity = mode === 'HARD' ? 'HARD_TACKLE' : 'PRESS_ALL_GAME';

      if (mode === 'HARD') {
        existingHardIds.add(targetPlayerId);
      } else {
        existingHardIds.delete(targetPlayerId);
      }

      let nextMarks = existingMarks.filter((m) => m.targetPlayerId !== targetPlayerId);
      if (markerId) {
        // Ensure a single player isn't assigned to double-mark two different opponents at once
        nextMarks = nextMarks.filter((m) => m.markerPlayerId !== markerId);
        nextMarks.push({
          markerPlayerId: markerId,
          targetPlayerId,
          intensity,
        });
      }

      return {
        ...prev,
        tactics: {
          ...prev.tactics,
          opponentPlan: {
            ...currentPlan,
            manMarks: nextMarks,
            hardTacklePlayerIds: Array.from(existingHardIds),
          },
        },
      };
    });
  };

  const handleTrainPlayer = (player: Player) => {
    if ((player.trainingRoundsLeft ?? 0) > 0) {
      showToast(
        `${player.shortName} já está em treino (${player.trainingRoundsLeft} rodada(s) restante(s)).`
      );
      return;
    }
    if (player.ovr >= 96) {
      showToast(`${player.shortName} já atingiu o OVR máximo (96).`);
      return;
    }
    const cost = Math.max(7, Math.round((player.ovr - 65) * 0.68));
    if (club.trainedThisRound >= 3) {
      showToast('Limite de 3 treinos por rodada atingido.');
      return;
    }
    if (club.budgetM < cost) {
      showToast(`Caixa insuficiente (precisa de ${formatMoneyM(cost)}).`);
      return;
    }

    onUpdateClub((prev) => ({
      ...prev,
      budgetM: prev.budgetM - cost,
      trainedThisRound: prev.trainedThisRound + 1,
      players: prev.players.map((p) => {
        if (p.id !== player.id) return p;
        return {
          ...p,
          energy: Math.max(70, p.energy - 5),
          trainingRoundsLeft: 5,
          trainingTotalRounds: 5,
          trainingPendingOvrBoost: 1,
        };
      }),
    }));
    showToast(
      `${player.shortName} iniciou treino de 5 rodadas para ganhar +1 OVR (-${formatMoneyM(cost)})!`
    );
  };

  const handleHireScout = (tier: 'REGIONAL' | 'NACIONAL' | 'INTERNACIONAL') => {
    const costM = tier === 'INTERNACIONAL' ? 24 : tier === 'NACIONAL' ? 15 : 9;
    const rounds = tier === 'INTERNACIONAL' ? 3 : tier === 'NACIONAL' ? 2 : 1;
    const names = {
      REGIONAL: 'Olheiro Regional Brasil',
      NACIONAL: 'Olheiro Série A Nacional',
      INTERNACIONAL: 'Olheiro Elite Sul-Americano',
    };

    if (club.budgetM < costM) {
      showToast(`Caixa insuficiente para contratar olheiro (${formatMoneyM(costM)}).`);
      return;
    }

    onUpdateClub((prev) => ({
      ...prev,
      budgetM: prev.budgetM - costM,
      scouts: [
        ...prev.scouts,
        {
          id: `sc_${Date.now()}`,
          scoutName: names[tier],
          tier,
          costM,
          roundsRemaining: rounds,
          totalRounds: rounds,
          targetPosition: scoutPos,
          completed: false,
        },
      ],
    }));
    showToast(`${names[tier]} enviado! Retorno em ${rounds} rodada(s).`);
  };

  return (
    <div className="space-y-5">
      {/* Header & Sub-tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-emerald-700 tabular-nums">
            Força OVR {clubOvr} · Entrosamento {chemistry.score}% ({chemistry.label}) ·{' '}
            {club.players.length} atletas
          </p>
          <h2 className="text-2xl font-extrabold text-slate-900">Meu Time & Táticas</h2>
        </div>

        <div className="flex items-center gap-1 p-1 bg-white border border-slate-200/80 rounded-xl overflow-x-auto">
          {(
            [
              {
                id: 'LINEUP',
                label: teamSize === 5 ? 'Escalação Futsal' : 'Escalação',
              },
              {
                id: 'INSTRUCTIONS',
                label:
                  activeInstructionCount > 0
                    ? `Instruções (${activeInstructionCount})`
                    : 'Instruções',
              },
              {
                id: 'TACTICS',
                label: teamSize === 5 ? 'Estratégias' : 'Estilos & Tática',
              },
              { id: 'SCOUT_RIVAL', label: 'Plano Anti-Rival' },
              { id: 'TRAINING_SCOUTS', label: 'Treino & Base' },
              { id: 'SQUAD', label: 'Elenco' },
            ] as { id: InnerTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setInnerTab(t.id)}
              className={`min-h-[38px] px-3.5 py-1.5 rounded-lg text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                innerTab === t.id
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-emerald-700 hover:bg-emerald-50/70'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {feedback && (
        <div className="px-4 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-sm font-semibold text-emerald-800">
          {feedback}
        </div>
      )}

      {innerTab === 'LINEUP' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Pitch */}
          <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <label htmlFor="formation-select" className="text-xs font-semibold text-slate-500">
                  Formação:
                </label>
                <select
                  id="formation-select"
                  value={activeFormation}
                  onChange={(e) => handleAutoLineup(e.target.value as FormationId)}
                  className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
                >
                  {availableFormations.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => handleAutoLineup()}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Auto Escalar
              </button>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-bold text-slate-800 tabular-nums">
                Química Tática: <strong className="text-emerald-700">{chemistry.score}%</strong> ·{' '}
                {chemistry.label}
              </span>
              <span className="text-slate-600 truncate">
                {chemistry.issues[0] || chemistry.strengths[0] || 'Elenco pronto para entrar em campo'}
              </span>
            </div>

            {/* Tactical Pitch / Futsal Court Visual */}
            <div
              className={`relative w-full aspect-[4/5] sm:aspect-[10/11] rounded-2xl overflow-hidden border-4 select-none ${
                teamSize === 5
                  ? 'bg-gradient-to-b from-[#1e40af] via-[#1d4ed8] to-[#1e3a8a] border-slate-900/70'
                  : 'bg-gradient-to-b from-[#047857] via-[#065F46] to-[#064E3B] border-emerald-900/40'
              }`}
            >
              {teamSize === 5 ? (
                <svg
                  viewBox="0 0 100 110"
                  preserveAspectRatio="none"
                  className="absolute inset-0 w-full h-full pointer-events-none"
                >
                  {/* Court border */}
                  <rect
                    x="4"
                    y="4"
                    width="92"
                    height="102"
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="0.7"
                  />
                  {/* Halfway line & Futsal center circle */}
                  <line x1="4" y1="55" x2="96" y2="55" stroke="rgba(255,255,255,0.45)" strokeWidth="0.65" />
                  <circle cx="50" cy="55" r="8.5" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.65" />
                  <circle cx="50" cy="55" r="1.1" fill="rgba(255,255,255,0.75)" />
                  {/* Top 6m Semicircle D-arc, 6m dot & 10m dot */}
                  <path d="M 24 4 A 26 16 0 0 0 76 4" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="0.7" />
                  <circle cx="50" cy="19.5" r="0.9" fill="rgba(255,255,255,0.8)" />
                  <circle cx="50" cy="29" r="0.9" fill="#fde047" />
                  {/* Bottom 6m Semicircle D-arc, 6m dot & 10m dot */}
                  <path d="M 24 106 A 26 16 0 0 1 76 106" fill="none" stroke="rgba(255,255,255,0.5)" strokeWidth="0.7" />
                  <circle cx="50" cy="90.5" r="0.9" fill="rgba(255,255,255,0.8)" />
                  <circle cx="50" cy="81" r="0.9" fill="#fde047" />
                  {/* Top & Bottom Futsal Goals */}
                  <rect x="41" y="1" width="18" height="3" fill="rgba(15,23,42,0.4)" stroke="rgba(255,255,255,0.85)" strokeWidth="0.7" />
                  <rect x="41" y="106" width="18" height="3" fill="rgba(15,23,42,0.4)" stroke="rgba(255,255,255,0.85)" strokeWidth="0.7" />
                  {/* Corner quadrants & 5m sub zone ticks */}
                  <path d="M 4 7.5 A 3.5 3.5 0 0 0 7.5 4" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                  <path d="M 92.5 4 A 3.5 3.5 0 0 0 96 7.5" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                  <path d="M 4 102.5 A 3.5 3.5 0 0 1 7.5 106" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                  <path d="M 92.5 106 A 3.5 3.5 0 0 1 96 102.5" fill="none" stroke="rgba(255,255,255,0.45)" strokeWidth="0.6" />
                  <line x1="2.2" y1="43" x2="5.8" y2="43" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
                  <line x1="2.2" y1="50" x2="5.8" y2="50" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
                  <line x1="2.2" y1="60" x2="5.8" y2="60" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
                  <line x1="2.2" y1="67" x2="5.8" y2="67" stroke="rgba(255,255,255,0.6)" strokeWidth="0.6" />
                </svg>
              ) : (
                <>
                  {/* 11v11 Pitch markings */}
                  <div className="absolute inset-3 border border-white/25 rounded-lg pointer-events-none" />
                  <div className="absolute top-1/2 left-3 right-3 h-px bg-white/25 pointer-events-none" />
                  <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-24 h-24 rounded-full border border-white/25 pointer-events-none" />
                  <div className="absolute top-3 left-1/2 -translate-x-1/2 w-40 h-14 border border-t-0 border-white/25 pointer-events-none" />
                  <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-40 h-14 border border-b-0 border-white/25 pointer-events-none" />
                </>
              )}

              {formationSlots.map((slot, idx) => {
                const player = starters[idx];
                const isSelected = selectedPitchIndex === idx;
                const slotRoleLabel = getSlotDisplayLabel(slot, teamSize);
                const assignedInstId = player ? activeInstructionsMap[player.id] : undefined;
                const hasCustomInst = Boolean(assignedInstId && assignedInstId !== 'NONE');
                const resolvedInst =
                  player && hasCustomInst
                    ? resolveEffectivePlayerInstruction(player, assignedInstId)
                    : null;
                return (
                  <button
                    key={`${slot.label}-${idx}`}
                    type="button"
                    onClick={() => {
                      if (selectedBenchOrReserve) {
                        handleSwapWithPitch(
                          selectedBenchOrReserve.playerId,
                          selectedBenchOrReserve.source,
                          idx
                        );
                        return;
                      }
                      setSelectedPitchIndex(isSelected ? null : idx);
                    }}
                    style={{ left: `${slot.x}%`, top: `${slot.y}%` }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center group focus:outline-none`}
                  >
                    <div
                      className={`relative w-12 h-12 sm:w-14 sm:h-14 rounded-full flex flex-col items-center justify-center border-2 transition-transform shadow-md ${
                        isSelected
                          ? 'bg-amber-400 text-slate-950 border-white scale-110 ring-4 ring-amber-300/40'
                          : teamSize === 5
                          ? 'bg-slate-950/90 text-white border-white/95 group-hover:scale-105'
                          : 'bg-[#064E3B]/90 text-white border-white/90 group-hover:scale-105'
                      }`}
                    >
                      <span className="text-sm font-extrabold font-mono leading-none tabular-nums">
                        {player ? player.ovr : '--'}
                      </span>
                      <span className="text-[9.5px] font-bold opacity-90 leading-none mt-0.5">
                        {teamSize === 5 ? slotRoleLabel : player ? player.position : slot.label}
                      </span>
                      {hasCustomInst && (
                        <span
                          title={resolvedInst?.label}
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-amber-400 text-slate-950 border border-white flex items-center justify-center text-[9px] font-black shadow"
                        >
                          {assignedInstId === 'SIGNATURE_STAR' ? '★' : '!'}
                        </span>
                      )}
                    </div>
                    <span className="mt-1 px-2 py-0.5 rounded bg-slate-950/85 text-white text-[11px] font-bold whitespace-nowrap max-w-[84px] truncate">
                      {player ? player.shortName : 'Vago'}
                    </span>
                    {resolvedInst && (
                      <span className="mt-0.5 px-1.5 py-0.5 rounded bg-amber-400/95 text-slate-950 text-[8.5px] font-black leading-none whitespace-nowrap max-w-[90px] truncate shadow-xs">
                        {resolvedInst.shortTag}
                      </span>
                    )}
                    {player && (
                      <div className="w-10 h-1 rounded-full bg-slate-900/70 mt-0.5 overflow-hidden">
                        <div
                          className="h-full bg-emerald-400"
                          style={{ width: `${player.energy}%` }}
                        />
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {selectedPitchIndex !== null && starters[selectedPitchIndex] && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                <div>
                  <span className="font-extrabold text-amber-950">
                    Ordem de {starters[selectedPitchIndex]!.shortName}:{' '}
                  </span>
                  <span className="font-semibold text-amber-900">
                    {
                      resolveEffectivePlayerInstruction(
                        starters[selectedPitchIndex]!,
                        activeInstructionsMap[starters[selectedPitchIndex]!.id]
                      ).label
                    }
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setInnerTab('INSTRUCTIONS')}
                  className="px-3 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-slate-950 font-extrabold text-[11px] inline-flex items-center gap-1"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  Editar Instruções
                </button>
              </div>
            )}
          </div>

          {/* Bench & Reserves */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-extrabold text-slate-900">Banco de Reservas</h3>
              <span className="text-xs font-bold text-emerald-700">
                {bench.length} disponíveis
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {selectedPitchIndex !== null && formationSlots[selectedPitchIndex]
                ? `Vaga selecionada: ${getSlotDisplayLabel(formationSlots[selectedPitchIndex], teamSize)} (${starters[selectedPitchIndex]?.shortName || 'Vago'}). Toque em um jogador compatível abaixo:`
                : selectedBenchOrReserve
                ? selectedBenchOrReserve.source === 'BENCH'
                  ? `Reserva selecionado: ${bench.find((b) => b.id === selectedBenchOrReserve.playerId)?.shortName || 'Reserva'}. Toque em um Suplente abaixo (ou titular ${teamSize === 5 ? 'na quadra' : 'no campo'}) para trocar.`
                  : `Suplente selecionado: ${reserves.find((r) => r.id === selectedBenchOrReserve.playerId)?.shortName || 'Suplente'}. Toque em um Reserva acima (ou titular ${teamSize === 5 ? 'na quadra' : 'no campo'}) para trocar.`
                : `Toque em um titular ${teamSize === 5 ? 'na quadra' : 'no campo'} para trocar com reserva/suplente, ou toque em um reserva e em um suplente para trocar entre si.`}
            </p>

            <div className="space-y-2.5">
              {bench.map((p) => {
                const selectedSlot =
                  selectedPitchIndex !== null ? formationSlots[selectedPitchIndex] : undefined;
                const isCompatible =
                  selectedSlot && selectedPitchIndex !== null
                    ? canPlayerPlaySlot(p, selectedSlot, selectedPitchIndex)
                    : true;
                const isSelectedBench =
                  selectedBenchOrReserve?.source === 'BENCH' &&
                  selectedBenchOrReserve.playerId === p.id;
                const isSwapTargetFromReserve = selectedBenchOrReserve?.source === 'RESERVE';
                const playable = getPlayerPlayablePositions(p);

                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectOrSwapBenchReserve(p.id, 'BENCH')}
                    className={`w-full flex items-center justify-between gap-3 p-3 rounded-xl border text-left transition-colors ${
                      selectedPitchIndex !== null
                        ? isCompatible
                          ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 cursor-pointer'
                          : 'border-slate-200 bg-slate-50/80 opacity-60 cursor-not-allowed'
                        : isSelectedBench
                        ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/50'
                        : isSwapTargetFromReserve
                        ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 cursor-pointer'
                        : 'border-slate-200/80 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div
                        className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 ${getPositionBadgeColor(
                          p.position
                        )}`}
                      >
                        <span className="text-sm font-extrabold font-mono leading-none tabular-nums">
                          {p.ovr}
                        </span>
                        <span className="text-[10px] font-bold leading-none mt-0.5">
                          {p.position}
                        </span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-900 truncate">{p.name}</p>
                        <p className="text-xs text-slate-500 truncate">
                          Energia {p.energy}%
                          {playable.length > 1 ? ` · Faz ${playable.slice(1).join('/')}` : ''}
                        </p>
                      </div>
                    </div>
                    {selectedPitchIndex !== null && !isCompatible ? (
                      <span className="text-[10px] font-bold text-rose-600 shrink-0">
                        {p.position === 'ZAG'
                          ? 'Só ZAG'
                          : p.position === 'GOL'
                          ? 'Só GOL'
                          : 'Incompatível'}
                      </span>
                    ) : isSelectedBench ? (
                      <span className="text-[10px] font-extrabold text-emerald-700 shrink-0">
                        Selecionado
                      </span>
                    ) : (
                      <ArrowLeftRight className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {reserves.length > 0 && (
              <div className="pt-3 border-t border-slate-100 space-y-2">
                <p className="text-xs font-bold text-slate-500">
                  Suplentes ({reserves.length}) · toque para trocar com o banco
                </p>
                <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                  {reserves.map((p) => {
                    const selectedSlot =
                      selectedPitchIndex !== null ? formationSlots[selectedPitchIndex] : undefined;
                    const isCompatible =
                      selectedSlot && selectedPitchIndex !== null
                        ? canPlayerPlaySlot(p, selectedSlot, selectedPitchIndex)
                        : true;
                    const isSelectedReserve =
                      selectedBenchOrReserve?.source === 'RESERVE' &&
                      selectedBenchOrReserve.playerId === p.id;
                    const isSwapTargetFromBench = selectedBenchOrReserve?.source === 'BENCH';
                    const playable = getPlayerPlayablePositions(p);

                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => handleSelectOrSwapBenchReserve(p.id, 'RESERVE')}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-left transition-colors ${
                          selectedPitchIndex !== null
                            ? isCompatible
                              ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50'
                              : 'border-slate-200/70 bg-slate-50 opacity-55 cursor-not-allowed'
                            : isSelectedReserve
                            ? 'border-emerald-500 bg-emerald-50 ring-2 ring-emerald-400/50'
                            : isSwapTargetFromBench
                            ? 'border-emerald-300 bg-emerald-50/40 hover:bg-emerald-50 cursor-pointer'
                            : 'border-slate-200/70 hover:bg-slate-50'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono text-xs font-bold text-slate-700 w-6">
                            {p.ovr}
                          </span>
                          <span className="text-xs font-semibold text-slate-500 w-8">
                            {p.position}
                          </span>
                          <span className="text-xs font-bold text-slate-900 truncate">
                            {p.name}
                          </span>
                          {playable.length > 1 && (
                            <span className="text-[10px] font-semibold text-emerald-700 shrink-0">
                              ({playable.slice(1).join('/')})
                            </span>
                          )}
                        </div>
                        <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {innerTab === 'INSTRUCTIONS' && (
        <div className="space-y-5">
          {/* Header Hero Banner */}
          <div className="bg-white border border-emerald-200 rounded-2xl overflow-hidden shadow-xs">
            <div className="bg-gradient-to-r from-[#064E3B] to-[#047857] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-emerald-200 inline-flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  Ordens Individuais Pré-Jogo
                </p>
                <h3 className="text-xl font-extrabold mt-0.5">
                  Personalize Cada Jogador & Ative o Modo Craque
                </h3>
                <p className="text-xs text-emerald-100 mt-1 max-w-2xl">
                  Defina antes da partida quem fica na frente sem voltar, quem espera na área de cabeça (ex: Haaland), quem infiltra em velocidade (ex: Mbappé), quem quebra na marcação ou chuta mais.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const preset = suggestIndividualInstructions(club);
                    handleUpdateTactics({ playerInstructions: preset });
                    showToast(
                      `Instruções inteligentes & Modo Craque ativados para ${Object.keys(preset).length} titulares!`
                    );
                  }}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap"
                >
                  <Wand2 className="w-4 h-4" />
                  Sugerir Ideais + Craques
                </button>
                {activeInstructionCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      handleUpdateTactics({ playerInstructions: {} });
                      showToast('Todas as instruções individuais voltaram ao padrão.');
                    }}
                    className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white font-bold text-xs transition-colors whitespace-nowrap"
                  >
                    Limpar ({activeInstructionCount})
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Starter Cards Ordered Attack -> Defense */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {starters
              .map((player, slotIdx) => ({ player, slot: formationSlots[slotIdx], slotIdx }))
              .filter((item): item is { player: Player; slot: (typeof formationSlots)[number]; slotIdx: number } =>
                Boolean(item.player)
              )
              .reverse()
              .map(({ player, slot }) => {
                const currentId: PlayerInstructionId = activeInstructionsMap[player.id] || 'NONE';
                const starSig = getSignatureStarInstruction(player);
                const resolved = resolveEffectivePlayerInstruction(player, currentId);
                const slotLabel = slot ? getSlotDisplayLabel(slot, teamSize) : player.position;

                // Contextual quick instructions depending on player role (still allows full list!)
                const isAttacker = ['ATA', 'PE', 'PD'].includes(player.position);
                const isMid = ['MEI', 'MC'].includes(player.position);
                const isDef = ['ZAG', 'VOL', 'LE', 'LD'].includes(player.position);
                const orderedOptions = PLAYER_INSTRUCTION_CATALOG.filter((opt) => {
                  if (opt.id === 'NONE' || opt.id === 'SIGNATURE_STAR') return false;
                  if (player.position === 'GOL') return false;
                  if (isAttacker) {
                    return [
                      'FICAR_NO_ATAQUE',
                      'ESPERAR_NA_AREA',
                      'INFILTRAR_VELOCIDADE',
                      'CHUTAR_MAIS',
                      'ARMADOR_LIVRE',
                    ].includes(opt.id);
                  }
                  if (isMid) {
                    return [
                      'CHUTAR_MAIS',
                      'ARMADOR_LIVRE',
                      'INFILTRAR_VELOCIDADE',
                      'APOIO_OFENSIVO',
                      'MARCACAO_CERRADA',
                      'QUEBRAR_NA_MARCACAO',
                      'GUARDAR_POSICAO',
                    ].includes(opt.id);
                  }
                  if (isDef) {
                    return [
                      'QUEBRAR_NA_MARCACAO',
                      'MARCACAO_CERRADA',
                      'GUARDAR_POSICAO',
                      'APOIO_OFENSIVO',
                      'CHUTAR_MAIS',
                    ].includes(opt.id);
                  }
                  return true;
                });

                const boostTags: string[] = [];
                if (resolved.velBoost) boostTags.push(`+${resolved.velBoost} VEL`);
                if (resolved.finBoost) boostTags.push(`+${resolved.finBoost} FIN`);
                if (resolved.pasBoost) boostTags.push(`+${resolved.pasBoost} PAS`);
                if (resolved.driBoost) boostTags.push(`+${resolved.driBoost} DRI`);
                if (resolved.defBoost) boostTags.push(`+${resolved.defBoost} DEF`);
                if (resolved.fisBoost) boostTags.push(`+${resolved.fisBoost} FIS`);
                if (resolved.stayForward) boostTags.push('Não volta p/ marcar');
                if (resolved.campInBox) boostTags.push('Espera na área');
                if (resolved.infiltrateSpeed) boostTags.push('Ataca costas');
                if (resolved.shootMore) boostTags.push('Chuta mais');
                if (resolved.tackleHard) boostTags.push('Chegada dura');
                if (resolved.tightMark) boostTags.push('Cola no rival');
                if (resolved.holdPosition) boostTags.push('Guarda posição');

                return (
                  <div
                    key={player.id}
                    className={`rounded-2xl border p-4 space-y-3 bg-white transition-colors ${
                      currentId === 'SIGNATURE_STAR'
                        ? 'border-amber-400 ring-1 ring-amber-300/60 shadow-xs'
                        : currentId !== 'NONE'
                        ? 'border-emerald-400 ring-1 ring-emerald-200'
                        : 'border-slate-200/80'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 ${getPositionBadgeColor(
                            player.position
                          )}`}
                        >
                          <span className="text-sm font-extrabold font-mono leading-none tabular-nums">
                            {player.ovr}
                          </span>
                          <span className="text-[10px] font-bold leading-none mt-0.5">
                            {slotLabel}
                          </span>
                        </div>
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <p className="text-sm font-extrabold text-slate-900 truncate">
                              {player.name}
                            </p>
                            {starSig.isNamedStar && (
                              <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 text-[10px] font-black">
                                ⭐ CRAQUE
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] font-mono text-slate-500 tabular-nums mt-0.5">
                            VEL {player.stats.vel} · FIN {player.stats.fin} · PAS {player.stats.pas} · DRI {player.stats.dri} · DEF {player.stats.def} · FIS {player.stats.fis}
                          </p>
                        </div>
                      </div>

                      {currentId !== 'NONE' && (
                        <button
                          type="button"
                          onClick={() => handleSetPlayerInstruction(player.id, 'NONE')}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[11px] font-bold shrink-0"
                        >
                          Padrão
                        </button>
                      )}
                    </div>

                    {/* Signature Star Ability Card */}
                    <button
                      type="button"
                      onClick={() =>
                        handleSetPlayerInstruction(
                          player.id,
                          currentId === 'SIGNATURE_STAR' ? 'NONE' : 'SIGNATURE_STAR'
                        )
                      }
                      className={`w-full p-2.5 rounded-xl border text-left transition-colors ${
                        currentId === 'SIGNATURE_STAR'
                          ? 'bg-amber-400/20 border-amber-500 text-slate-950'
                          : 'bg-amber-50/50 border-amber-200/80 hover:bg-amber-50 text-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-extrabold text-amber-950 inline-flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          {starSig.title}
                        </span>
                        <span
                          className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${
                            currentId === 'SIGNATURE_STAR'
                              ? 'bg-amber-500 text-slate-950'
                              : 'bg-white border border-amber-300 text-amber-800'
                          }`}
                        >
                          {currentId === 'SIGNATURE_STAR' ? 'ATIVO' : 'ATIVAR'}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700 leading-snug mt-1">
                        {starSig.description}
                      </p>
                    </button>

                    {/* General Tactical Orders */}
                    {orderedOptions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {orderedOptions.map((opt) => {
                          const active = currentId === opt.id;
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() =>
                                handleSetPlayerInstruction(player.id, active ? 'NONE' : opt.id)
                              }
                              title={opt.description}
                              className={`min-h-[34px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors ${
                                active
                                  ? opt.category === 'DEFESA' && opt.id === 'QUEBRAR_NA_MARCACAO'
                                    ? 'bg-rose-600 border-rose-600 text-white'
                                    : 'bg-emerald-600 border-emerald-600 text-white'
                                  : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-slate-100'
                              }`}
                            >
                              {opt.shortTag}
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Active Instruction Readout */}
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3 py-2 text-[11px] space-y-1">
                      <p className="font-bold text-slate-800">
                        Ordem atual:{' '}
                        <span className="text-emerald-700">{resolved.label}</span>
                      </p>
                      <p className="text-slate-600 leading-snug">{resolved.description}</p>
                      {boostTags.length > 0 && (
                        <p className="font-mono font-bold text-[10px] text-emerald-700 pt-0.5">
                          Efeito: {boostTags.join(' · ')}
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {innerTab === 'TACTICS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* 10 Play Styles */}
          <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Sliders className="w-4 h-4 text-emerald-700" />
              <h3 className="text-lg font-extrabold text-slate-900">
                {teamSize === 5 ? 'Estratégias de Futsal' : 'Estilos de Jogo'}
              </h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {playStylesList.map((style) => {
                const active = club.tactics.playStyle === style.id;
                const intel = PLAY_STYLE_INTEL[style.id];
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => {
                      handleUpdateTactics({ playStyle: style.id });
                      showToast(`Estilo alterado para ${style.name}`);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors space-y-1 ${
                      active
                        ? 'bg-emerald-50 border-emerald-500 ring-1 ring-emerald-500'
                        : 'bg-white border-slate-200/80 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-slate-900">{style.name}</span>
                      {active && (
                        <span className="text-[11px] font-bold text-emerald-700">Ativo</span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-snug">{style.summary}</p>
                    {intel && (
                      <p className="text-[11px] font-medium text-emerald-800 truncate pt-0.5">
                        Forte vs {intel.strongLabel} · Pede {intel.keyAttributes}
                      </p>
                    )}
                  </button>
                );
              })}
            </div>
          </section>

          {/* Tactical Sliders & Live Opponent Matchup Lab */}
          <div className="lg:col-span-5 space-y-4">
            {nextOpponent && matchup && (
              <section className="bg-white border border-emerald-200 rounded-2xl p-4 sm:p-5 space-y-3 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-extrabold text-emerald-800 inline-flex items-center gap-1.5">
                    <Compass className="w-4 h-4 text-emerald-700" />
                    vs {nextOpponent.identity.shortName}
                  </span>
                  <span
                    className={`text-xs font-mono font-extrabold tabular-nums ${
                      matchup.netAdvantagePct >= 3
                        ? 'text-emerald-700'
                        : matchup.netAdvantagePct <= -3
                        ? 'text-rose-600'
                        : 'text-amber-700'
                    }`}
                  >
                    {matchup.netAdvantagePct > 0
                      ? `+${matchup.netAdvantagePct}% Vantagem`
                      : matchup.netAdvantagePct < 0
                      ? `${matchup.netAdvantagePct}% Risco`
                      : 'Equilibrado'}
                  </span>
                </div>

                <div className="space-y-1">
                  <p className="text-[11px] font-semibold text-emerald-800">
                    {getOpponentStrategyHistoryNote(nextOpponent.played).contextLabel}:
                  </p>
                  <p className="text-xs text-slate-600">
                    <strong className="text-slate-900">{nextOpponent.tactics.formation}</strong> ·{' '}
                    {playStylesList.find((s) => s.id === nextOpponent.tactics.playStyle)?.name}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {getOpponentStrategyHistoryNote(nextOpponent.played).warningText}
                  </p>
                </div>

                {matchup.reasons[0] && (
                  <p className="text-xs text-slate-700">{matchup.reasons[0]}</p>
                )}

                {matchup.verdict !== 'VANTAGEM' && (
                  <button
                    type="button"
                    onClick={() => {
                      const rec = matchup.recommendedCounter;
                      handleUpdateTactics({
                        playStyle: rec.playStyle,
                        mentality: rec.mentality,
                        defensiveLine: rec.defensiveLine,
                        passingStyle: rec.passingStyle,
                        attackFocus: rec.attackFocus,
                      });
                      showToast(`Contra-tática aplicada: ${rec.playStyleName}!`);
                    }}
                    className="w-full py-2 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-200" />
                    Aplicar {matchup.recommendedCounter.playStyleName}
                  </button>
                )}
              </section>
            )}

            <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-5">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-emerald-700" />
                <h3 className="text-lg font-extrabold text-slate-900">Ajustes Finos</h3>
              </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">Mentalidade</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  ['RETRANCA', 'DEFENSIVO', 'EQUILIBRADO', 'OFENSIVO', 'ULTRAOFENSIVO'] as Mentality[]
                ).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => handleUpdateTactics({ mentality: m })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      club.tactics.mentality === m
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">Pressão na Saída</p>
              <div className="grid grid-cols-3 gap-2">
                {(['BAIXA', 'MEDIA', 'ALTA'] as PressureLevel[]).map((pr) => (
                  <button
                    key={pr}
                    type="button"
                    onClick={() => handleUpdateTactics({ pressure: pr })}
                    className={`py-2 rounded-lg text-xs font-bold ${
                      club.tactics.pressure === pr
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {pr}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">
                {teamSize === 5 ? 'Altura da Marcação na Quadra' : 'Linha Defensiva'}
              </p>
              <div className="grid grid-cols-3 gap-2">
                {(['RECUADA', 'EQUILIBRADA', 'ADIANTADA'] as DefensiveLine[]).map((dl) => (
                  <button
                    key={dl}
                    type="button"
                    onClick={() => handleUpdateTactics({ defensiveLine: dl })}
                    className={`py-2 px-1.5 rounded-lg text-[11px] font-bold ${
                      club.tactics.defensiveLine === dl
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {uiLabels.defensiveLines[dl]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">Estilo de Passe</p>
              <div className="grid grid-cols-3 gap-2">
                {(['CURTO', 'MISTO', 'LONGO'] as PassingStyle[]).map((ps) => (
                  <button
                    key={ps}
                    type="button"
                    onClick={() => handleUpdateTactics({ passingStyle: ps })}
                    className={`py-2 rounded-lg text-xs font-bold ${
                      club.tactics.passingStyle === ps
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {ps}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="squad-attack-focus"
                className="block text-xs font-semibold text-slate-600 mb-2"
              >
                Prioridade Ofensiva
              </label>
              <select
                id="squad-attack-focus"
                value={club.tactics.attackFocus || 'BALANCED'}
                onChange={(e) =>
                  handleUpdateTactics({ attackFocus: e.target.value as AttackFocus })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-900 bg-white"
              >
                <option value="BALANCED">{uiLabels.attackFocus.BALANCED}</option>
                <option value="LEFT">{uiLabels.attackFocus.LEFT}</option>
                <option value="RIGHT">{uiLabels.attackFocus.RIGHT}</option>
                <option value="CENTER">{uiLabels.attackFocus.CENTER}</option>
                <option value="COUNTER">{uiLabels.attackFocus.COUNTER}</option>
              </select>
            </div>

            {teamSize === 5 && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-bold text-slate-900">
                    Goleiro-Linha (5º Jogador)
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Goleiro avança para atacar em 5x4 com posse; risco de gol aberto se perder a bola.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    handleUpdateTactics({ flyingGoalkeeper: !club.tactics.flyingGoalkeeper })
                  }
                  className={`min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
                    club.tactics.flyingGoalkeeper
                      ? 'bg-amber-500 text-slate-950'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {club.tactics.flyingGoalkeeper ? 'Ativo (5x4)' : 'Normal'}
                </button>
              </div>
            )}
          </section>
          </div>
        </div>
      )}

      {innerTab === 'SCOUT_RIVAL' && (
        <div className="space-y-5">
          {!studiedOpponent || !scoutReport ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-sm text-slate-600">
              Nenhum adversário disponível para análise nesta competição.
            </div>
          ) : (
            <>
              {/* Top Scout Selector + Tactical Matchup Summary (Clean White & Emerald) */}
              <div className="bg-white border border-emerald-200 rounded-2xl overflow-hidden shadow-xs">
                <div className="bg-gradient-to-r from-[#064E3B] to-[#047857] text-white px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-emerald-200 inline-flex items-center gap-1.5">
                      <Crosshair className="w-3.5 h-3.5" />
                      Plano Anti-Rival
                    </p>
                    <h3 className="text-xl font-extrabold mt-0.5">
                      {studiedOpponent.identity.shortName} ({studiedOpponent.identity.sigla})
                      {nextOpponent?.id === studiedOpponent.id ? ' · Próximo' : ''}
                    </h3>
                  </div>

                  {opponentPool.length > 1 && (
                    <div className="flex items-center gap-2 shrink-0">
                      <label
                        htmlFor="scout-club-select"
                        className="text-xs font-semibold text-emerald-100"
                      >
                        Rival:
                      </label>
                      <select
                        id="scout-club-select"
                        value={studiedOpponent.id}
                        onChange={(e) => setStudiedClubId(e.target.value)}
                        className="px-3 py-2 rounded-xl bg-white/15 border border-white/25 text-xs font-bold text-white [&>option]:text-slate-900"
                      >
                        {opponentPool.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.identity.shortName}
                            {nextOpponent?.id === c.id ? ' (Próximo)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div className="p-5 space-y-3.5">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Força</p>
                      <p className="text-base font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
                        OVR {scoutReport.oppOvr} · {scoutReport.oppChemistry.score}%
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">
                        Estratégia ({getOpponentStrategyHistoryNote(studiedOpponent.played).shortLabel})
                      </p>
                      <p className="text-sm font-extrabold text-slate-900 mt-0.5 truncate">
                        {scoutReport.formation} · {scoutReport.styleName}
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Lado Forte</p>
                      <p className="text-sm font-extrabold text-amber-700 mt-0.5">
                        {scoutReport.preferredChannelLabel}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 p-3">
                      <p className="text-[11px] font-semibold text-emerald-800">Seu Plano</p>
                      <p className="text-base font-extrabold font-mono tabular-nums text-emerald-700 mt-0.5">
                        +{scoutReport.planImpact.neutralizationPct}%
                      </p>
                      <p className="text-[11px] text-slate-600">
                        Falta: {scoutReport.planImpact.foulRiskLevel}
                      </p>
                    </div>
                  </div>

                  <p className="rounded-xl bg-slate-100/80 border border-slate-200/80 px-3.5 py-2 text-[11px] font-medium text-slate-700">
                    {getOpponentStrategyHistoryNote(studiedOpponent.played).warningText}
                  </p>

                  {scoutReport.weakestLink && (
                    <div className="rounded-xl bg-amber-50/60 border border-amber-200 px-4 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                      <div>
                        <span className="font-extrabold text-amber-900">Ponto Fraco: </span>
                        <span className="font-bold text-slate-900">
                          {scoutReport.weakestLink.player.name} ({scoutReport.weakestLink.slotLabel} ·{' '}
                          {scoutReport.weakestLink.player.ovr})
                        </span>
                        <span className="text-slate-600"> — {scoutReport.weakestLink.reason}</span>
                      </div>
                      {studiedMatchup && (
                        <span
                          className={`font-mono font-extrabold tabular-nums whitespace-nowrap shrink-0 ${
                            studiedMatchup.netAdvantagePct >= 2
                              ? 'text-emerald-700'
                              : studiedMatchup.netAdvantagePct <= -2
                              ? 'text-rose-600'
                              : 'text-amber-700'
                          }`}
                        >
                          {studiedMatchup.netAdvantagePct > 0 ? '+' : ''}
                          {studiedMatchup.netAdvantagePct}%
                        </span>
                      )}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          handleUpdateTactics({ opponentPlan: scoutReport.suggestedPlan });
                          showToast(
                            `Plano anti-${studiedOpponent.identity.sigla} aplicado (${scoutReport.suggestedPlan.manMarks?.length || 0} marcações)!`
                          );
                        }}
                        className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                      >
                        <Zap className="w-4 h-4" />
                        Aplicar Plano Sugerido
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          handleUpdateTactics({ opponentPlan: undefined });
                          showToast('Instruções limpas.');
                        }}
                        className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 font-bold text-xs transition-colors whitespace-nowrap shrink-0"
                      >
                        Limpar
                      </button>
                    </div>
                    <p className="text-xs text-slate-500">
                      {scoutReport.planImpact.summaryBullets[0]}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                {/* Opponent Players & Individual Marking */}
                <section className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
                  <div>
                    <h4 className="text-lg font-extrabold text-slate-900">
                      Marcação Individual
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Escolha quem marca cada craque rival.
                    </p>
                  </div>

                  <div className="space-y-3">
                    {scoutReport.allOutfieldStarters.map((rep, idx) => {
                      const oppPlayer = rep.player;
                      const currentRule = activeOppPlan.manMarks?.find(
                        (m) => m.targetPlayerId === oppPlayer.id
                      );
                      const isHardListed = Boolean(
                        activeOppPlan.hardTacklePlayerIds?.includes(oppPlayer.id)
                      );
                      const activeMode: 'FREE' | 'PRESS' | 'HARD' =
                        currentRule?.intensity === 'HARD_TACKLE' || isHardListed
                          ? 'HARD'
                          : currentRule
                          ? 'PRESS'
                          : 'FREE';

                      return (
                        <div
                          key={oppPlayer.id}
                          className={`rounded-xl border p-3.5 space-y-3 transition-colors ${
                            activeMode === 'HARD'
                              ? 'border-rose-300 bg-rose-50/40'
                              : activeMode === 'PRESS'
                              ? 'border-emerald-300 bg-emerald-50/40'
                              : 'border-slate-200/90 bg-white'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-2">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className={`w-11 h-11 rounded-xl flex flex-col items-center justify-center shrink-0 ${getPositionBadgeColor(
                                  oppPlayer.position
                                )}`}
                              >
                                <span className="text-sm font-extrabold font-mono leading-none tabular-nums">
                                  {oppPlayer.ovr}
                                </span>
                                <span className="text-[10px] font-bold leading-none mt-0.5">
                                  {oppPlayer.position}
                                </span>
                              </div>
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-xs font-mono font-extrabold text-slate-400 tabular-nums">
                                    #{idx + 1}
                                  </span>
                                  <p className="text-sm font-extrabold text-slate-900 truncate">
                                    {oppPlayer.name}
                                  </p>
                                  <span
                                    className={`text-[11px] font-extrabold ${
                                      rep.threatLevel === 'CRÍTICA'
                                        ? 'text-rose-700'
                                        : rep.threatLevel === 'ALTA'
                                        ? 'text-amber-700'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    · Ameaça {rep.threatLevel} ({rep.threatScore})
                                  </span>
                                </div>
                                <p className="text-xs text-slate-600 mt-0.5">
                                  <strong className="text-slate-800">{rep.personality.label}</strong> ·{' '}
                                  {rep.dangerReason}
                                </p>
                              </div>
                            </div>

                            <div className="text-right text-[11px] font-mono text-slate-600 tabular-nums shrink-0">
                              <p className="font-bold text-slate-800">
                                {oppPlayer.goalsScored}G · {oppPlayer.assists}A
                              </p>
                              <p>
                                VEL {oppPlayer.stats.vel} · FIN {oppPlayer.stats.fin} · DRI{' '}
                                {oppPlayer.stats.dri}
                              </p>
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center pt-2 border-t border-slate-200/70">
                            <div className="sm:col-span-5">
                              <label
                                htmlFor={`marker-select-${oppPlayer.id}`}
                                className="block text-[11px] font-semibold text-slate-500 mb-1"
                              >
                                Quem pressiona o jogo todo?
                              </label>
                              <select
                                id={`marker-select-${oppPlayer.id}`}
                                value={currentRule?.markerPlayerId || ''}
                                onChange={(e) => {
                                  const nextMarker = e.target.value;
                                  if (!nextMarker) {
                                    handleSetTargetRule(oppPlayer.id, 'FREE');
                                  } else {
                                    handleSetTargetRule(
                                      oppPlayer.id,
                                      activeMode === 'HARD' ? 'HARD' : 'PRESS',
                                      nextMarker
                                    );
                                  }
                                }}
                                className="w-full px-2.5 py-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-900 bg-white"
                              >
                                <option value="">Sem marcador fixo</option>
                                {ownOutfieldStarters.map((ownP) => (
                                  <option key={ownP.id} value={ownP.id}>
                                    {rep.recommendedMarker?.id === ownP.id ? '★ ' : ''}
                                    {ownP.shortName} ({ownP.position} · DEF {ownP.stats.def} · FIS{' '}
                                    {ownP.stats.fis})
                                  </option>
                                ))}
                              </select>
                            </div>

                            <div className="sm:col-span-7">
                              <p className="text-[11px] font-semibold text-slate-500 mb-1">
                                Ordem de Combate no Alvo
                              </p>
                              <div className="grid grid-cols-3 gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleSetTargetRule(oppPlayer.id, 'FREE')}
                                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                                      activeMode === 'FREE'
                                        ? 'bg-emerald-700 text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    Livre
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSetTargetRule(
                                        oppPlayer.id,
                                        'PRESS',
                                        currentRule?.markerPlayerId || rep.recommendedMarker?.id
                                      )
                                    }
                                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap ${
                                      activeMode === 'PRESS'
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                                    }`}
                                  >
                                    Pressionar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      handleSetTargetRule(
                                        oppPlayer.id,
                                        'HARD',
                                        currentRule?.markerPlayerId || rep.recommendedMarker?.id
                                      )
                                    }
                                    className={`min-h-[38px] px-2 py-1.5 rounded-lg text-[11px] font-bold transition-colors whitespace-nowrap inline-flex items-center justify-center gap-1 ${
                                      activeMode === 'HARD'
                                        ? 'bg-rose-600 text-white'
                                        : 'bg-slate-100 text-slate-700 hover:bg-rose-50 hover:text-rose-700'
                                    }`}
                                  >
                                    <Flame className="w-3 h-3 shrink-0" />
                                    Firme
                                  </button>
                                </div>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                {/* Additional Match Directives */}
                <section className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-5">
                  <div>
                    <h4 className="text-lg font-extrabold text-slate-900">
                      Diretrizes Coletivas
                    </h4>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Setor fechado, chutes e rigor nos desarmes.
                    </p>
                  </div>

                  {/* Lock Channel */}
                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-2">Fechar Setor</p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                      {(
                        ['NONE', 'LEFT', 'CENTER', 'RIGHT'] as ChannelLock[]
                      ).map((channelId) => (
                        <button
                          key={channelId}
                          type="button"
                          onClick={() => handleUpdateOpponentPlan({ lockChannel: channelId })}
                          className={`min-h-[40px] px-2.5 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                            (activeOppPlan.lockChannel || 'NONE') === channelId
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {uiLabels.channelLocks[channelId]}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Shot Instruction */}
                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-2">Finalização</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'BALANCED', label: 'Equilibrado' },
                          { id: 'LONG_SHOTS', label: 'Chutar de Longe' },
                          { id: 'INSIDE_BOX', label: 'Entrar na Área' },
                        ] as { id: ShotInstruction; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleUpdateOpponentPlan({ shotInstruction: opt.id })}
                          className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                            (activeOppPlan.shotInstruction || 'BALANCED') === opt.id
                              ? 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Team Tackle Intensity */}
                  <div>
                    <p className="text-xs font-bold text-slate-700 mb-2">
                      Pegada nos Desarmes (Time Todo)
                    </p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(
                        [
                          { id: 'CAUTIOUS', label: 'Cautelosa' },
                          { id: 'NORMAL', label: 'Normal' },
                          { id: 'HARD', label: 'Forte / Carrinhos' },
                        ] as { id: TeamTackleIntensity; label: string }[]
                      ).map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleUpdateOpponentPlan({ tackleIntensity: opt.id })}
                          className={`min-h-[40px] px-2 py-2 rounded-lg text-xs font-bold transition-colors whitespace-nowrap ${
                            (activeOppPlan.tackleIntensity || 'NORMAL') === opt.id
                              ? opt.id === 'HARD'
                                ? 'bg-rose-600 text-white'
                                : 'bg-emerald-600 text-white'
                              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Offside Trap (11v11 only) or Futsal Rules Note (5v5) */}
                  {teamSize === 5 ? (
                    <div className="pt-2 border-t border-slate-100 rounded-xl bg-blue-50/70 border border-blue-200/70 p-3 text-xs text-blue-950 space-y-1">
                      <p className="font-extrabold">Regras Oficiais de Futsal Ativas</p>
                      <p className="text-[11px] text-blue-900">
                        Sem impedimento · 2 tempos de 20 min · Estouro na 5ª falta (6ª+ gera Tiro Livre Direto dos 10m sem barreira) · Trocas volantes ilimitadas.
                      </p>
                    </div>
                  ) : (
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-3">
                      <div>
                        <p className="text-xs font-bold text-slate-900">
                          Armadilha de Impedimento
                        </p>
                        <p className="text-[11px] text-slate-500">
                          Zaga avança junto para flagrar atacantes rivais, mas abre risco contra velocistas.
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          handleUpdateOpponentPlan({ offsideTrap: !activeOppPlan.offsideTrap })
                        }
                        className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap shrink-0 ${
                          activeOppPlan.offsideTrap
                            ? 'bg-emerald-600 text-white'
                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                        }`}
                      >
                        {activeOppPlan.offsideTrap ? 'Ativa' : 'Desligada'}
                      </button>
                    </div>
                  )}

                  {/* Active Plan Readout */}
                  <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-1.5">
                    <p className="text-xs font-extrabold text-slate-800">
                      Resumo do Plano Ativo ({scoutReport.planImpact.activeRulesCount} ordem(ns))
                    </p>
                    {scoutReport.planImpact.summaryBullets.map((b, i) => (
                      <p key={i} className="text-xs text-slate-600 leading-relaxed">
                        • {b}
                      </p>
                    ))}
                  </div>
                </section>
              </div>
            </>
          )}
        </div>
      )}

      {innerTab === 'TRAINING_SCOUTS' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Training */}
          <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Dumbbell className="w-4 h-4 text-emerald-700" />
                <h3 className="text-lg font-extrabold text-slate-900">Centro de Treinamento</h3>
              </div>
              <span className="text-xs font-semibold text-slate-500 tabular-nums">
                {club.trainedThisRound}/3 nesta rodada
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Caixa: {formatMoneyM(club.budgetM)} · Cada treino leva 5 rodadas para ganhar +1 OVR.
            </p>

            <div className="space-y-2.5 max-h-[420px] overflow-y-auto pr-1">
              {club.players
                .slice()
                .sort((a, b) => b.ovr - a.ovr)
                .map((p) => {
                  const cost = Math.max(7, Math.round((p.ovr - 65) * 0.68));
                  const trainingLeft = p.trainingRoundsLeft ?? 0;
                  const trainingTotal = p.trainingTotalRounds ?? 5;
                  const isTraining = trainingLeft > 0;
                  const isMaxOvr = p.ovr >= 96;
                  const doneRounds = Math.max(0, trainingTotal - trainingLeft);
                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${
                        isTraining
                          ? 'border-emerald-300 bg-emerald-50/40'
                          : 'border-slate-200/80'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <div
                          className={`w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0 ${getPositionBadgeColor(
                            p.position
                          )}`}
                        >
                          <span className="text-xs font-extrabold font-mono leading-none">
                            {p.ovr}
                          </span>
                          <span className="text-[9px] font-bold leading-none mt-0.5">
                            {p.position}
                          </span>
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-bold text-slate-900 truncate">
                            {p.name}
                          </p>
                          <p className="text-xs text-slate-500">
                            {p.age} anos · Energia {p.energy}%
                            {p.isYouthProspect
                              ? ` · Base (${p.prospectRoundsLeft ?? 0} rod. para OVR ${p.prospectTargetOvr})`
                              : ''}
                          </p>
                          {isTraining && (
                            <div className="mt-1 space-y-1">
                              <p className="text-[11px] font-bold text-emerald-700">
                                Em treino ({doneRounds}/{trainingTotal} rod.) · +{p.trainingPendingOvrBoost ?? 1} OVR em {trainingLeft} rodada{trainingLeft === 1 ? '' : 's'}
                              </p>
                              <div className="h-1.5 w-full max-w-[180px] rounded-full bg-emerald-100 overflow-hidden">
                                <div
                                  className="h-full bg-emerald-600 transition-all"
                                  style={{
                                    width: `${Math.min(100, Math.round((doneRounds / trainingTotal) * 100))}%`,
                                  }}
                                />
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={isTraining || isMaxOvr}
                        onClick={() => handleTrainPlayer(p)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                          isTraining || isMaxOvr
                            ? 'bg-slate-200 text-slate-500 cursor-not-allowed'
                            : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        }`}
                      >
                        {isTraining
                          ? `Treinando (${trainingLeft}r)`
                          : isMaxOvr
                          ? 'OVR Máx'
                          : `Treinar ${formatMoneyM(cost)}`}
                      </button>
                    </div>
                  );
                })}
            </div>
          </section>

          {/* Scouts */}
          <section className="lg:col-span-6 bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Binoculars className="w-4 h-4 text-emerald-700" />
              <h3 className="text-lg font-extrabold text-slate-900">Olheiros & Base</h3>
            </div>
            <p className="text-xs text-slate-500">
              Descubra jovens promessas para evoluir por 15–20 rodadas.
            </p>

            <div>
              <p className="text-xs font-semibold text-slate-600 mb-2">Posição Alvo</p>
              <div className="flex flex-wrap gap-1.5">
                {(['ALL', 'GOL', 'DEF', 'MEI', 'ATA'] as (PositionGroup | 'ALL')[]).map((pos) => (
                  <button
                    key={pos}
                    type="button"
                    onClick={() => setScoutPos(pos)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold ${
                      scoutPos === pos
                        ? 'bg-emerald-600 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {pos === 'ALL' ? 'Qualquer' : pos}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {(
                [
                  { tier: 'REGIONAL', title: 'Regional', cost: 9, rounds: 1, ovr: 'Até 80' },
                  { tier: 'NACIONAL', title: 'Nacional', cost: 15, rounds: 2, ovr: 'Até 84' },
                  { tier: 'INTERNACIONAL', title: 'Elite Sul-Am.', cost: 24, rounds: 3, ovr: 'Até 88' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.tier}
                  type="button"
                  onClick={() => handleHireScout(opt.tier)}
                  className="p-3.5 rounded-xl border border-slate-200 hover:border-emerald-400 text-left transition-colors"
                >
                  <p className="text-sm font-bold text-slate-900">{opt.title}</p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {opt.rounds} rod. · {opt.ovr}
                  </p>
                  <p className="text-sm font-mono font-extrabold text-emerald-700 mt-2">
                    {formatMoneyM(opt.cost)}
                  </p>
                </button>
              ))}
            </div>

            <div className="pt-3 border-t border-slate-100 space-y-2">
              <p className="text-xs font-bold text-slate-600">
                Missões Ativas ({club.scouts.length})
              </p>
              {club.scouts.length === 0 ? (
                <p className="text-xs text-slate-400">Nenhum olheiro em campo no momento.</p>
              ) : (
                club.scouts.map((sc) => (
                  <div
                    key={sc.id}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-200/70 text-xs"
                  >
                    <div>
                      <span className="font-bold text-slate-900">{sc.scoutName}</span>
                      <span className="text-slate-500"> · Alvo {sc.targetPosition}</span>
                    </div>
                    <span className="font-bold text-emerald-700">
                      {sc.completed ? (
                        <span className="inline-flex items-center gap-1">
                          <Sparkles className="w-3.5 h-3.5" /> Concluído!
                        </span>
                      ) : (
                        `${sc.roundsRemaining} rod. restante(s)`
                      )}
                    </span>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>
      )}

      {innerTab === 'SQUAD' && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-extrabold text-slate-900">
              Elenco ({club.players.length})
            </h3>
            <span className="text-xs text-slate-500">Recebe no caixa após a venda</span>
          </div>
          <div className="divide-y divide-slate-100">
            {(() => {
              const myClubListings = marketListings.filter(
                (l) => l.sellerClubId === club.id
              );
              const listedIds = new Set(myClubListings.map((l) => l.player.id));
              const unlistedPlayers = club.players.filter((pl) => !listedIds.has(pl.id));
              const unlistedGkCount = unlistedPlayers.filter(
                (pl) => pl.position === 'GOL'
              ).length;

              return club.players
                .slice()
                .sort((a, b) => b.ovr - a.ovr)
                .map((p) => {
                  const activeListing = myClubListings.find(
                    (l) => l.player.id === p.id
                  );
                  const canListForSale =
                    !activeListing &&
                    unlistedPlayers.length > teamSize &&
                    (p.position !== 'GOL' || unlistedGkCount > 1);
                  const isEditingPrice = sellingPlayerId === p.id;
                  const budgetScale = Math.max(0.25, startingBudgetM / 500);
                  const suggestedRefPrice = Math.max(
                    5,
                    Math.round(getOvrValuation500M(p.ovr) * budgetScale)
                  );
                  const parsedPrice = Math.max(
                    1,
                    Math.min(
                      5000,
                      Math.round(Number(customPriceInput) || suggestedRefPrice)
                    )
                  );

                  return (
                    <div key={p.id} className="py-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <div
                            className={`w-10 h-10 rounded-lg flex flex-col items-center justify-center shrink-0 ${getPositionBadgeColor(
                              p.position
                            )}`}
                          >
                            <span className="text-xs font-extrabold font-mono leading-none">
                              {p.ovr}
                            </span>
                            <span className="text-[9px] font-bold leading-none mt-0.5">
                              {p.position}
                            </span>
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-bold text-slate-900 truncate">
                              {p.name}
                            </p>
                            <p className="text-xs text-slate-500">
                              {p.realClub} · {p.age} anos · {formatMoneyM(p.valueM)} · {p.goalsScored} gols
                            </p>
                          </div>
                        </div>

                        {activeListing ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-bold">
                              À venda: {formatMoneyM(activeListing.priceM)}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                onCancelMarketListing(activeListing.id);
                                showToast(`${p.shortName} retirado do mercado.`);
                              }}
                              className="px-3 py-1.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold whitespace-nowrap"
                            >
                              Cancelar Venda
                            </button>
                          </div>
                        ) : (
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {onInstantSellPlayer && (
                              <button
                                type="button"
                                disabled={!canListForSale}
                                onClick={() => {
                                  const halfPriceM = Math.max(1, Math.round(p.valueM / 2));
                                  onInstantSellPlayer(p);
                                  if (sellingPlayerId === p.id) {
                                    setSellingPlayerId(null);
                                  }
                                  showToast(
                                    `${p.shortName} vendido automaticamente pela metade do preço (${formatMoneyM(halfPriceM)})!`
                                  );
                                }}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                                  canListForSale
                                    ? 'bg-amber-50 border border-amber-300 hover:bg-amber-100 text-amber-900'
                                    : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                }`}
                              >
                                <Zap className="w-3.5 h-3.5" />
                                Venda Rápida ({formatMoneyM(Math.max(1, Math.round(p.valueM / 2)))})
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={!canListForSale}
                              onClick={() => {
                                if (isEditingPrice) {
                                  setSellingPlayerId(null);
                                } else {
                                  setSellingPlayerId(p.id);
                                  setCustomPriceInput(String(suggestedRefPrice));
                                }
                              }}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                                canListForSale
                                  ? isEditingPrice
                                    ? 'bg-emerald-600 text-white'
                                    : 'bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800'
                                  : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              }`}
                            >
                              <Tag className="w-3.5 h-3.5" />
                              {isEditingPrice ? 'Fechar' : 'Anunciar'}
                            </button>
                          </div>
                        )}
                      </div>

                      {isEditingPrice && !activeListing && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p className="text-xs font-bold text-slate-800">
                              Definir preço de venda personalizado para {p.shortName}
                            </p>
                            <p className="text-[11px] text-slate-500">
                              Você escolhe o valor livremente e recebe {formatMoneyM(parsedPrice)} quando alguém comprar, ou venda na hora por 50% ({formatMoneyM(Math.max(1, Math.round(p.valueM / 2)))}).
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-2">
                            <div className="flex items-center gap-1">
                              {[
                                { label: '-15%', val: Math.max(2, Math.round(suggestedRefPrice * 0.85)) },
                                { label: 'Ref.', val: suggestedRefPrice },
                                { label: '+25%', val: Math.max(2, Math.round(suggestedRefPrice * 1.25)) },
                              ].map((preset) => (
                                <button
                                  key={preset.label}
                                  type="button"
                                  onClick={() => setCustomPriceInput(String(preset.val))}
                                  className="px-2 py-1 rounded-md border border-slate-200 bg-white text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                                >
                                  {preset.label} ({preset.val}M)
                                </button>
                              ))}
                            </div>

                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-slate-600">R$</span>
                              <input
                                type="number"
                                min={1}
                                max={5000}
                                aria-label={`Preço de venda para ${p.name}`}
                                value={customPriceInput}
                                onChange={(e) => setCustomPriceInput(e.target.value)}
                                className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs font-mono font-extrabold text-slate-900 text-right"
                              />
                              <span className="text-xs font-bold text-slate-600">M</span>
                            </div>

                            <button
                              type="button"
                              onClick={() => {
                                onListPlayerForSale(p, parsedPrice);
                                setSellingPlayerId(null);
                                showToast(
                                  `${p.shortName} anunciado por ${formatMoneyM(parsedPrice)}! Receberá após a venda.`
                                );
                              }}
                              className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold whitespace-nowrap"
                            >
                              Anunciar por {formatMoneyM(parsedPrice)}
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                });
            })()}
          </div>
        </section>
      )}
    </div>
  );
};
