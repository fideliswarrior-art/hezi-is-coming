import { useMemo, useState } from "react";
import { ArrowLeft, Check, ChevronLeft, ChevronRight, Flame, MapPin, Share2 } from "lucide-react";
import type { HeziUser } from "@/lib/hezi/store";
import { getSaoPauloParts } from "@/lib/hezi/dateUtils";
import { usePartnerStore } from "../services/partnerService";

interface ActivityModalProps {
  user: HeziUser;
  onClose: () => void;
  onShareFeedback?: (msg: string) => void;
}

const MONTH_NAMES = [
  "Janeiro",
  "Fevereiro",
  "Março",
  "Abril",
  "Maio",
  "Junho",
  "Julho",
  "Agosto",
  "Setembro",
  "Outubro",
  "Novembro",
  "Dezembro",
];

const WEEK_HEADERS = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

export function ActivityModal({ user, onClose, onShareFeedback }: ActivityModalProps) {
  const { partners = [], trainingCheckins = [] } = usePartnerStore();
  const { year: initYear, month: initMonth } = getSaoPauloParts();

  const [viewYear, setViewYear] = useState(initYear);
  const [viewMonth, setViewMonth] = useState(initMonth); // 1..12

  const partnerMap = useMemo(() => new Map(partners.map((p) => [p.id, p])), [partners]);

  // Apenas check-ins de TREINO confirmados do atleta
  const confirmedTrainings = useMemo(() => {
    return trainingCheckins
      .filter((c) => c.user_id === user.id && c.status === "confirmed")
      .sort((a, b) => b.session_date.localeCompare(a.session_date));
  }, [trainingCheckins, user.id]);

  const monthKey = `${viewYear}-${String(viewMonth).padStart(2, "0")}`;

  const monthTrainings = useMemo(
    () => confirmedTrainings.filter((c) => c.session_date.startsWith(monthKey)),
    [confirmedTrainings, monthKey],
  );

  const trainedDateSet = useMemo(
    () => new Set(monthTrainings.map((c) => c.session_date)),
    [monthTrainings],
  );

  const mostFrequentPartner = useMemo(() => {
    if (monthTrainings.length === 0) return null;
    const counts = new Map<string, number>();
    for (const c of monthTrainings) {
      counts.set(c.partner_id, (counts.get(c.partner_id) || 0) + 1);
    }
    let bestId = "";
    let bestCount = 0;
    for (const [pid, cnt] of counts.entries()) {
      if (cnt > bestCount) {
        bestId = pid;
        bestCount = cnt;
      }
    }
    return partnerMap.get(bestId)?.name || null;
  }, [monthTrainings, partnerMap]);

  // Monta semanas (Seg -> Dom) do mês selecionado
  const calendarWeeks = useMemo(() => {
    const firstDay = new Date(Date.UTC(viewYear, viewMonth - 1, 1));
    const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
    const startWeekdayMon0 = (firstDay.getUTCDay() + 6) % 7; // 0=Seg .. 6=Dom

    const cells: ({ day: number; dateKey: string } | null)[] = [];
    for (let i = 0; i < startWeekdayMon0; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        dateKey: `${monthKey}-${String(d).padStart(2, "0")}`,
      });
    }
    while (cells.length % 7 !== 0) cells.push(null);

    const weeks: ({ day: number; dateKey: string } | null)[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      weeks.push(cells.slice(i, i + 7));
    }
    return weeks;
  }, [viewYear, viewMonth, monthKey]);

  const changeMonth = (delta: number) => {
    let m = viewMonth + delta;
    let y = viewYear;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setViewYear(y);
    setViewMonth(m);
  };

  const handleShare = async () => {
    const text = `Minha Atividade na HEZI FAM · ${MONTH_NAMES[viewMonth - 1]} ${viewYear}: ${monthTrainings.length} treino(s) concluído(s) e ${user.of ?? 0} semana(s) de ofensiva!`;
    try {
      if (navigator.share) {
        await navigator.share({ title: "Minha Atividade HEZI FAM", text });
        return;
      }
      await navigator.clipboard?.writeText(text);
      onShareFeedback?.("Resumo de treinos copiado para compartilhar!");
    } catch {
      /* ignore cancel */
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#F8F9FA] overflow-y-auto pb-12">
      <div className="max-w-lg mx-auto p-4 space-y-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-xl bg-white border border-[#EAEBEF] flex items-center justify-center text-[#111317] hover:bg-gray-50"
            aria-label="Voltar"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <h2 className="font-extrabold text-base text-[#111317]">Minha Atividade</h2>
          <button
            type="button"
            onClick={handleShare}
            className="w-10 h-10 rounded-xl bg-white border border-[#EAEBEF] flex items-center justify-center text-[#111317] hover:border-[#FF5400]"
            aria-label="Compartilhar"
          >
            <Share2 className="w-4 h-4" />
          </button>
        </div>

        {/* Ofensiva em destaque */}
        <div className="bg-white border border-[#EAEBEF] rounded-2xl p-5 flex items-center justify-between shadow-xs">
          <div>
            <p className="text-[11px] font-extrabold uppercase text-[#6E7381]">
              Ofensiva Atual (Treinos)
            </p>
            <p className="n font-black text-3xl text-[#111317] mt-1">
              {user.of ?? 0}{" "}
              <span className="text-sm font-bold text-[#6E7381]">
                {(user.of ?? 0) === 1 ? "semana" : "semanas"}
              </span>
            </p>
          </div>
          <div className="w-12 h-12 rounded-2xl bg-[#FFF4EE] border border-[#FF5400]/30 flex items-center justify-center text-[#FF5400]">
            <Flame className="w-6 h-6" />
          </div>
        </div>

        {/* Navegador Mensal + Indicadores */}
        <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-4 shadow-xs">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => changeMonth(-1)}
              className="w-9 h-9 rounded-xl bg-[#F4F5F7] flex items-center justify-center text-[#111317]"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <p className="font-extrabold text-sm text-[#111317]">
              {MONTH_NAMES[viewMonth - 1]} de {viewYear}
            </p>
            <button
              type="button"
              onClick={() => changeMonth(1)}
              className="w-9 h-9 rounded-xl bg-[#F4F5F7] flex items-center justify-center text-[#111317]"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-[#F8F9FA] border border-[#EAEBEF] rounded-xl p-3">
              <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">
                Treinos no mês
              </p>
              <p className="n font-black text-xl text-[#FF5400] mt-0.5">
                {monthTrainings.length}
              </p>
            </div>
            <div className="bg-[#F8F9FA] border border-[#EAEBEF] rounded-xl p-3">
              <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">
                Projeto mais frequentado
              </p>
              <p className="font-extrabold text-xs text-[#111317] truncate mt-1 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-[#FF5400] shrink-0" />
                <span className="truncate">{mostFrequentPartner || "Nenhum treino"}</span>
              </p>
            </div>
          </div>

          {/* Calendário Semanal (Seg -> Dom) estilo TotalPass */}
          <div className="space-y-2 pt-1">
            <div className="grid grid-cols-7 text-center text-[10px] font-extrabold uppercase text-[#6E7381]">
              {WEEK_HEADERS.map((d) => (
                <span key={d}>{d}</span>
              ))}
            </div>

            <div className="space-y-1.5">
              {calendarWeeks.map((week, wIdx) => {
                const weekCompleted = week.some((c) => c && trainedDateSet.has(c.dateKey));
                return (
                <div
                  key={wIdx}
                  className={`grid grid-cols-7 items-center gap-0 rounded-full ${
                    weekCompleted ? "bg-[#FFF4EE] border border-[#FF5400]/20" : ""
                  }`}
                >
                  {week.map((cell, dIdx) => {
                    if (!cell) return <div key={`empty-${dIdx}`} className="h-9" />;
                    const trained = trainedDateSet.has(cell.dateKey);
                    const prevTrained =
                      dIdx > 0 && week[dIdx - 1]
                        ? trainedDateSet.has(week[dIdx - 1]!.dateKey)
                        : false;
                    const nextTrained =
                      dIdx < 6 && week[dIdx + 1]
                        ? trainedDateSet.has(week[dIdx + 1]!.dateKey)
                        : false;

                    const roundedClass =
                      trained && prevTrained && nextTrained
                        ? "rounded-none"
                        : trained && prevTrained
                          ? "rounded-r-full"
                          : trained && nextTrained
                            ? "rounded-l-full"
                            : "rounded-full";

                    return (
                      <div
                        key={cell.dateKey}
                        className={`h-9 flex items-center justify-center ${
                          trained ? `bg-[#FFF4EE] ${roundedClass}` : ""
                        }`}
                      >
                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-extrabold ${
                            trained
                              ? "bg-[#FF5400] text-white shadow-xs"
                              : "text-[#111317]"
                          }`}
                        >
                          {trained ? <Check className="w-4 h-4 stroke-[3]" /> : cell.day}
                        </div>
                      </div>
                    );
                  })}
                </div>
                );
              })}
            </div>
          </div>
        </div>

        {/* Histórico diário de treinos */}
        <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-2.5 shadow-xs">
          <h3 className="text-xs font-black uppercase text-[#111317]">
            Histórico Diário de Treinos ({monthTrainings.length})
          </h3>
          {monthTrainings.length === 0 ? (
            <p className="text-xs text-[#6E7381] py-3 text-center">
              Nenhum check-in de treino confirmado neste mês.
            </p>
          ) : (
            <div className="space-y-2">
              {monthTrainings.map((chk) => {
                const proj = partnerMap.get(chk.partner_id);
                const [yy, mm, dd] = chk.session_date.split("-");
                return (
                  <div
                    key={chk.id}
                    className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-xs"
                  >
                    <div>
                      <p className="font-extrabold text-[#111317]">
                        {proj?.name || "Projeto Parceiro"}
                      </p>
                      <p className="text-[11px] text-[#6E7381]">
                        {dd}/{mm}/{yy}
                      </p>
                    </div>
                    <span className="n font-black text-emerald-700">
                      {chk.gp_awarded > 0 ? `+${chk.gp_awarded} GP` : "Presença OK"}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
