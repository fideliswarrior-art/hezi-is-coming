import { useEffect, useState } from "react";
import { Calculator, Check, Sparkles, Trophy } from "lucide-react";
import {
  buildDefaultGpConfig,
  suggestPartnerGpConfig,
  validateGpConfig,
  type HeziPartner,
  type HeziPartnerGpConfig,
} from "@/lib/hezi/store";

interface PartnerGpConfigCardProps {
  partner: HeziPartner;
  onSave: (gpConfig: HeziPartnerGpConfig) => void;
  submitLabel?: string;
}

export function PartnerGpConfigCard({
  partner,
  onSave,
  submitLabel = "Salvar Hezi Pass do Parceiro",
}: PartnerGpConfigCardProps) {
  const [draft, setDraft] = useState<HeziPartnerGpConfig>(() =>
    validateGpConfig(partner.gpConfig || buildDefaultGpConfig()),
  );
  const [savedFeedback, setSavedFeedback] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  useEffect(() => {
    setDraft(validateGpConfig(partner.gpConfig || buildDefaultGpConfig()));
    setValidationError(null);
  }, [partner.id, partner.gpConfig]);

  const maxCheckins =
    Math.max(1, draft.weeklySessions) * Math.max(1, draft.seasonWeeks);
  const maxSeasonGp = maxCheckins * Math.max(1, draft.checkinGp);

  const handleAutoSuggest = () => {
    const suggested = suggestPartnerGpConfig({
      seasonId: draft.seasonId,
      studentsCount: draft.studentsCount,
      classesCount: draft.classesCount,
      weeklySessions: draft.weeklySessions,
      seasonWeeks: draft.seasonWeeks,
      checkinGp: draft.checkinGp,
      pickupGp: draft.pickupGp,
      existingTitles: draft.rewards.map((r) => r.title),
    });
    setDraft(suggested);
    setValidationError(null);
  };

  const handleSave = () => {
    if (draft.weeklySessions < 1 || draft.seasonWeeks < 1 || draft.checkinGp < 1) {
      setValidationError("Treinos/semana, semanas e GP por check-in devem ser >= 1.");
      return;
    }
    if (draft.pickupGp < 0) {
      setValidationError("GP de evento/pelada deve ser >= 0.");
      return;
    }
    for (let i = 0; i < draft.rewards.length; i++) {
      if (draft.rewards[i].targetGp < 1) {
        setValidationError(`A meta do Nível ${i + 1} deve ser maior que 0.`);
        return;
      }
      if (i > 0 && draft.rewards[i].targetGp <= draft.rewards[i - 1].targetGp) {
        setValidationError(
          `As metas precisam ser estritamente crescentes (Nível ${i + 1} deve ser maior que Nível ${i}).`,
        );
        return;
      }
    }
    const clean = validateGpConfig(draft);
    setDraft(clean);
    setValidationError(null);
    onSave(clean);
    setSavedFeedback(true);
    setTimeout(() => setSavedFeedback(false), 2500);
  };

  return (
    <div className="bg-[#FFF4EE] border border-[#FFD8C2] rounded-2xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div>
          <p className="text-xs font-black uppercase tracking-wider text-[#FF5400] flex items-center gap-1.5">
            <Trophy className="w-3.5 h-3.5" />
            Configuração & Calculador do Hezi Pass (GP)
          </p>
          <p className="text-[11px] text-[#6E7381] mt-0.5">
            Sem bônus 2x e sem teto semanal: todo treino confirmado credita{" "}
            <span className="font-bold text-[#111317]">{draft.checkinGp} GP</span>{" "}
            (máx. 1x/dia).
          </p>
        </div>
        <button
          type="button"
          onClick={handleAutoSuggest}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#111317] text-white text-[11px] font-bold hover:bg-[#1F242D] transition"
        >
          <Sparkles className="w-3.5 h-3.5 text-[#FF5400]" />
          Calcular Sugestão Automática
        </button>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <div>
          <label className="text-[10px] font-bold text-[#6E7381] block mb-1">
            Temporada (ID)
          </label>
          <input
            type="text"
            value={draft.seasonId}
            onChange={(e) => setDraft({ ...draft, seasonId: e.target.value })}
            placeholder="2026-T1"
            className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-[#6E7381] block mb-1">
            Qtd. Alunos
          </label>
          <input
            type="number"
            min={1}
            value={draft.studentsCount}
            onChange={(e) =>
              setDraft({ ...draft, studentsCount: Math.max(1, Number(e.target.value) || 1) })
            }
            className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-[#6E7381] block mb-1">
            Turmas
          </label>
          <input
            type="number"
            min={1}
            value={draft.classesCount}
            onChange={(e) =>
              setDraft({ ...draft, classesCount: Math.max(1, Number(e.target.value) || 1) })
            }
            className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-[#6E7381] block mb-1">
            Treinos / sem.
          </label>
          <input
            type="number"
            min={1}
            value={draft.weeklySessions}
            onChange={(e) =>
              setDraft({ ...draft, weeklySessions: Math.max(1, Number(e.target.value) || 1) })
            }
            className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-[#6E7381] block mb-1">
            Semanas temp.
          </label>
          <input
            type="number"
            min={1}
            value={draft.seasonWeeks}
            onChange={(e) =>
              setDraft({ ...draft, seasonWeeks: Math.max(1, Number(e.target.value) || 1) })
            }
            className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 text-[11px] text-[#6E7381] bg-white/80 rounded-xl px-3 py-2 border border-[#EAEBEF]">
        <Calculator className="w-3.5 h-3.5 text-[#FF5400] shrink-0" />
        <span>
          Teto real da temporada: <strong className="text-[#111317]">{maxCheckins} treinos</strong>{" "}
          (<strong className="text-[#111317]">{maxSeasonGp} GP</strong> com {draft.checkinGp} GP/treino).
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <div>
          <label className="text-[10px] font-bold text-[#6E7381] block mb-1">
            GP por Check-in de Treino
          </label>
          <input
            type="number"
            min={1}
            value={draft.checkinGp}
            onChange={(e) =>
              setDraft({ ...draft, checkinGp: Math.max(1, Number(e.target.value) || 1) })
            }
            className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
          />
        </div>
        <div>
          <label className="text-[10px] font-bold text-[#6E7381] block mb-1">
            GP por Evento / Pelada do Projeto
          </label>
          <input
            type="number"
            min={0}
            value={draft.pickupGp}
            onChange={(e) =>
              setDraft({ ...draft, pickupGp: Math.max(0, Number(e.target.value) || 0) })
            }
            className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">
          4 Marcos de Recompensa (Edição Livre · Ordem Crescente)
        </p>
        {draft.rewards.map((rw, idx) => (
          <div key={rw.id} className="grid grid-cols-[90px_1fr] gap-2 items-center">
            <div className="relative">
              <input
                type="number"
                min={1}
                value={rw.targetGp}
                onChange={(e) => {
                  const val = Math.max(1, Number(e.target.value) || 1);
                  setDraft({
                    ...draft,
                    rewards: draft.rewards.map((item, i) =>
                      i === idx ? { ...item, targetGp: val } : item,
                    ),
                  });
                }}
                className="w-full bg-white rounded-xl pl-2.5 pr-7 py-2 text-xs font-extrabold outline-none border border-[#EAEBEF]"
              />
              <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-[#6E7381]">
                GP
              </span>
            </div>
            <input
              type="text"
              value={rw.title}
              onChange={(e) => {
                const val = e.target.value;
                setDraft({
                  ...draft,
                  rewards: draft.rewards.map((item, i) =>
                    i === idx ? { ...item, title: val } : item,
                  ),
                });
              }}
              placeholder={`Prêmio Nível ${idx + 1}`}
              className="w-full bg-white rounded-xl px-2.5 py-2 text-xs font-semibold outline-none border border-[#EAEBEF]"
            />
          </div>
        ))}
      </div>

      {validationError && (
        <p className="text-[11px] font-bold text-[#EF4444]">{validationError}</p>
      )}

      <div className="flex items-center justify-end gap-2">
        {savedFeedback && (
          <span className="text-[11px] font-bold text-[#047857] flex items-center gap-1">
            <Check className="w-3.5 h-3.5" /> Configuração salva!
          </span>
        )}
        <button
          type="button"
          onClick={handleSave}
          className="px-4 py-2 rounded-xl bg-[#FF5400] text-white text-xs font-extrabold hover:bg-[#E04A00] transition"
        >
          {submitLabel}
        </button>
      </div>
    </div>
  );
}
