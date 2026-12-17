import {
  FORMATIONS,
  PLAY_STYLES,
  canPlayerPlaySlot,
  getFormationsForTeamSize,
  getPlayStylesForTeamSize,
  getSlotDisplayLabel,
} from '../data/realPlayers';
import {
  AttackFocus,
  ChannelLock,
  Club,
  DefensiveLine,
  FormationId,
  ManMarkIntensity,
  Mentality,
  OpponentManMarkRule,
  OpponentTacticalPlan,
  PassingStyle,
  Player,
  PlayerInstructionId,
  PlayStyleId,
  PressureLevel,
  ShotInstruction,
  TeamTackleIntensity,
  TeamTactics,
} from '../types/game';

export interface PlayStyleIntel {
  id: PlayStyleId;
  strongAgainst: PlayStyleId[];
  weakAgainst: PlayStyleId[];
  strongLabel: string;
  weakLabel: string;
  idealFormations11: FormationId[];
  idealFormations5: FormationId[];
  keyAttributes: string;
  coachTip: string;
}

export const PLAY_STYLE_INTEL: Record<PlayStyleId, PlayStyleIntel> = {
  CONTRA_ATAQUE_RAPIDO: {
    id: 'CONTRA_ATAQUE_RAPIDO',
    strongAgainst: ['PRESSAO_ALTA', 'TUDO_OU_NADA', 'TIKI_TAKA'],
    weakAgainst: ['LINHA_BAIXA', 'CONTROLE_DE_RITMO'],
    strongLabel: 'Pressão Alta e Tudo ou Nada',
    weakLabel: 'Linha Baixa e Controle de Ritmo',
    idealFormations11: ['5-3-2', '4-4-2 Clássico', '4-2-3-1'],
    idealFormations5: ['2-2 Quadrado (Futsal)', '3-1 Compacto (Futsal)'],
    keyAttributes: 'VEL + FIN no ataque',
    coachTip: 'Letal contra quem adianta a marcação; sofre contra blocos fechados.',
  },
  POSSE_DE_BOLA: {
    id: 'POSSE_DE_BOLA',
    strongAgainst: ['JOGO_DIRETO', 'TUDO_OU_NADA'],
    weakAgainst: ['PRESSAO_ALTA', 'TRANSICAO_RAPIDA'],
    strongLabel: 'Jogo Direto e Tudo ou Nada',
    weakLabel: 'Pressão Alta e Transição Rápida',
    idealFormations11: ['4-2-3-1', '3-5-2', '4-1-4-1'],
    idealFormations5: ['4-0 Rodízio (Futsal)', '1-2-1 Losango (Futsal)'],
    keyAttributes: 'PAS + DRI no meio/rodízio',
    coachTip: 'Cansa o adversário e controla o placar, mas precisa de passe seguro contra pressão.',
  },
  PRESSAO_ALTA: {
    id: 'PRESSAO_ALTA',
    strongAgainst: ['POSSE_DE_BOLA', 'TIKI_TAKA', 'CONTROLE_DE_RITMO'],
    weakAgainst: ['CONTRA_ATAQUE_RAPIDO', 'JOGO_DIRETO'],
    strongLabel: 'Posse, Tiki-Taka e Controle',
    weakLabel: 'Contra-Ataque e Jogo Direto',
    idealFormations11: ['4-3-3 Ofensivo', '4-2-3-1'],
    idealFormations5: ['1-1-2 Pressão (Futsal)', '1-2-1 Losango (Futsal)'],
    keyAttributes: 'FIS + DEF + energia alta',
    coachTip: 'Rouba bolas perto do gol rival, porém consome mais fôlego e exige cuidado com faltas.',
  },
  TIKI_TAKA: {
    id: 'TIKI_TAKA',
    strongAgainst: ['JOGO_DIRETO', 'TUDO_OU_NADA', 'LINHA_BAIXA'],
    weakAgainst: ['PRESSAO_ALTA', 'CONTRA_ATAQUE_RAPIDO'],
    strongLabel: 'Jogo Direto e Linha Baixa',
    weakLabel: 'Pressão Alta e Contra-Ataque',
    idealFormations11: ['4-2-3-1', '4-1-4-1', '3-5-2'],
    idealFormations5: ['1-2-1 Losango (Futsal)', '4-0 Rodízio (Futsal)'],
    keyAttributes: 'PAS + DRI altos',
    coachTip: 'Triangulações curtas envolvem defesas fechadas; vulnerável a roubadas na saída.',
  },
  JOGO_DIRETO: {
    id: 'JOGO_DIRETO',
    strongAgainst: ['PRESSAO_ALTA', 'TUDO_OU_NADA'],
    weakAgainst: ['POSSE_DE_BOLA', 'TIKI_TAKA', 'LINHA_BAIXA'],
    strongLabel: 'Pressão Alta e Tudo ou Nada',
    weakLabel: 'Posse de Bola e Linha Baixa',
    idealFormations11: ['4-4-2 Clássico', '5-3-2'],
    idealFormations5: ['3-1 Compacto (Futsal)', '1-2-1 Losango (Futsal)'],
    keyAttributes: 'FIN + FIS nos atacantes/pivô',
    coachTip: 'Salta a pressão inicial com ligação vertical direto no pivô ou dupla de frente.',
  },
  LINHA_BAIXA: {
    id: 'LINHA_BAIXA',
    strongAgainst: ['CONTRA_ATAQUE_RAPIDO', 'TRANSICAO_RAPIDA', 'JOGO_DIRETO'],
    weakAgainst: ['ALAS_OFENSIVOS', 'TIKI_TAKA', 'TUDO_OU_NADA'],
    strongLabel: 'Contra-Ataque e Jogo Direto',
    weakLabel: 'Alas Ofensivos e Tiki-Taka',
    idealFormations11: ['5-3-2', '4-1-4-1', '4-4-2 Clássico'],
    idealFormations5: ['2-2 Quadrado (Futsal)', '3-1 Compacto (Futsal)'],
    keyAttributes: 'DEF + FIS na proteção da área',
    coachTip: 'Fecha o funil central e segura vitórias; cuidado com jogadas abertas pelos lados.',
  },
  ALAS_OFENSIVOS: {
    id: 'ALAS_OFENSIVOS',
    strongAgainst: ['LINHA_BAIXA', 'CONTROLE_DE_RITMO'],
    weakAgainst: ['TRANSICAO_RAPIDA', 'CONTRA_ATAQUE_RAPIDO'],
    strongLabel: 'Linha Baixa e Retrancas',
    weakLabel: 'Transição Rápida pelos lados',
    idealFormations11: ['4-3-3 Ofensivo', '3-5-2', '4-1-4-1'],
    idealFormations5: ['1-2-1 Losango (Futsal)', '3-1 Compacto (Futsal)'],
    keyAttributes: 'VEL + PAS nas alas',
    coachTip: 'Abre defesas fechadas pelas laterais buscando a segunda trave, mas expõe o contra-ataque.',
  },
  TRANSICAO_RAPIDA: {
    id: 'TRANSICAO_RAPIDA',
    strongAgainst: ['ALAS_OFENSIVOS', 'POSSE_DE_BOLA'],
    weakAgainst: ['LINHA_BAIXA', 'CONTROLE_DE_RITMO'],
    strongLabel: 'Alas Ofensivos e Posse de Bola',
    weakLabel: 'Linha Baixa compacta',
    idealFormations11: ['4-2-3-1', '4-3-3 Ofensivo', '4-4-2 Clássico'],
    idealFormations5: ['1-2-1 Losango (Futsal)', '2-2 Quadrado (Futsal)'],
    keyAttributes: 'VEL + PAS equilibrados',
    coachTip: 'Acelera assim que recupera a posse para pegar o adversário desarrumado.',
  },
  CONTROLE_DE_RITMO: {
    id: 'CONTROLE_DE_RITMO',
    strongAgainst: ['CONTRA_ATAQUE_RAPIDO', 'TUDO_OU_NADA', 'TRANSICAO_RAPIDA'],
    weakAgainst: ['PRESSAO_ALTA', 'ALAS_OFENSIVOS'],
    strongLabel: 'Contra-Ataque e Tudo ou Nada',
    weakLabel: 'Pressão Alta e Alas Ofensivos',
    idealFormations11: ['4-2-3-1', '4-1-4-1', '4-4-2 Clássico'],
    idealFormations5: ['4-0 Rodízio (Futsal)', '2-2 Quadrado (Futsal)'],
    keyAttributes: 'PAS + FIS estáveis',
    coachTip: 'Economiza fôlego no 1º tempo para dominar os minutos finais quando o rival cansar.',
  },
  TUDO_OU_NADA: {
    id: 'TUDO_OU_NADA',
    strongAgainst: ['LINHA_BAIXA'],
    weakAgainst: ['CONTRA_ATAQUE_RAPIDO', 'POSSE_DE_BOLA', 'CONTROLE_DE_RITMO'],
    strongLabel: 'Retrancas (Linha Baixa)',
    weakLabel: 'Contra-Ataque e Controle de Ritmo',
    idealFormations11: ['4-3-3 Ofensivo', '3-5-2'],
    idealFormations5: ['1-1-2 Pressão (Futsal)', '2-2 Quadrado (Futsal)'],
    keyAttributes: 'FIN + FIS + troca rápida',
    coachTip: 'Pressão total com superioridade numérica; alto risco de levar gol em transições rápidas.',
  },
};

export interface TacticalMatchupReport {
  netAdvantagePct: number; // roughly -14 .. +14
  attackEdge: number; // -0.15 .. +0.15
  defenseEdge: number; // -0.15 .. +0.15
  possessionEdge: number; // -0.15 .. +0.15
  verdict: 'VANTAGEM' | 'EQUILIBRADO' | 'DESVANTAGEM';
  headline: string;
  reasons: string[];
  recommendedCounter: {
    playStyle: PlayStyleId;
    playStyleName: string;
    mentality: Mentality;
    defensiveLine: DefensiveLine;
    passingStyle: PassingStyle;
    attackFocus: AttackFocus;
    reason: string;
    expectedGainPct: number;
  };
}

export interface SquadChemistryReport {
  score: number; // 0..100
  label: string;
  attackBonus: number;
  defenseBonus: number;
  outOfPositionCount: number;
  avgEnergy: number;
  strengths: string[];
  issues: string[];
}

