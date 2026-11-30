import { Calendar, CheckCircle2, Clock, MapPin } from "lucide-react";
import { useHeziPlatform, type HeziUser } from "@/lib/hezi/store";
import { usePartnerStore } from "../services/partnerService";

import { getSaoPauloParts } from "@/lib/hezi/dateUtils";

export function TodayTrainingCard({ me }: { me: HeziUser | null }) {
  const heziPartners = useHeziPlatform((s) => s.partners);
  const { partners, trainingSlots = [], trainingCheckins = [], requestTrainingCheckin } =
    usePartnerStore();

  const partnerId = me?.basePartnerId || me?.base_partner_id;
  if (!me || !partnerId) return null;

  const heziPartner = heziPartners.find((p) => p.id === partnerId);
  const legacyPartner = partners.find((p) => p.id === partnerId);
  const partnerName = heziPartner?.name || legacyPartner?.name;
  if (!partnerName) return null;

  const partnerAddress = heziPartner?.address || legacyPartner?.address || "Quadra do Projeto";
  const partnerCoach = heziPartner?.coachDisplayName || legacyPartner?.coach_display_name;

  const effectiveSlots =
    trainingSlots.filter((sl) => sl.partner_id === partnerId).length > 0
      ? trainingSlots.filter((sl) => sl.partner_id === partnerId)
      : (heziPartner?.trainingSlots || []).map((sl) => ({
          ...sl,
          partner_id: partnerId,
          is_active: sl.is_active !== false,
        }));

  const now = new Date();
  const sp = getSaoPauloParts(now);
  const todayStr = sp.dateKey;
  const spTimeParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).formatToParts(now);
  const spHour = Number(spTimeParts.find((p) => p.type === "hour")?.value || 0) % 24;
  const spMinute = Number(spTimeParts.find((p) => p.type === "minute")?.value || 0);
  const nowMinutes = spHour * 60 + spMinute;
  const spWeekday = new Date(`${todayStr}T12:00:00Z`).getUTCDay();

  const toMinutes = (hhmm: string) => {
    const [h, m] = hhmm.split(":").map(Number);
    return (h || 0) * 60 + (m || 0);
  };

  const enrolledIds = me.enrolledSlotIds;
  const todaySlots = effectiveSlots.filter(
    (sl) =>
      sl.partner_id === partnerId &&
      sl.is_active &&
      sl.weekday === spWeekday &&
      (!enrolledIds || enrolledIds.length === 0 || enrolledIds.includes(sl.id)),
  );

  const checkin = trainingCheckins.find(
    (c) => c.partner_id === partnerId && c.user_id === me.id && c.session_date === todayStr,
  );

  const todaySlot =
    todaySlots.find((sl) => {
      const startMin = toMinutes(sl.start_time);
      const endMin = toMinutes(sl.end_time);
      return nowMinutes >= startMin - 30 && nowMinutes <= endMin;
    }) || (checkin ? todaySlots.find((sl) => sl.id === checkin.slot_id) || todaySlots[0] : undefined);

  if (!todaySlot) return null;

  return (
    <div className="rounded-2xl border-2 border-[#FF5500] bg-white p-4 shadow-sm space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 bg-[#FF5500] text-white text-[10px] font-extrabold uppercase tracking-wider px-2.5 py-1 rounded-full">
          <Calendar className="w-3 h-3" />
          TREINO HOJE · {partnerName}
        </span>
        <span className="text-xs font-extrabold text-[#111317]">
          {todaySlot.start_time.slice(0, 5)} – {todaySlot.end_time.slice(0, 5)}
        </span>
      </div>

      <div className="space-y-1 text-xs text-[#6E7381]">
        <p className="font-extrabold text-sm text-[#111317]">{todaySlot.title}</p>
        <p className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#FF5500] shrink-0" />
          <span>
            {partnerAddress}
            {partnerCoach ? ` · Prof. ${partnerCoach}` : ""}
          </span>
        </p>
      </div>

      {!checkin ? (
        <button
          type="button"
          onClick={() =>
            requestTrainingCheckin({
              partner_id: partnerId,
              slot_id: todaySlot.id,
              user_id: me.id,
              session_date: todayStr,
            })
          }
          className="w-full min-h-[44px] rounded-xl bg-[#FF5500] hover:bg-[#e04b00] text-white font-extrabold text-xs uppercase tracking-wider transition active:scale-95"
        >
          FAZER CHECK-IN NO TREINO
        </button>
      ) : checkin.status === "pending" ? (
        <div className="w-full rounded-xl bg-amber-50 border border-amber-200 text-amber-800 font-extrabold text-xs px-3 py-2.5 flex items-center justify-center gap-2">
          <Clock className="w-4 h-4 shrink-0" />
          CHECK-IN ENVIADO · AGUARDANDO PROFESSOR
        </div>
      ) : checkin.status === "confirmed" ? (
        <div className="w-full rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 font-extrabold text-xs px-3 py-2.5 flex items-center justify-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          PRESENÇA CONFIRMADA (+{checkin.gp_awarded} GP)
        </div>
      ) : null}
    </div>
  );
}
