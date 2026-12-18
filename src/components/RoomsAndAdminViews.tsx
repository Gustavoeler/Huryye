import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  ArrowLeft,
  Bug,
  Check,
  CheckCircle2,
  Copy,
  Crown,
  ExternalLink,
  FileText,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Shield,
  Trash2,
  Users,
} from 'lucide-react';
import {
  buildWhatsAppDirectUrl,
  deleteFeedbackReport,
  fetchFeedbackReports,
  fetchPlayerContacts,
  updateFeedbackReportStatus,
} from '../lib/firebase';
import {
  AdminSettings,
  ClubIdentity,
  CycleReport,
  FeedbackCategory,
  FeedbackReportDoc,
  FeedbackStatus,
  MarketRule,
  PlayerContactDoc,
  Room,
  RoomFormat,
  ScheduleMode,
  TeamSizeMode,
  UserProfile,
} from '../types/game';
import { createRoom, generateCycleReport, getSortedStandings } from '../utils/engine';
import { validateCleanName } from '../utils/profanityFilter';
import { ClubCrest } from './ClubCrest';

interface RoomsViewProps {
  rooms: Room[];
  activeRoomId: string;
  userClubIdentity: ClubIdentity;
  userProfile: UserProfile;
  onSelectRoom: (roomId: string) => void;
  onCreateRoom: (room: Room) => void;
  onBack: () => void;
}