export function evaluateTacticalMatchup(
  own: TeamTactics,
  opp: TeamTactics,
  teamSize: 5 | 11 = 11,
  ownClub?: Club,
  oppClub?: Club
): TacticalMatchupReport {
  let score = 0;
  let attackEdge = 0;
  let defenseEdge = 0;
  let possessionEdge = 0;
  const reasons: string[] = [];

  const stylesCatalog = getPlayStylesForTeamSize(teamSize);
  const isFutsal = teamSize === 5;
  const ownIntel = PLAY_STYLE_INTEL[own.playStyle];
  const oppIntel = PLAY_STYLE_INTEL[opp.playStyle];

  if (ownIntel?.strongAgainst.includes(opp.playStyle)) {
    score += 6;
    attackEdge += 0.06;
    defenseEdge += 0.03;
    reasons.push(
      `Seu estilo (${stylesCatalog.find((s) => s.id === own.playStyle)?.name}) encaixa bem contra ${
        stylesCatalog.find((s) => s.id === opp.playStyle)?.name
      }.`
    );
  }
  if (oppIntel?.strongAgainst.includes(own.playStyle)) {
    score -= 6;
    attackEdge -= 0.04;
    defenseEdge -= 0.05;
    reasons.push(
      `Cuidado: o estilo rival (${
        stylesCatalog.find((s) => s.id === opp.playStyle)?.name
      }) explora vulnerabilidades da sua proposta.`
    );
  }

  // Defensive line vs vertical / wing attacks
  if (opp.defensiveLine === 'ADIANTADA') {
    if (
      own.playStyle === 'CONTRA_ATAQUE_RAPIDO' ||
      own.playStyle === 'JOGO_DIRETO' ||
      own.playStyle === 'TRANSICAO_RAPIDA' ||
      own.attackFocus === 'COUNTER'
    ) {
      score += 4;
      attackEdge += 0.05;
      reasons.push(
        isFutsal
          ? 'Sua saída vertical explora os espaços atrás da marcação pressão rival na quadra.'
          : 'Sua saída vertical explora o espaço atrás da linha adiantada rival.'
      );
    } else if (own.passingStyle === 'CURTO' && own.playStyle === 'POSSE_DE_BOLA') {
      score -= 2;
      possessionEdge -= 0.04;
      reasons.push('Pressão alta rival pode encurtar seus passes curtos na saída.');
    }
  } else if (opp.defensiveLine === 'RECUADA') {
    if (
      own.playStyle === 'ALAS_OFENSIVOS' ||
      own.attackFocus === 'LEFT' ||
      own.attackFocus === 'RIGHT' ||
      own.setPieceMode === 'AERIAL'
    ) {
      score += 4;
      attackEdge += 0.05;
      reasons.push(
        isFutsal
          ? 'Jogo aberto pelas alas e chutes de pisada ajudam a furar a quadra baixa rival.'
          : 'Jogo aberto pelas pontas ajuda a furar a linha recuada do adversário.'
      );
    } else if (own.playStyle === 'CONTRA_ATAQUE_RAPIDO') {
      score -= 3;
      attackEdge -= 0.04;
      reasons.push(
        isFutsal
          ? 'Rival marca em quadra baixa (6m) e tira o espaço do seu contra-ataque.'
          : 'Rival recua a zaga e tira o espaço do seu contra-ataque.'
      );
    }
  }

  // High pressure vs short passing without possession structure
  if (
    opp.pressure === 'ALTA' &&
    own.passingStyle === 'CURTO' &&
    own.playStyle !== 'TIKI_TAKA' &&
    own.playStyle !== 'POSSE_DE_BOLA'
  ) {
    score -= 3;
    possessionEdge -= 0.05;
    defenseEdge -= 0.02;
    reasons.push('Passe curto sob pressão alta rival aumenta risco de roubada perto da área.');
  }

  // Own high line exposure against pace/direct rival
  if (
    own.defensiveLine === 'ADIANTADA' &&
    (opp.playStyle === 'CONTRA_ATAQUE_RAPIDO' ||
      opp.playStyle === 'JOGO_DIRETO' ||
      opp.attackFocus === 'COUNTER')
  ) {
    score -= 4;
    defenseEdge -= 0.05;
    reasons.push(
      isFutsal
        ? 'Marcação quadra toda deixa o pivô rival com espaço nas suas costas.'
        : 'Sua linha adiantada deixa espaço perigoso para lançamentos diretos do rival.'
    );
  }

  // Flank exploit vs 3-back or attacking-wing formations
  if (
    (opp.formation === '3-5-2' ||
      opp.formation === '4-3-3 Ofensivo' ||
      opp.formation === '1-1-2 Pressão (Futsal)' ||
      opp.formation === '1-1-2 (4+1)') &&
    (own.playStyle === 'ALAS_OFENSIVOS' ||
      own.attackFocus === 'LEFT' ||
      own.attackFocus === 'RIGHT')
  ) {
    score += 3;
    attackEdge += 0.04;
    reasons.push(`Ataque pelos flancos castiga os corredores da estratégia ${opp.formation} observada.`);
  }

  // Midfield control advantage
  if (
    (own.playStyle === 'TIKI_TAKA' || own.playStyle === 'POSSE_DE_BOLA') &&
    (opp.formation === '5-3-2' ||
      opp.formation === '4-4-2 Clássico' ||
      opp.formation === '2-2 Quadrado (Futsal)' ||
      opp.formation === '2-2 (4+1)')
  ) {
    score += 2;
    possessionEdge += 0.06;
  }

  if (isFutsal && own.flyingGoalkeeper) {
    score += 1;
    attackEdge += 0.05;
    defenseEdge -= 0.04;
    possessionEdge += 0.04;
    reasons.push('Goleiro-linha ativo cria superioridade 5x4 no ataque (cuidado com contra-ataque sem goleiro).');
  }

  // Formation + style natural synergy check
  const idealForms = teamSize === 5 ? ownIntel?.idealFormations5 : ownIntel?.idealFormations11;
  if (idealForms?.includes(own.formation)) {
    score += 2;
    attackEdge += 0.02;
    defenseEdge += 0.02;
    reasons.push(`A formação ${own.formation} potencializa seu estilo atual.`);
  }

  // Opponent study & targeted instructions edge
  const plan = own.opponentPlan;
  if (plan) {
    const oppPlayerSet = oppClub ? new Set(oppClub.players.map((p) => p.id)) : null;
    const ownStarterSet = ownClub ? new Set(ownClub.starterIds.filter(Boolean)) : null;

    const validMarks = (plan.manMarks || []).filter((rule) => {
      if (!rule.targetPlayerId || !rule.markerPlayerId) return false;
      if (oppPlayerSet && !oppPlayerSet.has(rule.targetPlayerId)) return false;
      if (ownStarterSet && !ownStarterSet.has(rule.markerPlayerId)) return false;
      return true;
    });

    if (validMarks.length > 0) {
      let markGain = 0;
      validMarks.slice(0, 3).forEach((rule) => {
        const marker = ownClub?.players.find((p) => p.id === rule.markerPlayerId);
        const markerBonus = marker ? Math.max(0.6, (marker.stats.def + marker.stats.fis) / 160) : 1;
        markGain += (rule.intensity === 'HARD_TACKLE' ? 2.1 : 1.6) * markerBonus;
      });
      const capped = Math.min(5, markGain);
      score += capped;
      defenseEdge += capped * 0.012;
      reasons.push(
        `Plano de marcação individual ativo em ${validMarks.length} destaque(s) do adversário.`
      );
    }

    const hardTargets = (plan.hardTacklePlayerIds || []).filter(
      (id) => !oppPlayerSet || oppPlayerSet.has(id)
    );
    if (hardTargets.length > 0) {
      score += Math.min(2, hardTargets.length * 0.8);
      defenseEdge += Math.min(0.025, hardTargets.length * 0.01);
    }

    if (plan.lockChannel && plan.lockChannel !== 'NONE') {
      const oppPreferred = opp.attackFocus;
      if (
        (plan.lockChannel === 'LEFT' && oppPreferred === 'LEFT') ||
        (plan.lockChannel === 'RIGHT' && oppPreferred === 'RIGHT') ||
        (plan.lockChannel === 'CENTER' && (oppPreferred === 'CENTER' || opp.playStyle === 'TIKI_TAKA'))
      ) {
        score += 2.5;
        defenseEdge += 0.03;
        reasons.push(`Bloqueio de setor fecha o corredor preferido do rival.`);
      } else {
        score += 1;
        defenseEdge += 0.012;
      }
    }

    if (plan.shotInstruction === 'LONG_SHOTS' && (opp.defensiveLine === 'RECUADA' || opp.playStyle === 'LINHA_BAIXA')) {
      score += 2;
      attackEdge += 0.025;
      reasons.push('Ordem de chutes de longe pune a retranca adversária.');
    } else if (plan.shotInstruction === 'INSIDE_BOX' && opp.defensiveLine === 'ADIANTADA') {
      score += 1.5;
      attackEdge += 0.02;
    }

    if (!isFutsal && plan.offsideTrap && own.defensiveLine !== 'RECUADA') {
      score += 1.5;
      defenseEdge += 0.022;
    }
  }

  const clampedScore = Math.max(-14, Math.min(16, Math.round(score)));
  const verdict: TacticalMatchupReport['verdict'] =
    clampedScore >= 3 ? 'VANTAGEM' : clampedScore <= -3 ? 'DESVANTAGEM' : 'EQUILIBRADO';

  const headline =
    verdict === 'VANTAGEM'
      ? `Vantagem Tática (+${clampedScore}%) · Leitura favorável sobre a estratégia ${opp.formation} observada`
      : verdict === 'DESVANTAGEM'
      ? `Alerta Tático (${clampedScore}%) · Estratégia recente do rival leva vantagem no encaixe`
      : 'Duelo Tático Equilibrado · Decisão nos detalhes e na escalação';

  if (reasons.length === 0) {
    reasons.push('As duas equipes se anulam taticamente; ajustes finos e substituições farão diferença.');
  }

  const recommendedCounter = computeRecommendedCounter(own, opp, teamSize, clampedScore);

  return {
    netAdvantagePct: clampedScore,
    attackEdge: Math.max(-0.15, Math.min(0.16, attackEdge)),
    defenseEdge: Math.max(-0.15, Math.min(0.16, defenseEdge)),
    possessionEdge: Math.max(-0.15, Math.min(0.15, possessionEdge)),
    verdict,
    headline,
    reasons,
    recommendedCounter,
  };
}

