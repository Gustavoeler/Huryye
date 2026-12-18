import React, { useCallback, useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import {
  AlertTriangle,
  Bug,
  CheckCircle2,
  Lightbulb,
  MessageSquarePlus,
  Send,
  X,
} from 'lucide-react';
import {
  fetchFeedbackReports,
  formatBrazilianPhone,
  submitFeedbackReport,
} from '../lib/firebase';
import {
  FeedbackCategory,
  FeedbackReportDoc,
  FeedbackStatus,
} from '../types/game';

interface FeedbackModalProps {
  open: boolean;
  user: User | null;
  userName: string;
  userCode: string;
  userPhone?: string;
  screenContext?: string;
  onClose: () => void;
}

const CATEGORY_OPTIONS: {
  id: FeedbackCategory;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}[] = [
  { id: 'BUG', label: 'Bug / Erro', desc: 'Algo quebrou ou travou', icon: Bug },
  {
    id: 'PROBLEMA',
    label: 'Problema',
    desc: 'Partida, sala ou placar',
    icon: AlertTriangle,
  },
  {
    id: 'FEEDBACK',
    label: 'Feedback',
    desc: 'Opinião sobre o jogo',
    icon: MessageSquarePlus,
  },
  {
    id: 'SUGESTAO',
    label: 'Sugestão',
    desc: 'Ideia de melhoria',
    icon: Lightbulb,
  },
];

const STATUS_LABEL: Record<FeedbackStatus, { label: string; className: string }> = {
  ABERTO: {
    label: 'Recebido',
    className: 'bg-amber-50 text-amber-800 border-amber-200',
  },
  EM_ANALISE: {
    label: 'Em análise',
    className: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  RESOLVIDO: {
    label: 'Resolvido',
    className: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
};

const CAT_LABEL: Record<FeedbackCategory, string> = {
  BUG: 'Bug',
  PROBLEMA: 'Problema',
  FEEDBACK: 'Feedback',
  SUGESTAO: 'Sugestão',
};

function formatDateBr(value: unknown): string {
  if (!value) return 'agora';
  try {
    if (
      typeof value === 'object' &&
      value !== null &&
      'toDate' in value &&
      typeof (value as { toDate: () => Date }).toDate === 'function'
    ) {
      return (value as { toDate: () => Date }).toDate().toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
      });
    }
  } catch {
    // ignore
  }
  return 'recente';
}

export const FeedbackModal: React.FC<FeedbackModalProps> = ({
  open,
  user,
  userName,
  userCode,
  userPhone = '',
  screenContext = 'App',
  onClose,
}) => {
  const [tab, setTab] = useState<'NOVO' | 'MEUS'>('NOVO');
  const [category, setCategory] = useState<FeedbackCategory>('BUG');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [phone, setPhone] = useState(formatBrazilianPhone(userPhone));
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [myReports, setMyReports] = useState<FeedbackReportDoc[]>([]);
  const [loadingList, setLoadingList] = useState(false);

  useEffect(() => {
    if (open && userPhone && !phone) {
      setPhone(formatBrazilianPhone(userPhone));
    }
  }, [open, userPhone, phone]);

  const loadMine = useCallback(async () => {
    if (!user) return;
    setLoadingList(true);
    try {
      const list = await fetchFeedbackReports(user, false);
      setMyReports(list);
    } catch {
      // Keep current list on transient error
    } finally {
      setLoadingList(false);
    }
  }, [user]);

  useEffect(() => {
    if (open && tab === 'MEUS') {
      void loadMine();
    }
  }, [open, tab, loadMine]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      setError('Faça login com Google para enviar relatos.');
      return;
    }
    setError(null);
    setSuccessMsg(null);
    setSubmitting(true);
    try {
      await submitFeedbackReport(user, {
        userName,
        userCode,
        userPhone: phone,
        category,
        title,
        description,
        screenContext,
      });
      setTitle('');
      setDescription('');
      setSuccessMsg('Enviado! O administrador já recebeu seu relato.');
      void loadMine();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível enviar seu relato agora.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Bugs, Problemas e Feedback"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div className="w-full max-w-xl rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="px-5 py-4 bg-gradient-to-r from-[#0A1F14] to-[#113122] text-white flex items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-extrabold leading-tight">
              Bugs, Problemas &amp; Feedback
            </h2>
            <p className="text-xs text-emerald-100/80 mt-0.5">
              Conte o que aconteceu ou mande sua ideia direto para o ADM.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 inline-flex items-center justify-center shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Segmented tabs */}
        <div className="px-5 pt-3.5 pb-2 border-b border-slate-100 flex items-center gap-2">
          <button
            type="button"
            onClick={() => setTab('NOVO')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
              tab === 'NOVO'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Enviar Relato
          </button>
          <button
            type="button"
            onClick={() => setTab('MEUS')}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-extrabold transition-colors whitespace-nowrap ${
              tab === 'MEUS'
                ? 'bg-slate-900 text-white'
                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
            }`}
          >
            Meus Envios{myReports.length > 0 ? ` (${myReports.length})` : ''}
          </button>
        </div>

        <div className="p-5 overflow-y-auto flex-1">
          {tab === 'NOVO' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">Categoria</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {CATEGORY_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const active = category === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setCategory(opt.id)}
                        className={`p-2.5 rounded-xl border text-left transition-colors ${
                          active
                            ? 'bg-emerald-50 border-emerald-500 text-emerald-900'
                            : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <Icon
                          className={`w-4 h-4 mb-1 ${
                            active ? 'text-emerald-600' : 'text-slate-400'
                          }`}
                        />
                        <span className="block text-xs font-extrabold leading-tight">
                          {opt.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label
                  htmlFor="fb-title"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Título resumido
                </label>
                <input
                  id="fb-title"
                  type="text"
                  maxLength={80}
                  required
                  placeholder="Ex: Placar travou nos pênaltis"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none text-sm font-semibold text-slate-900"
                />
              </div>

              <div>
                <label
                  htmlFor="fb-desc"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  Descrição detalhada
                </label>
                <textarea
                  id="fb-desc"
                  rows={4}
                  maxLength={1000}
                  required
                  placeholder="Explique o que aconteceu, em qual tela/sala e como podemos melhorar..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none text-sm text-slate-900 resize-none"
                />
                <div className="text-[11px] text-slate-400 text-right tabular-nums mt-0.5">
                  {description.length}/1000
                </div>
              </div>

              <div>
                <label
                  htmlFor="fb-phone"
                  className="block text-xs font-bold text-slate-700 mb-1"
                >
                  WhatsApp para retorno (opcional)
                </label>
                <input
                  id="fb-phone"
                  type="tel"
                  inputMode="tel"
                  placeholder="(11) 99999-9999"
                  value={phone}
                  onChange={(e) => setPhone(formatBrazilianPhone(e.target.value))}
                  className="w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border border-slate-300 focus:border-emerald-600 outline-none text-sm font-mono font-bold text-slate-900 tabular-nums"
                />
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}

              {successMsg && (
                <div className="px-3.5 py-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 inline-flex items-center gap-2 w-full">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{successMsg}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <Send className="w-4 h-4" />
                {submitting ? 'Enviando...' : 'Enviar para o Painel ADM'}
              </button>
            </form>
          ) : (
            <div className="space-y-3">
              {loadingList ? (
                <p className="text-xs text-slate-500 text-center py-8">
                  Carregando seus relatos...
                </p>
              ) : myReports.length === 0 ? (
                <div className="text-center py-8 space-y-2">
                  <MessageSquarePlus className="w-8 h-8 text-slate-300 mx-auto" />
                  <p className="text-sm font-bold text-slate-700">
                    Nenhum relato enviado ainda
                  </p>
                  <p className="text-xs text-slate-500">
                    Quando você enviar um bug ou sugestão, o status aparece aqui.
                  </p>
                </div>
              ) : (
                myReports.map((r) => {
                  const st = STATUS_LABEL[r.status] || STATUS_LABEL.ABERTO;
                  return (
                    <article
                      key={r.reportId}
                      className="rounded-2xl border border-slate-200 p-4 space-y-2 bg-slate-50/60"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                            {CAT_LABEL[r.category]} · {formatDateBr(r.createdAt)}
                          </span>
                          <h3 className="text-sm font-extrabold text-slate-900 mt-0.5">
                            {r.title}
                          </h3>
                        </div>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-1 rounded-lg border shrink-0 ${st.className}`}
                        >
                          {st.label}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 whitespace-pre-wrap leading-relaxed">
                        {r.description}
                      </p>
                      {r.adminNote && (
                        <div className="rounded-xl bg-white border border-emerald-200 px-3 py-2 text-xs text-emerald-900">
                          <strong className="block text-[11px] uppercase text-emerald-700 mb-0.5">
                            Resposta do ADM
                          </strong>
                          {r.adminNote}
                        </div>
                      )}
                    </article>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
