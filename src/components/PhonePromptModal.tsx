import React, { useState } from 'react';
import { CheckCircle2, Phone, ShieldCheck, X } from 'lucide-react';
import { User } from 'firebase/auth';
import {
  formatBrazilianPhone,
  isValidBrazilianPhone,
  saveUserPhoneContact,
} from '../lib/firebase';

interface PhonePromptModalProps {
  open: boolean;
  user: User | null;
  displayName: string;
  userCode: string;
  favoriteClubName?: string;
  initialPhone?: string;
  isEditing?: boolean;
  onSaved: (phone: string) => void;
  onDismiss: () => void;
}

export const PhonePromptModal: React.FC<PhonePromptModalProps> = ({
  open,
  user,
  displayName,
  userCode,
  favoriteClubName = '',
  initialPhone = '',
  isEditing = false,
  onSaved,
  onDismiss,
}) => {
  const [phone, setPhone] = useState(formatBrazilianPhone(initialPhone));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  if (!open || !user) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!isValidBrazilianPhone(phone)) {
      setError('Digite um número válido com DDD (ex: (11) 99999-9999).');
      return;
    }
    setSaving(true);
    try {
      const saved = await saveUserPhoneContact(user, {
        displayName,
        userCode,
        phone,
        favoriteClubName,
      });
      setDone(true);
      onSaved(saved.phone);
      window.setTimeout(() => {
        setDone(false);
        onDismiss();
      }, 900);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Não foi possível salvar seu número agora.'
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cadastro de WhatsApp"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200 shadow-2xl overflow-hidden">
        <div className="px-6 py-5 bg-gradient-to-r from-[#0A1F14] to-[#0D2B1C] text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#16EE68]/15 border border-[#16EE68]/35 flex items-center justify-center shrink-0">
              <Phone className="w-5 h-5 text-[#16EE68]" />
            </div>
            <div>
              <h2 className="text-lg font-extrabold leading-tight">
                {isEditing ? 'Atualizar seu WhatsApp' : 'Informe seu WhatsApp'}
              </h2>
              <p className="text-xs text-emerald-100/80 mt-0.5">
                Para avisos de torneios, premiação e contato com o ADM.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fechar"
            className="min-w-[40px] min-h-[40px] rounded-xl bg-white/10 hover:bg-white/20 inline-flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {done ? (
            <div className="py-6 flex flex-col items-center text-center gap-2">
              <CheckCircle2 className="w-12 h-12 text-emerald-600" />
              <p className="text-base font-extrabold text-slate-900">
                Número salvo com sucesso!
              </p>
              <p className="text-xs text-slate-500">{phone}</p>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="cm-phone-input"
                  className="block text-xs font-bold text-slate-700 mb-1.5"
                >
                  Número de Telefone / WhatsApp (com DDD)
                </label>
                <input
                  id="cm-phone-input"
                  type="tel"
                  inputMode="tel"
                  autoFocus
                  placeholder="(11) 99999-9999"
                  value={phone}
                  onChange={(e) => {
                    setError(null);
                    setPhone(formatBrazilianPhone(e.target.value));
                  }}
                  className="w-full min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 focus:border-emerald-600 focus:ring-2 focus:ring-emerald-600/20 outline-none text-base font-mono font-bold text-slate-900 tabular-nums"
                />
              </div>

              <div className="flex items-start gap-2 rounded-xl bg-slate-50 border border-slate-200/80 p-3 text-xs text-slate-600">
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>
                  Seu número fica protegido e visível apenas para você e para a
                  administração do CopaManager.
                </span>
              </div>

              {error && (
                <div className="px-3.5 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                  {error}
                </div>
              )}

              <div className="flex items-center gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={onDismiss}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-600 whitespace-nowrap"
                >
                  {isEditing ? 'Cancelar' : 'Agora não'}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 min-h-[44px] px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-sm font-extrabold transition-colors whitespace-nowrap"
                >
                  {saving ? 'Salvando...' : 'Salvar Número'}
                </button>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
};