function computeRecommendedCounter(
  currentOwn: TeamTactics,
  opp: TeamTactics,
  teamSize: 5 | 11,
  currentScore: number
): TacticalMatchupReport['recommendedCounter'] {
  let playStyle: PlayStyleId = 'TRANSICAO_RAPIDA';
  let mentality: Mentality = 'EQUILIBRADO';
  let defensiveLine: DefensiveLine = 'EQUILIBRADA';
  let passingStyle: PassingStyle = 'MISTO';
  let attackFocus: AttackFocus = 'BALANCED';
  let reason = 'Equilibra transição rápida e proteção defensiva contra a proposta do rival.';

  if (opp.playStyle === 'PRESSAO_ALTA' || opp.defensiveLine === 'ADIANTADA' || opp.playStyle === 'TUDO_OU_NADA') {
    playStyle = 'CONTRA_ATAQUE_RAPIDO';
    mentality = 'EQUILIBRADO';
    defensiveLine = 'RECUADA';
    passingStyle = 'LONGO';
    attackFocus = 'COUNTER';
    reason = 'Recua a linha e lança em velocidade nas costas da marcação alta adversária.';
  } else if (opp.playStyle === 'LINHA_BAIXA' || opp.mentality === 'RETRANCA' || opp.defensiveLine === 'RECUADA') {
    playStyle = 'ALAS_OFENSIVOS';
    mentality = 'OFENSIVO';
    defensiveLine = 'EQUILIBRADA';
    passingStyle = 'MISTO';
    attackFocus = 'LEFT';
    reason = 'Abre o campo com pontas e laterais para furar o ferrolho defensivo.';
  } else if (opp.playStyle === 'POSSE_DE_BOLA' || opp.playStyle === 'TIKI_TAKA') {
    playStyle = 'PRESSAO_ALTA';
    mentality = 'OFENSIVO';
    defensiveLine = 'ADIANTADA';
    passingStyle = 'MISTO';
    attackFocus = 'CENTER';
    reason = 'Pressiona a saída curta para roubar a bola perto da área adversária.';
  } else if (opp.playStyle === 'CONTRA_ATAQUE_RAPIDO' || opp.playStyle === 'TRANSICAO_RAPIDA') {
    playStyle = 'CONTROLE_DE_RITMO';
    mentality = 'EQUILIBRADO';
    defensiveLine = 'RECUADA';
    passingStyle = 'CURTO';
    attackFocus = 'CENTER';
    reason = 'Controla a posse com linha protegida para negar contra-ataques em velocidade.';
  } else if (opp.playStyle === 'ALAS_OFENSIVOS') {
    playStyle = 'TRANSICAO_RAPIDA';
    mentality = 'EQUILIBRADO';
    defensiveLine = 'EQUILIBRADA';
    passingStyle = 'MISTO';
    attackFocus = 'COUNTER';
    reason = 'Aproveita os corredores vazios deixados pelos laterais ofensivos do rival.';
  } else if (opp.playStyle === 'JOGO_DIRETO') {
    playStyle = 'POSSE_DE_BOLA';
    mentality = 'EQUILIBRADO';
    defensiveLine = 'RECUADA';
    passingStyle = 'CURTO';
    attackFocus = 'BALANCED';
    reason = 'Esconde a bola com passes curtos e protege a última linha contra ligações diretas.';
  }

  // Evaluate exact gain if switched
  const simReportScore = (() => {
    const testTactics: TeamTactics = {
      ...currentOwn,
      playStyle,
      mentality,
      defensiveLine,
      passingStyle,
      attackFocus,
    };
    const ownIntel = PLAY_STYLE_INTEL[testTactics.playStyle];
    let s = ownIntel.strongAgainst.includes(opp.playStyle) ? 6 : 0;
    if (opp.defensiveLine === 'ADIANTADA' && playStyle === 'CONTRA_ATAQUE_RAPIDO') s += 4;
    if (opp.defensiveLine === 'RECUADA' && playStyle === 'ALAS_OFENSIVOS') s += 4;
    const idealForms = teamSize === 5 ? ownIntel.idealFormations5 : ownIntel.idealFormations11;
    if (idealForms.includes(currentOwn.formation)) s += 2;
    return Math.min(12, Math.max(4, s));
  })();

  const stylesCatalog = getPlayStylesForTeamSize(teamSize);
  const playStyleName = stylesCatalog.find((s) => s.id === playStyle)?.name || playStyle;

  return {
    playStyle,
    playStyleName,
    mentality,
    defensiveLine,
    passingStyle,
    attackFocus,
    reason,
    expectedGainPct: Math.max(2, simReportScore - currentScore),
  };
}