export const RoomsView: React.FC<RoomsViewProps> = ({
  rooms,
  activeRoomId,
  userClubIdentity,
  userProfile,
  onSelectRoom,
  onCreateRoom,
  onBack,
}) => {
  const [showCreator, setShowCreator] = useState(false);
  const [name, setName] = useState('Liga Personalizada');
  const [competition, setCompetition] = useState<'BRASILEIRAO' | 'CHAMPIONS'>('CHAMPIONS');
  const [format, setFormat] = useState<RoomFormat>('PONTOS_CORRIDOS_G4_MATA_MATA');
  const [scheduleMode, setScheduleMode] = useState<ScheduleMode>('TRAINING_3MIN');
  const [duration, setDuration] = useState<3 | 5 | 10>(3);
  const [marketRule, setMarketRule] = useState<MarketRule>('ALWAYS_OPEN');
  const [startingBudgetM, setStartingBudgetM] = useState<number>(500);
  const [teamSize, setTeamSize] = useState<TeamSizeMode>(11);
  const [auctionStyle, setAuctionStyle] = useState<'EXPRESS' | 'CLASSIC'>('EXPRESS');
  const [formError, setFormError] = useState<string | null>(null);

  const handleCreate = () => {
    const check = validateCleanName(name, 'Nome da Sala');
    if (!check.valid) {
      setFormError(check.reason || 'Nome da sala inválido.');
      return;
    }
    setFormError(null);
    const newRoom = createRoom({
      name: name.trim() || 'Nova Liga',
      isOfficialBrasileiraoCycle: false,
      competition,
      format,
      scheduleMode,
      fixedTimes: scheduleMode === 'TRAINING_3MIN' ? ['3 min', '1:30'] : ['10:00', '15:00', '19:00'],
      matchEntryMode: scheduleMode === 'TRAINING_3MIN' ? 'IMMEDIATE' : 'SCHEDULED',
      matchDurationMinutes: duration,
      marketRule,
      userClubIdentity,
      userProfile,
      includeUser: true,
      maxClubs: 12,
      startingBudgetM,
      teamSize,
      auctionStyle,
    });
    onCreateRoom(newRoom);
    setShowCreator(false);
  };

  return (
    <div className="space-y-5 pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            6 Salas Brasileirão · Ligas Personalizadas
          </p>
          <h2 className="text-2xl font-extrabold text-slate-900">Salas & Campeonatos</h2>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowCreator(!showCreator)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
          >
            <Plus className="w-4 h-4" />
            Criar Nova Sala
          </button>
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar
          </button>
        </div>
      </div>

      {showCreator && (
        <section className="bg-white rounded-2xl border border-emerald-200 p-5 space-y-4">
          <h3 className="text-base font-extrabold text-slate-900">Criar Nova Sala</h3>
          {formError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700">
              {formError}
            </div>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Nome da Sala
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-medium"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Elencos / Competição
              </label>
              <select
                value={competition}
                onChange={(e) => setCompetition(e.target.value as 'BRASILEIRAO' | 'CHAMPIONS')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-white"
              >
                <option value="BRASILEIRAO">Brasileirão</option>
                <option value="CHAMPIONS">Copa dos Campeões</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">Formato</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as RoomFormat)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-white"
              >
                <option value="PONTOS_CORRIDOS">Pontos Corridos</option>
                <option value="PONTOS_CORRIDOS_G4_MATA_MATA">Pontos + G4 Mata-Mata</option>
                <option value="MATA_MATA">Mata-Mata</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Agenda das Partidas
              </label>
              <select
                value={scheduleMode}
                onChange={(e) => setScheduleMode(e.target.value as ScheduleMode)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-white"
              >
                <option value="TRAINING_3MIN">Rápido (1ª em 3 min · Depois 1:30)</option>
                <option value="FIXED_TIMES">Horários Fixos (10h, 15h, 19h)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Duração da Partida
              </label>
              <select
                value={duration}
                onChange={(e) => setDuration(Number(e.target.value) as 3 | 5 | 10)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-white"
              >
                <option value={3}>3 minutos</option>
                <option value={5}>5 minutos</option>
                <option value={10}>10 minutos</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Mercado de Transferências
              </label>
              <select
                value={marketRule}
                onChange={(e) => setMarketRule(e.target.value as MarketRule)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-white"
              >
                <option value="ALWAYS_OPEN">Sempre Aberto</option>
                <option value="EVERY_3_ROUNDS_20_TO_09">A cada 3 rodadas (20h–09h)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Caixa Inicial dos Clubes
              </label>
              <select
                value={startingBudgetM}
                onChange={(e) => setStartingBudgetM(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-emerald-700 bg-white"
              >
                <option value={180}>R$ 180M (Clássico)</option>
                <option value={300}>R$ 300M (Equilibrado)</option>
                <option value={500}>R$ 500M (Padrão)</option>
                <option value={750}>R$ 750M (Milionário)</option>
                <option value={1000}>R$ 1.000M (1 Bilhão)</option>
                <option value={1500}>R$ 1.500M (Modo Livre)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Modalidade em Campo
              </label>
              <select
                value={teamSize}
                onChange={(e) => setTeamSize(Number(e.target.value) as TeamSizeMode)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-amber-700 bg-white"
              >
                <option value={11}>11v11 (10 linha + 1 gol · Leilão 12x)</option>
                <option value={5}>Futsal 5x5 (4 linha + 1 gol · Quadra & Regras Futsal)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Ritmo do Leilão
              </label>
              <select
                value={auctionStyle}
                onChange={(e) => setAuctionStyle(e.target.value as 'EXPRESS' | 'CLASSIC')}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-bold text-emerald-700 bg-white"
              >
                <option value="EXPRESS">Top 4 por Posição (40 Craques + Automático OVR 76)</option>
                <option value="CLASSIC">Clássico (Elenco do Zero · Todas as Cartas)</option>
              </select>
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowCreator(false)}
              className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
            >
              Cancelar
            </button>
            <button
              type="button"
              onClick={handleCreate}
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              Criar & Entrar na Sala
            </button>
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {rooms.map((r) => {
          const isCurrent = r.id === activeRoomId;
          const leader = getSortedStandings(r.clubs)[0];
          const hasUser = r.clubs.some((c) => c.isUser);
          return (
            <article
              key={r.id}
              className={`bg-white rounded-2xl border p-5 flex flex-col justify-between gap-4 ${
                isCurrent ? 'border-emerald-500 ring-1 ring-emerald-500/40' : 'border-slate-200/80'
              }`}
            >
              <div>
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-emerald-700">
                    {r.competition === 'CHAMPIONS' ? 'Campeões' : 'Brasileirão'} ·{' '}
                    {r.scheduleMode === 'TRAINING_3MIN' ? '3m / 1:30' : 'Fixo'}
                  </span>
                  {isCurrent && (
                    <span className="inline-flex items-center gap-1 font-bold text-emerald-700">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Ativa
                    </span>
                  )}
                </div>
                <h3 className="text-lg font-extrabold text-slate-900 mt-1">{r.name}</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Rodada {r.currentRound}/{r.totalRounds} · {r.clubs.length} clubes
                  {r.teamSize === 5 ? ' · Futsal 5x5' : ' · 11v11'}
                  {r.inviteCode ? ` · Código ${r.inviteCode}` : ''}
                  {hasUser ? ' · Seu clube participa' : ''}
                </p>

                {leader && (
                  <div className="mt-3 pt-3 border-t border-slate-100 flex items-center gap-2.5 text-xs">
                    <ClubCrest identity={leader.identity} size={24} />
                    <span className="font-bold text-slate-800 truncate">
                      Líder: {leader.identity.shortName} ({leader.points} pts)
                    </span>
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSelectRoom(r.id)}
                className={`w-full py-2.5 rounded-xl text-xs font-extrabold transition-colors ${
                  isCurrent
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                {isCurrent ? 'Sala Selecionada' : 'Abrir Sala'}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
};

interface AdminOwnerViewProps {
  authUser: User | null;
  rooms: Room[];
  adminSettings: AdminSettings;
  libertadores: import('../types/game').LibertadoresState;
  onUpdateSettings: (next: AdminSettings) => void;
  onPersistRemoteSettings: (next: AdminSettings) => Promise<void>;
  onAddUserToRoom: (roomId: string, userCode: string, userName: string) => string;
  onResetCycle: () => void;
  onBack: () => void;
}

const ADMIN_FB_CAT_LABEL: Record<FeedbackCategory, string> = {
  BUG: 'Bug',
  PROBLEMA: 'Problema',
  FEEDBACK: 'Feedback',
  SUGESTAO: 'Sugestão',
};

const ADMIN_FB_STATUS_STYLE: Record<FeedbackStatus, { label: string; cls: string }> = {
  ABERTO: { label: 'Aberto', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  EM_ANALISE: { label: 'Em análise', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  RESOLVIDO: { label: 'Resolvido', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
};

function formatTimestampShort(val: unknown): string {
  if (!val) return '-';
  try {
    if (
      typeof val === 'object' &&
      val !== null &&
      'toDate' in val &&
      typeof (val as { toDate: () => Date }).toDate === 'function'
    ) {
      return (val as { toDate: () => Date }).toDate().toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  } catch {
    // ignore
  }
  return '-';
}

export const AdminOwnerView: React.FC<AdminOwnerViewProps> = ({
  authUser,
  rooms,
  adminSettings,
  libertadores,
  onUpdateSettings,
  onPersistRemoteSettings,
  onAddUserToRoom,
  onResetCycle,
  onBack,
}) => {
  const [adminTab, setAdminTab] = useState<'CONFIG' | 'CONTATOS' | 'FEEDBACK'>('CONFIG');
  const [targetRoomId, setTargetRoomId] = useState(rooms[0]?.id || '');
  const [userCodeInput, setUserCodeInput] = useState('CM-1001-BR');
  const [msg, setMsg] = useState<string | null>(null);
  const [savingRemote, setSavingRemote] = useState(false);
  const [report, setReport] = useState<CycleReport | null>(null);

  // Contacts state
  const [contacts, setContacts] = useState<PlayerContactDoc[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);
  const [contactSearch, setContactSearch] = useState('');
  const [copiedUid, setCopiedUid] = useState<string | null>(null);

  // Feedback state
  const [feedbacks, setFeedbacks] = useState<FeedbackReportDoc[]>([]);
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(false);
  const [fbCategoryFilter, setFbCategoryFilter] = useState<'ALL' | FeedbackCategory>('ALL');
  const [fbStatusFilter, setFbStatusFilter] = useState<'ALL' | FeedbackStatus>('ALL');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [busyReportId, setBusyReportId] = useState<string | null>(null);

  useEffect(() => {
    if (rooms.length > 0 && !rooms.some((r) => r.id === targetRoomId)) {
      setTargetRoomId(rooms[0].id);
    }
  }, [rooms, targetRoomId]);

  const loadContacts = useCallback(async () => {
    if (!authUser) return;
    setLoadingContacts(true);
    try {
      const list = await fetchPlayerContacts();
      setContacts(list);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao carregar números.');
    } finally {
      setLoadingContacts(false);
    }
  }, [authUser]);

  const loadFeedbacks = useCallback(async () => {
    if (!authUser) return;
    setLoadingFeedbacks(true);
    try {
      const list = await fetchFeedbackReports(authUser, true);
      setFeedbacks(list);
      setDraftNotes((prev) => {
        const next = { ...prev };
        list.forEach((f) => {
          if (next[f.reportId] === undefined) {
            next[f.reportId] = f.adminNote || '';
          }
        });
        return next;
      });
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao carregar feedbacks.');
    } finally {
      setLoadingFeedbacks(false);
    }
  }, [authUser]);

  useEffect(() => {
    if (!authUser) return;
    void loadContacts();
    void loadFeedbacks();
  }, [authUser, loadContacts, loadFeedbacks]);

  const handleAssignUser = () => {
    const dirMatch = adminSettings.registeredPlayersDirectory.find(
      (d) => d.userCode.toLowerCase() === userCodeInput.trim().toLowerCase()
    );
    const resultMsg = onAddUserToRoom(
      targetRoomId,
      userCodeInput.trim().toUpperCase(),
      dirMatch?.userName || 'Manager Convidado'
    );
    setMsg(resultMsg);
    setTimeout(() => setMsg(null), 2800);
  };

  const handleSaveCloud = async () => {
    setSavingRemote(true);
    try {
      await onPersistRemoteSettings(adminSettings);
      setMsg('Premiação e link do WhatsApp salvos para todos os usuários!');
      setTimeout(() => setMsg(null), 3200);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao salvar configuração.');
    } finally {
      setSavingRemote(false);
    }
  };

  const handleCopyPhone = (uid: string, phone: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(phone);
      setCopiedUid(uid);
      window.setTimeout(() => setCopiedUid((cur) => (cur === uid ? null : cur)), 1600);
    }
  };

  const handleUpdateReport = async (reportId: string, status: FeedbackStatus) => {
    setBusyReportId(reportId);
    try {
      const note = draftNotes[reportId] ?? '';
      await updateFeedbackReportStatus(reportId, status, note);
      setFeedbacks((prev) =>
        prev.map((f) =>
          f.reportId === reportId ? { ...f, status, adminNote: note } : f
        )
      );
      setMsg('Status do relato atualizado!');
      setTimeout(() => setMsg(null), 2200);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao atualizar relato.');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await deleteFeedbackReport(reportId);
      setFeedbacks((prev) => prev.filter((f) => f.reportId !== reportId));
      setMsg('Relato excluído.');
      setTimeout(() => setMsg(null), 2200);
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Erro ao excluir relato.');
    } finally {
      setBusyReportId(null);
    }
  };

  const filteredContacts = contacts.filter((c) => {
    const q = contactSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      c.displayName.toLowerCase().includes(q) ||
      c.phone.toLowerCase().includes(q) ||
      c.userCode.toLowerCase().includes(q) ||
      c.email.toLowerCase().includes(q) ||
      c.favoriteClubName.toLowerCase().includes(q)
    );
  });

  const openFeedbackCount = feedbacks.filter((f) => f.status === 'ABERTO').length;
  const filteredFeedbacks = feedbacks.filter((f) => {
    if (fbCategoryFilter !== 'ALL' && f.category !== fbCategoryFilter) return false;
    if (fbStatusFilter !== 'ALL' && f.status !== fbStatusFilter) return false;
    return true;
  });

  return (
    <div className="space-y-5 pb-8">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-amber-700">
            Prêmios, Números &amp; Bugs/Feedback
          </p>
          <h2 className="text-2xl font-extrabold text-slate-900 inline-flex items-center gap-2">
            <Crown className="w-6 h-6 text-amber-500" />
            Painel do Dono
          </h2>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700 min-h-[40px]"
        >
          <ArrowLeft className="w-4 h-4" />
          Voltar
        </button>
      </div>

      {/* Admin Segmented Tabs */}
      <div className="flex flex-wrap items-center gap-2 bg-slate-100 p-1.5 rounded-2xl w-fit">
        <button
          type="button"
          onClick={() => setAdminTab('CONFIG')}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            adminTab === 'CONFIG'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Shield className="w-3.5 h-3.5" />
          Configurações
        </button>
        <button
          type="button"
          onClick={() => {
            setAdminTab('CONTATOS');
            void loadContacts();
          }}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            adminTab === 'CONTATOS'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Phone className="w-3.5 h-3.5" />
          Números / Contatos
          <span className="font-mono text-[11px] opacity-80 tabular-nums">
            ({contacts.length})
          </span>
        </button>
        <button
          type="button"
          onClick={() => {
            setAdminTab('FEEDBACK');
            void loadFeedbacks();
          }}
          className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            adminTab === 'FEEDBACK'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Bug className="w-3.5 h-3.5" />
          Bugs &amp; Feedback
          <span className="font-mono text-[11px] opacity-80 tabular-nums">
            ({openFeedbackCount > 0 ? `${openFeedbackCount} abertos` : feedbacks.length})
          </span>
        </button>
      </div>

      {msg && (
        <div className="px-4 py-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
          {msg}
        </div>
      )}

      {adminTab === 'CONTATOS' && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 inline-flex items-center gap-2">
                <Phone className="w-4 h-4 text-emerald-700" />
                Números Salvos dos Jogadores
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Visível exclusivamente para administradores verificados.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadContacts()}
              disabled={loadingContacts}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingContacts ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={contactSearch}
              onChange={(e) => setContactSearch(e.target.value)}
              placeholder="Buscar por nome, número, código, e-mail ou clube..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 text-sm focus:border-emerald-600 outline-none"
            />
          </div>

          {loadingContacts && contacts.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Carregando contatos salvos...
            </p>
          ) : filteredContacts.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <Phone className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                Nenhum número encontrado
              </p>
              <p className="text-xs text-slate-500">
                Quando os jogadores salvarem o WhatsApp no app, eles aparecem aqui.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 pr-3 font-extrabold">Técnico</th>
                    <th className="py-2.5 px-3 font-extrabold">WhatsApp</th>
                    <th className="py-2.5 px-3 font-extrabold hidden md:table-cell">Clube</th>
                    <th className="py-2.5 px-3 font-extrabold hidden lg:table-cell">E-mail</th>
                    <th className="py-2.5 px-3 font-extrabold hidden sm:table-cell">Atualizado</th>
                    <th className="py-2.5 pl-3 font-extrabold text-right">Ações</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredContacts.map((c) => {
                    const waUrl = buildWhatsAppDirectUrl(c.phone);
                    return (
                      <tr key={c.uid} className="hover:bg-slate-50/70">
                        <td className="py-3 pr-3">
                          <span className="block font-extrabold text-slate-900">
                            {c.displayName}
                          </span>
                          <span className="block font-mono text-[11px] text-slate-500">
                            {c.userCode}
                          </span>
                        </td>
                        <td className="py-3 px-3 font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                          {c.phone}
                        </td>
                        <td className="py-3 px-3 text-slate-600 hidden md:table-cell">
                          {c.favoriteClubName || '-'}
                        </td>
                        <td className="py-3 px-3 text-slate-500 hidden lg:table-cell">
                          {c.email}
                        </td>
                        <td className="py-3 px-3 text-slate-500 tabular-nums hidden sm:table-cell whitespace-nowrap">
                          {formatTimestampShort(c.updatedAt)}
                        </td>
                        <td className="py-3 pl-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleCopyPhone(c.uid, c.phone)}
                              title="Copiar número"
                              className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1 font-bold"
                            >
                              {copiedUid === c.uid ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span className="hidden sm:inline">
                                {copiedUid === c.uid ? 'Copiado' : 'Copiar'}
                              </span>
                            </button>
                            {waUrl && (
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="min-h-[36px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 font-bold"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                                <span className="hidden sm:inline">WhatsApp</span>
                              </a>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {adminTab === 'FEEDBACK' && (
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-extrabold text-slate-900 inline-flex items-center gap-2">
                <Bug className="w-4 h-4 text-emerald-700" />
                Central de Bugs, Problemas &amp; Feedback
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Gerencie relatos enviados pelos jogadores e responda direto pelo app.
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadFeedbacks()}
              disabled={loadingFeedbacks}
              className="min-h-[40px] px-3.5 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingFeedbacks ? 'animate-spin' : ''}`} />
              Atualizar
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={fbCategoryFilter}
              onChange={(e) => setFbCategoryFilter(e.target.value as 'ALL' | FeedbackCategory)}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              <option value="ALL">Todas categorias</option>
              <option value="BUG">Bugs</option>
              <option value="PROBLEMA">Problemas</option>
              <option value="FEEDBACK">Feedbacks</option>
              <option value="SUGESTAO">Sugestões</option>
            </select>
            <select
              value={fbStatusFilter}
              onChange={(e) => setFbStatusFilter(e.target.value as 'ALL' | FeedbackStatus)}
              className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
            >
              <option value="ALL">Todos status</option>
              <option value="ABERTO">Abertos</option>
              <option value="EM_ANALISE">Em análise</option>
              <option value="RESOLVIDO">Resolvidos</option>
            </select>
          </div>

          {loadingFeedbacks && feedbacks.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              Carregando relatos...
            </p>
          ) : filteredFeedbacks.length === 0 ? (
            <div className="py-10 text-center space-y-1">
              <Bug className="w-8 h-8 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                Nenhum relato neste filtro
              </p>
              <p className="text-xs text-slate-500">
                Quando jogadores reportarem bugs ou ideias, eles aparecem aqui.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredFeedbacks.map((fb) => {
                const st = ADMIN_FB_STATUS_STYLE[fb.status] || ADMIN_FB_STATUS_STYLE.ABERTO;
                const waUrl = fb.userPhone ? buildWhatsAppDirectUrl(fb.userPhone) : null;
                const busy = busyReportId === fb.reportId;
                return (
                  <article
                    key={fb.reportId}
                    className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-slate-500">
                          <span className="uppercase tracking-wider text-slate-700 font-extrabold">
                            {ADMIN_FB_CAT_LABEL[fb.category]}
                          </span>
                          <span>·</span>
                          <span>{fb.userName} ({fb.userCode})</span>
                          {fb.screenContext && (
                            <>
                              <span>·</span>
                              <span>Tela: {fb.screenContext}</span>
                            </>
                          )}
                          <span>·</span>
                          <span className="tabular-nums">{formatTimestampShort(fb.createdAt)}</span>
                        </div>
                        <h4 className="text-sm font-extrabold text-slate-900 mt-1">
                          {fb.title}
                        </h4>
                      </div>

                      <span className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold ${st.cls}`}>
                        {st.label}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-white rounded-xl border border-slate-200/70 p-3">
                      {fb.description}
                    </p>

                    {fb.userPhone && (
                      <div className="flex items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-slate-700 tabular-nums">
                          Tel: {fb.userPhone}
                        </span>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-bold"
                          >
                            <ExternalLink className="w-3 h-3" />
                            Chamar no WhatsApp
                          </a>
                        )}
                      </div>
                    )}

                    <div className="space-y-2 pt-1">
                      <input
                        type="text"
                        maxLength={300}
                        placeholder="Resposta opcional para o jogador..."
                        value={draftNotes[fb.reportId] ?? ''}
                        onChange={(e) =>
                          setDraftNotes((prev) => ({ ...prev, [fb.reportId]: e.target.value }))
                        }
                        className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs text-slate-800 outline-none focus:border-emerald-600"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateReport(fb.reportId, 'ABERTO')}
                            className="min-h-[36px] px-3 rounded-lg border border-amber-200 bg-amber-50 hover:bg-amber-100 text-amber-800 text-[11px] font-bold disabled:opacity-50"
                          >
                            Aberto
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateReport(fb.reportId, 'EM_ANALISE')}
                            className="min-h-[36px] px-3 rounded-lg border border-sky-200 bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-bold disabled:opacity-50"
                          >
                            Em análise
                          </button>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleUpdateReport(fb.reportId, 'RESOLVIDO')}
                            className="min-h-[36px] px-3 rounded-lg border border-emerald-200 bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-bold disabled:opacity-50"
                          >
                            Resolvido
                          </button>
                        </div>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteReport(fb.reportId)}
                          className="min-h-[36px] px-3 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-[11px] font-bold inline-flex items-center gap-1 disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Excluir
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      )}

      {adminTab === 'CONFIG' && (
      <>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Prize, WhatsApp & Bonus Settings */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Shield className="w-4 h-4 text-emerald-700" />
              <h3 className="text-base font-extrabold text-slate-900">
                Premiação, WhatsApp & Bônus
              </h3>
            </div>
            <button
              type="button"
              disabled={savingRemote}
              onClick={() => void handleSaveCloud()}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold whitespace-nowrap"
            >
              {savingRemote ? 'Salvando...' : 'Publicar Alterações'}
            </button>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Texto da Chamada de Prêmio
              </label>
              <input
                type="text"
                maxLength={100}
                value={adminSettings.prizeHeadline}
                onChange={(e) =>
                  onUpdateSettings({ ...adminSettings, prizeHeadline: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Link do Grupo WhatsApp (https://...)
                </label>
                <input
                  type="url"
                  maxLength={240}
                  value={adminSettings.whatsappGroupUrl}
                  onChange={(e) =>
                    onUpdateSettings({ ...adminSettings, whatsappGroupUrl: e.target.value })
                  }
                  placeholder="https://chat.whatsapp.com/..."
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Texto do Botão WhatsApp
                </label>
                <input
                  type="text"
                  maxLength={50}
                  value={adminSettings.whatsappLabel}
                  onChange={(e) =>
                    onUpdateSettings({ ...adminSettings, whatsappLabel: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Valor Botão Prêmio
                </label>
                <input
                  type="text"
                  maxLength={40}
                  value={adminSettings.prizeButtonValueText}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...adminSettings,
                      prizeButtonValueText: e.target.value,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Bônus 4º Lugar (M)
                </label>
                <input
                  type="number"
                  value={adminSettings.libertadoresBonusBaseM}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...adminSettings,
                      libertadoresBonusBaseM: Number(e.target.value) || 30,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Incremento X (M)
                </label>
                <input
                  type="number"
                  value={adminSettings.libertadoresBonusStepXM}
                  onChange={(e) =>
                    onUpdateSettings({
                      ...adminSettings,
                      libertadoresBonusStepXM: Number(e.target.value) || 15,
                    })
                  }
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Add Registered Manager by Code */}
        <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-emerald-700" />
            <h3 className="text-base font-extrabold text-slate-900">
              Alocar Manager por Código
            </h3>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Código do Técnico
              </label>
              <input
                type="text"
                value={userCodeInput}
                onChange={(e) => setUserCodeInput(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-mono font-bold uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Sala Destino
              </label>
              <select
                value={targetRoomId}
                onChange={(e) => setTargetRoomId(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm font-semibold bg-white"
              >
                {rooms.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {adminSettings.registeredPlayersDirectory.map((d) => (
              <button
                key={d.userCode}
                type="button"
                onClick={() => setUserCodeInput(d.userCode)}
                className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-[11px] font-mono font-bold text-slate-700"
              >
                {d.userCode} · {d.userName}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleAssignUser}
            className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold"
          >
            Adicionar Técnico à Sala
          </button>
        </section>
      </div>

      {/* Cycle Report & Reset */}
      <section className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <FileText className="w-4 h-4 text-emerald-700" />
            <h3 className="text-base font-extrabold text-slate-900">
              Relatório Oficial do Ciclo & Nova Temporada
            </h3>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setReport(generateCycleReport(rooms, libertadores, adminSettings))}
              className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
            >
              Gerar Relatório do Ciclo
            </button>
            <button
              type="button"
              onClick={onResetCycle}
              className="px-4 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-bold"
            >
              Reiniciar 6 Salas
            </button>
          </div>
        </div>

        {report && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3 text-xs">
            <p className="font-bold text-slate-900">{report.summaryText}</p>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {report.roomWinners.map((rw) => (
                <div key={rw.roomName} className="bg-white p-3 rounded-xl border border-slate-200/70">
                  <p className="font-bold text-emerald-700 mb-1.5">{rw.roomName}</p>
                  {rw.top4.map((t) => (
                    <div key={t.pos} className="flex justify-between py-0.5 tabular-nums">
                      <span>
                        {t.pos}º {t.shortName}
                      </span>
                      <span className="font-mono font-bold">
                        {t.points} pts (+{t.bonusM}M)
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      </>
      )}
    </div>
  );
};
