import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { User } from 'firebase/auth';
import {
  Activity,
  ArrowLeft,
  ArrowUpRight,
  BarChart3,
  Bug,
  Check,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Globe,
  Info,
  Instagram,
  LayoutDashboard,
  Lock,
  MessageCircle,
  Phone,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import {
  AdminPlayerDoc,
  AdminSettings,
  Club,
  CycleReport,
  FeedbackCategory,
  FeedbackReportDoc,
  FeedbackStatus,
  LibertadoresState,
  MarketRule,
  PlayerContactDoc,
  PlayerRegistrationDoc,
  PrizeEventDoc,
  Room,
  RoomFormat,
  ScheduleMode,
  TeamSizeMode,
} from '../types/game';
import {
  RemoteRoomDoc,
  RemoteRoomMemberDoc,
  buildInstagramUrl,
  buildWhatsAppDirectUrl,
  computeChampionsPlan,
  createMultiplayerRoom,
  createPrizeEventWithRooms,
  deleteFeedbackReport,
  deletePrizeEventWithRooms,
  deleteRoomAdmin,
  fetchAdminPlayers,
  fetchAllRoomsAdmin,
  fetchFeedbackReports,
  fetchPlayerContacts,
  fetchPlayerRegistrationsAdmin,
  fetchPrizeEventsAdmin,
  fetchRoomMembersAdmin,
  updateFeedbackReportStatus,
  updateRoomAdmin,
} from '../lib/firebase';
import { fetchOnlineLeagueState } from '../lib/onlineSync';
import { generateCycleReport } from '../utils/engine';
import { ClubCrest } from './ClubCrest';

export interface AdminDashboardViewProps {
  authUser: User | null;
  userDisplayName: string;
  userCode: string;
  rooms: Room[];
  adminSettings: AdminSettings;
  libertadores: LibertadoresState;
  onUpdateSettings: (next: AdminSettings) => void;
  onPersistRemoteSettings: (next: AdminSettings) => Promise<void>;
  onAddUserToRoom: (roomId: string, userCode: string, userName: string) => string;
  onResetCycle: () => void;
  onSpectateRoom?: (remoteRoom: RemoteRoomDoc) => void;
  onRoomCreatedInAdmin?: (remoteRoom: RemoteRoomDoc) => void;
  onBack: () => void;
}

type AdminTab = 'OVERVIEW' | 'PLAYERS' | 'ROOMS' | 'REGISTRATIONS' | 'CONTACTS' | 'FEEDBACK' | 'CONFIG';
type PlayerSortKey = 'lastLogin' | 'loginCount' | 'ovr' | 'ageAsc' | 'budget' | 'name';
type PlayerQuickFilter = 'ALL' | '24H' | '7D' | 'WITH_PHONE' | 'IN_ROOM';

const FB_CAT_LABEL: Record<FeedbackCategory, string> = {
  BUG: 'Bug',
  PROBLEMA: 'Problema',
  FEEDBACK: 'Feedback',
  SUGESTAO: 'Sugestão',
};

const FB_STATUS_META: Record<FeedbackStatus, { label: string; dot: string; text: string; bg: string }> = {
  ABERTO: { label: 'Aberto', dot: 'bg-amber-500', text: 'text-amber-800', bg: 'bg-amber-50 border-amber-200' },
  EM_ANALISE: { label: 'Em análise', dot: 'bg-sky-500', text: 'text-sky-800', bg: 'bg-sky-50 border-sky-200' },
  RESOLVIDO: { label: 'Resolvido', dot: 'bg-emerald-500', text: 'text-emerald-800', bg: 'bg-emerald-50 border-emerald-200' },
};

const ROOM_STATUS_META: Record<
  RemoteRoomDoc['status'],
  { label: string; short: string; color: string; bg: string; text: string }
> = {
  LOBBY: { label: 'Lobby / Aguardando', short: 'Lobby', color: '#64748B', bg: 'bg-slate-100 border-slate-200', text: 'text-slate-700' },
  AUCTION: { label: 'Leilão em andamento', short: 'Leilão', color: '#D97706', bg: 'bg-amber-50 border-amber-200', text: 'text-amber-800' },
  IN_PROGRESS: { label: 'Rodadas em andamento', short: 'Rodadas', color: '#059669', bg: 'bg-emerald-50 border-emerald-200', text: 'text-emerald-800' },
  FINISHED: { label: 'Finalizada', short: 'Finalizada', color: '#0F172A', bg: 'bg-slate-900 border-slate-900', text: 'text-white' },
};

const FORMAT_LABEL: Record<RoomFormat, string> = {
  PONTOS_CORRIDOS_G4_MATA_MATA: 'Pontos + G4 Mata-Mata',
  PONTOS_CORRIDOS: 'Pontos Corridos',
  MATA_MATA: 'Mata-Mata Direto',
};

const SECTION_META: Record<AdminTab, { title: string; subtitle: string; group: string }> = {
  OVERVIEW: {
    group: 'Monitoramento',
    title: 'Visão Geral do Servidor',
    subtitle: 'Resumo completo em tempo real: último jogador online, curva de logins, idades dos atletas, força dos times e saúde das salas.',
  },
  PLAYERS: {
    group: 'Monitoramento',
    title: 'Jogadores & Últimos Logins',
    subtitle: 'Selecione qualquer jogador na tabela para abrir ao lado a ficha completa da conta, horários de acesso e a situação atual do time.',
  },
  ROOMS: {
    group: 'Operação',
    title: 'Salas Criadas & Eventos',
    subtitle: 'Crie eventos com prêmio (1 a 6 salas de Brasileirão → Champions automática) ou salas avulsas com modo ADM organizador.',
  },
  REGISTRATIONS: {
    group: 'Comunicação',
    title: 'Planilha de Inscrições',
    subtitle: 'Respostas preenchidas pelos jogadores ao entrar com código: Nome, Idade real, Instagram e WhatsApp. Exporte em CSV com um clique.',
  },
  CONTACTS: {
    group: 'Comunicação',
    title: 'Diretório de WhatsApp',
    subtitle: 'Contatos salvos pelos jogadores para envio de avisos, convites de torneio e premiação. Exporte em CSV com um clique.',
  },
  FEEDBACK: {
    group: 'Comunicação',
    title: 'Central de Bugs & Feedback',
    subtitle: 'Acompanhe relatos, problemas e sugestões. Sua resposta escrita aqui aparece diretamente para o jogador dentro do aplicativo.',
  },
  CONFIG: {
    group: 'Sistema',
    title: 'Configurações Globais & Ciclo',
    subtitle: 'Edite prêmio, link do grupo WhatsApp e bônus da Libertadores com prévia ao vivo antes de publicar para todos os jogadores.',
  },
};

function toMillis(val: unknown): number {
  if (!val) return 0;
  if (typeof val === 'number') return val;
  if (typeof val === 'object' && val !== null) {
    if ('toMillis' in val && typeof (val as { toMillis: () => number }).toMillis === 'function') {
      return (val as { toMillis: () => number }).toMillis();
    }
    if ('toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
      return (val as { toDate: () => Date }).toDate().getTime();
    }
    if ('seconds' in val && typeof (val as { seconds: number }).seconds === 'number') {
      return (val as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

function formatDateTime(val: unknown): string {
  const ms = toMillis(val);
  if (!ms) return '-';
  try {
    return new Date(ms).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '-';
  }
}

function formatRelative(val: unknown): string {
  const ms = toMillis(val);
  if (!ms) return 'Sem registro';
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return 'agora mesmo';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `há ${diffMin} min`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `há ${diffHr} h`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay === 1) return 'ontem';
  return `há ${diffDay} dias`;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function computeClubMetrics(club: Club) {
  const players = club.players || [];
  const count = players.length;
  const avgAge = count > 0 ? players.reduce((acc, p) => acc + (p.age || 0), 0) / count : 0;
  const avgOvr = count > 0 ? players.reduce((acc, p) => acc + (p.ovr || 0), 0) / count : 0;
  const squadValueM = players.reduce((acc, p) => acc + (p.valueM || 0), 0);
  const injured = players.filter((p) => (p.injuredRounds || 0) > 0).length;
  const suspended = players.filter((p) => (p.suspendedRounds || 0) > 0 || (p.redCards || 0) > 0).length;
  return {
    count,
    avgAge: Math.round(avgAge * 10) / 10,
    avgOvr: Math.round(avgOvr * 10) / 10,
    squadValueM: Math.round(squadValueM * 10) / 10,
    injured,
    suspended,
  };
}

function bucketAges(ages: number[]) {
  const buckets = [
    { label: 'Sub-23', desc: 'Promessas', key: 'u23', count: 0, color: '#059669' },
    { label: '24–27 anos', desc: 'Auge físico', key: 'a24', count: 0, color: '#0284C7' },
    { label: '28–31 anos', desc: 'Experientes', key: 'a28', count: 0, color: '#D97706' },
    { label: '32+ anos', desc: 'Veteranos', key: 'a32', count: 0, color: '#DC2626' },
  ];
  ages.forEach((age) => {
    if (!age || age <= 0) return;
    if (age <= 23) buckets[0].count += 1;
    else if (age <= 27) buckets[1].count += 1;
    else if (age <= 31) buckets[2].count += 1;
    else buckets[3].count += 1;
  });
  return buckets;
}

function bucketRealPlayerAges(ages: number[]) {
  const buckets = [
    { label: 'Menor de 18', desc: 'Jovens', key: 'u18', count: 0, color: '#059669' },
    { label: '18–24 anos', desc: 'Universitários / Jovens', key: 'r18', count: 0, color: '#0284C7' },
    { label: '25–34 anos', desc: 'Adultos', key: 'r25', count: 0, color: '#D97706' },
    { label: '35+ anos', desc: 'Experientes', key: 'r35', count: 0, color: '#7C3AED' },
  ];
  ages.forEach((age) => {
    if (!age || age <= 0) return;
    if (age < 18) buckets[0].count += 1;
    else if (age <= 24) buckets[1].count += 1;
    else if (age <= 34) buckets[2].count += 1;
    else buckets[3].count += 1;
  });
  return buckets;
}

function getLast14DaysSeries(players: AdminPlayerDoc[]) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const days: { key: string; label: string; count: number }[] = [];
  const indexByKey = new Map<string, number>();

  for (let i = 13; i >= 0; i--) {
    const d = new Date(today.getTime() - i * 86400000);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const label = `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(
      2,
      '0'
    )}`;
    indexByKey.set(key, days.length);
    days.push({ key, label, count: 0 });
  }

  players.forEach((p) => {
    const ms = toMillis(p.lastLoginAt);
    if (!ms) return;
    const d = new Date(ms);
    d.setHours(0, 0, 0, 0);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    const idx = indexByKey.get(key);
    if (idx !== undefined) days[idx].count += 1;
  });

  return days;
}

interface InspectedRoomState {
  roomId: string;
  loading: boolean;
  error?: string;
  members: RemoteRoomMemberDoc[];
  leagueRoom: Room | null;
}

// Reusable SVG Donut Chart for Athlete Ages
const AgeDonutChart: React.FC<{
  buckets: { label: string; desc: string; key: string; count: number; color: string }[];
  total: number;
  avgAge: number;
}> = ({ buckets, total, avgAge }) => {
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="flex flex-col sm:flex-row items-center gap-6">
      <div className="relative w-40 h-40 shrink-0">
        <svg viewBox="0 0 150 150" className="w-full h-full -rotate-90" role="img" aria-label="Distribuição de idades dos atletas">
          <circle cx="75" cy="75" r={radius} fill="none" stroke="#F1F5F9" strokeWidth="18" />
          {total > 0 &&
            buckets.map((b) => {
              const frac = b.count / total;
              const dash = frac * circumference;
              const curOffset = offset;
              offset += dash;
              if (b.count === 0) return null;
              return (
                <circle
                  key={b.key}
                  cx="75"
                  cy="75"
                  r={radius}
                  fill="none"
                  stroke={b.color}
                  strokeWidth="18"
                  strokeDasharray={`${dash} ${circumference}`}
                  strokeDashoffset={-curOffset}
                >
                  <title>{`${b.label}: ${b.count} atletas (${Math.round(frac * 100)}%)`}</title>
                </circle>
              );
            })}
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Média
          </span>
          <span className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 leading-none mt-0.5">
            {avgAge > 0 ? avgAge : '-'}
          </span>
          <span className="text-[10px] text-slate-500 mt-0.5">anos</span>
        </div>
      </div>

      <div className="flex-1 w-full space-y-2.5">
        {buckets.map((b) => {
          const pct = total > 0 ? Math.round((b.count / total) * 100) : 0;
          return (
            <div key={b.key} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="w-2.5 h-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: b.color }}
                  />
                  <span className="font-bold text-slate-800">{b.label}</span>
                  <span className="text-[11px] text-slate-400 hidden sm:inline">· {b.desc}</span>
                </div>
                <span className="font-mono tabular-nums text-slate-700 font-semibold">
                  {b.count} <span className="text-slate-400 font-normal">({pct}%)</span>
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{ width: `${pct}%`, backgroundColor: b.color }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

// Reusable Smooth Area + Bar Chart for 14-day logins
const LoginActivityChart: React.FC<{
  series: { key: string; label: string; count: number }[];
}> = ({ series }) => {
  const maxVal = Math.max(1, ...series.map((d) => d.count));
  const w = 640;
  const h = 190;
  const padTop = 26;
  const padBottom = 32;
  const chartH = h - padTop - padBottom;
  const slotW = w / series.length;

  const points = series.map((d, i) => {
    const x = i * slotW + slotW / 2;
    const y = padTop + chartH - (d.count / maxVal) * chartH;
    return { ...d, x, y };
  });

  const linePath = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${points[points.length - 1].x.toFixed(1)} ${padTop + chartH} L ${points[0].x.toFixed(1)} ${padTop + chartH} Z`;

  return (
    <div className="w-full overflow-x-auto">
      <div className="min-w-[460px]">
        <svg viewBox={`0 0 ${w} ${h}`} className="w-full h-48" role="img" aria-label="Curva de logins nos últimos 14 dias">
          <defs>
            <linearGradient id="admLoginGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#059669" stopOpacity="0.28" />
              <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
            </linearGradient>
          </defs>

          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const gy = padTop + chartH * t;
            return (
              <line
                key={t}
                x1="8"
                y1={gy}
                x2={w - 8}
                y2={gy}
                stroke={t === 1 ? '#CBD5E1' : '#F1F5F9'}
                strokeWidth="1"
                strokeDasharray={t === 1 ? undefined : '4 4'}
              />
            );
          })}

          <path d={areaPath} fill="url(#admLoginGrad)" />

          {points.map((p) => {
            const barH = Math.max(p.count > 0 ? 6 : 2, (p.count / maxVal) * chartH);
            return (
              <rect
                key={`b-${p.key}`}
                x={p.x - 10}
                y={padTop + chartH - barH}
                width={20}
                height={barH}
                rx="4"
                fill={p.count > 0 ? '#10B981' : '#E2E8F0'}
                fillOpacity={p.count > 0 ? 0.35 : 0.7}
              >
                <title>{`${p.label}: ${p.count} jogador(es)`}</title>
              </rect>
            );
          })}

          <path d={linePath} fill="none" stroke="#047857" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />

          {points.map((p, idx) => (
            <g key={`p-${p.key}`}>
              <title>{`${p.label}: ${p.count} jogador(es)`}</title>
              <circle
                cx={p.x}
                cy={p.y}
                r={p.count > 0 ? 4.5 : 2.5}
                fill={p.count > 0 ? '#059669' : '#CBD5E1'}
                stroke="#FFFFFF"
                strokeWidth="2"
              />
              {p.count > 0 && (
                <text
                  x={p.x}
                  y={p.y - 10}
                  textAnchor="middle"
                  fontSize="11"
                  fontWeight="800"
                  fill="#064E3B"
                >
                  {p.count}
                </text>
              )}
              {(idx % 2 === 0 || idx === points.length - 1) && (
                <text
                  x={p.x}
                  y={h - 10}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="600"
                  fill="#64748B"
                >
                  {p.label}
                </text>
              )}
            </g>
          ))}
        </svg>
      </div>
    </div>
  );
};

export const AdminDashboardView: React.FC<AdminDashboardViewProps> = ({
  authUser,
  userDisplayName,
  userCode,
  rooms,
  adminSettings,
  libertadores,
  onUpdateSettings,
  onPersistRemoteSettings,
  onAddUserToRoom,
  onResetCycle,
  onSpectateRoom,
  onRoomCreatedInAdmin,
  onBack,
}) => {
  const [adminTab, setAdminTab] = useState<AdminTab>('OVERVIEW');
  const [msg, setMsg] = useState<{ text: string; tone: 'ok' | 'err' } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Remote datasets
  const [players, setPlayers] = useState<AdminPlayerDoc[]>([]);
  const [loadingPlayers, setLoadingPlayers] = useState(false);

  const [remoteRooms, setRemoteRooms] = useState<RemoteRoomDoc[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [roomLeagueCache, setRoomLeagueCache] = useState<Record<string, Room>>({});
  const [analyzingAllRooms, setAnalyzingAllRooms] = useState(false);

  const [contacts, setContacts] = useState<PlayerContactDoc[]>([]);
  const [loadingContacts, setLoadingContacts] = useState(false);

  const [feedbacks, setFeedbacks] = useState<FeedbackReportDoc[]>([]);
  const [loadingFeedbacks, setLoadingFeedbacks] = useState(false);

  const [prizeEvents, setPrizeEvents] = useState<PrizeEventDoc[]>([]);
  const [loadingPrizeEvents, setLoadingPrizeEvents] = useState(false);

  const [registrations, setRegistrations] = useState<PlayerRegistrationDoc[]>([]);
  const [loadingRegistrations, setLoadingRegistrations] = useState(false);

  // Players tab state
  const [playerSearch, setPlayerSearch] = useState('');
  const [playerSort, setPlayerSort] = useState<PlayerSortKey>('lastLogin');
  const [playerQuickFilter, setPlayerQuickFilter] = useState<PlayerQuickFilter>('ALL');
  const [selectedPlayerUid, setSelectedPlayerUid] = useState<string | null>(null);

  // Rooms tab state
  const [roomSearch, setRoomSearch] = useState('');
  const [roomStatusFilter, setRoomStatusFilter] = useState<'ALL' | RemoteRoomDoc['status']>('ALL');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [creatingRoom, setCreatingRoom] = useState(false);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomCompetition, setNewRoomCompetition] = useState<'BRASILEIRAO' | 'CHAMPIONS'>('BRASILEIRAO');
  const [newRoomFormat, setNewRoomFormat] = useState<RoomFormat>('PONTOS_CORRIDOS_G4_MATA_MATA');
  const [newRoomSchedule, setNewRoomSchedule] = useState<ScheduleMode>('TRAINING_3MIN');
  const [newRoomDuration, setNewRoomDuration] = useState<3 | 5 | 10>(3);
  const [newRoomMarket, setNewRoomMarket] = useState<MarketRule>('ALWAYS_OPEN');
  const [newRoomMaxPlayers, setNewRoomMaxPlayers] = useState(12);
  const [newRoomBudgetM, setNewRoomBudgetM] = useState(500);
  const [newRoomTeamSize, setNewRoomTeamSize] = useState<TeamSizeMode>(11);
  const [newRoomPublic, setNewRoomPublic] = useState(true);
  const [newRoomHostPlays, setNewRoomHostPlays] = useState(false);
  const [lastCreatedRoom, setLastCreatedRoom] = useState<RemoteRoomDoc | null>(null);

  // Prize Event (1..6 Brasileirao -> Champions) builder state
  const [showPrizeEventForm, setShowPrizeEventForm] = useState(false);
  const [creatingPrizeEvent, setCreatingPrizeEvent] = useState(false);
  const [evName, setEvName] = useState('Copa Premiada');
  const [evPrizeText, setEvPrizeText] = useState(adminSettings.prizeButtonValueText || 'R$ 1.000,00');
  const [evRoomCount, setEvRoomCount] = useState<1 | 2 | 3 | 4 | 5 | 6>(6);
  const [evFormat, setEvFormat] = useState<RoomFormat>('PONTOS_CORRIDOS_G4_MATA_MATA');
  const [evSchedule, setEvSchedule] = useState<ScheduleMode>('TRAINING_3MIN');
  const [evDuration, setEvDuration] = useState<3 | 5 | 10>(3);
  const [evMarket, setEvMarket] = useState<MarketRule>('ALWAYS_OPEN');
  const [evMaxPlayers, setEvMaxPlayers] = useState(12);
  const [evBudgetM, setEvBudgetM] = useState(500);
  const [evTeamSize, setEvTeamSize] = useState<TeamSizeMode>(11);
  const [evPublic, setEvPublic] = useState(true);
  const [lastCreatedEvent, setLastCreatedEvent] = useState<{ event: PrizeEventDoc; rooms: RemoteRoomDoc[] } | null>(null);
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<string | null>(null);
  const [busyEventId, setBusyEventId] = useState<string | null>(null);

  const [inspectedRoom, setInspectedRoom] = useState<InspectedRoomState | null>(null);
  const [showAiClubsInInspect, setShowAiClubsInInspect] = useState(false);
  const [expandedClubId, setExpandedClubId] = useState<string | null>(null);
  const [confirmDeleteRoomId, setConfirmDeleteRoomId] = useState<string | null>(null);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);

  // Registrations spreadsheet state
  const [regSearch, setRegSearch] = useState('');
  const [regRoomFilter, setRegRoomFilter] = useState<string>('ALL');

  // Contacts state
  const [contactSearch, setContactSearch] = useState('');

  // Feedback state
  const [fbCategoryFilter, setFbCategoryFilter] = useState<'ALL' | FeedbackCategory>('ALL');
  const [fbStatusFilter, setFbStatusFilter] = useState<'ALL' | FeedbackStatus>('ALL');
  const [draftNotes, setDraftNotes] = useState<Record<string, string>>({});
  const [busyReportId, setBusyReportId] = useState<string | null>(null);
  const [confirmDeleteReportId, setConfirmDeleteReportId] = useState<string | null>(null);

  // Config tab state
  const [targetRoomId, setTargetRoomId] = useState(rooms[0]?.id || '');
  const [userCodeInput, setUserCodeInput] = useState('CM-1001-BR');
  const [savingRemote, setSavingRemote] = useState(false);
  const [report, setReport] = useState<CycleReport | null>(null);
  const [confirmResetCycle, setConfirmResetCycle] = useState(false);

  const notify = useCallback((text: string, tone: 'ok' | 'err' = 'ok') => {
    setMsg({ text, tone });
    window.setTimeout(() => {
      setMsg((cur) => (cur?.text === text ? null : cur));
    }, 3600);
  }, []);

  const copyText = (key: string, text: string) => {
    if (navigator.clipboard) {
      void navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1600);
    }
  };

  useEffect(() => {
    if (rooms.length > 0 && !rooms.some((r) => r.id === targetRoomId)) {
      setTargetRoomId(rooms[0].id);
    }
  }, [rooms, targetRoomId]);

  const loadPlayers = useCallback(async () => {
    if (!authUser) return;
    setLoadingPlayers(true);
    try {
      const list = await fetchAdminPlayers();
      setPlayers(list);
      setSelectedPlayerUid((prev) => prev || list[0]?.uid || null);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar jogadores.', 'err');
    } finally {
      setLoadingPlayers(false);
    }
  }, [authUser, notify]);

  const loadRemoteRooms = useCallback(async () => {
    if (!authUser) return;
    setLoadingRooms(true);
    try {
      const list = await fetchAllRoomsAdmin();
      setRemoteRooms(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar salas.', 'err');
    } finally {
      setLoadingRooms(false);
    }
  }, [authUser, notify]);

  const loadContacts = useCallback(async () => {
    if (!authUser) return;
    setLoadingContacts(true);
    try {
      const list = await fetchPlayerContacts();
      setContacts(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar contatos.', 'err');
    } finally {
      setLoadingContacts(false);
    }
  }, [authUser, notify]);

  const loadFeedbacks = useCallback(async () => {
    if (!authUser) return;
    setLoadingFeedbacks(true);
    try {
      const list = await fetchFeedbackReports(authUser, true);
      setFeedbacks(list);
      setDraftNotes((prev) => {
        const next = { ...prev };
        list.forEach((f) => {
          if (next[f.reportId] === undefined) next[f.reportId] = f.adminNote || '';
        });
        return next;
      });
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar relatos.', 'err');
    } finally {
      setLoadingFeedbacks(false);
    }
  }, [authUser, notify]);

  const loadPrizeEvents = useCallback(async () => {
    if (!authUser) return;
    setLoadingPrizeEvents(true);
    try {
      const list = await fetchPrizeEventsAdmin();
      setPrizeEvents(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar eventos com prêmio.', 'err');
    } finally {
      setLoadingPrizeEvents(false);
    }
  }, [authUser, notify]);

  const loadRegistrations = useCallback(async () => {
    if (!authUser) return;
    setLoadingRegistrations(true);
    try {
      const list = await fetchPlayerRegistrationsAdmin();
      setRegistrations(list);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao carregar planilha de inscrições.', 'err');
    } finally {
      setLoadingRegistrations(false);
    }
  }, [authUser, notify]);

  const refreshAll = useCallback(() => {
    void Promise.all([
      loadPlayers(),
      loadRemoteRooms(),
      loadContacts(),
      loadFeedbacks(),
      loadPrizeEvents(),
      loadRegistrations(),
    ]).then(() => setLastSyncedAt(new Date()));
  }, [loadPlayers, loadRemoteRooms, loadContacts, loadFeedbacks, loadPrizeEvents, loadRegistrations]);

  useEffect(() => {
    if (!authUser) return;
    refreshAll();
  }, [authUser, refreshAll]);

  const analyzeAllOnlineRooms = useCallback(async () => {
    if (remoteRooms.length === 0) return;
    setAnalyzingAllRooms(true);
    try {
      const target = remoteRooms.slice(0, 15);
      const entries = await Promise.all(
        target.map(async (r) => {
          try {
            const st = await fetchOnlineLeagueState(r.roomId);
            return st?.room ? ([r.roomId, st.room] as const) : null;
          } catch {
            return null;
          }
        })
      );
      setRoomLeagueCache((prev) => {
        const next = { ...prev };
        entries.forEach((entry) => {
          if (entry) next[entry[0]] = entry[1];
        });
        return next;
      });
      const loadedCount = entries.filter(Boolean).length;
      notify(`${loadedCount} sala(s) online analisada(s) com elencos e idades reais.`);
    } finally {
      setAnalyzingAllRooms(false);
    }
  }, [remoteRooms, notify]);

  const handleInspectRoom = useCallback(
    async (roomId: string) => {
      if (inspectedRoom?.roomId === roomId) {
        setInspectedRoom(null);
        setExpandedClubId(null);
        return;
      }
      setExpandedClubId(null);
      setShowAiClubsInInspect(false);
      setInspectedRoom({
        roomId,
        loading: true,
        members: [],
        leagueRoom: roomLeagueCache[roomId] || null,
      });
      try {
        const [members, leagueState] = await Promise.all([
          fetchRoomMembersAdmin(roomId).catch(() => []),
          fetchOnlineLeagueState(roomId).catch(() => null),
        ]);
        const leagueRoom = leagueState?.room || null;
        if (leagueRoom) {
          setRoomLeagueCache((prev) => ({ ...prev, [roomId]: leagueRoom }));
        }
        setInspectedRoom({ roomId, loading: false, members, leagueRoom });
      } catch (err) {
        setInspectedRoom({
          roomId,
          loading: false,
          members: [],
          leagueRoom: null,
          error: err instanceof Error ? err.message : 'Erro ao inspecionar sala.',
        });
      }
    },
    [inspectedRoom?.roomId, roomLeagueCache]
  );

  const handleCreateRoomAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    const trimmedName = newRoomName.trim();
    if (trimmedName.length < 3) {
      notify('Digite um nome com pelo menos 3 caracteres para a sala.', 'err');
      return;
    }
    setCreatingRoom(true);
    try {
      const created = await createMultiplayerRoom(authUser, userDisplayName, userCode, {
        name: trimmedName,
        competition: newRoomCompetition,
        format: newRoomFormat,
        scheduleMode: newRoomSchedule,
        matchDurationMinutes: newRoomDuration,
        marketRule: newRoomMarket,
        maxPlayers: newRoomMaxPlayers,
        startingBudgetM: newRoomBudgetM,
        teamSize: newRoomTeamSize,
        isPublic: newRoomPublic,
        hostIsPlaying: newRoomHostPlays,
      });
      setRemoteRooms((prev) => [created, ...prev]);
      setLastCreatedRoom(created);
      setNewRoomName('');
      onRoomCreatedInAdmin?.(created);
      notify(`Sala "${created.name}" criada! Código: ${created.inviteCode}`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao criar sala.', 'err');
    } finally {
      setCreatingRoom(false);
    }
  };

  const handleUpdateRoomStatus = async (roomId: string, status: RemoteRoomDoc['status']) => {
    setBusyRoomId(roomId);
    try {
      await updateRoomAdmin(roomId, { status });
      setRemoteRooms((prev) => prev.map((r) => (r.roomId === roomId ? { ...r, status } : r)));
      notify(`Status atualizado para "${ROOM_STATUS_META[status].label}".`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar status da sala.', 'err');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleToggleRoomPublic = async (room: RemoteRoomDoc) => {
    setBusyRoomId(room.roomId);
    const nextPublic = !room.isPublic;
    try {
      await updateRoomAdmin(room.roomId, { isPublic: nextPublic });
      setRemoteRooms((prev) =>
        prev.map((r) => (r.roomId === room.roomId ? { ...r, isPublic: nextPublic } : r))
      );
      notify(nextPublic ? 'Sala agora está pública no lobby.' : 'Sala agora está privada (só por código).');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao alterar visibilidade.', 'err');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleDeleteRoom = async (roomId: string) => {
    setBusyRoomId(roomId);
    try {
      await deleteRoomAdmin(roomId);
      setRemoteRooms((prev) => prev.filter((r) => r.roomId !== roomId));
      setRoomLeagueCache((prev) => {
        const next = { ...prev };
        delete next[roomId];
        return next;
      });
      if (inspectedRoom?.roomId === roomId) setInspectedRoom(null);
      setConfirmDeleteRoomId(null);
      notify('Sala excluída com sucesso.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao excluir sala.', 'err');
    } finally {
      setBusyRoomId(null);
    }
  };

  const handleCreatePrizeEvent = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authUser) return;
    const trimmedName = evName.trim();
    if (trimmedName.length < 3) {
      notify('Digite um nome base com pelo menos 3 caracteres para o evento.', 'err');
      return;
    }
    setCreatingPrizeEvent(true);
    try {
      const res = await createPrizeEventWithRooms(authUser, userDisplayName, userCode, {
        name: trimmedName,
        prizeText: evPrizeText.trim(),
        roomCount: evRoomCount,
        format: evFormat,
        scheduleMode: evSchedule,
        matchDurationMinutes: evDuration,
        marketRule: evMarket,
        maxPlayers: evMaxPlayers,
        startingBudgetM: evBudgetM,
        teamSize: evTeamSize,
        isPublic: evPublic,
      });
      setPrizeEvents((prev) => [res.event, ...prev]);
      setRemoteRooms((prev) => [...res.rooms, ...prev]);
      setLastCreatedEvent(res);
      setShowPrizeEventForm(false);
      res.rooms.forEach((r) => onRoomCreatedInAdmin?.(r));
      notify(
        `Evento "${res.event.name}" criado com ${res.rooms.length} sala(s) do Brasileirão! (${res.event.championsStageLabel})`
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao criar evento com prêmio.', 'err');
    } finally {
      setCreatingPrizeEvent(false);
    }
  };

  const handleDeletePrizeEvent = async (ev: PrizeEventDoc) => {
    setBusyEventId(ev.eventId);
    try {
      await deletePrizeEventWithRooms(ev);
      const removedIds = new Set(ev.roomIds || []);
      setPrizeEvents((prev) => prev.filter((item) => item.eventId !== ev.eventId));
      setRemoteRooms((prev) => prev.filter((r) => !removedIds.has(r.roomId)));
      if (lastCreatedEvent?.event.eventId === ev.eventId) setLastCreatedEvent(null);
      setConfirmDeleteEventId(null);
      notify(`Evento "${ev.name}" e suas salas foram excluídos.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao excluir evento.', 'err');
    } finally {
      setBusyEventId(null);
    }
  };

  const handleCopyEventWhatsApp = (ev: PrizeEventDoc) => {
    const plan = computeChampionsPlan(ev.roomCount);
    const lines = [
      `🏆 *${ev.name}*${ev.prizeText ? ` — Prêmio: ${ev.prizeText}` : ''}`,
      `📋 ${ev.roomCount} sala(s) do Brasileirão → Top 4 de cada sala vai para a Champions`,
      `⚡ Champions: ${ev.championsStageLabel || plan.championsStageLabel}`,
      '',
      '🔑 *Códigos das Salas:*',
      ...(ev.roomCodes || []).map((code, idx) => `Sala ${idx + 1}: *${code}*`),
      '',
      'Ao entrar com o código, preencha a planilha (Nome, Idade, WhatsApp e Instagram).',
    ];
    copyText(`ev-wa-${ev.eventId}`, lines.join('\n'));
    notify('Mensagem com todos os códigos copiada para colar no WhatsApp!');
  };

  const handleUpdateReport = async (reportId: string, status: FeedbackStatus) => {
    setBusyReportId(reportId);
    try {
      const note = draftNotes[reportId] ?? '';
      await updateFeedbackReportStatus(reportId, status, note);
      setFeedbacks((prev) =>
        prev.map((f) => (f.reportId === reportId ? { ...f, status, adminNote: note } : f))
      );
      notify('Status e resposta do relato atualizados.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao atualizar relato.', 'err');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleDeleteReport = async (reportId: string) => {
    setBusyReportId(reportId);
    try {
      await deleteFeedbackReport(reportId);
      setFeedbacks((prev) => prev.filter((f) => f.reportId !== reportId));
      setConfirmDeleteReportId(null);
      notify('Relato excluído.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao excluir relato.', 'err');
    } finally {
      setBusyReportId(null);
    }
  };

  const handleSaveCloud = async () => {
    setSavingRemote(true);
    try {
      await onPersistRemoteSettings(adminSettings);
      notify('Premiação e link do WhatsApp publicados para todos os jogadores.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Erro ao salvar configuração.', 'err');
    } finally {
      setSavingRemote(false);
    }
  };

  const handleAssignUser = () => {
    const dirMatch = adminSettings.registeredPlayersDirectory.find(
      (d) => d.userCode.toLowerCase() === userCodeInput.trim().toLowerCase()
    );
    const resultMsg = onAddUserToRoom(
      targetRoomId,
      userCodeInput.trim().toUpperCase(),
      dirMatch?.userName || 'Manager Convidado'
    );
    notify(resultMsg);
  };

  const handleExportContactsCsv = () => {
    if (contacts.length === 0) return;
    const header = ['Nome', 'Codigo', 'Telefone', 'Email', 'Clube', 'Atualizado'];
    const rows = contacts.map((c) => [
      `"${(c.displayName || '').replace(/"/g, '""')}"`,
      `"${(c.userCode || '').replace(/"/g, '""')}"`,
      `"${(c.phone || '').replace(/"/g, '""')}"`,
      `"${(c.email || '').replace(/"/g, '""')}"`,
      `"${(c.favoriteClubName || '').replace(/"/g, '""')}"`,
      `"${formatDateTime(c.updatedAt)}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `contatos_copa_manager_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Arquivo CSV de contatos baixado.');
  };

  const handleExportRegistrationsCsv = () => {
    if (registrations.length === 0) return;
    const header = ['Nome', 'Idade', 'WhatsApp', 'Instagram', 'Email', 'CodigoJogador', 'Sala', 'CodigoSala', 'Data'];
    const rows = registrations.map((r) => [
      `"${(r.displayName || '').replace(/"/g, '""')}"`,
      String(r.age || ''),
      `"${(r.whatsapp || '').replace(/"/g, '""')}"`,
      `"${(r.instagram || '').replace(/"/g, '""')}"`,
      `"${(r.email || '').replace(/"/g, '""')}"`,
      `"${(r.userCode || '').replace(/"/g, '""')}"`,
      `"${(r.roomName || '').replace(/"/g, '""')}"`,
      `"${(r.inviteCode || '').replace(/"/g, '""')}"`,
      `"${formatDateTime(r.updatedAt)}"`,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `inscricoes_copa_manager_${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    notify('Planilha CSV de inscrições baixada.');
  };

  // --- Derived Real Analytics ---
  const nowMs = Date.now();
  const contactByUid = useMemo(() => {
    const m = new Map<string, PlayerContactDoc>();
    contacts.forEach((c) => m.set(c.uid, c));
    return m;
  }, [contacts]);

  const registrationByUid = useMemo(() => {
    const m = new Map<string, PlayerRegistrationDoc>();
    registrations.forEach((r) => m.set(r.uid, r));
    return m;
  }, [registrations]);

  const eventChampionsPlan = useMemo(() => computeChampionsPlan(evRoomCount), [evRoomCount]);

  const roomsByEventId = useMemo(() => {
    const m = new Map<string, RemoteRoomDoc[]>();
    remoteRooms.forEach((r) => {
      if (!r.eventId) return;
      const list = m.get(r.eventId) || [];
      list.push(r);
      m.set(r.eventId, list);
    });
    m.forEach((list) => list.sort((a, b) => (a.eventRoomNumber || 0) - (b.eventRoomNumber || 0)));
    return m;
  }, [remoteRooms]);

  const realPlayerAgeStats = useMemo(() => {
    const ages = registrations.map((r) => Number(r.age)).filter((a) => Number.isFinite(a) && a > 0);
    const avgAge = ages.length > 0 ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : 0;
    return {
      total: ages.length,
      avgAge,
      buckets: bucketRealPlayerAges(ages),
    };
  }, [registrations]);

  const regRoomOptions = useMemo(() => {
    const map = new Map<string, { code: string; name: string }>();
    registrations.forEach((r) => {
      if (r.inviteCode) {
        map.set(r.inviteCode, { code: r.inviteCode, name: r.roomName || r.inviteCode });
      }
    });
    return Array.from(map.values());
  }, [registrations]);

  const filteredRegistrations = useMemo(() => {
    const q = regSearch.trim().toLowerCase();
    return registrations.filter((r) => {
      if (regRoomFilter !== 'ALL' && r.inviteCode !== regRoomFilter) return false;
      if (!q) return true;
      return (
        r.displayName.toLowerCase().includes(q) ||
        r.instagram.toLowerCase().includes(q) ||
        r.whatsapp.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.roomName.toLowerCase().includes(q) ||
        r.inviteCode.toLowerCase().includes(q) ||
        r.userCode.toLowerCase().includes(q)
      );
    });
  }, [registrations, regSearch, regRoomFilter]);

  const latestPlayer = players[0] || null;
  const active24hCount = useMemo(
    () => players.filter((p) => nowMs - toMillis(p.lastLoginAt) <= 86400000).length,
    [players, nowMs]
  );
  const active7dCount = useMemo(
    () => players.filter((p) => nowMs - toMillis(p.lastLoginAt) <= 7 * 86400000).length,
    [players, nowMs]
  );
  const totalLoginsSum = useMemo(
    () => players.reduce((acc, p) => acc + (p.loginCount || 0), 0),
    [players]
  );

  const openFeedbackCount = useMemo(
    () => feedbacks.filter((f) => f.status === 'ABERTO').length,
    [feedbacks]
  );
  const analyzingFeedbackCount = useMemo(
    () => feedbacks.filter((f) => f.status === 'EM_ANALISE').length,
    [feedbacks]
  );
  const resolvedFeedbackCount = useMemo(
    () => feedbacks.filter((f) => f.status === 'RESOLVIDO').length,
    [feedbacks]
  );

  const activeOnlineRoomsCount = useMemo(
    () => remoteRooms.filter((r) => r.status !== 'FINISHED').length,
    [remoteRooms]
  );
  const totalSeatsUsed = useMemo(
    () => remoteRooms.reduce((acc, r) => acc + (r.memberCount || 0), 0),
    [remoteRooms]
  );
  const totalSeatsMax = useMemo(
    () => remoteRooms.reduce((acc, r) => acc + (r.maxPlayers || 0), 0),
    [remoteRooms]
  );
  const occupancyPct = totalSeatsMax > 0 ? Math.round((totalSeatsUsed / totalSeatsMax) * 100) : 0;

  // Aggregate real athlete ages + top clubs ranking
  const { athleteAgeStats, topClubs } = useMemo(() => {
    const cachedEntries = Object.entries(roomLeagueCache);
    const sourceList: { roomName: string; room: Room }[] =
      cachedEntries.length > 0
        ? cachedEntries.map(([, r]) => ({ roomName: r.name, room: r }))
        : rooms.map((r) => ({ roomName: r.name, room: r }));

    const ages: number[] = [];
    const ovrs: number[] = [];
    const rankedClubs: {
      key: string;
      club: Club;
      roomName: string;
      metrics: ReturnType<typeof computeClubMetrics>;
    }[] = [];

    sourceList.forEach(({ roomName, room }) => {
      (room.clubs || []).forEach((c) => {
        const metrics = computeClubMetrics(c);
        if (metrics.count > 0) {
          rankedClubs.push({ key: `${room.id}-${c.id}`, club: c, roomName, metrics });
        }
        (c.players || []).forEach((p) => {
          if (p.age > 0) ages.push(p.age);
          if (p.ovr > 0) ovrs.push(p.ovr);
        });
      });
    });

    const avgAge = ages.length > 0 ? Math.round((ages.reduce((a, b) => a + b, 0) / ages.length) * 10) / 10 : 0;
    const avgOvr = ovrs.length > 0 ? Math.round((ovrs.reduce((a, b) => a + b, 0) / ovrs.length) * 10) / 10 : 0;

    const top = [...rankedClubs]
      .sort((a, b) => {
        const humanA = a.club.ownerUid ? 1 : 0;
        const humanB = b.club.ownerUid ? 1 : 0;
        if (humanB !== humanA) return humanB - humanA;
        return b.metrics.avgOvr - a.metrics.avgOvr;
      })
      .slice(0, 6);

    return {
      athleteAgeStats: {
        sourceLabel:
          cachedEntries.length > 0
            ? `${cachedEntries.length} sala(s) online analisada(s)`
            : `${rooms.length} sala(s) local(is)`,
        usesOnline: cachedEntries.length > 0,
        totalAthletes: ages.length,
        avgAge,
        avgOvr,
        buckets: bucketAges(ages),
      },
      topClubs: top,
    };
  }, [roomLeagueCache, rooms]);

  const loginSeries14d = useMemo(() => getLast14DaysSeries(players), [players]);
  const peakDay = useMemo(() => {
    return loginSeries14d.reduce((best, cur) => (cur.count > best.count ? cur : best), loginSeries14d[0]);
  }, [loginSeries14d]);

  const roomsByStatus = useMemo(() => {
    const counts: Record<RemoteRoomDoc['status'], number> = {
      LOBBY: 0,
      AUCTION: 0,
      IN_PROGRESS: 0,
      FINISHED: 0,
    };
    remoteRooms.forEach((r) => {
      if (counts[r.status] !== undefined) counts[r.status] += 1;
    });
    return (['LOBBY', 'AUCTION', 'IN_PROGRESS', 'FINISHED'] as RemoteRoomDoc['status'][]).map((k) => ({
      key: k,
      ...ROOM_STATUS_META[k],
      count: counts[k],
    }));
  }, [remoteRooms]);

  const feedbackByCategory = useMemo(() => {
    const cats: { cat: FeedbackCategory; color: string }[] = [
      { cat: 'BUG', color: '#DC2626' },
      { cat: 'PROBLEMA', color: '#D97706' },
      { cat: 'FEEDBACK', color: '#0284C7' },
      { cat: 'SUGESTAO', color: '#059669' },
    ];
    return cats.map(({ cat, color }) => {
      const total = feedbacks.filter((f) => f.category === cat).length;
      const open = feedbacks.filter((f) => f.category === cat && f.status === 'ABERTO').length;
      return { cat, label: FB_CAT_LABEL[cat], total, open, color };
    });
  }, [feedbacks]);

  const filteredPlayers = useMemo(() => {
    const q = playerSearch.trim().toLowerCase();
    const base = players.filter((p) => {
      if (playerQuickFilter === '24H' && nowMs - toMillis(p.lastLoginAt) > 86400000) return false;
      if (playerQuickFilter === '7D' && nowMs - toMillis(p.lastLoginAt) > 7 * 86400000) return false;
      if (playerQuickFilter === 'WITH_PHONE' && !contactByUid.has(p.uid)) return false;
      if (playerQuickFilter === 'IN_ROOM' && !p.activeRoomCode) return false;
      if (!q) return true;
      return (
        p.displayName.toLowerCase().includes(q) ||
        p.userCode.toLowerCase().includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.favoriteClubName || '').toLowerCase().includes(q) ||
        (p.activeRoomCode || '').toLowerCase().includes(q)
      );
    });
    return [...base].sort((a, b) => {
      switch (playerSort) {
        case 'loginCount':
          return (b.loginCount || 0) - (a.loginCount || 0);
        case 'ovr':
          return (b.clubOvr || 0) - (a.clubOvr || 0);
        case 'ageAsc':
          return (a.clubAvgAge || 99) - (b.clubAvgAge || 99);
        case 'budget':
          return (b.clubBudgetM || 0) - (a.clubBudgetM || 0);
        case 'name':
          return a.displayName.localeCompare(b.displayName, 'pt-BR');
        case 'lastLogin':
        default:
          return toMillis(b.lastLoginAt) - toMillis(a.lastLoginAt);
      }
    });
  }, [players, playerSearch, playerSort, playerQuickFilter, nowMs, contactByUid]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return remoteRooms.filter((r) => {
      if (roomStatusFilter !== 'ALL' && r.status !== roomStatusFilter) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.inviteCode.toLowerCase().includes(q) ||
        r.hostName.toLowerCase().includes(q)
      );
    });
  }, [remoteRooms, roomSearch, roomStatusFilter]);

  const filteredContacts = useMemo(() => {
    const q = contactSearch.trim().toLowerCase();
    return contacts.filter((c) => {
      if (!q) return true;
      return (
        c.displayName.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.userCode.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.favoriteClubName.toLowerCase().includes(q)
      );
    });
  }, [contacts, contactSearch]);

  const filteredFeedbacks = useMemo(() => {
    return feedbacks.filter((f) => {
      if (fbCategoryFilter !== 'ALL' && f.category !== fbCategoryFilter) return false;
      if (fbStatusFilter !== 'ALL' && f.status !== fbStatusFilter) return false;
      return true;
    });
  }, [feedbacks, fbCategoryFilter, fbStatusFilter]);

  const selectedPlayer =
    players.find((p) => p.uid === selectedPlayerUid) || filteredPlayers[0] || null;
  const selectedPlayerLiveClub = useMemo(() => {
    if (!selectedPlayer) return null;
    for (const r of Object.values(roomLeagueCache)) {
      const found = r.clubs.find((c) => c.ownerUid === selectedPlayer.uid);
      if (found) return { room: r, club: found };
    }
    return null;
  }, [selectedPlayer, roomLeagueCache]);

  const anyLoading =
    loadingPlayers ||
    loadingRooms ||
    loadingContacts ||
    loadingFeedbacks ||
    loadingPrizeEvents ||
    loadingRegistrations;

  const navGroups: {
    title: string;
    items: { id: AdminTab; label: string; desc: string; icon: React.ReactNode; count?: number; alert?: boolean }[];
  }[] = [
    {
      title: 'Monitoramento',
      items: [
        { id: 'OVERVIEW', label: 'Visão Geral', desc: 'Resumo e gráficos', icon: <LayoutDashboard className="w-4 h-4" /> },
        { id: 'PLAYERS', label: 'Jogadores & Logins', desc: 'Acessos e times', icon: <Users className="w-4 h-4" />, count: players.length },
      ],
    },
    {
      title: 'Operação',
      items: [
        { id: 'ROOMS', label: 'Salas & Eventos', desc: '1–6 salas e gestão', icon: <Trophy className="w-4 h-4" />, count: remoteRooms.length },
      ],
    },
    {
      title: 'Comunicação',
      items: [
        { id: 'REGISTRATIONS', label: 'Planilha de Inscrições', desc: 'Nome, idade, IG e WA', icon: <ClipboardList className="w-4 h-4" />, count: registrations.length },
        { id: 'CONTACTS', label: 'Números / WhatsApp', desc: 'Contatos salvos', icon: <Phone className="w-4 h-4" />, count: contacts.length },
        { id: 'FEEDBACK', label: 'Bugs & Feedback', desc: 'Central de suporte', icon: <Bug className="w-4 h-4" />, count: openFeedbackCount, alert: openFeedbackCount > 0 },
      ],
    },
    {
      title: 'Sistema',
      items: [
        { id: 'CONFIG', label: 'Configurações', desc: 'Prêmio e ciclo', icon: <Settings className="w-4 h-4" /> },
      ],
    },
  ];

  const allNavItems = navGroups.flatMap((g) => g.items);
  const currentMeta = SECTION_META[adminTab];

  const openRoomCreateShortcut = () => {
    setAdminTab('ROOMS');
    setShowPrizeEventForm(false);
    setShowCreateForm(true);
  };

  const openPrizeEventShortcut = () => {
    setAdminTab('ROOMS');
    setShowCreateForm(false);
    setShowPrizeEventForm(true);
  };

  return (
    <div className="min-h-screen w-full bg-[#F1F5F9] text-slate-900 flex flex-col lg:flex-row">
      {/* ==================== DESKTOP LEFT SIDEBAR (PC) ==================== */}
      <aside className="hidden lg:flex lg:w-[272px] xl:w-[288px] shrink-0 bg-[#0B1114] text-slate-200 flex-col border-r border-white/10 sticky top-0 h-screen">
        {/* Brand Lockup */}
        <div className="px-6 pt-6 pb-5 border-b border-white/10">
          <div className="flex items-center justify-between gap-2">
            <div className="leading-none select-none">
              <span className="block font-display text-2xl font-black italic tracking-tight text-white">
                COPA
              </span>
              <span className="block font-display text-2xl font-black italic tracking-tight text-[#16EE68] -mt-1">
                MANAGER
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-lg bg-amber-400/15 border border-amber-400/30 px-2.5 py-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-300">
              <Crown className="w-3 h-3" />
              ADM
            </span>
          </div>
          <p className="text-[11px] text-slate-400 mt-3 leading-relaxed">
            Central executiva exclusiva para acompanhamento de jogadores, elencos, salas e suporte.
          </p>
        </div>

        {/* Grouped Navigation */}
        <nav aria-label="Navegação administrativa" className="flex-1 overflow-y-auto px-3.5 py-5 space-y-6">
          {navGroups.map((group) => (
            <div key={group.title} className="space-y-1">
              <p className="px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-slate-500 mb-2">
                {group.title}
              </p>
              {group.items.map((item) => {
                const active = adminTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setAdminTab(item.id)}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-left transition-all ${
                      active
                        ? 'bg-[#16EE68]/15 text-white border border-[#16EE68]/35'
                        : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`shrink-0 ${
                          active ? 'text-[#16EE68]' : 'text-slate-400'
                        }`}
                      >
                        {item.icon}
                      </span>
                      <div className="min-w-0">
                        <span className="block text-xs font-extrabold truncate">{item.label}</span>
                        <span className="block text-[10px] text-slate-400 truncate">{item.desc}</span>
                      </div>
                    </div>
                    {typeof item.count === 'number' && (
                      <span
                        className={`font-mono text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md shrink-0 ${
                          item.alert
                            ? 'bg-amber-400 text-slate-950'
                            : active
                            ? 'bg-[#16EE68]/20 text-[#16EE68]'
                            : 'bg-white/5 text-slate-400'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Bottom Admin Identity & Actions */}
        <div className="p-4 border-t border-white/10 space-y-2.5">
          <div className="rounded-xl bg-white/[0.04] border border-white/10 p-3 flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-lg bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
              GZ
            </div>
            <div className="min-w-0">
              <p className="text-xs font-extrabold text-white truncate">Dono Verificado</p>
              <p className="text-[10px] text-slate-400 truncate">{authUser?.email || 'guhzin75@gmail.com'}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={onBack}
            className="w-full min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Voltar ao Jogo
          </button>
        </div>
      </aside>

      {/* ==================== MAIN CONTENT AREA ==================== */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile/Tablet Header */}
        <div className="lg:hidden bg-[#0B1114] text-white px-4 pt-4 pb-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Crown className="w-5 h-5 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <p className="text-sm font-extrabold leading-tight truncate">Painel do Dono</p>
                <p className="text-[10px] text-slate-400 truncate">{authUser?.email || 'guhzin75@gmail.com'}</p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={refreshAll}
                disabled={anyLoading}
                className="min-h-[36px] min-w-[36px] rounded-lg bg-white/10 hover:bg-white/15 flex items-center justify-center"
                aria-label="Atualizar dados"
              >
                <RefreshCw className={`w-4 h-4 ${anyLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={onBack}
                className="min-h-[36px] px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-bold inline-flex items-center gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Sair
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            {allNavItems.map((item) => {
              const active = adminTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setAdminTab(item.id)}
                  className={`min-h-[36px] px-3 rounded-lg text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'bg-[#16EE68] text-slate-950' : 'bg-white/10 text-slate-200'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && (
                    <span className={`font-mono text-[10px] ${active ? 'text-slate-900' : 'text-slate-400'}`}>
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {/* Sticky Desktop Top Command Bar */}
        <header className="sticky top-0 z-20 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 lg:px-8 py-4">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                {currentMeta.group}
                {lastSyncedAt && (
                  <span className="text-slate-400 font-mono font-normal normal-case tracking-normal ml-2">
                    · Atualizado às {lastSyncedAt.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
                  </span>
                )}
              </p>
              <h1 className="text-xl lg:text-2xl font-extrabold tracking-tight text-slate-900">
                {currentMeta.title}
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 max-w-3xl">{currentMeta.subtitle}</p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {adminTab === 'ROOMS' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setShowCreateForm(false);
                      setShowPrizeEventForm((v) => !v);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                  >
                    <Trophy className="w-4 h-4" />
                    {showPrizeEventForm ? 'Fechar Evento' : 'Evento com Prêmio (1–6 Salas)'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setShowPrizeEventForm(false);
                      setShowCreateForm((v) => !v);
                    }}
                    className="min-h-[40px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                  >
                    <Plus className="w-4 h-4" />
                    {showCreateForm ? 'Fechar Criação' : 'Sala Avulsa'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={openPrizeEventShortcut}
                  className="min-h-[40px] px-3.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap shadow-sm"
                >
                  <Trophy className="w-4 h-4" />
                  <span className="hidden sm:inline">Evento 1–6 Salas</span>
                </button>
              )}

              {adminTab === 'REGISTRATIONS' && registrations.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportRegistrationsCsv}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar CSV
                </button>
              )}

              {adminTab === 'CONTACTS' && contacts.length > 0 && (
                <button
                  type="button"
                  onClick={handleExportContactsCsv}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Download className="w-3.5 h-3.5" />
                  Exportar CSV
                </button>
              )}

              {adminTab === 'CONFIG' && (
                <button
                  type="button"
                  disabled={savingRemote}
                  onClick={() => void handleSaveCloud()}
                  className="min-h-[40px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-60 text-white text-xs font-extrabold inline-flex items-center gap-1.5 whitespace-nowrap"
                >
                  <Check className="w-3.5 h-3.5" />
                  {savingRemote ? 'Publicando...' : 'Publicar Alterações'}
                </button>
              )}

              <button
                type="button"
                onClick={refreshAll}
                disabled={anyLoading}
                className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1.5 whitespace-nowrap disabled:opacity-60"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${anyLoading ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Atualizar</span>
              </button>
            </div>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6">
          <div className="max-w-[1440px] mx-auto space-y-6">
            {/* Inline Feedback Toast */}
            {msg && (
              <div
                className={`rounded-xl border px-4 py-3 text-xs font-semibold flex items-center justify-between gap-3 ${
                  msg.tone === 'err'
                    ? 'border-rose-200 bg-rose-50 text-rose-800'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                }`}
              >
                <span>{msg.text}</span>
                <button type="button" onClick={() => setMsg(null)} className="opacity-70 hover:opacity-100">
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            {/* ==================== TAB 1: VISÃO GERAL ==================== */}
            {adminTab === 'OVERVIEW' && (
              <div className="space-y-6">
                {/* Spotlight Row: Last Player Online + Quick Actions */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                  <section className="xl:col-span-7 rounded-2xl bg-[#0B1114] text-white p-6 border border-white/10 flex flex-col justify-between gap-5">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="space-y-1">
                        <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#16EE68]">
                          <Activity className="w-3.5 h-3.5" />
                          Último Jogador que Entrou
                        </p>
                        {latestPlayer ? (
                          <>
                            <h2 className="text-2xl font-extrabold tracking-tight text-white">
                              {latestPlayer.displayName}
                            </h2>
                            <p className="text-xs text-slate-400 font-mono">
                              {latestPlayer.userCode} · {latestPlayer.email}
                            </p>
                          </>
                        ) : (
                          <h2 className="text-xl font-extrabold text-slate-200">
                            Aguardando próximo login
                          </h2>
                        )}
                      </div>

                      {latestPlayer && (
                        <div className="text-right">
                          <span className="block text-sm font-extrabold font-mono text-[#16EE68] tabular-nums">
                            {formatRelative(latestPlayer.lastLoginAt)}
                          </span>
                          <span className="block text-[11px] text-slate-400 font-mono tabular-nums">
                            {formatDateTime(latestPlayer.lastLoginAt)}
                          </span>
                        </div>
                      )}
                    </div>

                    {latestPlayer ? (
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-4 border-t border-white/10">
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400">Clube atual</p>
                          <p className="text-sm font-extrabold text-white truncate mt-0.5">
                            {latestPlayer.favoriteClubName || 'Não definido'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400">OVR · Elenco</p>
                          <p className="text-sm font-extrabold font-mono tabular-nums text-white mt-0.5">
                            {latestPlayer.clubOvr || '-'} · {latestPlayer.clubPlayersCount || 0} atl.
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400">Idade média</p>
                          <p className="text-sm font-extrabold font-mono tabular-nums text-white mt-0.5">
                            {latestPlayer.clubAvgAge > 0 ? `${latestPlayer.clubAvgAge} anos` : '-'}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] uppercase tracking-wider text-slate-400">Caixa · Sala</p>
                          <p className="text-sm font-extrabold font-mono tabular-nums text-[#16EE68] mt-0.5">
                            {latestPlayer.clubBudgetM || 0}M{latestPlayer.activeRoomCode ? ` · ${latestPlayer.activeRoomCode}` : ''}
                          </p>
                        </div>
                      </div>
                    ) : (
                      <p className="text-xs text-slate-400 border-t border-white/10 pt-4">
                        Assim que jogadores fizerem login com a versão atual do app, este destaque mostra automaticamente quem acabou de entrar e como está o time dele.
                      </p>
                    )}

                    {latestPlayer && (
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedPlayerUid(latestPlayer.uid);
                            setAdminTab('PLAYERS');
                          }}
                          className="min-h-[36px] px-3.5 rounded-lg bg-[#16EE68] hover:bg-[#14d45d] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                        >
                          Ver Ficha Completa
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setAdminTab('PLAYERS')}
                          className="min-h-[36px] px-3.5 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-bold"
                        >
                          Ver Todos os Logins
                        </button>
                      </div>
                    )}
                  </section>

                  {/* Quick Actions Panel */}
                  <section className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Ações Rápidas</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Atalhos diretos para gerenciar o campeonato no dia a dia.
                      </p>
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      <button
                        type="button"
                        onClick={openPrizeEventShortcut}
                        className="rounded-xl border border-amber-200 bg-amber-50/60 hover:bg-amber-100/70 p-3.5 text-left transition-colors"
                      >
                        <Trophy className="w-4 h-4 text-amber-700 mb-2" />
                        <p className="text-xs font-extrabold text-slate-900">Evento 1–6 Salas</p>
                        <p className="text-[11px] text-slate-600 mt-0.5">Brasileirão → Champions</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminTab('REGISTRATIONS')}
                        className="rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/60 p-3.5 text-left transition-colors"
                      >
                        <ClipboardList className="w-4 h-4 text-emerald-700 mb-2" />
                        <p className="text-xs font-extrabold text-slate-900">
                          Inscrições ({registrations.length})
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Nome, idade, IG e WA</p>
                      </button>

                      <button
                        type="button"
                        onClick={openRoomCreateShortcut}
                        className="rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/60 p-3.5 text-left transition-colors"
                      >
                        <Plus className="w-4 h-4 text-emerald-700 mb-2" />
                        <p className="text-xs font-extrabold text-slate-900">Sala Avulsa</p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Modo ADM organizador</p>
                      </button>

                      <button
                        type="button"
                        disabled={analyzingAllRooms || remoteRooms.length === 0}
                        onClick={() => void analyzeAllOnlineRooms()}
                        className="rounded-xl border border-slate-200 hover:border-sky-300 hover:bg-sky-50/60 p-3.5 text-left transition-colors disabled:opacity-50"
                      >
                        <Sparkles className="w-4 h-4 text-sky-700 mb-2" />
                        <p className="text-xs font-extrabold text-slate-900">
                          {analyzingAllRooms ? 'Analisando...' : 'Analisar Salas'}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Carrega elencos e idades</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminTab('FEEDBACK')}
                        className="rounded-xl border border-slate-200 hover:border-amber-300 hover:bg-amber-50/60 p-3.5 text-left transition-colors"
                      >
                        <Bug className="w-4 h-4 text-amber-600 mb-2" />
                        <p className="text-xs font-extrabold text-slate-900">
                          Bugs ({openFeedbackCount})
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">Triagem e respostas</p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setAdminTab('CONTACTS')}
                        className="rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/60 p-3.5 text-left transition-colors"
                      >
                        <MessageCircle className="w-4 h-4 text-emerald-700 mb-2" />
                        <p className="text-xs font-extrabold text-slate-900">
                          Contatos ({contacts.length})
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">WhatsApp e CSV</p>
                      </button>
                    </div>
                  </section>
                </div>

                {/* 4 Executive KPI Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">Jogadores Registrados</span>
                      <span className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center">
                        <Users className="w-4 h-4" />
                      </span>
                    </div>
                    <p className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 mt-3">
                      {players.length}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                      {active24hCount} hoje · {active7dCount} nos últimos 7d · {totalLoginsSum} logins
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">Salas Online Ativas</span>
                      <span className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center">
                        <Trophy className="w-4 h-4" />
                      </span>
                    </div>
                    <p className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 mt-3">
                      {activeOnlineRoomsCount}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                      {totalSeatsUsed}/{totalSeatsMax} vagas ocupadas ({occupancyPct}%)
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">Suporte &amp; Bugs Abertos</span>
                      <span className={`w-9 h-9 rounded-xl flex items-center justify-center ${openFeedbackCount > 0 ? 'bg-amber-50 text-amber-700' : 'bg-emerald-50 text-emerald-700'}`}>
                        <Bug className="w-4 h-4" />
                      </span>
                    </div>
                    <p className={`text-3xl font-extrabold font-mono tabular-nums mt-3 ${openFeedbackCount > 0 ? 'text-amber-600' : 'text-emerald-700'}`}>
                      {openFeedbackCount}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1.5 font-mono tabular-nums">
                      {analyzingFeedbackCount} em análise · {resolvedFeedbackCount} resolvidos
                    </p>
                  </div>

                  <div className="bg-white rounded-2xl border border-slate-200 p-5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold text-slate-500">Idade &amp; OVR dos Atletas</span>
                      <span className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
                        <BarChart3 className="w-4 h-4" />
                      </span>
                    </div>
                    <p className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 mt-3">
                      {athleteAgeStats.avgAge > 0 ? `${athleteAgeStats.avgAge}` : '-'}
                      <span className="text-sm font-semibold text-slate-400 ml-1">anos</span>
                    </p>
                    <p className="text-[11px] text-slate-500 mt-1.5 truncate">
                      OVR médio {athleteAgeStats.avgOvr > 0 ? athleteAgeStats.avgOvr : '-'} · {athleteAgeStats.totalAthletes} atletas
                    </p>
                  </div>
                </div>

                {/* Primary Charts Row on PC */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                  <section className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          Curva de Logins (Últimos 14 Dias)
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Jogadores únicos agrupados pelo dia do último acesso registrado no servidor.
                        </p>
                      </div>
                      {peakDay && peakDay.count > 0 && (
                        <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-[11px] font-bold text-emerald-800 font-mono tabular-nums">
                          Pico: {peakDay.label} ({peakDay.count})
                        </div>
                      )}
                    </div>

                    {players.length === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Os dados começam a aparecer assim que jogadores entrarem no app.
                      </div>
                    ) : (
                      <LoginActivityChart series={loginSeries14d} />
                    )}
                  </section>

                  <section className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">
                          Idades dos Atletas nos Elencos
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Base real: {athleteAgeStats.sourceLabel}
                        </p>
                      </div>
                      {remoteRooms.length > 0 && (
                        <button
                          type="button"
                          disabled={analyzingAllRooms}
                          onClick={() => void analyzeAllOnlineRooms()}
                          className="min-h-[32px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700 whitespace-nowrap disabled:opacity-60"
                        >
                          {analyzingAllRooms ? 'Analisando...' : athleteAgeStats.usesOnline ? 'Reanalisar' : 'Analisar Online'}
                        </button>
                      )}
                    </div>

                    {athleteAgeStats.totalAthletes === 0 ? (
                      <div className="py-12 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl">
                        Clique em “Analisar Online” para carregar as faixas etárias dos elencos multiplayer.
                      </div>
                    ) : (
                      <AgeDonutChart
                        buckets={athleteAgeStats.buckets}
                        total={athleteAgeStats.totalAthletes}
                        avgAge={athleteAgeStats.avgAge}
                      />
                    )}
                  </section>
                </div>

                {/* Secondary Analytics Row */}
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
                  {/* Rooms by Status */}
                  <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">Salas por Fase</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Distribuição das {remoteRooms.length} salas criadas.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdminTab('ROOMS')}
                        className="text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        Abrir
                      </button>
                    </div>
                    <div className="space-y-3">
                      {roomsByStatus.map((row) => {
                        const pct = remoteRooms.length > 0 ? Math.round((row.count / remoteRooms.length) * 100) : 0;
                        return (
                          <div key={row.key} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700">{row.label}</span>
                              <span className="font-mono tabular-nums text-slate-600">
                                {row.count} ({pct}%)
                              </span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: row.color }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>

                  {/* Top Clubs Ranking */}
                  <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Ranking de Clubes (OVR Real)</h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Clubes humanos priorizados · {athleteAgeStats.usesOnline ? 'Online' : 'Local'}.
                      </p>
                    </div>
                    {topClubs.length === 0 ? (
                      <p className="text-xs text-slate-500 py-8 text-center">Nenhum clube analisado ainda.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {topClubs.map((entry, idx) => (
                          <div key={entry.key} className="flex items-center justify-between gap-2.5">
                            <div className="flex items-center gap-2.5 min-w-0">
                              <span className="w-5 text-[11px] font-mono font-bold text-slate-400 text-right shrink-0">
                                {idx + 1}º
                              </span>
                              <ClubCrest identity={entry.club.identity} size={28} />
                              <div className="min-w-0">
                                <p className="text-xs font-bold text-slate-900 truncate">
                                  {entry.club.identity.shortName}
                                </p>
                                <p className="text-[10px] text-slate-500 truncate">
                                  {entry.club.ownerUid ? entry.club.managerName : 'IA'} · {entry.metrics.avgAge} anos
                                </p>
                              </div>
                            </div>
                            <div className="text-right shrink-0 font-mono tabular-nums">
                              <span className="block text-xs font-extrabold text-slate-900">
                                {entry.metrics.avgOvr}
                              </span>
                              <span className="block text-[10px] text-emerald-700 font-semibold">
                                {entry.club.budgetM}M
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </section>

                  {/* Feedback Breakdown */}
                  <section className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">Bugs &amp; Sugestões</h3>
                        <p className="text-xs text-slate-500 mt-0.5">Relatos recebidos por categoria.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdminTab('FEEDBACK')}
                        className="text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        Triagem
                      </button>
                    </div>
                    <div className="space-y-3">
                      {feedbackByCategory.map((row) => {
                        const pct = feedbacks.length > 0 ? Math.round((row.total / feedbacks.length) * 100) : 0;
                        return (
                          <div key={row.cat} className="space-y-1">
                            <div className="flex items-center justify-between text-xs">
                              <span className="font-semibold text-slate-700">
                                {row.label}
                                {row.open > 0 && (
                                  <span className="text-amber-700 font-mono tabular-nums"> · {row.open} aberto(s)</span>
                                )}
                              </span>
                              <span className="font-mono tabular-nums text-slate-600">{row.total}</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: row.color }} />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                </div>

                {/* Bottom PC Split: Latest Logins Feed + Recent Rooms */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                  <section className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">Últimos Logins Registrados</h3>
                        <p className="text-xs text-slate-500">Clique em qualquer linha para abrir a ficha completa.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdminTab('PLAYERS')}
                        className="text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        Ver tabela ({players.length})
                      </button>
                    </div>
                    {players.length === 0 ? (
                      <p className="text-xs text-slate-500 py-10 text-center">Nenhum login registrado ainda.</p>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 border-b border-slate-100">
                            <tr>
                              <th className="py-2.5 px-5 font-bold">Jogador</th>
                              <th className="py-2.5 px-3 font-bold">Time</th>
                              <th className="py-2.5 px-3 font-bold text-right">OVR / Idade</th>
                              <th className="py-2.5 px-5 font-bold text-right">Último Acesso</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {players.slice(0, 6).map((p) => (
                              <tr
                                key={p.uid}
                                onClick={() => {
                                  setSelectedPlayerUid(p.uid);
                                  setAdminTab('PLAYERS');
                                }}
                                className="hover:bg-slate-50 cursor-pointer transition-colors"
                              >
                                <td className="py-3 px-5">
                                  <div className="flex items-center gap-2.5">
                                    <span className="w-8 h-8 rounded-lg bg-slate-900 text-white text-[11px] font-extrabold flex items-center justify-center shrink-0">
                                      {initials(p.displayName)}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="font-bold text-slate-900 truncate">{p.displayName}</p>
                                      <p className="text-[11px] text-slate-400 font-mono">{p.userCode}</p>
                                    </div>
                                  </div>
                                </td>
                                <td className="py-3 px-3">
                                  <p className="font-semibold text-slate-800 truncate max-w-[150px]">
                                    {p.favoriteClubName || 'Sem clube'}
                                  </p>
                                  <p className="text-[11px] text-slate-400 font-mono">{p.activeRoomCode || 'Local'}</p>
                                </td>
                                <td className="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">
                                  <span className="font-bold text-slate-900">{p.clubOvr || '-'}</span>
                                  <span className="text-slate-400"> · {p.clubAvgAge > 0 ? `${p.clubAvgAge}a` : '-'}</span>
                                </td>
                                <td className="py-3 px-5 text-right whitespace-nowrap">
                                  <span className="block font-bold text-emerald-700 font-mono tabular-nums">
                                    {formatRelative(p.lastLoginAt)}
                                  </span>
                                  <span className="block text-[10px] text-slate-400 font-mono tabular-nums">
                                    {p.loginCount || 1} login(s)
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  <section className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900">Salas Recentes</h3>
                        <p className="text-xs text-slate-500">Ocupação e acesso rápido.</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setAdminTab('ROOMS')}
                        className="text-xs font-bold text-emerald-700 hover:underline whitespace-nowrap"
                      >
                        Gerenciar
                      </button>
                    </div>
                    {remoteRooms.length === 0 ? (
                      <p className="text-xs text-slate-500 py-10 text-center">Nenhuma sala criada ainda.</p>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {remoteRooms.slice(0, 5).map((r) => {
                          const st = ROOM_STATUS_META[r.status] || ROOM_STATUS_META.LOBBY;
                          const pct = r.maxPlayers > 0 ? Math.round((r.memberCount / r.maxPlayers) * 100) : 0;
                          return (
                            <div key={r.roomId} className="px-5 py-3.5 space-y-2">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-slate-900 truncate">{r.name}</p>
                                  <p className="text-[11px] text-slate-500 font-mono mt-0.5">
                                    {r.inviteCode} · {st.short} · {r.memberCount}/{r.maxPlayers} vagas
                                  </p>
                                </div>
                                <div className="flex items-center gap-1 shrink-0">
                                  {onSpectateRoom && (
                                    <button
                                      type="button"
                                      onClick={() => onSpectateRoom(r)}
                                      className="min-h-[30px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[10px] font-bold"
                                    >
                                      Ver Ao Vivo
                                    </button>
                                  )}
                                </div>
                              </div>
                              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                <div className="h-full rounded-full bg-emerald-600" style={{ width: `${pct}%` }} />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}

            {/* ==================== TAB 2: JOGADORES & LOGINS (PC MASTER-DETAIL) ==================== */}
            {adminTab === 'PLAYERS' && (
              <div className="space-y-4">
                {/* Honest note on ages */}
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 px-4 py-2.5 text-xs text-sky-900 flex items-center gap-2">
                  <Info className="w-4 h-4 text-sky-600 shrink-0" />
                  <span>
                    Na tabela, <strong>Idade Méd.</strong> é a média dos <strong>atletas do elenco</strong>. Ao clicar no jogador, se ele preencheu a planilha de inscrição ao entrar na sala, a <strong>idade pessoal real</strong> e o <strong>Instagram</strong> aparecem na ficha ao lado.
                  </span>
                </div>

                {/* Master-Detail Split on PC */}
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
                  {/* Left: Filterable Table */}
                  <section className="xl:col-span-7 2xl:col-span-8 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    <div className="p-4 border-b border-slate-100 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <div className="relative flex-1 min-w-[200px]">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={playerSearch}
                            onChange={(e) => setPlayerSearch(e.target.value)}
                            placeholder="Buscar nome, código, e-mail, clube ou sala..."
                            className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-600"
                          />
                        </div>
                        <select
                          value={playerSort}
                          onChange={(e) => setPlayerSort(e.target.value as PlayerSortKey)}
                          className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                        >
                          <option value="lastLogin">Mais recente</option>
                          <option value="loginCount">Mais logins</option>
                          <option value="ovr">Maior OVR</option>
                          <option value="ageAsc">Elenco mais jovem</option>
                          <option value="budget">Maior caixa</option>
                          <option value="name">Nome (A-Z)</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { id: 'ALL', label: `Todos (${players.length})` },
                            { id: '24H', label: `Últimas 24h (${active24hCount})` },
                            { id: '7D', label: `7 dias (${active7dCount})` },
                            { id: 'WITH_PHONE', label: 'Com WhatsApp' },
                            { id: 'IN_ROOM', label: 'Em Sala' },
                          ] as { id: PlayerQuickFilter; label: string }[]
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setPlayerQuickFilter(f.id)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-colors border ${
                              playerQuickFilter === f.id
                                ? 'bg-slate-900 border-slate-900 text-white'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {loadingPlayers && players.length === 0 ? (
                      <p className="text-xs text-slate-500 py-12 text-center">Carregando jogadores...</p>
                    ) : filteredPlayers.length === 0 ? (
                      <div className="py-14 text-center space-y-1">
                        <Users className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="text-sm font-bold text-slate-700">Nenhum jogador neste filtro</p>
                        <p className="text-xs text-slate-500">Tente limpar a busca ou escolher outro filtro.</p>
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-slate-50 text-slate-500 border-b border-slate-200">
                            <tr>
                              <th className="py-2.5 pl-4 pr-2 font-bold">Jogador</th>
                              <th className="py-2.5 px-2 font-bold">Último Login</th>
                              <th className="py-2.5 px-2 font-bold text-right">Logins</th>
                              <th className="py-2.5 px-2 font-bold">Clube</th>
                              <th className="py-2.5 px-2 font-bold text-right">OVR</th>
                              <th className="py-2.5 px-2 font-bold text-right">Idade Méd.</th>
                              <th className="py-2.5 pl-2 pr-4 font-bold text-right">Caixa</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {filteredPlayers.map((p) => {
                              const isSelected = selectedPlayer?.uid === p.uid;
                              return (
                                <tr
                                  key={p.uid}
                                  onClick={() => setSelectedPlayerUid(p.uid)}
                                  className={`cursor-pointer transition-colors ${
                                    isSelected ? 'bg-emerald-50/80' : 'hover:bg-slate-50'
                                  }`}
                                >
                                  <td className="py-3 pl-4 pr-2">
                                    <div className="flex items-center gap-2.5">
                                      <span
                                        className={`w-8 h-8 rounded-lg text-[11px] font-extrabold flex items-center justify-center shrink-0 ${
                                          isSelected ? 'bg-emerald-600 text-white' : 'bg-slate-900 text-white'
                                        }`}
                                      >
                                        {initials(p.displayName)}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="font-extrabold text-slate-900 truncate">{p.displayName}</p>
                                        <p className="text-[11px] text-slate-500 font-mono truncate">{p.userCode}</p>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3 px-2 whitespace-nowrap">
                                    <p className="font-bold text-emerald-700 font-mono tabular-nums">
                                      {formatRelative(p.lastLoginAt)}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-mono tabular-nums">
                                      {formatDateTime(p.lastLoginAt)}
                                    </p>
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono font-bold tabular-nums text-slate-800">
                                    {p.loginCount || 1}
                                  </td>
                                  <td className="py-3 px-2">
                                    <p className="font-semibold text-slate-800 truncate max-w-[140px]">
                                      {p.favoriteClubName || 'Não definido'}
                                    </p>
                                    <p className="text-[10px] text-slate-400 font-mono">
                                      {p.activeRoomCode || p.lastScreen || '-'}
                                    </p>
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono font-bold tabular-nums text-slate-900">
                                    {p.clubOvr > 0 ? p.clubOvr : '-'}
                                  </td>
                                  <td className="py-3 px-2 text-right font-mono tabular-nums text-slate-700">
                                    {p.clubAvgAge > 0 ? `${p.clubAvgAge}` : '-'}
                                  </td>
                                  <td className="py-3 pl-2 pr-4 text-right font-mono font-bold tabular-nums text-emerald-700 whitespace-nowrap">
                                    {p.clubPlayersCount > 0 ? `${p.clubBudgetM}M` : '-'}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>

                  {/* Right: Sticky Live Inspector Card */}
                  <aside className="xl:col-span-5 2xl:col-span-4 xl:sticky xl:top-28 bg-white rounded-2xl border border-slate-200 overflow-hidden">
                    {!selectedPlayer ? (
                      <div className="p-10 text-center space-y-2">
                        <Users className="w-8 h-8 text-slate-300 mx-auto" />
                        <p className="text-sm font-bold text-slate-700">Selecione um jogador</p>
                        <p className="text-xs text-slate-500">
                          Clique em qualquer linha à esquerda para inspecionar a conta e o elenco completo.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100">
                        {/* Identity Header */}
                        <div className="p-5 bg-[#0B1114] text-white space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3 min-w-0">
                              <span className="w-11 h-11 rounded-xl bg-[#16EE68] text-slate-950 font-black text-sm flex items-center justify-center shrink-0">
                                {initials(selectedPlayer.displayName)}
                              </span>
                              <div className="min-w-0">
                                <h3 className="text-base font-extrabold truncate">{selectedPlayer.displayName}</h3>
                                <p className="text-xs text-slate-400 font-mono truncate">{selectedPlayer.userCode}</p>
                              </div>
                            </div>
                            <span className="text-[11px] font-mono font-bold text-[#16EE68] shrink-0">
                              {formatRelative(selectedPlayer.lastLoginAt)}
                            </span>
                          </div>
                          <p className="text-[11px] text-slate-300 truncate">{selectedPlayer.email}</p>
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400 font-mono tabular-nums pt-1">
                            <span>1º acesso: {formatDateTime(selectedPlayer.firstLoginAt)}</span>
                            <span>Logins: {selectedPlayer.loginCount}</span>
                          </div>
                        </div>

                        {/* Club Summary Grid */}
                        <div className="p-5 space-y-4">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                              Como está o time
                            </h4>
                            <span className="text-[11px] font-mono text-slate-500">
                              Sala: {selectedPlayer.activeRoomCode || 'Local'}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-2.5 text-xs">
                            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                              <p className="text-slate-500">Clube</p>
                              <p className="font-extrabold text-slate-900 truncate mt-0.5">
                                {selectedPlayer.favoriteClubName || 'Não definido'}
                              </p>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                              <p className="text-slate-500">Caixa</p>
                              <p className="font-extrabold font-mono tabular-nums text-emerald-700 mt-0.5">
                                {selectedPlayer.clubBudgetM || 0}M
                              </p>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                              <p className="text-slate-500">OVR · Atletas</p>
                              <p className="font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
                                {selectedPlayer.clubOvr || '-'} · {selectedPlayer.clubPlayersCount || 0}
                              </p>
                            </div>
                            <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                              <p className="text-slate-500">Idade média</p>
                              <p className="font-extrabold font-mono tabular-nums text-slate-900 mt-0.5">
                                {selectedPlayer.clubAvgAge > 0 ? `${selectedPlayer.clubAvgAge} anos` : '-'}
                              </p>
                            </div>
                          </div>

                          {/* Real Registration Info (Age + Instagram) */}
                          {registrationByUid.get(selectedPlayer.uid) && (() => {
                            const reg = registrationByUid.get(selectedPlayer.uid)!;
                            const igUrl = buildInstagramUrl(reg.instagram);
                            return (
                              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                                    Ficha de Inscrição
                                  </span>
                                  <span className="font-mono text-[11px] font-bold text-slate-700">
                                    Idade real: {reg.age} anos
                                  </span>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-bold text-slate-900 truncate">
                                    {reg.instagram}
                                  </span>
                                  {igUrl && (
                                    <a
                                      href={igUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="min-h-[30px] px-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-[11px] font-bold inline-flex items-center gap-1 shrink-0"
                                    >
                                      <Instagram className="w-3 h-3" />
                                      Instagram
                                    </a>
                                  )}
                                </div>
                              </div>
                            );
                          })()}

                          {/* WhatsApp Contact */}
                          {(contactByUid.get(selectedPlayer.uid)?.phone || registrationByUid.get(selectedPlayer.uid)?.whatsapp) && (() => {
                            const phone =
                              registrationByUid.get(selectedPlayer.uid)?.whatsapp ||
                              contactByUid.get(selectedPlayer.uid)!.phone;
                            return (
                              <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3 flex items-center justify-between gap-2">
                                <div>
                                  <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                                    WhatsApp Salvo
                                  </p>
                                  <p className="text-xs font-mono font-extrabold text-emerald-950 tabular-nums">
                                    {phone}
                                  </p>
                                </div>
                                <a
                                  href={buildWhatsAppDirectUrl(phone) || '#'}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <ExternalLink className="w-3.5 h-3.5" />
                                  Chamar
                                </a>
                              </div>
                            );
                          })()}
                        </div>

                        {/* Live Roster (when room is analyzed) */}
                        <div className="p-5 space-y-3">
                          <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                              Elenco ao Vivo
                            </h4>
                            {!selectedPlayerLiveClub && remoteRooms.length > 0 && (
                              <button
                                type="button"
                                disabled={analyzingAllRooms}
                                onClick={() => void analyzeAllOnlineRooms()}
                                className="text-[11px] font-bold text-emerald-700 hover:underline disabled:opacity-50"
                              >
                                {analyzingAllRooms ? 'Carregando...' : 'Buscar salas'}
                              </button>
                            )}
                          </div>

                          {selectedPlayerLiveClub ? (
                            <div className="space-y-3">
                              <div className="flex items-center gap-2.5">
                                <ClubCrest identity={selectedPlayerLiveClub.club.identity} size={34} />
                                <div className="min-w-0">
                                  <p className="text-xs font-extrabold text-slate-900 truncate">
                                    {selectedPlayerLiveClub.club.identity.fullName}
                                  </p>
                                  <p className="text-[11px] text-slate-500 font-mono tabular-nums">
                                    {selectedPlayerLiveClub.club.points} pts ({selectedPlayerLiveClub.club.wins}V{' '}
                                    {selectedPlayerLiveClub.club.draws}E {selectedPlayerLiveClub.club.losses}D) ·{' '}
                                    {selectedPlayerLiveClub.club.tactics.formation}
                                  </p>
                                </div>
                              </div>

                              <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200">
                                <table className="w-full text-left text-[11px]">
                                  <thead className="bg-slate-50 text-slate-500 sticky top-0">
                                    <tr>
                                      <th className="py-2 pl-3 pr-2 font-bold">Atleta</th>
                                      <th className="py-2 px-1.5 font-bold">Pos</th>
                                      <th className="py-2 px-1.5 font-bold text-right">OVR</th>
                                      <th className="py-2 px-1.5 font-bold text-right">Idade</th>
                                      <th className="py-2 pl-1.5 pr-3 font-bold text-right">Valor</th>
                                    </tr>
                                  </thead>
                                  <tbody className="divide-y divide-slate-100">
                                    {selectedPlayerLiveClub.club.players.map((pl) => (
                                      <tr key={pl.id}>
                                        <td className="py-1.5 pl-3 pr-2 font-semibold text-slate-800 truncate max-w-[120px]">
                                          {pl.name}
                                          {(pl.injuredRounds > 0 || (pl.redCards || 0) > 0) && (
                                            <span className="ml-1 text-rose-600 font-bold">•</span>
                                          )}
                                        </td>
                                        <td className="py-1.5 px-1.5 font-mono text-slate-500">{pl.position}</td>
                                        <td className="py-1.5 px-1.5 text-right font-mono font-bold tabular-nums">{pl.ovr}</td>
                                        <td className="py-1.5 px-1.5 text-right font-mono tabular-nums">{pl.age}</td>
                                        <td className="py-1.5 pl-1.5 pr-3 text-right font-mono text-emerald-700 tabular-nums">
                                          {pl.valueM}M
                                        </td>
                                      </tr>
                                    ))}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          ) : (
                            <p className="text-xs text-slate-500 leading-relaxed">
                              Para listar cada atleta com OVR, idade, cartões e lesões, clique em <strong>“Buscar salas”</strong> acima ou abra a sala na aba <strong>Salas &amp; Criar Nova</strong>.
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </aside>
                </div>
              </div>
            )}

            {/* ==================== TAB 3: SALAS & CRIAR NOVA ==================== */}
            {adminTab === 'ROOMS' && (
              <div className="space-y-5">
                {/* Created Prize Event Confirmation Banner */}
                {lastCreatedEvent && (
                  <div className="rounded-2xl border border-amber-400/50 bg-[#0B1114] text-white p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                          Evento com Prêmio Criado ({lastCreatedEvent.rooms.length} sala{lastCreatedEvent.rooms.length > 1 ? 's' : ''} do Brasileirão)
                        </p>
                        <h3 className="text-lg font-extrabold mt-0.5">
                          {lastCreatedEvent.event.name}
                          {lastCreatedEvent.event.prizeText ? ` · ${lastCreatedEvent.event.prizeText}` : ''}
                        </h3>
                        <p className="text-xs text-slate-300 mt-1">
                          Champions automática: <strong className="text-[#16EE68]">{lastCreatedEvent.event.championsStageLabel}</strong>
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleCopyEventWhatsApp(lastCreatedEvent.event)}
                          className="min-h-[38px] px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5"
                        >
                          {copiedKey === `ev-wa-${lastCreatedEvent.event.eventId}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                          {copiedKey === `ev-wa-${lastCreatedEvent.event.eventId}` ? 'Códigos Copiados!' : 'Copiar Todos p/ WhatsApp'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setLastCreatedEvent(null)}
                          className="min-h-[38px] px-3 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold"
                        >
                          Fechar
                        </button>
                      </div>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                      {lastCreatedEvent.rooms.map((rm, idx) => (
                        <button
                          key={rm.roomId}
                          type="button"
                          onClick={() => copyText(`ev-code-${rm.roomId}`, rm.inviteCode)}
                          className="rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 px-3 py-2.5 text-left transition-colors"
                        >
                          <span className="block text-[10px] text-slate-400 font-bold">Sala {idx + 1}</span>
                          <span className="block text-sm font-mono font-black text-[#16EE68] mt-0.5">
                            {rm.inviteCode}
                          </span>
                          <span className="block text-[10px] text-slate-400 mt-0.5">
                            {copiedKey === `ev-code-${rm.roomId}` ? 'Copiado!' : 'Toque p/ copiar'}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Prize Event Builder (1..6 Brasileirão -> Champions) */}
                {showPrizeEventForm && (
                  <form
                    onSubmit={handleCreatePrizeEvent}
                    className="bg-white rounded-2xl border-2 border-amber-300 p-6 grid grid-cols-1 xl:grid-cols-12 gap-6"
                  >
                    <div className="xl:col-span-8 space-y-5">
                      <div>
                        <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700">
                          Gerador Automático de Evento com Prêmio
                        </p>
                        <h3 className="text-lg font-extrabold text-slate-900 mt-0.5">
                          Criar 1 a 6 Salas do Brasileirão → Champions
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Todas as salas nascem no <strong>Brasileirão</strong> com o ADM só organizando. Ao final, os <strong>4 melhores de cada sala</strong> vão para a Champions valendo o prêmio.
                        </p>
                      </div>

                      {/* Room Count Selector (1..6) */}
                      <div className="space-y-2">
                        <label className="block text-xs font-extrabold text-slate-800">
                          Quantas salas de Brasileirão você quer criar agora?
                        </label>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {([1, 2, 3, 4, 5, 6] as const).map((n) => {
                            const active = evRoomCount === n;
                            const plan = computeChampionsPlan(n);
                            return (
                              <button
                                key={n}
                                type="button"
                                onClick={() => setEvRoomCount(n)}
                                className={`rounded-xl border px-3 py-3 text-center transition-all ${
                                  active
                                    ? 'bg-[#0B1114] border-[#0B1114] text-white shadow-sm'
                                    : 'bg-white border-slate-200 text-slate-800 hover:border-amber-400'
                                }`}
                              >
                                <span className={`block text-xl font-black font-mono leading-none ${active ? 'text-[#16EE68]' : 'text-slate-900'}`}>
                                  {n}
                                </span>
                                <span className={`block text-[10px] font-bold mt-1 ${active ? 'text-slate-300' : 'text-slate-500'}`}>
                                  {n === 1 ? 'sala' : 'salas'}
                                </span>
                                <span className={`block text-[9px] font-bold mt-1 uppercase ${active ? 'text-amber-300' : 'text-slate-400'}`}>
                                  {plan.championsFormat === 'GROUPS_AND_KNOCKOUT' ? 'Grupos' : 'Mata-Mata'}
                                </span>
                              </button>
                            );
                          })}
                        </div>

                        {/* Automatic Champions Format Banner */}
                        <div className={`rounded-xl border px-4 py-3 text-xs flex items-start gap-2.5 ${
                          eventChampionsPlan.championsFormat === 'GROUPS_AND_KNOCKOUT'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-950'
                            : 'bg-amber-50 border-amber-200 text-amber-950'
                        }`}>
                          <Trophy className="w-4 h-4 shrink-0 mt-0.5" />
                          <div className="space-y-0.5">
                            <p className="font-extrabold">
                              Champions automática ({eventChampionsPlan.totalQualified} classificados): {eventChampionsPlan.championsStageLabel}
                            </p>
                            <p className="text-[11px] opacity-90">{eventChampionsPlan.explanation}</p>
                          </div>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="block text-xs font-bold text-slate-700 mb-1">Nome Base do Evento</label>
                          <input
                            type="text"
                            maxLength={40}
                            value={evName}
                            onChange={(e) => setEvName(e.target.value)}
                            placeholder="Ex: Copa Premiada Dezembro"
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs outline-none focus:border-amber-500"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Prêmio</label>
                          <input
                            type="text"
                            maxLength={40}
                            value={evPrizeText}
                            onChange={(e) => setEvPrizeText(e.target.value)}
                            placeholder="Ex: R$ 1.000,00"
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs font-mono font-bold outline-none focus:border-amber-500"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Formato Brasileirão</label>
                          <select
                            value={evFormat}
                            onChange={(e) => setEvFormat(e.target.value as RoomFormat)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value="PONTOS_CORRIDOS_G4_MATA_MATA">Pontos + G4 Mata-Mata</option>
                            <option value="PONTOS_CORRIDOS">Pontos Corridos</option>
                            <option value="MATA_MATA">Mata-Mata</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Agenda</label>
                          <select
                            value={evSchedule}
                            onChange={(e) => setEvSchedule(e.target.value as ScheduleMode)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value="TRAINING_3MIN">Automático (3 min)</option>
                            <option value="FIXED_TIMES">Horários Fixos</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Duração</label>
                          <select
                            value={evDuration}
                            onChange={(e) => setEvDuration(Number(e.target.value) as 3 | 5 | 10)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value={3}>3 minutos</option>
                            <option value={5}>5 minutos</option>
                            <option value={10}>10 minutos</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Mercado</label>
                          <select
                            value={evMarket}
                            onChange={(e) => setEvMarket(e.target.value as MarketRule)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value="ALWAYS_OPEN">Sempre aberto</option>
                            <option value="EVERY_3_ROUNDS_20_TO_09">A cada 3 rodadas</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Máx. Jogadores / sala</label>
                          <input
                            type="number"
                            min={4}
                            max={12}
                            value={evMaxPlayers}
                            onChange={(e) => setEvMaxPlayers(Number(e.target.value) || 12)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Caixa Inicial (M)</label>
                          <input
                            type="number"
                            min={100}
                            max={2000}
                            step={50}
                            value={evBudgetM}
                            onChange={(e) => setEvBudgetM(Number(e.target.value) || 500)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="col-span-2 md:col-span-1">
                          <label className="block text-xs font-bold text-slate-700 mb-1">Modalidade</label>
                          <select
                            value={evTeamSize}
                            onChange={(e) => setEvTeamSize(Number(e.target.value) as TeamSizeMode)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value={11}>Campo (11v11)</option>
                            <option value={5}>Futsal / Society (5v5)</option>
                          </select>
                        </div>
                      </div>

                      <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={evPublic}
                          onChange={(e) => setEvPublic(e.target.checked)}
                          className="rounded border-slate-300 text-emerald-600 w-4 h-4"
                        />
                        Exibir salas publicamente no lobby (quem entrar ainda preenche a planilha)
                      </label>
                    </div>

                    {/* Live Event Summary */}
                    <div className="xl:col-span-4 rounded-2xl bg-[#0B1114] text-white p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-amber-300">
                          Resumo do Evento
                        </span>
                        <h4 className="text-lg font-extrabold leading-snug">
                          {evName.trim() || 'Copa Premiada'}
                        </h4>
                        <div className="space-y-2 text-xs text-slate-300 border-t border-white/10 pt-3">
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-400">Prêmio</span>
                            <span className="font-mono font-bold text-amber-300">{evPrizeText || '-'}</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-400">Salas iniciais</span>
                            <span className="font-mono font-bold text-white">{evRoomCount} Brasileirão</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-400">Vagas totais</span>
                            <span className="font-mono font-bold text-white">{evRoomCount * evMaxPlayers} jogadores</span>
                          </div>
                          <div className="flex justify-between gap-2">
                            <span className="text-slate-400">Classificados</span>
                            <span className="font-mono font-bold text-[#16EE68]">Top 4/sala ({eventChampionsPlan.totalQualified})</span>
                          </div>
                          <div className="pt-2 border-t border-white/10">
                            <span className="block text-slate-400 text-[11px]">Fase Champions automática:</span>
                            <span className="block font-bold text-white mt-0.5">{eventChampionsPlan.championsStageLabel}</span>
                          </div>
                          <div className="pt-1 text-[11px] text-slate-400">
                            Quem entrar com o código preenche planilha: <strong className="text-slate-200">Nome, Idade, WhatsApp e Instagram</strong>.
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowPrizeEventForm(false)}
                          className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={creatingPrizeEvent}
                          className="flex-1 min-h-[42px] rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 text-xs font-extrabold"
                        >
                          {creatingPrizeEvent
                            ? `Criando ${evRoomCount} sala(s)...`
                            : `Criar ${evRoomCount} Sala${evRoomCount > 1 ? 's' : ''} Agora`}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Active Prize Events List */}
                {prizeEvents.length > 0 && (
                  <section className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-sm font-extrabold text-slate-900">
                        Eventos com Prêmio Criados ({prizeEvents.length})
                      </h3>
                      <span className="text-xs text-slate-500">
                        Brasileirão em todas as salas → Top 4 de cada vai para a Champions
                      </span>
                    </div>
                    <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                      {prizeEvents.map((ev) => {
                        const linkedRooms = roomsByEventId.get(ev.eventId) || [];
                        const seatsUsed = linkedRooms.reduce((acc, r) => acc + (r.memberCount || 0), 0);
                        const seatsMax = linkedRooms.reduce((acc, r) => acc + (r.maxPlayers || ev.maxPlayers), 0);
                        const confirmDel = confirmDeleteEventId === ev.eventId;
                        const busy = busyEventId === ev.eventId;

                        return (
                          <article key={ev.eventId} className="bg-white rounded-2xl border border-amber-200 p-5 space-y-4">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="px-2 py-0.5 rounded-md bg-amber-100 text-amber-900 text-[10px] font-extrabold uppercase">
                                    Evento Oficial · {ev.roomCount} sala{ev.roomCount > 1 ? 's' : ''}
                                  </span>
                                  {ev.prizeText && (
                                    <span className="font-mono text-xs font-extrabold text-emerald-700">
                                      {ev.prizeText}
                                    </span>
                                  )}
                                </div>
                                <h4 className="text-base font-extrabold text-slate-900 mt-1">{ev.name}</h4>
                                <p className="text-xs text-slate-600 mt-0.5">
                                  Champions: <strong>{ev.championsStageLabel}</strong> · {ev.totalQualified} classificados (Top 4/sala)
                                </p>
                              </div>
                              <div className="text-right font-mono tabular-nums text-xs">
                                <span className="block font-extrabold text-slate-900">{seatsUsed}/{seatsMax}</span>
                                <span className="block text-[10px] text-slate-400">vagas totais</span>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                              {(ev.roomCodes || []).map((code, idx) => {
                                const rm = linkedRooms.find((r) => r.inviteCode === code);
                                return (
                                  <div key={code} className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                      <p className="text-[10px] font-bold text-slate-500">Sala {idx + 1}</p>
                                      <p className="text-xs font-mono font-black text-slate-900">{code}</p>
                                      <p className="text-[10px] font-mono text-slate-400">
                                        {rm ? `${rm.memberCount}/${rm.maxPlayers} jog.` : 'Removida'}
                                      </p>
                                    </div>
                                    <div className="flex flex-col gap-1 shrink-0">
                                      <button
                                        type="button"
                                        onClick={() => copyText(`ev-rm-${code}`, code)}
                                        className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                                        title="Copiar código"
                                      >
                                        {copiedKey === `ev-rm-${code}` ? <Check className="w-3 h-3 text-emerald-600" /> : <Copy className="w-3 h-3" />}
                                      </button>
                                      {rm && onSpectateRoom && (
                                        <button
                                          type="button"
                                          onClick={() => onSpectateRoom(rm)}
                                          className="p-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white"
                                          title="Ver sala ao vivo"
                                        >
                                          <Eye className="w-3 h-3" />
                                        </button>
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                              <button
                                type="button"
                                onClick={() => handleCopyEventWhatsApp(ev)}
                                className="min-h-[34px] px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5"
                              >
                                {copiedKey === `ev-wa-${ev.eventId}` ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedKey === `ev-wa-${ev.eventId}` ? 'Copiado!' : 'Copiar Todos os Códigos (WhatsApp)'}
                              </button>
                              {confirmDel ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeletePrizeEvent(ev)}
                                    className="min-h-[34px] px-3 rounded-lg bg-rose-600 text-white text-xs font-bold"
                                  >
                                    Excluir Tudo
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteEventId(null)}
                                    className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteEventId(ev.eventId)}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  Excluir Evento
                                </button>
                              )}
                            </div>
                          </article>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Created Room Confirmation Banner */}
                {lastCreatedRoom && (
                  <div className="rounded-2xl border border-emerald-300 bg-[#0B1114] text-white p-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#16EE68]">
                        Nova sala pronta para compartilhar
                      </p>
                      <h3 className="text-lg font-extrabold mt-0.5">{lastCreatedRoom.name}</h3>
                      <p className="text-xs text-slate-300 mt-1">
                        Código de convite:{' '}
                        <span className="font-mono font-black text-base text-[#16EE68] ml-1">
                          {lastCreatedRoom.inviteCode}
                        </span>
                        {lastCreatedRoom.hostIsPlaying === false ? ' · ADM apenas organiza (não joga)' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => copyText(`new-${lastCreatedRoom.roomId}`, lastCreatedRoom.inviteCode)}
                        className="min-h-[38px] px-3.5 rounded-xl bg-white/10 hover:bg-white/15 text-white text-xs font-bold inline-flex items-center gap-1.5"
                      >
                        {copiedKey === `new-${lastCreatedRoom.roomId}` ? <Check className="w-3.5 h-3.5 text-[#16EE68]" /> : <Copy className="w-3.5 h-3.5" />}
                        {copiedKey === `new-${lastCreatedRoom.roomId}` ? 'Código Copiado' : 'Copiar Código'}
                      </button>
                      {onSpectateRoom && (
                        <button
                          type="button"
                          onClick={() => onSpectateRoom(lastCreatedRoom)}
                          className="min-h-[38px] px-4 rounded-xl bg-[#16EE68] hover:bg-[#14d45d] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                        >
                          <Eye className="w-4 h-4" />
                          Acompanhar ao Vivo
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {/* Create New Room PC Builder + Live Preview */}
                {showCreateForm && (
                  <form
                    onSubmit={handleCreateRoomAdmin}
                    className="bg-white rounded-2xl border border-slate-200 p-6 grid grid-cols-1 xl:grid-cols-12 gap-6"
                  >
                    <div className="xl:col-span-8 space-y-4">
                      <div>
                        <h3 className="text-base font-extrabold text-slate-900">Configurar Nova Sala Multiplayer</h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Por padrão a opção “ADM só organiza” já vem ativada: você acompanha leilão e jogos sem ocupar vaga de jogador.
                        </p>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        <div className="md:col-span-2">
                          <label className="block text-xs font-bold text-slate-700 mb-1">Nome da Sala</label>
                          <input
                            type="text"
                            maxLength={48}
                            value={newRoomName}
                            onChange={(e) => setNewRoomName(e.target.value)}
                            placeholder="Ex: Liga Oficial Copa Manager #1"
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-600"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Competição</label>
                          <select
                            value={newRoomCompetition}
                            onChange={(e) => setNewRoomCompetition(e.target.value as 'BRASILEIRAO' | 'CHAMPIONS')}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                          >
                            <option value="BRASILEIRAO">Brasileirão</option>
                            <option value="CHAMPIONS">Champions</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Formato</label>
                          <select
                            value={newRoomFormat}
                            onChange={(e) => setNewRoomFormat(e.target.value as RoomFormat)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value="PONTOS_CORRIDOS_G4_MATA_MATA">Pontos + G4 Mata-Mata</option>
                            <option value="PONTOS_CORRIDOS">Pontos Corridos</option>
                            <option value="MATA_MATA">Mata-Mata</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Agenda</label>
                          <select
                            value={newRoomSchedule}
                            onChange={(e) => setNewRoomSchedule(e.target.value as ScheduleMode)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value="TRAINING_3MIN">Automático (3 min)</option>
                            <option value="FIXED_TIMES">Horários Fixos</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Duração</label>
                          <select
                            value={newRoomDuration}
                            onChange={(e) => setNewRoomDuration(Number(e.target.value) as 3 | 5 | 10)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value={3}>3 minutos</option>
                            <option value={5}>5 minutos</option>
                            <option value={10}>10 minutos</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Mercado</label>
                          <select
                            value={newRoomMarket}
                            onChange={(e) => setNewRoomMarket(e.target.value as MarketRule)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value="ALWAYS_OPEN">Sempre aberto</option>
                            <option value="EVERY_3_ROUNDS_20_TO_09">A cada 3 rodadas</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Máx. Jogadores (2–12)</label>
                          <input
                            type="number"
                            min={2}
                            max={12}
                            value={newRoomMaxPlayers}
                            onChange={(e) => setNewRoomMaxPlayers(Number(e.target.value) || 2)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Caixa Inicial (M)</label>
                          <input
                            type="number"
                            min={100}
                            max={2000}
                            step={50}
                            value={newRoomBudgetM}
                            onChange={(e) => setNewRoomBudgetM(Number(e.target.value) || 500)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                          />
                        </div>
                        <div className="col-span-2 md:col-span-1">
                          <label className="block text-xs font-bold text-slate-700 mb-1">Modalidade</label>
                          <select
                            value={newRoomTeamSize}
                            onChange={(e) => setNewRoomTeamSize(Number(e.target.value) as TeamSizeMode)}
                            className="w-full min-h-[42px] px-3 rounded-xl border border-slate-200 bg-white text-xs"
                          >
                            <option value={11}>Campo (11v11)</option>
                            <option value={5}>Futsal / Society (5v5)</option>
                          </select>
                        </div>
                      </div>

                      <div className="flex flex-wrap gap-5 pt-1">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={!newRoomHostPlays}
                            onChange={(e) => setNewRoomHostPlays(!e.target.checked)}
                            className="rounded border-slate-300 text-emerald-600 w-4 h-4"
                          />
                          ADM só organiza (não joga)
                        </label>
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={newRoomPublic}
                            onChange={(e) => setNewRoomPublic(e.target.checked)}
                            className="rounded border-slate-300 text-emerald-600 w-4 h-4"
                          />
                          Visível publicamente no lobby
                        </label>
                      </div>
                    </div>

                    {/* Live Preview Card */}
                    <div className="xl:col-span-4 rounded-2xl bg-[#0B1114] text-white p-5 flex flex-col justify-between gap-4">
                      <div className="space-y-3">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-[#16EE68]">
                          Prévia da Sala
                        </span>
                        <h4 className="text-lg font-extrabold leading-snug">
                          {newRoomName.trim() || 'Nome da sua sala'}
                        </h4>
                        <div className="space-y-2 text-xs text-slate-300 border-t border-white/10 pt-3">
                          <div className="flex justify-between">
                            <span className="text-slate-400">Competição</span>
                            <span className="font-bold">{newRoomCompetition === 'CHAMPIONS' ? 'Champions' : 'Brasileirão'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Formato</span>
                            <span className="font-bold">{FORMAT_LABEL[newRoomFormat]}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Vagas · Modalidade</span>
                            <span className="font-mono font-bold">{newRoomMaxPlayers} · {newRoomTeamSize}v{newRoomTeamSize}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Caixa inicial</span>
                            <span className="font-mono font-bold text-[#16EE68]">{newRoomBudgetM}M</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Papel do ADM</span>
                            <span className="font-bold text-amber-300">{newRoomHostPlays ? 'Jogando' : 'Só organiza'}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-slate-400">Acesso</span>
                            <span className="font-bold">{newRoomPublic ? 'Pública' : 'Por código'}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-2">
                        <button
                          type="button"
                          onClick={() => setShowCreateForm(false)}
                          className="min-h-[42px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white"
                        >
                          Cancelar
                        </button>
                        <button
                          type="submit"
                          disabled={creatingRoom}
                          className="flex-1 min-h-[42px] rounded-xl bg-[#16EE68] hover:bg-[#14d45d] disabled:opacity-60 text-slate-950 text-xs font-extrabold"
                        >
                          {creatingRoom ? 'Criando...' : 'Criar Sala Agora'}
                        </button>
                      </div>
                    </div>
                  </form>
                )}

                {/* Search + Filter Strip */}
                <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-2.5">
                  <div className="relative flex-1 min-w-[220px]">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={roomSearch}
                      onChange={(e) => setRoomSearch(e.target.value)}
                      placeholder="Buscar sala por nome, código de convite ou criador..."
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-600"
                    />
                  </div>
                  <select
                    value={roomStatusFilter}
                    onChange={(e) => setRoomStatusFilter(e.target.value as 'ALL' | RemoteRoomDoc['status'])}
                    className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                  >
                    <option value="ALL">Todos os status ({remoteRooms.length})</option>
                    <option value="LOBBY">Lobby / Aguardando</option>
                    <option value="AUCTION">Leilão em andamento</option>
                    <option value="IN_PROGRESS">Rodadas em andamento</option>
                    <option value="FINISHED">Finalizadas</option>
                  </select>
                </div>

                {/* Rooms Executive Grid (2 cols on PC) */}
                {loadingRooms && remoteRooms.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center text-xs text-slate-500">
                    Carregando salas do servidor...
                  </div>
                ) : filteredRooms.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
                    <Trophy className="w-9 h-9 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-800">Nenhuma sala encontrada</p>
                    <p className="text-xs text-slate-500">
                      Clique em “Criar Nova Sala” no topo para abrir um novo campeonato.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {filteredRooms.map((room) => {
                      const isInspecting = inspectedRoom?.roomId === room.roomId;
                      const isBusy = busyRoomId === room.roomId;
                      const confirmDelete = confirmDeleteRoomId === room.roomId;
                      const st = ROOM_STATUS_META[room.status] || ROOM_STATUS_META.LOBBY;
                      const pct = room.maxPlayers > 0 ? Math.round((room.memberCount / room.maxPlayers) * 100) : 0;

                      return (
                        <article
                          key={room.roomId}
                          className={`bg-white rounded-2xl border p-5 space-y-4 transition-colors ${
                            isInspecting ? 'border-emerald-400 xl:col-span-2' : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex flex-wrap items-start justify-between gap-3">
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono font-black text-xs px-2 py-0.5 rounded-md bg-slate-900 text-[#16EE68]">
                                  {room.inviteCode}
                                </span>
                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${st.bg} ${st.text}`}>
                                  {st.short}
                                </span>
                                {room.hostIsPlaying === false && (
                                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200 text-amber-800">
                                    ADM Organizador
                                  </span>
                                )}
                                <span className="text-[11px] font-semibold text-slate-500">
                                  {room.isPublic ? 'Pública' : 'Privada'}
                                </span>
                              </div>
                              <h4 className="text-base font-extrabold text-slate-900">{room.name}</h4>
                              <p className="text-xs text-slate-500">
                                Criador: <strong className="text-slate-700">{room.hostName}</strong> ·{' '}
                                {room.competition === 'CHAMPIONS' ? 'Champions' : 'Brasileirão'} · {room.teamSize === 5 ? '5v5' : '11v11'} · Caixa {room.startingBudgetM ?? 500}M
                              </p>
                            </div>

                            <select
                              aria-label={`Status da sala ${room.name}`}
                              disabled={isBusy}
                              value={room.status}
                              onChange={(e) => void handleUpdateRoomStatus(room.roomId, e.target.value as RemoteRoomDoc['status'])}
                              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-slate-50 text-xs font-bold text-slate-700 disabled:opacity-60"
                            >
                              <option value="LOBBY">Lobby</option>
                              <option value="AUCTION">Leilão</option>
                              <option value="IN_PROGRESS">Rodadas</option>
                              <option value="FINISHED">Finalizada</option>
                            </select>
                          </div>

                          {/* Occupancy Bar */}
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                              <span className="text-slate-600 font-semibold">
                                {room.memberCount}/{room.maxPlayers} vagas ({pct}%)
                              </span>
                              <span className="text-slate-400">Atualizada {formatRelative(room.updatedAt)}</span>
                            </div>
                            <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                              <div className="h-full rounded-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                            </div>
                          </div>

                          {/* Action Buttons */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => void handleInspectRoom(room.roomId)}
                                className="min-h-[34px] px-3 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 inline-flex items-center gap-1"
                              >
                                {isInspecting ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                Times &amp; Idades
                              </button>
                              {onSpectateRoom && (
                                <button
                                  type="button"
                                  onClick={() => onSpectateRoom(room)}
                                  className="min-h-[34px] px-3 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <Eye className="w-3.5 h-3.5" />
                                  Ao Vivo
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => copyText(`code-${room.roomId}`, room.inviteCode)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1"
                              >
                                {copiedKey === `code-${room.roomId}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                Código
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void handleToggleRoomPublic(room)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 inline-flex items-center gap-1 disabled:opacity-60"
                                title={room.isPublic ? 'Tornar privada' : 'Tornar pública'}
                              >
                                {room.isPublic ? <Globe className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                              </button>
                            </div>

                            {confirmDelete ? (
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => void handleDeleteRoom(room.roomId)}
                                  className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteRoomId(null)}
                                  className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
                                >
                                  Não
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteRoomId(room.roomId)}
                                className="min-h-[34px] px-2.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1"
                                title="Excluir sala"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>

                          {/* Expanded Executive Room Inspector */}
                          {isInspecting && inspectedRoom && (
                            <div className="border-t border-slate-200 pt-5 space-y-5">
                              {inspectedRoom.loading ? (
                                <p className="text-xs text-slate-500 py-6 text-center">
                                  Carregando membros, clubes, elencos e idades da sala...
                                </p>
                              ) : inspectedRoom.error ? (
                                <p className="text-xs text-rose-700">{inspectedRoom.error}</p>
                              ) : (
                                <>
                                  <div>
                                    <h5 className="text-xs font-extrabold uppercase tracking-wider text-slate-500 mb-2">
                                      Membros Conectados ({inspectedRoom.members.length})
                                    </h5>
                                    {inspectedRoom.members.length === 0 ? (
                                      <p className="text-xs text-slate-500">Nenhum jogador entrou ainda.</p>
                                    ) : (
                                      <div className="flex flex-wrap gap-2">
                                        {inspectedRoom.members.map((m) => (
                                          <div key={m.uid} className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2 text-xs">
                                            <span className="font-extrabold text-slate-900">{m.displayName}</span>
                                            <span className="text-slate-400 font-mono"> · {m.userCode}</span>
                                            <span className="text-emerald-700 font-bold"> · {m.clubShortName}</span>
                                          </div>
                                        ))}
                                      </div>
                                    )}
                                  </div>

                                  {inspectedRoom.leagueRoom ? (() => {
                                    const lr = inspectedRoom.leagueRoom;
                                    const humanClubs = lr.clubs.filter((c) => Boolean(c.ownerUid));
                                    const shownClubs = showAiClubsInInspect ? lr.clubs : humanClubs;
                                    const sortedClubs = [...shownClubs].sort(
                                      (a, b) => b.points - a.points || (b.goalsFor - b.goalsAgainst) - (a.goalsFor - a.goalsAgainst)
                                    );
                                    const allAges = lr.clubs.flatMap((c) => c.players.map((p) => p.age).filter((a) => a > 0));
                                    const roomBuckets = bucketAges(allAges);
                                    const roomAvgAge = allAges.length > 0 ? Math.round((allAges.reduce((a, b) => a + b, 0) / allAges.length) * 10) / 10 : 0;

                                    return (
                                      <div className="space-y-4">
                                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center rounded-2xl bg-slate-50 border border-slate-200 p-4">
                                          <div className="lg:col-span-5 space-y-1">
                                            <p className="text-xs font-extrabold text-slate-900">
                                              Rodada {lr.currentRound}/{lr.totalRounds} · {humanClubs.length} jogador(es) humano(s)
                                            </p>
                                            <p className="text-xs text-slate-500">
                                              {allAges.length} atletas cadastrados nesta sala com média de {roomAvgAge} anos.
                                            </p>
                                            <label className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 cursor-pointer pt-2">
                                              <input
                                                type="checkbox"
                                                checked={showAiClubsInInspect}
                                                onChange={(e) => setShowAiClubsInInspect(e.target.checked)}
                                              />
                                              Exibir também clubes controlados pela IA
                                            </label>
                                          </div>
                                          <div className="lg:col-span-7">
                                            <AgeDonutChart buckets={roomBuckets} total={allAges.length} avgAge={roomAvgAge} />
                                          </div>
                                        </div>

                                        <div className="space-y-2.5">
                                          {sortedClubs.map((club, idx) => {
                                            const m = computeClubMetrics(club);
                                            const expanded = expandedClubId === club.id;
                                            return (
                                              <div key={club.id} className="rounded-xl border border-slate-200 overflow-hidden bg-white">
                                                <div className="p-3.5 flex flex-wrap items-center justify-between gap-3">
                                                  <div className="flex items-center gap-3 min-w-0">
                                                    <span className="w-6 text-xs font-mono font-bold text-slate-400 text-right shrink-0">
                                                      {idx + 1}º
                                                    </span>
                                                    <ClubCrest identity={club.identity} size={34} />
                                                    <div className="min-w-0">
                                                      <p className="text-xs font-extrabold text-slate-900 truncate">
                                                        {club.identity.fullName}
                                                        <span className="font-normal text-slate-500">
                                                          {' '}· {club.ownerUid ? `Técnico ${club.managerName}` : 'IA'}
                                                        </span>
                                                      </p>
                                                      <p className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                                                        {club.points} pts ({club.wins}V {club.draws}E {club.losses}D) · Caixa {club.budgetM}M · OVR {m.avgOvr} · Idade {m.avgAge}a · {m.count} atletas · {club.tactics.formation}
                                                      </p>
                                                    </div>
                                                  </div>
                                                  <button
                                                    type="button"
                                                    onClick={() => setExpandedClubId(expanded ? null : club.id)}
                                                    className="min-h-[32px] px-3 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-bold text-slate-700"
                                                  >
                                                    {expanded ? 'Fechar Elenco' : 'Ver Elenco e Idades'}
                                                  </button>
                                                </div>

                                                {expanded && (
                                                  <div className="border-t border-slate-100 px-4 py-3 overflow-x-auto bg-slate-50/70">
                                                    <table className="w-full text-left text-xs">
                                                      <thead>
                                                        <tr className="border-b border-slate-200 text-slate-500">
                                                          <th className="py-1.5 pr-2 font-bold">Atleta</th>
                                                          <th className="py-1.5 px-2 font-bold">Pos</th>
                                                          <th className="py-1.5 px-2 font-bold text-right">OVR</th>
                                                          <th className="py-1.5 px-2 font-bold text-right">Idade</th>
                                                          <th className="py-1.5 px-2 font-bold text-right">Valor</th>
                                                          <th className="py-1.5 pl-2 font-bold">Situação</th>
                                                        </tr>
                                                      </thead>
                                                      <tbody className="divide-y divide-slate-100">
                                                        {club.players.map((pl) => (
                                                          <tr key={pl.id}>
                                                            <td className="py-1.5 pr-2 font-semibold text-slate-800">{pl.name}</td>
                                                            <td className="py-1.5 px-2 font-mono text-slate-600">{pl.position}</td>
                                                            <td className="py-1.5 px-2 text-right font-mono font-bold tabular-nums">{pl.ovr}</td>
                                                            <td className="py-1.5 px-2 text-right font-mono tabular-nums">{pl.age}</td>
                                                            <td className="py-1.5 px-2 text-right font-mono text-emerald-700 tabular-nums">{pl.valueM}M</td>
                                                            <td className="py-1.5 pl-2 text-[11px] text-slate-600">
                                                              {pl.injuredRounds > 0
                                                                ? `Lesionado (${pl.injuredRounds}r)`
                                                                : (pl.redCards || 0) > 0 || pl.suspendedRounds > 0
                                                                ? 'Suspenso'
                                                                : pl.yellowCards > 0
                                                                ? `${pl.yellowCards} amarelo(s)`
                                                                : 'Disponível'}
                                                            </td>
                                                          </tr>
                                                        ))}
                                                      </tbody>
                                                    </table>
                                                  </div>
                                                )}
                                              </div>
                                            );
                                          })}
                                        </div>
                                      </div>
                                    );
                                  })() : (
                                    <p className="text-xs text-slate-500">
                                      Esta sala ainda não iniciou a liga (aguardando entrada dos jogadores).
                                    </p>
                                  )}
                                </>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB: PLANILHA DE INSCRIÇÕES ==================== */}
            {adminTab === 'REGISTRATIONS' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                  <div className="xl:col-span-7 grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="bg-white rounded-2xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-500 font-semibold">Total Inscritos</p>
                      <p className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                        {registrations.length}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-500 font-semibold">Idade Média Real</p>
                      <p className="text-3xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                        {realPlayerAgeStats.avgAge > 0 ? realPlayerAgeStats.avgAge : '-'}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-500 font-semibold">Com Instagram</p>
                      <p className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                        {registrations.filter((r) => Boolean(r.instagram)).length}
                      </p>
                    </div>
                    <div className="bg-white rounded-2xl border border-slate-200 p-4">
                      <p className="text-xs text-slate-500 font-semibold">Salas Cobertas</p>
                      <p className="text-3xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                        {regRoomOptions.length}
                      </p>
                    </div>
                  </div>

                  <section className="xl:col-span-5 bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Faixa Etária Real dos Jogadores</h3>
                      <p className="text-xs text-slate-500">Idades informadas na planilha de inscrição ao entrar nas salas.</p>
                    </div>
                    {realPlayerAgeStats.total === 0 ? (
                      <p className="text-xs text-slate-500 py-8 text-center">
                        Aguardando primeiros jogadores preencherem a planilha.
                      </p>
                    ) : (
                      <AgeDonutChart
                        buckets={realPlayerAgeStats.buckets}
                        total={realPlayerAgeStats.total}
                        avgAge={realPlayerAgeStats.avgAge}
                      />
                    )}
                  </section>
                </div>

                <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100 flex flex-wrap items-center gap-2.5">
                    <div className="relative flex-1 min-w-[220px]">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={regSearch}
                        onChange={(e) => setRegSearch(e.target.value)}
                        placeholder="Buscar nome, @instagram, WhatsApp, e-mail ou código da sala..."
                        className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-600"
                      />
                    </div>
                    <select
                      value={regRoomFilter}
                      onChange={(e) => setRegRoomFilter(e.target.value)}
                      className="min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700"
                    >
                      <option value="ALL">Todas as salas ({registrations.length})</option>
                      {regRoomOptions.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.code} · {opt.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  {loadingRegistrations && registrations.length === 0 ? (
                    <p className="text-xs text-slate-500 py-12 text-center">Carregando planilha...</p>
                  ) : filteredRegistrations.length === 0 ? (
                    <div className="py-14 text-center space-y-1">
                      <ClipboardList className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-bold text-slate-700">Nenhuma inscrição encontrada</p>
                      <p className="text-xs text-slate-500">
                        Quando um jogador entrar numa sala com código, a ficha (Nome, Idade, WhatsApp e Instagram) aparecerá aqui.
                      </p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-2.5 pl-5 pr-3 font-bold">Nome</th>
                            <th className="py-2.5 px-3 font-bold text-right">Idade</th>
                            <th className="py-2.5 px-3 font-bold">Instagram</th>
                            <th className="py-2.5 px-3 font-bold">WhatsApp</th>
                            <th className="py-2.5 px-3 font-bold hidden lg:table-cell">E-mail</th>
                            <th className="py-2.5 px-3 font-bold">Sala / Código</th>
                            <th className="py-2.5 pl-3 pr-5 font-bold text-right">Data</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredRegistrations.map((r) => {
                            const igUrl = buildInstagramUrl(r.instagram);
                            const waUrl = buildWhatsAppDirectUrl(r.whatsapp);
                            return (
                              <tr key={r.uid} className="hover:bg-slate-50">
                                <td className="py-3 pl-5 pr-3">
                                  <span className="block font-extrabold text-slate-900">{r.displayName}</span>
                                  <span className="block font-mono text-[10px] text-slate-400">{r.userCode}</span>
                                </td>
                                <td className="py-3 px-3 text-right font-mono font-extrabold tabular-nums text-slate-900">
                                  {r.age} anos
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap">
                                  {igUrl ? (
                                    <a
                                      href={igUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-bold text-slate-800 hover:text-emerald-700 hover:underline"
                                    >
                                      <Instagram className="w-3.5 h-3.5 text-slate-500" />
                                      {r.instagram}
                                    </a>
                                  ) : (
                                    <span className="text-slate-400">{r.instagram || '-'}</span>
                                  )}
                                </td>
                                <td className="py-3 px-3 whitespace-nowrap">
                                  {waUrl ? (
                                    <a
                                      href={waUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex items-center gap-1 font-mono font-bold text-emerald-700 hover:underline tabular-nums"
                                    >
                                      <ExternalLink className="w-3 h-3" />
                                      {r.whatsapp}
                                    </a>
                                  ) : (
                                    <span className="font-mono text-slate-700">{r.whatsapp}</span>
                                  )}
                                </td>
                                <td className="py-3 px-3 text-slate-500 hidden lg:table-cell">{r.email}</td>
                                <td className="py-3 px-3 whitespace-nowrap">
                                  <span className="font-mono font-bold text-slate-900">{r.inviteCode}</span>
                                  <span className="block text-[10px] text-slate-500 truncate max-w-[140px]">
                                    {r.roomName}
                                  </span>
                                </td>
                                <td className="py-3 pl-3 pr-5 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap tabular-nums">
                                  {formatDateTime(r.updatedAt)}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
            )}

            {/* ==================== TAB 4: NÚMEROS / WHATSAPP ==================== */}
            {adminTab === 'CONTACTS' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500 font-semibold">Total de Contatos</p>
                    <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">{contacts.length}</p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500 font-semibold">Com Clube Definido</p>
                    <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                      {contacts.filter((c) => Boolean(c.favoriteClubName)).length}
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl border border-slate-200 p-4">
                    <p className="text-xs text-slate-500 font-semibold">Salvos nos Últimos 7d</p>
                    <p className="text-2xl font-extrabold font-mono tabular-nums text-emerald-700 mt-1">
                      {contacts.filter((c) => nowMs - toMillis(c.updatedAt) <= 7 * 86400000).length}
                    </p>
                  </div>
                </div>

                <section className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                  <div className="p-4 border-b border-slate-100">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={contactSearch}
                        onChange={(e) => setContactSearch(e.target.value)}
                        placeholder="Buscar por nome, telefone, código, e-mail ou clube..."
                        className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-600"
                      />
                    </div>
                  </div>

                  {loadingContacts && contacts.length === 0 ? (
                    <p className="text-xs text-slate-500 py-10 text-center">Carregando contatos...</p>
                  ) : filteredContacts.length === 0 ? (
                    <div className="py-12 text-center space-y-1">
                      <Phone className="w-8 h-8 text-slate-300 mx-auto" />
                      <p className="text-sm font-bold text-slate-700">Nenhum contato encontrado</p>
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-xs">
                        <thead className="bg-slate-50 border-b border-slate-200 text-slate-500">
                          <tr>
                            <th className="py-2.5 pl-5 pr-3 font-bold">Jogador</th>
                            <th className="py-2.5 px-3 font-bold">WhatsApp</th>
                            <th className="py-2.5 px-3 font-bold hidden md:table-cell">Clube</th>
                            <th className="py-2.5 px-3 font-bold hidden lg:table-cell">E-mail</th>
                            <th className="py-2.5 px-3 font-bold hidden sm:table-cell">Atualizado</th>
                            <th className="py-2.5 pl-3 pr-5 font-bold text-right">Ações</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {filteredContacts.map((c) => {
                            const waUrl = buildWhatsAppDirectUrl(c.phone);
                            return (
                              <tr key={c.uid} className="hover:bg-slate-50">
                                <td className="py-3 pl-5 pr-3">
                                  <span className="block font-extrabold text-slate-900">{c.displayName}</span>
                                  <span className="block font-mono text-[11px] text-slate-500">{c.userCode}</span>
                                </td>
                                <td className="py-3 px-3 font-mono font-bold text-emerald-700 tabular-nums whitespace-nowrap">
                                  {c.phone}
                                </td>
                                <td className="py-3 px-3 text-slate-600 hidden md:table-cell">{c.favoriteClubName || '-'}</td>
                                <td className="py-3 px-3 text-slate-500 hidden lg:table-cell">{c.email}</td>
                                <td className="py-3 px-3 text-slate-500 font-mono tabular-nums hidden sm:table-cell whitespace-nowrap">
                                  {formatDateTime(c.updatedAt)}
                                </td>
                                <td className="py-3 pl-3 pr-5 text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick={() => copyText(`ph-${c.uid}`, c.phone)}
                                      className="min-h-[34px] px-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-slate-700 inline-flex items-center gap-1 font-bold"
                                    >
                                      {copiedKey === `ph-${c.uid}` ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                      <span className="hidden sm:inline">{copiedKey === `ph-${c.uid}` ? 'Copiado' : 'Copiar'}</span>
                                    </button>
                                    {waUrl && (
                                      <a
                                        href={waUrl}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="min-h-[34px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white inline-flex items-center gap-1 font-bold"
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
              </div>
            )}

            {/* ==================== TAB 5: BUGS & FEEDBACK ==================== */}
            {adminTab === 'FEEDBACK' && (
              <div className="space-y-4">
                {/* Interactive Status Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                  {(
                    [
                      { id: 'ALL', label: 'Todos os Relatos', count: feedbacks.length, accent: 'border-slate-300 bg-white' },
                      { id: 'ABERTO', label: 'Abertos', count: openFeedbackCount, accent: 'border-amber-200 bg-amber-50/70' },
                      { id: 'EM_ANALISE', label: 'Em Análise', count: analyzingFeedbackCount, accent: 'border-sky-200 bg-sky-50/70' },
                      { id: 'RESOLVIDO', label: 'Resolvidos', count: resolvedFeedbackCount, accent: 'border-emerald-200 bg-emerald-50/70' },
                    ] as { id: 'ALL' | FeedbackStatus; label: string; count: number; accent: string }[]
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => setFbStatusFilter(st.id)}
                      className={`rounded-2xl border p-4 text-left transition-all ${st.accent} ${
                        fbStatusFilter === st.id ? 'ring-2 ring-slate-900' : 'hover:opacity-90'
                      }`}
                    >
                      <p className="text-xs font-semibold text-slate-600">{st.label}</p>
                      <p className="text-2xl font-extrabold font-mono tabular-nums text-slate-900 mt-1">
                        {st.count}
                      </p>
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={fbCategoryFilter}
                    onChange={(e) => setFbCategoryFilter(e.target.value as 'ALL' | FeedbackCategory)}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                  >
                    <option value="ALL">Todas as categorias</option>
                    <option value="BUG">Bugs</option>
                    <option value="PROBLEMA">Problemas</option>
                    <option value="FEEDBACK">Feedbacks</option>
                    <option value="SUGESTAO">Sugestões</option>
                  </select>
                </div>

                {loadingFeedbacks && feedbacks.length === 0 ? (
                  <p className="text-xs text-slate-500 py-10 text-center">Carregando relatos...</p>
                ) : filteredFeedbacks.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200 py-14 text-center space-y-1">
                    <Bug className="w-8 h-8 text-slate-300 mx-auto" />
                    <p className="text-sm font-bold text-slate-700">Nenhum relato neste filtro</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                    {filteredFeedbacks.map((fb) => {
                      const st = FB_STATUS_META[fb.status] || FB_STATUS_META.ABERTO;
                      const waUrl = fb.userPhone ? buildWhatsAppDirectUrl(fb.userPhone) : null;
                      const busy = busyReportId === fb.reportId;
                      const confirmingDel = confirmDeleteReportId === fb.reportId;
                      return (
                        <article
                          key={fb.reportId}
                          className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4"
                        >
                          <div className="space-y-3">
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-slate-500">
                                  <span className="uppercase font-extrabold text-slate-800">{FB_CAT_LABEL[fb.category]}</span>
                                  <span>·</span>
                                  <span>{fb.userName} ({fb.userCode})</span>
                                  {fb.screenContext && (
                                    <>
                                      <span>·</span>
                                      <span>{fb.screenContext}</span>
                                    </>
                                  )}
                                  <span>·</span>
                                  <span className="font-mono tabular-nums">{formatDateTime(fb.createdAt)}</span>
                                </div>
                                <h4 className="text-sm font-extrabold text-slate-900 mt-1">{fb.title}</h4>
                              </div>
                              <span className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${st.bg} ${st.text}`}>
                                <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                                {st.label}
                              </span>
                            </div>

                            <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed bg-slate-50 rounded-xl border border-slate-200/70 p-3.5">
                              {fb.description}
                            </p>

                            {fb.userPhone && (
                              <div className="flex items-center gap-2 text-xs">
                                <span className="font-mono font-bold text-slate-700 tabular-nums">{fb.userPhone}</span>
                                {waUrl && (
                                  <a
                                    href={waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-bold"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="space-y-2.5 pt-2 border-t border-slate-100">
                            <input
                              type="text"
                              maxLength={300}
                              placeholder="Escreva uma resposta para o jogador..."
                              value={draftNotes[fb.reportId] ?? ''}
                              onChange={(e) => setDraftNotes((prev) => ({ ...prev, [fb.reportId]: e.target.value }))}
                              className="w-full min-h-[38px] px-3 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-600"
                            />
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleUpdateReport(fb.reportId, 'ABERTO')}
                                  className="min-h-[32px] px-2.5 rounded-lg border border-amber-200 hover:bg-amber-50 text-amber-800 text-xs font-bold disabled:opacity-50"
                                >
                                  Aberto
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleUpdateReport(fb.reportId, 'EM_ANALISE')}
                                  className="min-h-[32px] px-2.5 rounded-lg border border-sky-200 hover:bg-sky-50 text-sky-800 text-xs font-bold disabled:opacity-50"
                                >
                                  Em análise
                                </button>
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => void handleUpdateReport(fb.reportId, 'RESOLVIDO')}
                                  className="min-h-[32px] px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                                >
                                  Resolvido
                                </button>
                              </div>
                              {confirmingDel ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => void handleDeleteReport(fb.reportId)}
                                    className="min-h-[32px] px-2.5 rounded-lg bg-rose-600 text-white text-xs font-bold"
                                  >
                                    Confirmar
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteReportId(null)}
                                    className="min-h-[32px] px-2 rounded-lg border border-slate-200 text-xs font-bold text-slate-600"
                                  >
                                    Não
                                  </button>
                                </div>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteReportId(fb.reportId)}
                                  className="min-h-[32px] px-2.5 rounded-lg border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold inline-flex items-center gap-1"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* ==================== TAB 6: CONFIGURAÇÕES (PC LIVE PREVIEW) ==================== */}
            {adminTab === 'CONFIG' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
                  {/* Form Column */}
                  <section className="xl:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 space-y-5">
                    <div>
                      <h3 className="text-base font-extrabold text-slate-900">
                        Premiação, Grupo WhatsApp &amp; Bônus da Libertadores
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Alterações publicadas aqui atualizam imediatamente para todos os jogadores no Lobby.
                      </p>
                    </div>

                    <div className="space-y-4">
                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Texto da Chamada de Prêmio</label>
                        <input
                          type="text"
                          maxLength={100}
                          value={adminSettings.prizeHeadline}
                          onChange={(e) => onUpdateSettings({ ...adminSettings, prizeHeadline: e.target.value })}
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs outline-none focus:border-emerald-600"
                        />
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Valor Exibido no Prêmio</label>
                          <input
                            type="text"
                            maxLength={40}
                            value={adminSettings.prizeButtonValueText}
                            onChange={(e) => onUpdateSettings({ ...adminSettings, prizeButtonValueText: e.target.value })}
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Texto do Botão WhatsApp</label>
                          <input
                            type="text"
                            maxLength={50}
                            value={adminSettings.whatsappLabel}
                            onChange={(e) => onUpdateSettings({ ...adminSettings, whatsappLabel: e.target.value })}
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold text-slate-700 mb-1">Link Oficial do Grupo WhatsApp (https://...)</label>
                        <input
                          type="url"
                          maxLength={240}
                          value={adminSettings.whatsappGroupUrl}
                          onChange={(e) => onUpdateSettings({ ...adminSettings, whatsappGroupUrl: e.target.value })}
                          placeholder="https://chat.whatsapp.com/..."
                          className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs"
                        />
                      </div>

                      <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Bônus 4º Lugar (M)</label>
                          <input
                            type="number"
                            value={adminSettings.libertadoresBonusBaseM}
                            onChange={(e) => onUpdateSettings({ ...adminSettings, libertadoresBonusBaseM: Number(e.target.value) || 30 })}
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                          />
                        </div>
                        <div>
                          <label className="block text-xs font-bold text-slate-700 mb-1">Incremento por Posição (M)</label>
                          <input
                            type="number"
                            value={adminSettings.libertadoresBonusStepXM}
                            onChange={(e) => onUpdateSettings({ ...adminSettings, libertadoresBonusStepXM: Number(e.target.value) || 15 })}
                            className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-200 text-xs font-mono font-bold"
                          />
                        </div>
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          disabled={savingRemote}
                          onClick={() => void handleSaveCloud()}
                          className="min-h-[42px] px-5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-extrabold"
                        >
                          {savingRemote ? 'Publicando...' : 'Publicar Alterações para Todos'}
                        </button>
                      </div>
                    </div>
                  </section>

                  {/* Live Lobby Preview + Bonus Ladder */}
                  <aside className="xl:col-span-5 space-y-4">
                    <div className="rounded-2xl bg-[#0B1114] text-white p-6 space-y-4 border border-white/10">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-[#16EE68]">
                        Prévia ao Vivo no Lobby
                      </p>
                      <p className="text-sm font-bold text-slate-200 leading-snug">
                        {adminSettings.prizeHeadline || 'Participe e concorra a prêmios'}
                      </p>
                      <div className="rounded-xl bg-[#16EE68]/15 border border-[#16EE68]/35 px-4 py-3 text-center">
                        <span className="text-2xl font-black font-mono text-[#16EE68]">
                          {adminSettings.prizeButtonValueText || 'R$ 1.000,00'}
                        </span>
                      </div>
                      <div className="rounded-xl bg-emerald-600 px-4 py-2.5 text-center text-xs font-extrabold text-white">
                        {adminSettings.whatsappLabel || 'Entrar no Grupo do WhatsApp'}
                      </div>
                    </div>

                    <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                      <h4 className="text-xs font-extrabold uppercase tracking-wider text-slate-500">
                        Escada de Bônus Libertadores (G4)
                      </h4>
                      <div className="space-y-2 text-xs font-mono tabular-nums">
                        {[1, 2, 3, 4].map((pos) => {
                          const bonus = adminSettings.libertadoresBonusBaseM + (4 - pos) * adminSettings.libertadoresBonusStepXM;
                          return (
                            <div key={pos} className="flex items-center justify-between py-1.5 border-b border-slate-100 last:border-b-0">
                              <span className="font-sans font-bold text-slate-800">{pos}º colocado da sala</span>
                              <span className="font-extrabold text-emerald-700">+{bonus}M</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </aside>
                </div>

                {/* Local Cycle Tools */}
                <div className="grid grid-cols-1 xl:grid-cols-2 gap-5">
                  <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                    <div>
                      <h3 className="text-sm font-extrabold text-slate-900">Alocar Manager por Código (Ciclo Local)</h3>
                      <p className="text-xs text-slate-500 mt-0.5">Adiciona rapidamente um técnico de referência a uma sala local.</p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={userCodeInput}
                        onChange={(e) => setUserCodeInput(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 text-xs font-mono font-bold uppercase"
                      />
                      <select
                        value={targetRoomId}
                        onChange={(e) => setTargetRoomId(e.target.value)}
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200 bg-white text-xs font-semibold"
                      >
                        {rooms.map((r) => (
                          <option key={r.id} value={r.id}>{r.name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {adminSettings.registeredPlayersDirectory.map((d) => (
                        <button
                          key={d.userCode}
                          type="button"
                          onClick={() => setUserCodeInput(d.userCode)}
                          className="px-2.5 py-1 rounded-lg border border-slate-200 hover:bg-slate-50 text-[11px] font-mono font-semibold text-slate-700"
                        >
                          {d.userCode} · {d.userName}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={handleAssignUser}
                      className="w-full min-h-[40px] rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold"
                    >
                      Adicionar Técnico à Sala
                    </button>
                  </section>

                  <section className="bg-white rounded-2xl border border-slate-200 p-6 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h3 className="text-sm font-extrabold text-slate-900 inline-flex items-center gap-1.5">
                          <FileText className="w-4 h-4 text-emerald-700" />
                          Relatório &amp; Reinício de Ciclo Local
                        </h3>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Gera o resumo do G4 local. Reiniciar apaga o ciclo local atual.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setReport(generateCycleReport(rooms, libertadores, adminSettings))}
                          className="min-h-[36px] px-3.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                        >
                          Gerar Relatório
                        </button>
                        {confirmResetCycle ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setConfirmResetCycle(false);
                                onResetCycle();
                              }}
                              className="min-h-[36px] px-3 rounded-xl bg-rose-600 text-white text-xs font-bold"
                            >
                              Confirmar
                            </button>
                            <button
                              type="button"
                              onClick={() => setConfirmResetCycle(false)}
                              className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-600"
                            >
                              Cancelar
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmResetCycle(true)}
                            className="min-h-[36px] px-3.5 rounded-xl border border-rose-200 text-rose-700 hover:bg-rose-50 text-xs font-bold"
                          >
                            Reiniciar 6 Salas
                          </button>
                        )}
                      </div>
                    </div>

                    {report && (
                      <div className="p-4 rounded-xl border border-slate-200 bg-slate-50 space-y-3 text-xs">
                        <p className="font-bold text-slate-900">{report.summaryText}</p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          {report.roomWinners.map((rw) => (
                            <div key={rw.roomName} className="bg-white p-3 rounded-lg border border-slate-200">
                              <p className="font-bold text-emerald-700 mb-1">{rw.roomName}</p>
                              {rw.top4.map((t) => (
                                <div key={t.pos} className="flex justify-between py-0.5 tabular-nums">
                                  <span>{t.pos}º {t.shortName}</span>
                                  <span className="font-mono font-bold">{t.points} pts (+{t.bonusM}M)</span>
                                </div>
                              ))}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </section>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