export function evaluateSquadChemistry(club: Club): SquadChemistryReport {
  const slots = FORMATIONS[club.tactics.formation] || [];
  const starters = club.starterIds
    .map((id) => club.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  if (starters.length === 0 || slots.length === 0) {
    return {
      score: 65,
      label: 'Elenco Incompleto',
      attackBonus: 0,
      defenseBonus: 0,
      outOfPositionCount: 0,
      avgEnergy: 80,
      strengths: [],
      issues: ['Complete a escalação titular para destravar o entrosamento tático.'],
    };
  }

  let fitPoints = 0;
  let outOfPositionCount = 0;

  slots.forEach((slot, idx) => {
    const p = club.players.find((pl) => pl.id === club.starterIds[idx]);
    if (!p) return;
    if (p.position === slot.label) {
      fitPoints += 10;
    } else if (canPlayerPlaySlot(p, slot, idx)) {
      fitPoints += 7;
    } else {
      fitPoints += 1;
      outOfPositionCount += 1;
    }
  });

  const positionalFitPct = (fitPoints / (slots.length * 10)) * 100;
  const avgEnergy = Math.round(
    starters.reduce((sum, p) => sum + p.energy, 0) / starters.length
  );

  // Style fit check
  const outfield = starters.filter((p) => p.position !== 'GOL');
  const avgVel = outfield.length
    ? outfield.reduce((s, p) => s + p.stats.vel, 0) / outfield.length
    : 75;
  const avgPas = outfield.length
    ? outfield.reduce((s, p) => s + p.stats.pas, 0) / outfield.length
    : 75;
  const avgDef = outfield.length
    ? outfield.reduce((s, p) => s + p.stats.def, 0) / outfield.length
    : 75;
  const avgFis = outfield.length
    ? outfield.reduce((s, p) => s + p.stats.fis, 0) / outfield.length
    : 75;

  const style = club.tactics.playStyle;
  let styleFitScore = 76;
  const strengths: string[] = [];
  const issues: string[] = [];

  if (style === 'CONTRA_ATAQUE_RAPIDO' || style === 'TRANSICAO_RAPIDA') {
    styleFitScore = Math.min(100, Math.max(55, 68 + (avgVel - 73) * 2.2));
    if (avgVel >= 78) strengths.push('Ataque veloz ideal para transições rápidas.');
    else issues.push('Velocidade média baixa para contra-ataques — considere Posse ou Controle.');
  } else if (style === 'TIKI_TAKA' || style === 'POSSE_DE_BOLA' || style === 'CONTROLE_DE_RITMO') {
    styleFitScore = Math.min(100, Math.max(55, 68 + (avgPas - 73) * 2.2));
    if (avgPas >= 77) strengths.push('Elenco com bom passe para controlar o meio-campo.');
    else issues.push('Passe médio modesto para jogo de posse.');
  } else if (style === 'PRESSAO_ALTA' || style === 'TUDO_OU_NADA') {
    styleFitScore = Math.min(100, Math.max(52, 66 + (avgFis - 72) * 1.8 + (avgEnergy - 80) * 0.6));
    if (avgEnergy < 74) issues.push('Energia baixa reduz a eficiência da Pressão Alta.');
    else if (avgFis >= 76) strengths.push('Boa intensidade física para pressionar a saída.');
  } else if (style === 'LINHA_BAIXA') {
    styleFitScore = Math.min(100, Math.max(58, 70 + (avgDef - 70) * 1.8));
    if (avgDef >= 72) strengths.push('Sistema defensivo sólido para sustentar linha baixa.');
  } else if (style === 'ALAS_OFENSIVOS') {
    const wingCount = starters.filter((p) => ['PE', 'PD', 'LE', 'LD'].includes(p.position)).length;
    styleFitScore = Math.min(100, Math.max(56, 66 + wingCount * 7 + (avgVel - 74) * 1.2));
    if (wingCount >= 2) strengths.push('Pontas e laterais bem posicionados para cruzar.');
    else issues.push('Poucos jogadores de lado para Alas Ofensivos — 4-3-3 ou 3-5-2 rendem melhor.');
  } else {
    styleFitScore = Math.min(100, Math.max(58, 70 + (avgFis - 72) * 1.6));
  }

  const teamSize: 5 | 11 = slots.length === 5 ? 5 : 11;
  const intel = PLAY_STYLE_INTEL[style];
  const idealForms = teamSize === 5 ? intel.idealFormations5 : intel.idealFormations11;
  const formBonus = idealForms.includes(club.tactics.formation) ? 8 : 0;
  if (formBonus > 0) {
    strengths.push(`Formação ${club.tactics.formation} combina perfeitamente com o estilo.`);
  }

  if (outOfPositionCount > 0) {
    issues.push(`${outOfPositionCount} titular(es) fora da função ideal.`);
  } else {
    strengths.push('Todos os titulares atuando em funções compatíveis.');
  }

  const rawScore =
    positionalFitPct * 0.45 +
    styleFitScore * 0.35 +
    Math.min(100, avgEnergy) * 0.12 +
    Math.min(100, club.morale) * 0.08 +
    formBonus * 0.5;

  const score = Math.max(40, Math.min(99, Math.round(rawScore)));
  const label =
    score >= 88
      ? 'Sintonia Fina'
      : score >= 76
      ? 'Encaixe Sólido'
      : score >= 64
      ? 'Ajustável'
      : 'Desentrosado';

  const bonusFactor = (score - 72) / 250; // roughly -0.12 .. +0.11

  return {
    score,
    label,
    attackBonus: bonusFactor,
    defenseBonus: bonusFactor * 0.9,
    outOfPositionCount,
    avgEnergy,
    strengths,
    issues,
  };
}

export interface CoachRankInfo {
  rankTitle: string;
  level: number;
  xp: number;
  nextLevelXp: number;
  progressPct: number;
}

export function getCoachRankInfo(xp = 0): CoachRankInfo {
  const tiers = [
    { min: 0, title: 'Técnico Estreante', level: 1 },
    { min: 80, title: 'Estrategista', level: 2 },
    { min: 200, title: 'Tático Sênior', level: 3 },
    { min: 380, title: 'Mestre da Prancheta', level: 4 },
    { min: 620, title: 'Lenda Campeã', level: 5 },
  ];
  let idx = 0;
  for (let i = tiers.length - 1; i >= 0; i--) {
    if (xp >= tiers[i].min) {
      idx = i;
      break;
    }
  }
  const current = tiers[idx];
  const next = tiers[idx + 1];
  if (!next) {
    return {
      rankTitle: current.title,
      level: current.level,
      xp,
      nextLevelXp: current.min,
      progressPct: 100,
    };
  }
  const span = Math.max(1, next.min - current.min);
  const progressPct = Math.max(0, Math.min(100, Math.round(((xp - current.min) / span) * 100)));
  return {
    rankTitle: current.title,
    level: current.level,
    xp,
    nextLevelXp: next.min,
    progressPct,
  };
}

export interface CoachMissionStatus {
  id: string;
  title: string;
  description: string;
  rewardCashM: number;
  rewardMorale: number;
  rewardXp: number;
  progressText: string;
  completed: boolean;
  claimed: boolean;
}

export function evaluateCoachMissions(
  club: Club,
  tablePosition: number
): CoachMissionStatus[] {
  const claimedSet = new Set(club.claimedMissionIds || []);
  const bestStreak = club.bestWinStreak ?? club.winStreak ?? 0;
  const cleanSheets = club.cleanSheets ?? 0;
  const stylesWon = club.stylesWonWith || [];
  const altStyleWins = stylesWon.filter((s) => s !== 'CONTRA_ATAQUE_RAPIDO').length;

  const list: CoachMissionStatus[] = [
    {
      id: 'FIRST_WIN',
      title: 'Estreia Vitoriosa',
      description: 'Vença sua primeira partida no comando do clube.',
      rewardCashM: 15,
      rewardMorale: 4,
      rewardXp: 40,
      progressText: `${Math.min(1, club.wins)}/1 vitória`,
      completed: club.wins >= 1,
      claimed: claimedSet.has('FIRST_WIN'),
    },
    {
      id: 'CLEAN_SHEET',
      title: 'Muralha Defensiva',
      description: 'Termine 1 partida sem sofrer nenhum gol (Clean Sheet).',
      rewardCashM: 18,
      rewardMorale: 4,
      rewardXp: 45,
      progressText: `${Math.min(1, cleanSheets)}/1 jogo sem sofrer gol`,
      completed: cleanSheets >= 1,
      claimed: claimedSet.has('CLEAN_SHEET'),
    },
    {
      id: 'TACTICAL_MASTER',
      title: 'Estudioso da Tática',
      description: 'Vença um jogo aplicando um estilo diferente do padrão (Contra-Ataque).',
      rewardCashM: 22,
      rewardMorale: 5,
      rewardXp: 60,
      progressText: `${Math.min(1, altStyleWins)}/1 vitória tática`,
      completed: altStyleWins >= 1,
      claimed: claimedSet.has('TACTICAL_MASTER'),
    },
    {
      id: 'WIN_STREAK_2',
      title: 'Sequência Imparável',
      description: 'Engate 2 vitórias seguidas na competição.',
      rewardCashM: 25,
      rewardMorale: 5,
      rewardXp: 70,
      progressText: `${Math.min(2, bestStreak)}/2 seguidas`,
      completed: bestStreak >= 2,
      claimed: claimedSet.has('WIN_STREAK_2'),
    },
    {
      id: 'GOALS_8',
      title: 'Ataque Letal',
      description: 'Alcance 8 gols marcados na temporada.',
      rewardCashM: 25,
      rewardMorale: 4,
      rewardXp: 65,
      progressText: `${Math.min(8, club.goalsFor)}/8 gols`,
      completed: club.goalsFor >= 8,
      claimed: claimedSet.has('GOALS_8'),
    },
    {
      id: 'TOP4_ZONE',
      title: 'Zona da Libertadora',
      description: 'Fique no G-4 da tabela após pelo menos 3 jogos disputados.',
      rewardCashM: 35,
      rewardMorale: 6,
      rewardXp: 90,
      progressText:
        club.played >= 3 ? `${tablePosition}º lugar (Meta: Top 4)` : `${club.played}/3 jogos`,
      completed: club.played >= 3 && tablePosition >= 1 && tablePosition <= 4,
      claimed: claimedSet.has('TOP4_ZONE'),
    },
  ];

  return list;
}

export interface MatchPayoutSummary {
  baseResultM: number;
  cleanSheetBonusM: number;
  streakBonusM: number;
  goalFestBonusM: number;
  totalCashM: number;
  xpEarned: number;
  nextWinStreak: number;
  headline: string;
}

export function calculateMatchPayout(params: {
  goalsFor: number;
  goalsAgainst: number;
  won: boolean;
  draw: boolean;
  prevWinStreak: number;
}): MatchPayoutSummary {
  const { goalsFor, goalsAgainst, won, draw, prevWinStreak } = params;
  const nextWinStreak = won ? prevWinStreak + 1 : 0;
  const baseResultM = won ? 5 : draw ? 2 : 0;
  const cleanSheetBonusM = goalsAgainst === 0 && (won || draw) ? 3 : 0;
  const streakBonusM = won && nextWinStreak >= 2 ? Math.min(8, nextWinStreak * 2) : 0;
  const goalFestBonusM = won && goalsFor >= 3 ? 2 : 0;
  const totalCashM = baseResultM + cleanSheetBonusM + streakBonusM + goalFestBonusM;
  const xpEarned = won ? 45 + (nextWinStreak >= 2 ? 15 : 0) : draw ? 20 : 10;

  const headline = won
    ? nextWinStreak >= 2
      ? `Vitória em sequência (${nextWinStreak}x)!`
      : 'Vitória premiada em caixa!'
    : draw
    ? 'Empate rende prêmio de bilheteria'
    : 'Experiência tática acumulada (+10 XP)';

  return {
    baseResultM,
    cleanSheetBonusM,
    streakBonusM,
    goalFestBonusM,
    totalCashM,
    xpEarned,
    nextWinStreak,
    headline,
  };
}

export function buildBotDistinctTactics(index: number, teamSize: 5 | 11): TeamTactics {
  const formations = getFormationsForTeamSize(teamSize);
  const presets: Omit<TeamTactics, 'formation'>[] = [
    {
      playStyle: 'PRESSAO_ALTA',
      mentality: 'OFENSIVO',
      pressure: 'ALTA',
      defensiveLine: 'ADIANTADA',
      passingStyle: 'MISTO',
      attackFocus: 'BALANCED',
    },
    {
      playStyle: 'POSSE_DE_BOLA',
      mentality: 'EQUILIBRADO',
      pressure: 'MEDIA',
      defensiveLine: 'EQUILIBRADA',
      passingStyle: 'CURTO',
      attackFocus: 'CENTER',
    },
    {
      playStyle: 'CONTRA_ATAQUE_RAPIDO',
      mentality: 'DEFENSIVO',
      pressure: 'BAIXA',
      defensiveLine: 'RECUADA',
      passingStyle: 'LONGO',
      attackFocus: 'COUNTER',
    },
    {
      playStyle: 'ALAS_OFENSIVOS',
      mentality: 'OFENSIVO',
      pressure: 'MEDIA',
      defensiveLine: 'EQUILIBRADA',
      passingStyle: 'MISTO',
      attackFocus: 'LEFT',
    },
    {
      playStyle: 'TIKI_TAKA',
      mentality: 'OFENSIVO',
      pressure: 'ALTA',
      defensiveLine: 'ADIANTADA',
      passingStyle: 'CURTO',
      attackFocus: 'CENTER',
    },
    {
      playStyle: 'LINHA_BAIXA',
      mentality: 'RETRANCA',
      pressure: 'BAIXA',
      defensiveLine: 'RECUADA',
      passingStyle: 'LONGO',
      attackFocus: 'COUNTER',
    },
    {
      playStyle: 'TRANSICAO_RAPIDA',
      mentality: 'EQUILIBRADO',
      pressure: 'MEDIA',
      defensiveLine: 'EQUILIBRADA',
      passingStyle: 'MISTO',
      attackFocus: 'RIGHT',
    },
    {
      playStyle: 'JOGO_DIRETO',
      mentality: 'OFENSIVO',
      pressure: 'MEDIA',
      defensiveLine: 'EQUILIBRADA',
      passingStyle: 'LONGO',
      attackFocus: 'BALANCED',
    },
    {
      playStyle: 'CONTROLE_DE_RITMO',
      mentality: 'EQUILIBRADO',
      pressure: 'BAIXA',
      defensiveLine: 'RECUADA',
      passingStyle: 'CURTO',
      attackFocus: 'BALANCED',
    },
  ];
  const base = presets[index % presets.length];
  const formation = formations[index % formations.length];
  return {
    ...base,
    formation,
  };
}

export type PlayerPersonalityId =
  | 'BOMBARDEIRO'
  | 'DRIBLADOR'
  | 'MAESTRO'
  | 'VELOCISTA'
  | 'XERIFE'
  | 'ARTILHEIRO'
  | 'GUARDIAO'
  | 'EQUILIBRADO';

export interface PlayerPersonalityProfile {
  id: PlayerPersonalityId;
  label: string;
  shortTag: string;
  summary: string;
  accentColor: string;
  longShotBias: number;
  dribbleBias: number;
  passVisionBias: number;
  switchBias: number;
  sprintBias: number;
  foulBias: number;
  tackleAggression: number;
  finishingBias: number;
  boxPresenceBias: number;
}

export function getPlayerPersonality(player: Player): PlayerPersonalityProfile {
  if (player.position === 'GOL') {
    return {
      id: 'GUARDIAO',
      label: 'Guardião da Meta',
      shortTag: 'Guardião',
      summary: 'Reflexos apurados sob as traves e reposição segura na saída de jogo.',
      accentColor: '#f59e0b',
      longShotBias: 0,
      dribbleBias: 0.4,
      passVisionBias: 1.05,
      switchBias: 0.9,
      sprintBias: 1.0,
      foulBias: 0.5,
      tackleAggression: 1.0,
      finishingBias: 0.6,
      boxPresenceBias: 1.0,
    };
  }

  const { vel, fin, pas, dri, def, fis } = player.stats;
  const isDefenderOrHolding =
    player.position === 'ZAG' || player.position === 'VOL';
  const isAttackerOrMid =
    player.position === 'ATA' ||
    player.position === 'PE' ||
    player.position === 'PD' ||
    player.position === 'MEI' ||
    player.position === 'MC';

  // 1. Xerife / Marcador Implacável: high physicality & defense -> hard tackles, more fouls & cards
  if (
    (fis >= 80 && def >= 75) ||
    (isDefenderOrHolding && fis >= 76 && fis + def >= fin + dri + 12) ||
    (def >= 80 && fis >= 74 && def >= pas && def >= dri)
  ) {
    return {
      id: 'XERIFE',
      label: 'Xerife Implacável',
      shortTag: 'Xerife',
      summary: 'Chega firme nas divididas, encurta o espaço e comete mais faltas táticas.',
      accentColor: '#ef4444',
      longShotBias: 0.65,
      dribbleBias: 0.7,
      passVisionBias: 0.92,
      switchBias: 0.95,
      sprintBias: 1.0,
      foulBias: fis >= 84 ? 2.45 : 2.0,
      tackleAggression: 1.35,
      finishingBias: 0.85,
      boxPresenceBias: 1.15,
    };
  }

  // 2. Bombardeiro de Longe: high finishing + shot power (fis) -> shoots from outside the box
  if (
    isAttackerOrMid &&
    ((fin >= 80 && fis >= 77) ||
      (fin >= 78 && fis >= 80) ||
      (fin >= 76 && fis >= 75 && fin + fis >= dri + pas + 4))
  ) {
    return {
      id: 'BOMBARDEIRO',
      label: 'Bombardeiro de Longe',
      shortTag: 'Chute Forte',
      summary: 'Arrisca bombas potentes de fora da área assim que encontra espaço.',
      accentColor: '#f97316',
      longShotBias: 2.55,
      dribbleBias: 0.95,
      passVisionBias: 0.96,
      switchBias: 1.0,
      sprintBias: 1.02,
      foulBias: 1.05,
      tackleAggression: 1.0,
      finishingBias: 1.18,
      boxPresenceBias: 1.12,
    };
  }

  // 3. Driblador Liso: top dribbling -> weaves 1v1, draws fouls, carries aggressively
  if (
    (dri >= 81 && dri >= fin - 2 && dri >= def + 6) ||
    (dri >= 75 && dri >= vel && dri >= pas && dri >= fin && player.position !== 'ZAG')
  ) {
    return {
      id: 'DRIBLADOR',
      label: 'Driblador Liso',
      shortTag: 'Driblador',
      summary: 'Parte para cima no 1x1, entorta marcadores e cava faltas perto da área.',
      accentColor: '#10b981',
      longShotBias: 0.9,
      dribbleBias: 1.65,
      passVisionBias: 1.04,
      switchBias: 0.95,
      sprintBias: 1.12,
      foulBias: 0.85,
      tackleAggression: 0.92,
      finishingBias: 1.05,
      boxPresenceBias: 1.08,
    };
  }

  // 4. Maestro / Garçom: elite passing -> switches play, triangles, killer through-balls
  if (
    (pas >= 80 && pas >= fin - 2) ||
    (['MC', 'MEI', 'VOL'].includes(player.position) && pas >= 74 && pas >= dri && pas >= def)
  ) {
    return {
      id: 'MAESTRO',
      label: 'Maestro Garçom',
      shortTag: 'Maestro',
      summary: 'Dita o ritmo com passes de primeira, inversões e bolas enfiadas precisas.',
      accentColor: '#38bdf8',
      longShotBias: 0.95,
      dribbleBias: 0.92,
      passVisionBias: 1.38,
      switchBias: 1.48,
      sprintBias: 0.98,
      foulBias: 0.8,
      tackleAggression: 0.96,
      finishingBias: 1.02,
      boxPresenceBias: 0.95,
    };
  }

  // 5. Velocista: pace standout -> explosive bursts & runs behind high lines
  if (vel >= 81 && vel >= fin && vel >= pas) {
    return {
      id: 'VELOCISTA',
      label: 'Velocista Explosivo',
      shortTag: 'Velocista',
      summary: 'Dispara nas costas da zaga em transições rápidas e contra-ataques.',
      accentColor: '#eab308',
      longShotBias: 0.85,
      dribbleBias: 1.24,
      passVisionBias: 0.98,
      switchBias: 1.02,
      sprintBias: 1.32,
      foulBias: 0.95,
      tackleAggression: 0.95,
      finishingBias: 1.04,
      boxPresenceBias: 1.08,
    };
  }

  // 6. Artilheiro Nato: finishing standout -> clinical inside the box & headers
  if (fin >= 76 && fin >= def + 5 && isAttackerOrMid) {
    return {
      id: 'ARTILHEIRO',
      label: 'Artilheiro Nato',
      shortTag: 'Artilheiro',
      summary: 'Faro de gol dentro da área, ataca a primeira trave e finaliza de primeira.',
      accentColor: '#a855f7',
      longShotBias: 1.25,
      dribbleBias: 1.0,
      passVisionBias: 0.96,
      switchBias: 0.88,
      sprintBias: 1.08,
      foulBias: 0.95,
      tackleAggression: 0.95,
      finishingBias: 1.32,
      boxPresenceBias: 1.35,
    };
  }

  // 7. Fallback based on relative strongest trait so every player feels distinct
  if (player.position === 'ZAG') {
    return {
      id: 'XERIFE',
      label: 'Zagueiro Firme',
      shortTag: 'Firme',
      summary: 'Prioriza a proteção da área, cortes limpos e duelo físico com atacantes.',
      accentColor: '#ef4444',
      longShotBias: 0.4,
      dribbleBias: 0.65,
      passVisionBias: 0.94,
      switchBias: 0.95,
      sprintBias: 0.98,
      foulBias: 1.55,
      tackleAggression: 1.22,
      finishingBias: 0.8,
      boxPresenceBias: 1.1,
    };
  }

  return {
    id: 'EQUILIBRADO',
    label: 'Peça Tática Versátil',
    shortTag: 'Versátil',
    summary: 'Equilibra apoio, recomposição e circulação de bola conforme a tática.',
    accentColor: '#94a3b8',
    longShotBias: 1.0,
    dribbleBias: 1.0,
    passVisionBias: 1.0,
    switchBias: 1.0,
    sprintBias: 1.0,
    foulBias: 1.0,
    tackleAggression: 1.0,
    finishingBias: 1.0,
    boxPresenceBias: 1.0,
  };
}

export interface OpponentThreatReport {
  player: Player;
  personality: PlayerPersonalityProfile;
  threatScore: number;
  threatLevel: 'CRÍTICA' | 'ALTA' | 'MODERADA';
  dangerReason: string;
  recommendedMarker: Player | null;
  recommendedIntensity: ManMarkIntensity;
}

export interface OpponentScoutReport {
  opponentClub: Club;
  oppOvr: number;
  oppChemistry: SquadChemistryReport;
  formation: FormationId;
  styleName: string;
  preferredChannel: 'LEFT' | 'CENTER' | 'RIGHT';
  preferredChannelLabel: string;
  topThreats: OpponentThreatReport[];
  allOutfieldStarters: OpponentThreatReport[];
  weakestLink: {
    player: Player;
    slotLabel: string;
    reason: string;
  } | null;
  planImpact: {
    neutralizationPct: number;
    foulRiskLevel: 'BAIXO' | 'MODERADO' | 'ALTO';
    activeRulesCount: number;
    summaryBullets: string[];
  };
  suggestedPlan: OpponentTacticalPlan;
}

export function analyzeOpponentClub(
  own: Club,
  opp: Club,
  teamSize: 5 | 11 = 11
): OpponentScoutReport {
  const oppSlots = FORMATIONS[opp.tactics.formation] || [];
  const oppStarters = opp.starterIds
    .map((id) => opp.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));
  const starterPool =
    oppStarters.length >= Math.min(teamSize, 5)
      ? oppStarters
      : [...opp.players].sort((a, b) => b.ovr - a.ovr).slice(0, teamSize);

  const oppOvr =
    starterPool.length > 0
      ? Math.round(starterPool.reduce((s, p) => s + p.ovr, 0) / starterPool.length)
      : 76;
  const oppChemistry = evaluateSquadChemistry(opp);

  const ownOutfieldStarters = own.starterIds
    .map((id) => own.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p))
    .filter((p) => p.position !== 'GOL');

  const usedSuggestedMarkers = new Set<string>();

  const outfieldTargets = starterPool.filter((p) => p.position !== 'GOL');
  const scoredThreats: OpponentThreatReport[] = outfieldTargets
    .map((p) => {
      const pers = getPlayerPersonality(p);
      const peakStat = Math.max(p.stats.fin, p.stats.dri, p.stats.pas, p.stats.vel);
      const posMultiplier =
        p.position === 'ATA' || p.position === 'MEI'
          ? 1.08
          : p.position === 'PE' || p.position === 'PD'
          ? 1.05
          : p.position === 'MC'
          ? 1.0
          : 0.92;
      const rawThreat =
        (p.ovr * 0.9 + peakStat * 0.22 + p.goalsScored * 2.4 + p.assists * 1.4) *
        posMultiplier;
      const threatScore = Math.max(45, Math.min(99, Math.round(rawThreat)));
      const threatLevel: OpponentThreatReport['threatLevel'] =
        threatScore >= 88 ? 'CRÍTICA' : threatScore >= 80 ? 'ALTA' : 'MODERADA';

      const dangerParts: string[] = [];
      if (pers.id === 'BOMBARDEIRO') dangerParts.push(`Chute potente de fora (${p.stats.fin} FIN · ${p.stats.fis} FIS)`);
      else if (pers.id === 'DRIBLADOR') dangerParts.push(`Dribla no 1x1 (${p.stats.dri} DRI · ${p.stats.vel} VEL)`);
      else if (pers.id === 'MAESTRO') dangerParts.push(`Armador de passes decisivos (${p.stats.pas} PAS)`);
      else if (pers.id === 'VELOCISTA') dangerParts.push(`Arranca nas costas da defesa (${p.stats.vel} VEL)`);
      else if (pers.id === 'ARTILHEIRO') dangerParts.push(`Faro letal na área (${p.stats.fin} FIN)`);
      else if (pers.id === 'XERIFE') dangerParts.push(`Dono da marcação (${p.stats.def} DEF · ${p.stats.fis} FIS)`);
      else dangerParts.push(`Equilibrado (${p.stats.pas} PAS · ${p.stats.fin} FIN)`);

      if (p.goalsScored > 0 || p.assists > 0) {
        dangerParts.push(`${p.goalsScored}G · ${p.assists}A na temporada`);
      }

      const paceHeavy = pers.id === 'VELOCISTA' || p.stats.vel >= 84;
      const recommendedIntensity: ManMarkIntensity =
        pers.id === 'DRIBLADOR' || pers.id === 'MAESTRO' || pers.id === 'BOMBARDEIRO'
          ? 'HARD_TACKLE'
          : 'PRESS_ALL_GAME';

      const rankedMarkers = [...ownOutfieldStarters].sort((a, b) => {
        const scoreMarker = (m: Player) => {
          const rolePref =
            m.position === 'VOL'
              ? 14
              : m.position === 'ZAG'
              ? 10
              : m.position === 'LE' || m.position === 'LD'
              ? 8
              : m.position === 'MC'
              ? 6
              : -8;
          const dupPenalty = usedSuggestedMarkers.has(m.id) ? -22 : 0;
          const statScore = paceHeavy
            ? m.stats.def * 0.45 + m.stats.vel * 0.35 + m.stats.fis * 0.2
            : m.stats.def * 0.55 + m.stats.fis * 0.3 + m.stats.vel * 0.15;
          return statScore + rolePref + dupPenalty;
        };
        return scoreMarker(b) - scoreMarker(a);
      });

      const recommendedMarker = rankedMarkers[0] || null;
      if (recommendedMarker) {
        usedSuggestedMarkers.add(recommendedMarker.id);
      }

      return {
        player: p,
        personality: pers,
        threatScore,
        threatLevel,
        dangerReason: dangerParts.join(' · '),
        recommendedMarker,
        recommendedIntensity,
      };
    })
    .sort((a, b) => b.threatScore - a.threatScore);

  const topThreats = scoredThreats.slice(0, 4);

  // Determine preferred offensive channel of opponent
  const leftAvg = outfieldTargets
    .filter((p) => p.position === 'PE' || p.position === 'LE')
    .reduce((acc, p, _, arr) => acc + p.ovr / Math.max(1, arr.length), 0);
  const rightAvg = outfieldTargets
    .filter((p) => p.position === 'PD' || p.position === 'LD')
    .reduce((acc, p, _, arr) => acc + p.ovr / Math.max(1, arr.length), 0);
  const centerAvg = outfieldTargets
    .filter((p) => p.position === 'MEI' || p.position === 'MC' || p.position === 'ATA')
    .reduce((acc, p, _, arr) => acc + p.ovr / Math.max(1, arr.length), 0);

  let preferredChannel: 'LEFT' | 'CENTER' | 'RIGHT' = 'CENTER';
  if (opp.tactics.attackFocus === 'LEFT') preferredChannel = 'LEFT';
  else if (opp.tactics.attackFocus === 'RIGHT') preferredChannel = 'RIGHT';
  else if (opp.tactics.attackFocus === 'CENTER' || opp.tactics.playStyle === 'TIKI_TAKA') {
    preferredChannel = 'CENTER';
  } else if (leftAvg > rightAvg + 2 && leftAvg >= centerAvg - 1) {
    preferredChannel = 'LEFT';
  } else if (rightAvg > leftAvg + 2 && rightAvg >= centerAvg - 1) {
    preferredChannel = 'RIGHT';
  } else if (opp.tactics.playStyle === 'ALAS_OFENSIVOS') {
    preferredChannel = leftAvg >= rightAvg ? 'LEFT' : 'RIGHT';
  }

  const preferredChannelLabel =
    teamSize === 5
      ? preferredChannel === 'LEFT'
        ? 'Ala Esquerda'
        : preferredChannel === 'RIGHT'
        ? 'Ala Direita'
        : 'Jogo no Pivô (Centro)'
      : preferredChannel === 'LEFT'
      ? 'Corredor Esquerdo (PE/LE)'
      : preferredChannel === 'RIGHT'
      ? 'Corredor Direito (PD/LD)'
      : 'Funil Central (MEI/ATA)';

  // Identify weakest defensive link on opponent
  const oppDefEntries = opp.starterIds
    .map((id, idx) => ({
      player: opp.players.find((p) => p.id === id),
      slotLabel: oppSlots[idx] ? getSlotDisplayLabel(oppSlots[idx], teamSize) : teamSize === 5 ? 'FIXO' : 'DEF',
    }))
    .filter((e): e is { player: Player; slotLabel: string } => Boolean(e.player))
    .filter((e) => e.player.position !== 'GOL')
    .sort((a, b) => {
      const defScoreA = a.player.ovr + a.player.stats.def * 0.4 + a.player.energy * 0.15;
      const defScoreB = b.player.ovr + b.player.stats.def * 0.4 + b.player.energy * 0.15;
      return defScoreA - defScoreB;
    });

  const weakest = oppDefEntries[0]
    ? {
        player: oppDefEntries[0].player,
        slotLabel: oppDefEntries[0].slotLabel,
        reason:
          oppDefEntries[0].player.energy < 75
            ? `Cansado (${oppDefEntries[0].player.energy}% energia) e OVR ${oppDefEntries[0].player.ovr}`
            : `Menor nota do setor (${oppDefEntries[0].player.ovr} OVR · ${oppDefEntries[0].player.stats.def} DEF)`,
      }
    : null;

  // Build optimal suggested opponent plan
  const suggestedMarks: OpponentManMarkRule[] = [];
  const usedInSuggest = new Set<string>();
  for (const t of topThreats.slice(0, 2)) {
    const marker =
      t.recommendedMarker && !usedInSuggest.has(t.recommendedMarker.id)
        ? t.recommendedMarker
        : ownOutfieldStarters.find((p) => !usedInSuggest.has(p.id) && ['VOL', 'ZAG', 'LE', 'LD', 'MC'].includes(p.position));
    if (marker) {
      usedInSuggest.add(marker.id);
      suggestedMarks.push({
        targetPlayerId: t.player.id,
        markerPlayerId: marker.id,
        intensity: t.recommendedIntensity,
      });
    }
  }
  const suggestedHardIds = topThreats
    .filter((t) => t.recommendedIntensity === 'HARD_TACKLE')
    .slice(0, 2)
    .map((t) => t.player.id);

  const suggestedShot: ShotInstruction =
    opp.tactics.defensiveLine === 'RECUADA' || opp.tactics.playStyle === 'LINHA_BAIXA'
      ? 'LONG_SHOTS'
      : opp.tactics.defensiveLine === 'ADIANTADA'
      ? 'INSIDE_BOX'
      : 'BALANCED';

  const suggestedTackle: TeamTackleIntensity =
    opp.tactics.playStyle === 'TIKI_TAKA' || opp.tactics.playStyle === 'POSSE_DE_BOLA'
      ? 'HARD'
      : 'NORMAL';

  const suggestedPlan: OpponentTacticalPlan = {
    targetOpponentId: opp.id,
    manMarks: suggestedMarks,
    hardTacklePlayerIds: suggestedHardIds,
    lockChannel: preferredChannel as ChannelLock,
    shotInstruction: suggestedShot,
    tackleIntensity: suggestedTackle,
    offsideTrap:
      teamSize === 5
        ? false
        : opp.tactics.playStyle === 'JOGO_DIRETO' || opp.tactics.mentality === 'OFENSIVO',
  };

  // Evaluate user's current plan impact against THIS opponent
  const curPlan = own.tactics.opponentPlan;
  const oppPlayerMap = new Map(opp.players.map((p) => [p.id, p]));
  const ownPlayerMap = new Map(own.players.map((p) => [p.id, p]));

  const activeMarks = (curPlan?.manMarks || []).filter(
    (m) => oppPlayerMap.has(m.targetPlayerId) && ownPlayerMap.has(m.markerPlayerId)
  );
  const activeHardIds = (curPlan?.hardTacklePlayerIds || []).filter((id) =>
    oppPlayerMap.has(id)
  );

  const summaryBullets: string[] = [];
  let neutralizationPct = 0;
  let riskScore = 0;

  activeMarks.forEach((m) => {
    const target = oppPlayerMap.get(m.targetPlayerId)!;
    const marker = ownPlayerMap.get(m.markerPlayerId)!;
    const bonus = m.intensity === 'HARD_TACKLE' ? 4 : 3;
    neutralizationPct += bonus;
    if (m.intensity === 'HARD_TACKLE') riskScore += 2;
    else riskScore += 1;
    summaryBullets.push(
      `${marker.shortName} persegue ${target.shortName} (${m.intensity === 'HARD_TACKLE' ? 'Entrada Forte' : 'Pressão o jogo todo'}).`
    );
  });

  activeHardIds.forEach((id) => {
    if (!activeMarks.some((m) => m.targetPlayerId === id && m.intensity === 'HARD_TACKLE')) {
      const target = oppPlayerMap.get(id)!;
      neutralizationPct += 2;
      riskScore += 1.5;
      summaryBullets.push(`Ordem de entrada mais dura sempre que ${target.shortName} pegar na bola.`);
    }
  });

  if (curPlan?.lockChannel && curPlan.lockChannel !== 'NONE') {
    const matched = curPlan.lockChannel === preferredChannel;
    neutralizationPct += matched ? 3 : 1;
    summaryBullets.push(
      matched
        ? `Canal ${curPlan.lockChannel} travado neutraliza a principal via de ataque rival.`
        : `Fechamento no setor ${curPlan.lockChannel} ativo.`
    );
  }

  if (curPlan?.shotInstruction && curPlan.shotInstruction !== 'BALANCED') {
    neutralizationPct += 2;
    summaryBullets.push(
      curPlan.shotInstruction === 'LONG_SHOTS'
        ? 'Time instruído a arriscar bombas de fora da área.'
        : 'Time instruído a trabalhar a bola até entrar na área.'
    );
  }

  if (curPlan?.tackleIntensity === 'HARD') {
    neutralizationPct += 2;
    riskScore += 2.5;
    summaryBullets.push('Pegada coletiva FORTE aumenta desarmes e faltas táticas.');
  } else if (curPlan?.tackleIntensity === 'CAUTIOUS') {
    riskScore = Math.max(0, riskScore - 2);
    summaryBullets.push('Pegada CAUTELOSA protege jogadores pendurados contra cartões.');
  }

  if (teamSize !== 5 && curPlan?.offsideTrap) {
    neutralizationPct += 2;
    summaryBullets.push('Armadilha de impedimento coordenada na última linha.');
  }

  const activeRulesCount =
    activeMarks.length +
    activeHardIds.filter((id) => !activeMarks.some((m) => m.targetPlayerId === id)).length +
    (curPlan?.lockChannel && curPlan.lockChannel !== 'NONE' ? 1 : 0) +
    (curPlan?.shotInstruction && curPlan.shotInstruction !== 'BALANCED' ? 1 : 0) +
    (curPlan?.tackleIntensity && curPlan.tackleIntensity !== 'NORMAL' ? 1 : 0) +
    (teamSize !== 5 && curPlan?.offsideTrap ? 1 : 0);

  const foulRiskLevel: 'BAIXO' | 'MODERADO' | 'ALTO' =
    riskScore >= 3.5 ? 'ALTO' : riskScore >= 1.5 ? 'MODERADO' : 'BAIXO';

  const stylesCatalog = getPlayStylesForTeamSize(teamSize);

  return {
    opponentClub: opp,
    oppOvr,
    oppChemistry,
    formation: opp.tactics.formation,
    styleName: stylesCatalog.find((s) => s.id === opp.tactics.playStyle)?.name || opp.tactics.playStyle,
    preferredChannel,
    preferredChannelLabel,
    topThreats,
    allOutfieldStarters: scoredThreats,
    weakestLink: weakest,
    planImpact: {
      neutralizationPct: Math.min(18, neutralizationPct),
      foulRiskLevel,
      activeRulesCount,
      summaryBullets,
    },
    suggestedPlan,
  };
}

