import React, { useEffect, useState } from 'react';
import { User } from 'firebase/auth';
import { CheckCircle2, ClipboardList, Instagram, Phone, ShieldCheck, Trophy, User as UserIcon, X } from 'lucide-react';
import {
  RemoteRoomDoc,
  formatBrazilianPhone,
  getMyPlayerRegistration,
  isValidBrazilianPhone,
  normalizeInstagramHandle,
  savePlayerRegistration,
} from '../lib/firebase';
import { PlayerRegistrationDoc } from '../types/game';

interface JoinRegistrationModalProps {
  open: boolean;
  user: User;
  room: RemoteRoomDoc | null;
  defaultName: string;
  defaultPhone?: string;
  userCode: string;
  onCancel: () => void;
  onSubmitted: (room: RemoteRoomDoc, registration: PlayerRegistrationDoc) => void;
}

export const JoinRegistrationModal: React.FC<JoinRegistrationModalProps> = ({
  open,
  user,
  room,
  defaultName,
  defaultPhone,
  userCode,
  onCancel,
  onSubmitted,
}) => {
  const [displayName, setDisplayName] = useState(defaultName || '');
  const [age, setAge] = useState('');
  const [whatsapp, setWhatsapp] = useState(defaultPhone ? formatBrazilianPhone(defaultPhone) : '');
  const [instagram, setInstagram] = useState('');
  const [loadingPrev, setLoadingPrev] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !user || !room) return;
    setError(null);
    setLoadingPrev(true);
    let cancelled = false;
    void getMyPlayerRegistration(user.uid)
      .then((prev) => {
        if (cancelled) return;
        if (prev) {
          setDisplayName(prev.displayName || defaultName || '');
          setAge(prev.age ? String(prev.age) : '');
          setWhatsapp(prev.whatsapp ? formatBrazilianPhone(prev.whatsapp) : defaultPhone ? formatBrazilianPhone(defaultPhone) : '');
          setInstagram(prev.instagram || '');
        } else {
          setDisplayName(defaultName || user.displayName || '');
          setWhatsapp(defaultPhone ? formatBrazilianPhone(defaultPhone) : '');
          setAge('');
          setInstagram('');
        }
      })
      .finally(() => {
        if (!cancelled) setLoadingPrev(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, user, room, defaultName, defaultPhone]);

  if (!open || !room) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanName = displayName.trim();
    if (cleanName.length < 2) {
      setError('Digite seu nome completo.');
      return;
    }
    const parsedAge = Math.round(Number(age));
    if (!Number.isFinite(parsedAge) || parsedAge < 10 || parsedAge > 99) {
      setError('Informe uma idade válida (entre 10 e 99 anos).');
      return;
    }
    const formattedPhone = formatBrazilianPhone(whatsapp);
    if (!isValidBrazilianPhone(formattedPhone)) {
      setError('Informe um número de WhatsApp válido com DDD (ex: (11) 99999-9999).');
      return;
    }
    const normalizedIg = normalizeInstagramHandle(instagram);
    if (normalizedIg.length < 2) {
      setError('Informe seu usuário do Instagram (ex: @seuinstagram).');
      return;
    }

    setSubmitting(true);
    try {
      const saved = await savePlayerRegistration(user, {
        displayName: cleanName,
        age: parsedAge,
        whatsapp: formattedPhone,
        instagram: normalizedIg,
        userCode,
        room,
      });
      onSubmitted(room, saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível salvar sua inscrição.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="join-reg-title"
    >
      <div className="w-full max-w-lg rounded-3xl bg-[#0E1512] border border-emerald-400/35 text-white shadow-2xl overflow-hidden">
        {/* Top Banner */}
        <div className="px-6 pt-5 pb-4 bg-gradient-to-r from-[#0B1114] to-[#12261C] border-b border-white/10 flex items-start justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#16EE68]">
              <ClipboardList className="w-3.5 h-3.5" />
              Ficha de Inscrição
            </p>
            <h3 id="join-reg-title" className="text-xl font-extrabold leading-tight truncate">
              {room.name}
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-[11px] text-slate-300">
              <span className="font-mono font-bold text-amber-300">Código: {room.inviteCode}</span>
              {room.isPrizeEvent && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1 text-[#16EE68] font-bold">
                    <Trophy className="w-3 h-3" />
                    Brasileirão → Champions
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            aria-label="Fechar ficha"
            className="min-h-[38px] min-w-[38px] rounded-xl bg-white/10 hover:bg-white/15 flex items-center justify-center text-slate-200 shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          <p className="text-xs text-slate-300 leading-relaxed">
            Antes de entrar na sala, preencha seus dados na planilha do campeonato para identificação e contato caso você chegue à Champions ou ganhe o prêmio.
          </p>

          {loadingPrev && (
            <p className="text-xs text-emerald-300">Carregando seus dados anteriores...</p>
          )}

          {error && (
            <div className="rounded-xl border border-rose-400/40 bg-rose-500/15 px-3.5 py-2.5 text-xs font-semibold text-rose-200">
              {error}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3.5">
            <div className="sm:col-span-8">
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                Nome Completo
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ex: Gustavo Silva"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#16EE68] text-sm text-white outline-none placeholder:text-slate-500"
                />
              </div>
            </div>

            <div className="sm:col-span-4">
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                Idade
              </label>
              <input
                type="number"
                required
                min={10}
                max={99}
                inputMode="numeric"
                value={age}
                onChange={(e) => setAge(e.target.value)}
                placeholder="Ex: 21"
                className="w-full min-h-[44px] px-3.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#16EE68] text-sm font-mono font-bold text-white outline-none placeholder:text-slate-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                WhatsApp (com DDD)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  inputMode="tel"
                  maxLength={20}
                  value={whatsapp}
                  onChange={(e) => setWhatsapp(formatBrazilianPhone(e.target.value))}
                  placeholder="(11) 99999-9999"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#16EE68] text-sm font-mono text-white outline-none placeholder:text-slate-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-200 mb-1.5">
                Instagram
              </label>
              <div className="relative">
                <Instagram className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  maxLength={40}
                  value={instagram}
                  onChange={(e) => setInstagram(e.target.value)}
                  onBlur={() => {
                    if (instagram.trim()) setInstagram(normalizeInstagramHandle(instagram));
                  }}
                  placeholder="@seuinstagram"
                  className="w-full min-h-[44px] pl-10 pr-3.5 rounded-xl bg-white/5 border border-white/15 focus:border-[#16EE68] text-sm text-white outline-none placeholder:text-slate-500"
                />
              </div>
            </div>
          </div>

          <p className="flex items-center gap-1.5 text-[11px] text-slate-400">
            <ShieldCheck className="w-3.5 h-3.5 text-[#16EE68] shrink-0" />
            Seus dados ficam visíveis somente para você e para o administrador do evento.
          </p>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onCancel}
              className="min-h-[44px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-slate-200"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={submitting || loadingPrev}
              className="flex-1 sm:flex-none min-h-[44px] px-6 rounded-xl bg-[#16EE68] hover:bg-[#14d45d] disabled:opacity-60 text-slate-950 text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 className="w-4 h-4" />
              {submitting ? 'Confirmando...' : 'Salvar e Entrar na Sala'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