export function getOpponentStrategyHistoryNote(gamesPlayed: number): {
  contextLabel: string;
  shortLabel: string;
  warningText: string;
} {
  if (gamesPlayed >= 3) {
    return {
      contextLabel: 'Estratégia usada na maioria dos jogos',
      shortLabel: 'Maioria dos jogos',
      warningText:
        'Aviso: esta foi a estratégia que o rival usou na maioria dos jogos até aqui, mas sempre pode haver alteração na estratégia.',
    };
  }
  if (gamesPlayed >= 1) {
    return {
      contextLabel: 'Estratégia usada no último jogo',
      shortLabel: 'Último jogo',
      warningText:
        'Aviso: esta foi a estratégia que o rival usou no último jogo, mas sempre pode haver alteração na estratégia.',
    };
  }
  return {
    contextLabel: 'Estratégia usada no último jogo-treino',
    shortLabel: 'Último jogo',
    warningText:
      'Aviso: esta foi a estratégia observada no último jogo (ou na maioria dos jogos quando já houver várias partidas), mas sempre pode haver alteração na estratégia.',
  };
}

// ============================================================
// INSTRUÇÕES INDIVIDUAIS PRÉ-JOGO & ASSINATURA DOS CRAQUES
// ============================================================

export interface PlayerInstructionMeta {
  id: PlayerInstructionId;
  label: string;
  shortTag: string;
  description: string;
  category: 'ATAQUE' | 'MEIO' | 'DEFESA' | 'ESPECIAL';
}

export const PLAYER_INSTRUCTION_CATALOG: PlayerInstructionMeta[] = [
  {
    id: 'NONE',
    label: 'Padrão da Posição',
    shortTag: 'Padrão',
    description: 'Cumpre o papel natural da formação sem ordem extra.',
    category: 'MEIO',
  },
  {
    id: 'SIGNATURE_STAR',
    label: 'Estilo Assinatura do Craque',
    shortTag: '⭐ Craque',
    description: 'Explora o ponto mais forte real deste jogador dentro de campo.',
    category: 'ESPECIAL',
  },
  {
    id: 'FICAR_NO_ATAQUE',
    label: 'Ficar no Ataque (Não Voltar)',
    shortTag: 'Fica Lá na Frente',
    description: 'Centroavante ou ponta fica adiantado esperando o contra-ataque sem desgastar na marcação.',
    category: 'ATAQUE',
  },
  {
    id: 'ESPERAR_NA_AREA',
    label: 'Esperar na Área (Cabeceio & Rebote)',
    shortTag: 'Fixo na Área',
    description: 'Fica plantado na grande área buscando cruzamentos, pivô e finalização de primeira.',
    category: 'ATAQUE',
  },
  {
    id: 'INFILTRAR_VELOCIDADE',
    label: 'Infiltrar nas Costas (Velocidade)',
    shortTag: 'Facão em Veloc.',
    description: 'Ataca o espaço entre os zagueiros em arrancada máxima nas transições e enfiadas.',
    category: 'ATAQUE',
  },
  {
    id: 'CHUTAR_MAIS',
    label: 'Chutar Mais (Liberdade Total)',
    shortTag: 'Chuta Mais',
    description: 'Recebeu com espaço na entrada da área ou meia? Solta o pé sem hesitar!',
    category: 'ATAQUE',
  },
  {
    id: 'ARMADOR_LIVRE',
    label: 'Armador Livre (Flutuar & Pifar)',
    shortTag: 'Armador Livre',
    description: 'Se aproxima da bola para triangular e encaixar passes decisivos nas costas da zaga.',
    category: 'MEIO',
  },
  {
    id: 'APOIO_OFENSIVO',
    label: 'Apoio Ofensivo (Surpresa)',
    shortTag: 'Sobe ao Ataque',
    description: 'Lateral ou volante projeta no corredor e pisa na área quando o time tem a posse.',
    category: 'MEIO',
  },
  {
    id: 'QUEBRAR_NA_MARCACAO',
    label: 'Quebrar na Marcação (Pegada Dura)',
    shortTag: 'Chega Firme',
    description: 'Zagueiro ou volante entra duro para intimidar o rival e cortar jogadas (maior risco de cartão).',
    category: 'DEFESA',
  },
  {
    id: 'MARCACAO_CERRADA',
    label: 'Marcação Cerrada (Colar no Rival)',
    shortTag: 'Marca Colado',
    description: 'Não dá espaço para o atacante girar nem chutar; prioriza cobertura limpa.',
    category: 'DEFESA',
  },
  {
    id: 'GUARDAR_POSICAO',
    label: 'Guardar Posição (Proteger Zaga)',
    shortTag: 'Segura Atrás',
    description: 'Evita subir além do meio-campo para fechar contra-ataques adversários.',
    category: 'DEFESA',
  },
];

export interface EffectivePlayerInstructionMods {
  id: PlayerInstructionId;
  label: string;
  shortTag: string;
  description: string;
  isNamedStar: boolean;
  starHighlight?: string;
  stayForward: boolean;
  campInBox: boolean;
  infiltrateSpeed: boolean;
  shootMore: boolean;
  tackleHard: boolean;
  tightMark: boolean;
  freePlaymaker: boolean;
  attackSupport: boolean;
  holdPosition: boolean;
  velBoost: number;
  finBoost: number;
  pasBoost: number;
  driBoost: number;
  defBoost: number;
  fisBoost: number;
  boxTargetMult: number;
  longShotMult: number;
  boxShotMult: number;
  dribbleMult: number;
  foulRiskMult: number;
  tacklePowerMult: number;
}

export interface SignatureStarProfile {
  title: string;
  shortTag: string;
  description: string;
  starHighlight: string;
  isNamedStar: boolean;
  mods: Partial<EffectivePlayerInstructionMods>;
}

function normalizePlayerName(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

export function getSignatureStarInstruction(player: Player): SignatureStarProfile {
  const n = normalizePlayerName(player.name);

  if (n.includes('haaland')) {
    return {
      title: 'Modo Haaland · Tanque na Área (Cabeceio & Rebote)',
      shortTag: '⭐ Área (Haaland)',
      description: 'Espera dentro da área sem voltar para defender, ataca todo cruzamento de cabeça e finaliza com força letal.',
      starHighlight: 'Cabeceio & Área',
      isNamedStar: true,
      mods: {
        stayForward: true,
        campInBox: true,
        finBoost: 6,
        fisBoost: 7,
        boxTargetMult: 1.85,
        boxShotMult: 1.55,
      },
    };
  }

  if (n.includes('mbappe')) {
    return {
      title: 'Modo Mbappé · Infiltração em Velocidade Máxima',
      shortTag: '⭐ Veloc. (Mbappé)',
      description: 'Fica no limite do impedimento pronto para disparar no contra-ataque e sair cara a cara com o goleiro.',
      starHighlight: 'Explosão & Ruptura',
      isNamedStar: true,
      mods: {
        stayForward: true,
        infiltrateSpeed: true,
        velBoost: 7,
        finBoost: 5,
        driBoost: 4,
        dribbleMult: 1.35,
      },
    };
  }

  if (n.includes('vinicius') && (n.includes('junior') || player.ovr >= 88)) {
    return {
      title: 'Modo Vini Jr · X1 Imparável pela Ponta',
      shortTag: '⭐ X1 (Vini Jr)',
      description: 'Abre bem na ponta para puxar o 1x1 em velocidade, entortar o lateral e cortar para dentro finalizando.',
      starHighlight: 'Drible 1x1 & Corte',
      isNamedStar: true,
      mods: {
        infiltrateSpeed: true,
        attackSupport: true,
        driBoost: 7,
        velBoost: 5,
        finBoost: 3,
        dribbleMult: 1.55,
      },
    };
  }

  if (n.includes('bellingham')) {
    return {
      title: 'Modo Bellingham · Elemento Surpresa na Área',
      shortTag: '⭐ Chegada (Bellingham)',
      description: 'Chega de trás na área para definir o jogo e também pressiona alto na saída adversária.',
      starHighlight: 'Chegada Surpresa & Raça',
      isNamedStar: true,
      mods: {
        attackSupport: true,
        campInBox: true,
        finBoost: 5,
        defBoost: 4,
        fisBoost: 4,
        boxShotMult: 1.35,
      },
    };
  }

  if (n.includes('yamal') || n.includes('estevao') || n.includes('salah') || n.includes('raphinha') || n.includes('rodrygo')) {
    return {
      title: `Modo ${player.shortName} · Corte pra Dentro & Curva`,
      shortTag: `⭐ Corte (${player.shortName})`,
      description: 'Abre no corredor direito/ponta, puxa pro pé bom no drible rápido e busca o ângulo ou o passe fatal.',
      starHighlight: 'Drible & Chute Colocado',
      isNamedStar: true,
      mods: {
        infiltrateSpeed: true,
        shootMore: true,
        driBoost: 6,
        finBoost: 5,
        velBoost: 3,
        dribbleMult: 1.4,
        boxShotMult: 1.3,
      },
    };
  }

  if (n.includes('lewandowski') || n.includes('kane') || n === 'pedro' || n.startsWith('pedro ')) {
    return {
      title: `Modo ${player.shortName} · Pivô Matador na Área`,
      shortTag: `⭐ Pivô (${player.shortName})`,
      description: 'Guarda posição central na área rival, segura os zagueiros no corpo e finaliza de primeira sem perdoar.',
      starHighlight: 'Finalização de Primeira',
      isNamedStar: true,
      mods: {
        stayForward: true,
        campInBox: true,
        finBoost: 7,
        fisBoost: 5,
        boxTargetMult: 1.75,
        boxShotMult: 1.5,
      },
    };
  }

  if (n.includes('de bruyne') || n.includes('arrascaeta') || n.includes('veiga') || n.includes('garro') || n.includes('foden') || n.includes('palmer')) {
    return {
      title: `Modo ${player.shortName} · Visão Cirúrgica & Chute de Fora`,
      shortTag: `⭐ Visão (${player.shortName})`,
      description: 'Flutua livre para encaixar passes impossíveis e solta finalizações venenosas da meia-lua.',
      starHighlight: 'Enfiada & Meia Distância',
      isNamedStar: true,
      mods: {
        freePlaymaker: true,
        shootMore: true,
        pasBoost: 7,
        finBoost: 4,
        longShotMult: 1.75,
      },
    };
  }

  if (n.includes('hulk') || n.includes('valverde')) {
    return {
      title: `Modo ${player.shortName} · Canhão de Longa Distância`,
      shortTag: `⭐ Bomba (${player.shortName})`,
      description: 'Arrisca foguetes potentes de fora da área aproveitando a força física e o chute pesado.',
      starHighlight: 'Força & Foguete',
      isNamedStar: true,
      mods: {
        shootMore: true,
        fisBoost: 6,
        finBoost: 5,
        longShotMult: 2.1,
      },
    };
  }

  if (n.includes('rodri') || n.includes('tchouameni') || n.includes('gerson')) {
    return {
      title: `Modo ${player.shortName} · Xerife & Primeiro Passe`,
      shortTag: `⭐ Maestro (${player.shortName})`,
      description: 'Protege a entrada da área com desarme limpo e organiza toda a saída de bola com precisão.',
      starHighlight: 'Proteção & Saída Limpa',
      isNamedStar: true,
      mods: {
        holdPosition: true,
        tightMark: true,
        defBoost: 6,
        pasBoost: 5,
        tacklePowerMult: 1.25,
      },
    };
  }

  if (n.includes('van dijk') || n.includes('rudiger') || n.includes('gomez') || n.includes('araujo') || n.includes('dias') || n.includes('gabriel') || n.includes('marquinhos')) {
    return {
      title: `Modo ${player.shortName} · Muralha Implacável`,
      shortTag: `⭐ Xerife (${player.shortName})`,
      description: 'Domina os duelos físicos na área, antecipa lançamentos e sobe forte nos escanteios.',
      starHighlight: 'Duelo Aéreo & Desarme',
      isNamedStar: true,
      mods: {
        tightMark: true,
        tackleHard: true,
        defBoost: 6,
        fisBoost: 6,
        tacklePowerMult: 1.32,
        foulRiskMult: 1.15,
      },
    };
  }

  if (n.includes('alexander-arnold') || n.includes('carvajal') || n.includes('hakimi') || n.includes('kimmich')) {
    return {
      title: `Modo ${player.shortName} · Cruzamento Teleguiado`,
      shortTag: `⭐ Ala (${player.shortName})`,
      description: 'Projeta no corredor lateral como um ponta e cruza bolas precisas direto na cabeça do centroavante.',
      starHighlight: 'Apoio & Cruzamento',
      isNamedStar: true,
      mods: {
        attackSupport: true,
        pasBoost: 7,
        velBoost: 3,
      },
    };
  }

  // Dynamic fallback tailored to player's strongest real attributes!
  const s = player.stats;
  if (player.position === 'GOL') {
    return {
      title: `Especialidade de ${player.shortName} · Reflexo & Reposição`,
      shortTag: '⭐ Muralha GOL',
      description: 'Posiciona fechado no ângulo e acelera a reposição para armar contra-ataques.',
      starHighlight: 'Defesa & Reposição',
      isNamedStar: false,
      mods: { defBoost: 4, pasBoost: 4 },
    };
  }
  if (player.position === 'ZAG' || player.position === 'VOL') {
    const aggressive = s.fis >= s.pas;
    return {
      title: `Especialidade de ${player.shortName} · ${aggressive ? 'Combate Físico' : 'Cobertura Tática'}`,
      shortTag: aggressive ? '⭐ Xerife Físico' : '⭐ Cão de Guarda',
      description: aggressive
        ? 'Usa o porte físico para ganhar divididas na entrada da área e proteger os escanteios.'
        : 'Antecipa linhas de passe e fecha os espaços à frente da área sem perder a posição.',
      starHighlight: aggressive ? 'Força & Dividida' : 'Antecipação',
      isNamedStar: false,
      mods: aggressive
        ? { tackleHard: true, defBoost: 4, fisBoost: 5, tacklePowerMult: 1.25, foulRiskMult: 1.18 }
        : { tightMark: true, holdPosition: true, defBoost: 5, pasBoost: 3, tacklePowerMult: 1.2 },
    };
  }
  if (player.position === 'LE' || player.position === 'LD') {
    const offensive = s.vel + s.pas >= s.def * 2;
    return {
      title: `Especialidade de ${player.shortName} · ${offensive ? 'Ala Veloz' : 'Lateral Seguro'}`,
      shortTag: offensive ? '⭐ Ala Ofensivo' : '⭐ Fecha Flanco',
      description: offensive
        ? 'Sobe em velocidade para cruzar e dar amplitude ao ataque.'
        : 'Guarda a linha lateral travando pontas velozes sem dar espaço nas costas.',
      starHighlight: offensive ? 'Subida & Cruzamento' : 'Marcação Lateral',
      isNamedStar: false,
      mods: offensive
        ? { attackSupport: true, velBoost: 4, pasBoost: 4 }
        : { tightMark: true, holdPosition: true, defBoost: 5 },
    };
  }
  if (player.position === 'MEI' || player.position === 'MC') {
    const shooter = s.fin >= s.pas;
    return {
      title: `Especialidade de ${player.shortName} · ${shooter ? 'Chegada & Chute' : 'Maestro Clássico'}`,
      shortTag: shooter ? '⭐ Meia Artilheiro' : '⭐ Pifador',
      description: shooter
        ? 'Chega de trás na meia-lua para finalizar forte sempre que abre brecha.'
        : 'Flutua livre para achar passes verticais e quebrar a linha defensiva.',
      starHighlight: shooter ? 'Chute de Fora' : 'Passe Decisivo',
      isNamedStar: false,
      mods: shooter
        ? { shootMore: true, finBoost: 4, pasBoost: 3, longShotMult: 1.5 }
        : { freePlaymaker: true, pasBoost: 6, driBoost: 3 },
    };
  }
  if (player.position === 'PE' || player.position === 'PD') {
    return {
      title: `Especialidade de ${player.shortName} · Drible & Velocidade`,
      shortTag: '⭐ Ponta Agudo',
      description: 'Busca o 1x1 aberto pela ponta aproveitando velocidade e drible para cruzar ou cortar.',
      starHighlight: 'Velocidade & X1',
      isNamedStar: false,
      mods: {
        infiltrateSpeed: true,
        velBoost: 4,
        driBoost: 5,
        dribbleMult: 1.35,
      },
    };
  }
  // ATA
  const speedType = s.vel >= s.fin + 2;
  return {
    title: `Especialidade de ${player.shortName} · ${speedType ? 'Atacante de Ruptura' : 'Referência na Área'}`,
    shortTag: speedType ? '⭐ Ruptura Veloz' : '⭐ Homem de Área',
    description: speedType
      ? 'Ataca o espaço nas costas da defesa em velocidade para finalizar cara a cara.'
      : 'Espera na grande área pronto para definir cruzamentos e bolas sobradas.',
    starHighlight: speedType ? 'Arrancada' : 'Oportunismo na Área',
    isNamedStar: false,
    mods: speedType
      ? { stayForward: true, infiltrateSpeed: true, velBoost: 5, finBoost: 3 }
      : { stayForward: true, campInBox: true, finBoost: 5, fisBoost: 3, boxTargetMult: 1.5, boxShotMult: 1.35 },
  };
}

export function resolveEffectivePlayerInstruction(
  player: Player,
  assigned?: PlayerInstructionId
): EffectivePlayerInstructionMods {
  const id: PlayerInstructionId = assigned || 'NONE';
  const base: EffectivePlayerInstructionMods = {
    id,
    label: 'Padrão da Posição',
    shortTag: 'Padrão',
    description: 'Cumpre o papel natural da formação.',
    isNamedStar: false,
    stayForward: false,
    campInBox: false,
    infiltrateSpeed: false,
    shootMore: false,
    tackleHard: false,
    tightMark: false,
    freePlaymaker: false,
    attackSupport: false,
    holdPosition: false,
    velBoost: 0,
    finBoost: 0,
    pasBoost: 0,
    driBoost: 0,
    defBoost: 0,
    fisBoost: 0,
    boxTargetMult: 1,
    longShotMult: 1,
    boxShotMult: 1,
    dribbleMult: 1,
    foulRiskMult: 1,
    tacklePowerMult: 1,
  };

  if (id === 'NONE') return base;

  if (id === 'SIGNATURE_STAR') {
    const sig = getSignatureStarInstruction(player);
    return {
      ...base,
      ...sig.mods,
      id: 'SIGNATURE_STAR',
      label: sig.title,
      shortTag: sig.shortTag,
      description: sig.description,
      isNamedStar: sig.isNamedStar,
      starHighlight: sig.starHighlight,
    };
  }

  const meta = PLAYER_INSTRUCTION_CATALOG.find((c) => c.id === id) || PLAYER_INSTRUCTION_CATALOG[0];
  const out: EffectivePlayerInstructionMods = {
    ...base,
    id,
    label: meta.label,
    shortTag: meta.shortTag,
    description: meta.description,
  };

  switch (id) {
    case 'FICAR_NO_ATAQUE':
      out.stayForward = true;
      out.velBoost = 2;
      break;
    case 'ESPERAR_NA_AREA':
      out.stayForward = true;
      out.campInBox = true;
      out.finBoost = 4;
      out.fisBoost = 4;
      out.boxTargetMult = 1.65;
      out.boxShotMult = 1.4;
      break;
    case 'INFILTRAR_VELOCIDADE':
      out.infiltrateSpeed = true;
      out.velBoost = 5;
      out.driBoost = 2;
      break;
    case 'CHUTAR_MAIS':
      out.shootMore = true;
      out.finBoost = 2;
      out.fisBoost = 2;
      out.longShotMult = 1.85;
      out.boxShotMult = 1.35;
      break;
    case 'QUEBRAR_NA_MARCACAO':
      out.tackleHard = true;
      out.defBoost = 5;
      out.fisBoost = 5;
      out.tacklePowerMult = 1.38;
      out.foulRiskMult = 1.55;
      break;
    case 'MARCACAO_CERRADA':
      out.tightMark = true;
      out.defBoost = 6;
      out.tacklePowerMult = 1.24;
      out.foulRiskMult = 0.85;
      break;
    case 'ARMADOR_LIVRE':
      out.freePlaymaker = true;
      out.pasBoost = 5;
      out.driBoost = 4;
      break;
    case 'APOIO_OFENSIVO':
      out.attackSupport = true;
      out.velBoost = 3;
      out.pasBoost = 3;
      break;
    case 'GUARDAR_POSICAO':
      out.holdPosition = true;
      out.defBoost = 4;
      break;
  }

  return out;
}

export function suggestIndividualInstructions(club: Club): Record<string, PlayerInstructionId> {
  const result: Record<string, PlayerInstructionId> = {};
  const starters = club.starterIds
    .map((id) => club.players.find((p) => p.id === id))
    .filter((p): p is Player => Boolean(p));

  starters.forEach((p, idx) => {
    if (p.position === 'GOL') return;
    const sig = getSignatureStarInstruction(p);
    if (sig.isNamedStar || p.ovr >= 83) {
      result[p.id] = 'SIGNATURE_STAR';
      return;
    }
    if (p.position === 'ATA') {
      result[p.id] = p.stats.vel >= p.stats.fin + 2 ? 'INFILTRAR_VELOCIDADE' : 'ESPERAR_NA_AREA';
    } else if (p.position === 'PE' || p.position === 'PD') {
      result[p.id] = p.stats.vel >= 80 ? 'INFILTRAR_VELOCIDADE' : 'CHUTAR_MAIS';
    } else if (p.position === 'MEI' || p.position === 'MC') {
      result[p.id] = p.stats.fin >= p.stats.pas ? 'CHUTAR_MAIS' : 'ARMADOR_LIVRE';
    } else if (p.position === 'VOL') {
      result[p.id] = p.stats.fis >= 78 ? 'QUEBRAR_NA_MARCACAO' : 'GUARDAR_POSICAO';
    } else if (p.position === 'ZAG') {
      result[p.id] = idx % 2 === 1 && p.stats.fis >= 76 ? 'QUEBRAR_NA_MARCACAO' : 'MARCACAO_CERRADA';
    } else if (p.position === 'LE' || p.position === 'LD') {
      result[p.id] = p.stats.vel >= 78 ? 'APOIO_OFENSIVO' : 'MARCACAO_CERRADA';
    }
  });
  return result;
}


