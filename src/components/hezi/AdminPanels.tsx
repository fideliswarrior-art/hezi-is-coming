import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { CombineV2Evaluator } from "@/components/hezi/CombineV2Evaluator";
import { AdminPartnersTab } from "@/features/partners/components/AdminPartnersTab";
import { usePartnerStore } from "@/features/partners/services/partnerService";
import {
  Home as HomeIcon,
  Dribbble,
  ClipboardList,
  ShieldAlert,
  UserCheck,
  Sparkles,
  CheckCircle2,
  Lock,
  Plus,
  Minus,
  Trash2,
  X,
  MessageCircle,
  Trophy,
  Flame,
  Zap,
  ChevronDown,
  ChevronUp,
  Timer,
  Users,
  Database,
  RefreshCw,
  Download,
  LogIn,
  UserPlus,
  Star,
  Award,
  Shirt,
  LogOut,
  Bell,
  Settings,
  UserCog,
  UsersRound,
  Radio,
  Mail,
  KeyRound,
  Camera,
  DoorOpen,
  Calendar,
  Pencil,
  Eye,
  EyeOff,
} from "lucide-react";
import {
  LOGO,
  wa,
  HEZI_WHATSAPP_DISPLAY,
  CATS,
  W,
  BN,
  BE,
  THR,
  PASS,
  nano,
  ovr,
  sessao,
  calcMiniOvr,
  baseSub,
  mkR,
  B0,
  useHeziPlatform,
  useHeziSession,
  isEventRollingNow,
  formatTimeHHMM,
  isActiveSubscriber,
  getEventEntryPoints,
  getBrazilDateKey,
  getUserSeasonGp,
  recomputeGpByPartner,
  computeServerOvrEvaluation,
  computeServerOvrV2Evaluation,
  createEmptyOvrV2Raw,
  type OvrV2Raw,
  type OvrV2MissPattern,
  PARTNER_PACKAGE_PRESETS,
  type CatKey,
  type NanoKey,
  type HeziUser,
  type HeziEventItem,
  type HeziNotification,
  type HeziPartner,
  type PartnerModules,
  type PartnerPackageTier,
} from "@/lib/hezi/store";
import { PartnerGpConfigCard } from "@/components/hezi/PartnerGpConfigCard";
import {
  usePelada,
  getPlayerPeladaStatus,
  currentDurationMs,
  computeElapsed,
  getMaxTeamSize,
} from "@/lib/pelada/store";
import { useRealtimeSync } from "@/lib/hezi/sync";
import { getSaoPauloParts } from "@/lib/hezi/dateUtils";
import { matchesExactUserQuery } from "@/lib/hezi/userSearch";
import { CourtMasterOrganizer, useTick } from "@/routes/pelada";
import { RadarHabilidades } from "@/components/hezi/RadarHabilidades";
import { AssinantePage } from "@/components/hezi/AssinantePage";
import type { AppContextProps, AppTab, StaffSubTabKey } from "@/components/hezi/types";
import { C, OB, btBase, Btn, Chip, Hd } from "@/components/hezi/shared";
import { Av, GRN, RED } from "@/routes/index";

interface DbStatusSummaryClient {
  [key: string]: any;
}
import { sanitizeUsername } from "./AuthComponents";
import { Painel } from "./PlayerProfile";

export function Step({ v, set }: { v: number; set: (val: number) => void }) {
  const [misses, setMisses] = useState(0);
  const total = v + misses;

  return (
    <div className="flex flex-col items-end gap-1.5">
      <div className="flex items-center gap-2">
        {(v > 0 || misses > 0) && (
          <button
            type="button"
            onClick={() => {
              set(0);
              setMisses(0);
            }}
            className="text-[10px] font-bold text-[#6E7381] hover:text-[#111317] px-1.5 py-0.5 rounded bg-[#F4F5F7] transition"
            title="Zerar contador"
          >
            Zerar
          </button>
        )}
        <span className="n font-extrabold text-sm text-[#111317]">
          {v}
          <span className="text-xs text-[#6E7381]">/20</span>
        </span>
      </div>
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => {
            if (total < 20) set(Math.min(20, v + 1));
          }}
          disabled={total >= 20}
          className="min-w-[48px] h-11 px-3 rounded-xl bg-[#10B981] hover:bg-[#059669] disabled:opacity-50 text-white font-extrabold text-base flex items-center justify-center active:scale-90 transition shadow-xs"
          aria-label="Acertou"
        >
          {v}
        </button>
        <button
          type="button"
          onClick={() => {
            if (total < 20) setMisses((m) => m + 1);
          }}
          disabled={total >= 20}
          className="min-w-[48px] h-11 px-3 rounded-xl bg-[#EF4444] hover:bg-[#DC2626] disabled:opacity-50 text-white font-extrabold text-base flex items-center justify-center active:scale-90 transition shadow-xs"
          aria-label="Errou"
        >
          {misses}
        </button>
      </div>
    </div>
  );
}

export function Avaliar({
  S,
  filterPartnerId,
  preselectedStudentId,
}: {
  S: AppContextProps;
  filterPartnerId?: string;
  preselectedStudentId?: number;
}) {
  const { partners, trainingCheckins, registrations, circuits, subEvents } = usePartnerStore();
  const activePartner = filterPartnerId ? partners.find((p) => p.id === filterPartnerId) : undefined;
  const thirtyDaysAgoMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const partnerCircuitIds = new Set(
    filterPartnerId ? circuits.filter((c) => c.partner_id === filterPartnerId).map((c) => c.id) : [],
  );
  const partnerSubEventDateById = new Map(
    subEvents.filter((se) => partnerCircuitIds.has(se.circuit_id)).map((se) => [se.id, se.end_date || se.start_date]),
  );

  const [adHocQuery, setAdHocQuery] = useState("");
  const [adHocUserId, setAdHocUserId] = useState<number | null>(null);
  const adHocMatch =
    filterPartnerId && adHocQuery.trim().length >= 2
      ? S.users.find((x) => x.st !== "ex_aluno" && matchesExactUserQuery(x, adHocQuery))
      : undefined;
  const adHocSelected =
    filterPartnerId && adHocUserId
      ? S.users.find((x) => x.id === adHocUserId && x.st !== "ex_aluno")
      : undefined;
  const baseEligibleIds = new Set(
    S.users
      .filter((x) => {
        if (x.st === "ex_aluno") return false;
        if (filterPartnerId) {
          const linked = x.basePartnerId === filterPartnerId || x.base_partner_id === filterPartnerId;
          const regularOrActive = x.enrollment_status === "regular" || x.st === "ativo";
          const isRegularMember = linked && regularOrActive;
          const hasRecentTrainingCheckin = trainingCheckins.some(
            (c) =>
              c.partner_id === filterPartnerId &&
              c.user_id === x.id &&
              c.status === "confirmed" &&
              new Date(c.confirmed_at || c.session_date || c.created_at).getTime() >= thirtyDaysAgoMs,
          );
          const hasRecentEventCheckin = registrations.some(
            (r) =>
              Boolean(partnerSubEventDateById.get(r.sub_event_id)) &&
              new Date(partnerSubEventDateById.get(r.sub_event_id) || 0).getTime() >= thirtyDaysAgoMs &&
              ((r.user_id === x.id && r.checked_in) || (r.roster_checkins || []).some((rc) => rc.user_id === x.id && rc.checked_in)),
          );
          return isRegularMember || hasRecentTrainingCheckin || hasRecentEventCheckin;
        }
        return x.tipo === "aluno";
      })
      .map((x) => x.id),
  );
  const al = S.users.filter((x) => baseEligibleIds.has(x.id) || x.id === adHocSelected?.id);

  const getPartnerDraft = (target?: HeziUser) => {
    if (!target?.evalDraft) return null;
    if (filterPartnerId && target.evalDraft.partnerId !== filterPartnerId) return null;
    return target.evalDraft;
  };

  const [id, setId] = useState<number>(preselectedStudentId ?? al[0]?.id ?? 1);
  const [expandedEvalId, setExpandedEvalId] = useState<string | null>(null);
  const ci = "Combine v2";
  const u = al.find((x) => x.id === id) || al[0];
  const isAdHocSelected = Boolean(filterPartnerId && u?.id && !baseEligibleIds.has(u.id));
  const uDraft = getPartnerDraft(u);

  const [rawV2, setRawV2] = useState<OvrV2Raw>(() =>
    uDraft?.rawV2 ? { ...createEmptyOvrV2Raw(), ...uDraft.rawV2 } : createEmptyOvrV2Raw(),
  );
  const [missPattern, setMissPattern] = useState<OvrV2MissPattern>(
    () => uDraft?.missPattern || {},
  );
  const [r, setR] = useState<Record<NanoKey, number>>(() =>
    uDraft?.r
      ? { ...(uDraft.r as Record<NanoKey, number>) }
      : u?.r
        ? { ...u.r }
        : mkR(baseSub),
  );
  const [touchedR, setTouchedR] = useState<Partial<Record<NanoKey, boolean>>>({});
  const [nt, setNt] = useState<string>(() => uDraft?.nota || "");

  const selectStudent = (newId: number) => {
    setId(newId);
    const target = al.find((x) => x.id === newId);
    const draft = getPartnerDraft(target);
    if (draft?.rawV2) {
      setRawV2({ ...createEmptyOvrV2Raw(), ...draft.rawV2 });
      setMissPattern(draft.missPattern || {});
      setNt(draft.nota || "");
      return;
    }
    const targetLatest = target?.evalHistory?.[0];
    const targetLatestMs =
      typeof targetLatest?.timestamp === "number" ? targetLatest.timestamp : 0;
    const targetIn24h = Boolean(
      targetLatest &&
        targetLatest.version === 2 &&
        targetLatest.rawV2 &&
        targetLatestMs > 0 &&
        Date.now() - targetLatestMs <= 24 * 60 * 60 * 1000 &&
        (!filterPartnerId || targetLatest.partnerId === filterPartnerId),
    );
    if (targetIn24h && targetLatest?.rawV2) {
      setRawV2({ ...createEmptyOvrV2Raw(), ...targetLatest.rawV2 });
      setMissPattern(targetLatest.missPattern || {});
      setNt(targetLatest.nota || "");
    } else {
      setRawV2(createEmptyOvrV2Raw());
      setMissPattern({});
      setNt("");
    }
    setTouchedR({});
  };

  useEffect(() => {
    if (typeof preselectedStudentId === "number" && preselectedStudentId !== id) {
      selectStudent(preselectedStudentId);
    }
  }, [preselectedStudentId]);

  if (!u) {
    return filterPartnerId ? (
      <div className={C + " p-6 text-center space-y-2"}>
        <p className="text-sm font-extrabold text-[#111317]">
          Nenhum atleta elegível encontrado
        </p>
        <p className="text-xs text-[#6E7381]">
          Vincule alunos regulares ou confirme check-ins em treinos/eventos nos últimos 30 dias para liberar a avaliação técnica (/20).
        </p>
      </div>
    ) : null;
  }

  const getEvalMs = (ev: NonNullable<HeziUser["evalHistory"]>[number]) => {
    if (ev.timestamp) {
      const t = new Date(ev.timestamp).getTime();
      if (!Number.isNaN(t)) return t;
    }
    const parts = ev.date.split("/");
    if (parts.length === 3) {
      const t = new Date(Number(parts[2]), Number(parts[1]) - 1, Number(parts[0])).getTime();
      if (!Number.isNaN(t)) return t;
    }
    return 0;
  };

  const latestEval = (u.evalHistory || [])[0];
  const latestMs = latestEval ? getEvalMs(latestEval) : 0;
  const isWithin24hSamePartner = Boolean(
    latestEval &&
      latestMs > 0 &&
      Date.now() - latestMs <= 24 * 60 * 60 * 1000 &&
      (!filterPartnerId || latestEval.partnerId === filterPartnerId),
  );
  const nowSp = getSaoPauloParts(new Date());
  const latestSp = latestMs > 0 ? getSaoPauloParts(new Date(latestMs)) : null;
  const sameMonth = Boolean(latestSp && latestSp.monthKey === nowSp.monthKey);
  const daysSinceLatest = latestMs > 0 ? (Date.now() - latestMs) / (1000 * 60 * 60 * 24) : 999;
  const isLockedThisCycle = Boolean(!isWithin24hSamePartner && latestEval && (sameMonth || daysSinceLatest < 14));

  const currentSub = isWithin24hSamePartner && latestEval?.previousSub
    ? latestEval.previousSub
    : (u.sub || baseSub);
  const currentBd = u.bd || B0();

  const isFirstEvalForPreview =
    !u.evalHistory ||
    u.evalHistory.length === 0 ||
    (isWithin24hSamePartner && u.evalHistory.length === 1);

  const evalPreview = computeServerOvrV2Evaluation(u, rawV2, {
    missPattern,
    dominantHand: u.dominantHand || "destro",
    nota: nt,
    cycle: ci,
    isFirstEvaluation: isFirstEvalForPreview,
    baseSubOverride: currentSub,
  });
  const prevOvr = evalPreview.prevOvr;
  const previewSub = evalPreview.nextSub;
  const nextOvr = evalPreview.nextOvr;

  const go = async () => {
    const hasAnyV2Input = [
      rawV2.t1_verticalJumpCm,
      rawV2.t2_sprint34Sec,
      rawV2.t3_laneAgilitySec,
      rawV2.t4_slalomSec,
      rawV2.t5_finishRight,
      rawV2.t5_finishLeft,
      rawV2.t6_passRight,
      rawV2.t6_passLeft,
      rawV2.t7_readReact,
      rawV2.t8_midRange,
      rawV2.t9_threePt,
      rawV2.t10_freeThrow,
    ].some((v) => typeof v === "number" && Number.isFinite(v));

    if (!hasAnyV2Input) {
      S.say("Preencha pelo menos 1 dos 10 testes antes de processar a avaliação.");
      return;
    }

    if (filterPartnerId) {
      try {
        const resp = await fetch("/api/hezi/ovr/evaluate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            userId: u.id,
            partnerId: filterPartnerId,
            version: 2,
            rawV2,
            missPattern,
            dominantHand: u.dominantHand || "destro",
            nota: nt.trim() || u.nota || "",
            cycle: ci,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as {
          ok?: boolean;
          error?: string;
          prevOvr?: number;
          nextOvr?: number;
          user?: Partial<HeziUser>;
        };
        if (!resp.ok || !data.ok || !data.user) {
          S.say(`Erro ao salvar avaliação (${data.error || resp.status}).`);
          return;
        }
        S.upd(u.id, data.user);
        S.say(
          `Avaliação Combine v2 salva! ${u.nome}: OVR ${data.prevOvr ?? prevOvr} → ${data.nextOvr ?? nextOvr}`,
        );
        setNt("");
        return;
      } catch {
        S.say("Erro de conexão ao salvar avaliação no servidor.");
        return;
      }
    }

    if (isLockedThisCycle) {
      S.say("Este atleta já foi avaliado neste ciclo mensal (trava de 1x/mês e mínimo 14 dias).");
      return;
    }

    const basePartnerLabel = activePartner?.name || "Hezi Skills";
    const partnerLabel = isAdHocSelected ? `${basePartnerLabel} · Avaliação Avulsa` : basePartnerLabel;
    const newEvalEntry = {
      ...evalPreview.evalEntry,
      id: isWithin24hSamePartner && latestEval ? latestEval.id : evalPreview.evalEntry.id,
      partnerId: filterPartnerId,
      partnerName: partnerLabel,
      timestamp: isWithin24hSamePartner && latestEval?.timestamp ? latestEval.timestamp : Date.now(),
    };

    S.upd(u.id, {
      sub: evalPreview.nextSub,
      bd: evalPreview.nextBd,
      ev: { d: evalPreview.evalDate, c: ci },
      nota: nt.trim() || u.nota,
      evalHistory: isWithin24hSamePartner && latestEval
        ? [newEvalEntry, ...(u.evalHistory || []).slice(1)]
        : [newEvalEntry, ...(u.evalHistory || [])],
      evalDraft: undefined,
    });
    S.say(
      isWithin24hSamePartner
        ? `Avaliação corrigida (janela 24h)! ${u.nome}: OVR ${prevOvr} → ${nextOvr}`
        : `Avaliação Combine v2 salva! ${u.nome}: OVR ${prevOvr} → ${nextOvr}`,
    );
    setNt("");
  };

  const saveDraft = () => {
    const updatedAt = new Date().toLocaleDateString("pt-BR");
    S.upd(u.id, {
      evalDraft: {
        partnerId: filterPartnerId,
        version: 2,
        rawV2: { ...rawV2 },
        missPattern: { ...missPattern },
        dominantHand: u.dominantHand || "destro",
        nota: nt.trim(),
        updatedAt,
      },
    });
    S.say(`Avaliação Combine v2 salva em andamento para ${u.nome}.`);
  };

  return (
    <div className="space-y-4">
      <div className={C + " p-3.5 space-y-3"}>
        <label className="block text-xs font-extrabold uppercase tracking-wider text-[#6E7381]">
          Selecionar Atleta ({activePartner?.name || "Hezi Skills"})
        </label>
        <select
          value={id}
          onChange={(e) => selectStudent(+e.target.value)}
          className="w-full bg-[#F4F5F7] border border-[#EAEBEF] rounded-xl px-4 py-3 font-extrabold text-sm text-[#111317] outline-none"
        >
          {al.map((a) => (
            <option key={a.id} value={a.id}>
              {a.nome}{a.pos ? ` (${a.pos})` : ""} — OVR {ovr(a.sub || baseSub)}
              {getPartnerDraft(a) ? " (Em andamento)" : ""}{!baseEligibleIds.has(a.id) ? " · Avaliação Avulsa" : ""}
            </option>
          ))}
        </select>

        {filterPartnerId && (
          <div className="pt-1 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E7381]">
                Avaliação Avulsa / Combine (atleta externo)
              </span>
              {isAdHocSelected && (
                <button
                  type="button"
                  onClick={() => {
                    setAdHocUserId(null);
                    setAdHocQuery("");
                    if (al[0] && al[0].id !== u.id) selectStudent(al[0].id);
                  }}
                  className="text-[11px] font-bold text-[#EF4444] hover:underline"
                >
                  Limpar avulso
                </button>
              )}
            </div>
            <input
              value={adHocQuery}
              onChange={(e) => setAdHocQuery(e.target.value)}
              placeholder="Busca exata: @username, e-mail completo ou WhatsApp (DDD + número)..."
              className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F4F5F7] text-xs font-semibold outline-none focus:border-[#FF5400]"
            />
            {adHocMatch && adHocMatch.id !== u.id && (
              <div className="p-2.5 rounded-xl bg-[#FFF4EE] border border-[#FF5400]/30 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-extrabold text-[#111317]">{adHocMatch.apelido || adHocMatch.nome}</p>
                  <p className="text-[11px] text-[#6E7381]">@{adHocMatch.username || "atleta"}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setAdHocUserId(adHocMatch.id);
                    setId(adHocMatch.id);
                    const draft = getPartnerDraft(adHocMatch);
                    if (draft?.r) {
                      setR({ ...(draft.r as Record<NanoKey, number>) });
                      setNt(draft.nota || "");
                    } else {
                      setR(adHocMatch.r ? { ...adHocMatch.r } : mkR(adHocMatch.sub || baseSub));
                      setNt("");
                    }
                  }}
                  className="px-3 py-1.5 rounded-lg bg-[#FF5400] text-white text-[11px] font-black uppercase"
                >
                  Selecionar Avulso
                </button>
              </div>
            )}
          </div>
        )}

        {isWithin24hSamePartner && (
          <div className="bg-[#ECFDF5] border border-[#10B981]/40 rounded-xl p-3">
            <p className="text-xs font-extrabold text-[#065F46]">
              Janela de correção (24h) ativa
            </p>
            <p className="text-[11px] text-[#047857]">
              Você pode corrigir a avaliação recente recalculando a partir da nota base anterior ({prevOvr} OVR) sem duplicar a evolução.
            </p>
          </div>
        )}

        {isLockedThisCycle && latestEval && (
          <div className="bg-[#FEF2F2] border border-[#FCA5A5] rounded-xl p-3">
            <p className="text-xs font-extrabold text-[#B91C1C]">
              Ciclo mensal já avaliado ({latestEval.date}{latestEval.partnerName ? ` · ${latestEval.partnerName}` : ""})
            </p>
            <p className="text-[11px] text-[#991B1B]">
              O OVR global permite apenas 1 avaliação concluída por mês (e mínimo de 14 dias entre ciclos).
            </p>
          </div>
        )}

        {uDraft && (
          <div className="bg-[#FFFBEB] border border-[#F59E0B] rounded-xl p-3 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#B45309]">
                 Avaliação em andamento (Não concluída)
              </p>
              <p className="text-[11px] text-[#92400E]">
                Progresso salvo em {uDraft.updatedAt}. Continue de onde parou ou processe ao finalizar.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                if (!window.confirm("Descartar o rascunho em andamento deste atleta?")) return;
                S.upd(u.id, { evalDraft: undefined });
                setR(u.r ? { ...u.r } : mkR(u.sub || baseSub));
                setTouchedR({});
                setNt("");
                S.say("Rascunho descartado.");
              }}
              className="text-[11px] font-extrabold text-[#EF4444] bg-white border border-[#FCA5A5] px-2.5 py-1 rounded-lg shrink-0 hover:bg-[#FEF2F2] transition"
            >
              Descartar
            </button>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          {(["destro", "canhoto"] as const).map((hand) => (
            <button
              key={hand}
              type="button"
              onClick={() => {
                S.upd(u.id, { dominantHand: hand });
                S.say(`Mão dominante definida como ${hand === "destro" ? "Destro" : "Canhoto"}`);
              }}
              className={
                "rounded-xl py-2 px-3 text-xs font-extrabold border transition " +
                ((u.dominantHand || "destro") === hand
                  ? "bg-[#111317] text-white border-[#111317]"
                  : "bg-[#F4F5F7] text-[#6E7381] border-[#EAEBEF]")
              }
            >
               {hand === "destro" ? "Destro (Mão Dir.)" : "Canhoto (Mão Esq.)"}
            </button>
          ))}
        </div>

        <div className="rounded-xl py-2.5 px-3 text-center text-xs font-extrabold bg-[#FF5400] text-white">
          Ciclo Mensal
        </div>

        <div className="bg-[#FFF4EE] rounded-xl p-3 flex items-center justify-between">
          <div>
            <p className="text-xs font-extrabold uppercase text-[#FF5400]">
              Simulação em Tempo Real (EMA 70/30)
            </p>
            <p className="text-xs text-[#6E7381]">
              Evolução gradual (máx. +5 OVR por ciclo mensal, sem inflação artificial)
            </p>
          </div>
          <div className="text-right">
            <span className="n font-bold text-lg text-[#6E7381]">
              {prevOvr}
            </span>
            <span className="mx-1 text-[#6E7381]">→</span>
            <span className="n font-extrabold text-2xl text-[#FF5400]">
              {nextOvr}
            </span>
          </div>
        </div>
      </div>

      <p className="text-xs text-[#6E7381] px-1">
        Protocolo <strong>HEZI Combine v2</strong> (10 testes integrados). Campos vazios são ignorados sem penalidade; na 1ª avaliação o OVR calibra entre 55 e 78.
      </p>

      <CombineV2Evaluator
        rawV2={rawV2}
        missPattern={missPattern}
        onChangeRaw={(patch) => setRawV2((prev) => ({ ...prev, ...patch }))}
        onChangeMiss={(patch) => setMissPattern((prev) => ({ ...prev, ...patch }))}
      />

      <textarea
        value={nt}
        onChange={(e) => setNt(e.target.value)}
        placeholder="Recado técnico para pais e aluno (ex: Ótima mão direita, focar na esquerda...)"
        rows={3}
        className="w-full bg-white border border-[#EAEBEF] rounded-xl p-3.5 text-sm outline-none focus:ring-2 ring-[#FF5400]"
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <Btn
          onClick={saveDraft}
          c="bg-[#FFFBEB] text-[#B45309] border border-[#F59E0B] hover:bg-[#FEF3C7]"
        >
           Salvar em Andamento (Não Concluída)
        </Btn>
        <Btn
          onClick={go}
          dis={isLockedThisCycle}
          c={isLockedThisCycle ? "bg-[#E5E7EB] text-[#9CA3AF] cursor-not-allowed" : OB}
        >
          <CheckCircle2 className="w-4 h-4" />
          Processar Avaliação & Atualizar Boletim
        </Btn>
      </div>

      {/* Histórico de Avaliações & Comparativo */}
      <div className={C + " p-4 space-y-2.5"}>
        <div className="flex items-center justify-between gap-2">
          <p className="font-extrabold text-sm text-[#111317]">
             Histórico de Avaliações ({(u.evalHistory || []).length})
          </p>
          {(u.evalHistory || []).length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (
                  !window.confirm(
                    `Apagar TODO o histórico de avaliações de ${u.nome}? O Boletim de Habilidades, Badges e Overall voltarão para a base 65.`
                  )
                )
                  return;
                S.upd(u.id, {
                  evalHistory: [],
                  sub: { ...baseSub },
                  bd: B0(),
                  r: {},
                  ev: null,
                  nota: "",
                });
                setExpandedEvalId(null);
                S.say(
                  `Histórico completo apagado! ${u.nome} voltou para a base ${ovr(baseSub)} OVR.`
                );
              }}
              className="text-[11px] font-extrabold text-[#EF4444] bg-[#FEF2F2] hover:bg-[#FEE2E2] px-2.5 py-1 rounded-lg transition"
            >
              Apagar histórico completo
            </button>
          )}
        </div>
        {!u.evalHistory || u.evalHistory.length === 0 ? (
          <p className="text-xs text-[#6E7381]">
            Nenhuma avaliação registrada no histórico ainda.
          </p>
        ) : (
          <div className="space-y-2 max-h-[420px] overflow-y-auto">
            {u.evalHistory.map((ev) => {
              const diff = ev.nextOvr - ev.prevOvr;
              const isExpanded = expandedEvalId === ev.id;
              return (
                <div
                  key={ev.id}
                  className="bg-[#F4F5F7] rounded-xl p-3 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#111317]">
                      {ev.date} · {ev.cycle}{ev.partnerName ? ` · ${ev.partnerName}` : ""}
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="n font-extrabold text-[#FF5400]">
                        OVR {ev.prevOvr} → {ev.nextOvr}{" "}
                        <span className={diff >= 0 ? "text-[#10B981]" : "text-[#EF4444]"}>
                          ({diff >= 0 ? `+${diff}` : diff})
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedEvalId(isExpanded ? null : ev.id)
                        }
                        className="text-[11px] font-bold text-[#111317] bg-white border border-[#EAEBEF] px-2 py-0.5 rounded-lg hover:border-[#FF5400] transition"
                      >
                        {isExpanded ? "Ocultar" : "Ver completa"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (!window.confirm("Excluir esta avaliação do histórico? O Overall atual será recalculado.")) return;
                          const nextHistory = (u.evalHistory || []).filter((h) => h.id !== ev.id);
                          const latest = nextHistory[0];
                          S.upd(u.id, {
                            evalHistory: nextHistory,
                            sub: latest ? { ...latest.sub } : { ...baseSub },
                            bd: latest?.bd ? { ...latest.bd } : B0(),
                            r: latest?.r ? { ...latest.r } : {},
                            ev: latest ? { d: latest.date, c: latest.cycle } : null,
                            nota: latest?.nota || "",
                          });
                          S.say(`Avaliação removida! Overall atualizado para ${ovr(latest ? latest.sub : baseSub)}.`);
                        }}
                        className="text-[11px] font-bold text-[#EF4444] hover:underline"
                      >
                        Excluir
                      </button>
                    </div>
                  </div>
                  {ev.nota && !isExpanded && (
                    <p className="text-[#6E7381] italic">&ldquo;{ev.nota}&rdquo;</p>
                  )}
                  {isExpanded && (
                    <div className="pt-2 border-t border-[#E5E7EB] space-y-2.5">
                      <div className="bg-white rounded-lg p-2.5 border border-[#EAEBEF]">
                        <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#6E7381] mb-1">
                          Nota do Professor
                        </p>
                        <p className="text-xs text-[#111317] italic">
                          {ev.nota ? `“${ev.nota}”` : "Sem observação registrada."}
                        </p>
                      </div>
                      <div className="space-y-2">
                        {CATS.map((c) => {
                          const catScore = ev.sub?.[c.k] ?? 65;
                          const badgeLvl = ev.bd?.[c.k]?.l;
                          return (
                            <div
                              key={c.k}
                              className="bg-white rounded-lg p-2.5 border border-[#EAEBEF] space-y-1.5"
                            >
                              <div className="flex items-center justify-between">
                                <span className="font-extrabold text-[#111317]">
                                  {c.t}
                                </span>
                                <span className="n font-extrabold text-[#FF5400]">
                                  {catScore}
                                  {badgeLvl !== undefined ? ` · ${BE[badgeLvl]} ${BN[badgeLvl]}` : ""}
                                </span>
                              </div>
                              {ev.r ? (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1 pt-1 border-t border-[#F4F5F7]">
                                  {c.n.map(([k, nm]) => {
                                    const val = ev.r?.[k] ?? 0;
                                    return (
                                      <div
                                        key={k}
                                        className="flex justify-between items-center text-[11px] bg-[#F4F5F7] rounded px-2 py-1"
                                      >
                                        <span className="text-[#6E7381] truncate pr-2">
                                          {nm}
                                        </span>
                                        <span className="n font-bold text-[#111317] shrink-0">
                                          {val}/20 → {nano(val)} pts
                                        </span>
                                      </div>
                                    );
                                  })}
                                </div>
                              ) : (
                                <p className="text-[11px] text-[#94A3B8]">
                                  Detalhamento por fundamento não disponível nesta avaliação antiga.
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ABA "ALUNOS" (EXCLUSIVA PARA ALUNOS ASSINANTES HEZI SKILLS)
// ---------------------------------------------------------------------------
export function Assinantes({ S }: { S: AppContextProps }) {
  const { partners } = usePartnerStore();
  const assinantesList = S.users.filter((x) => x.tipo === "aluno");
  const qualifiedPartners = partners.filter((p) => p.partner_tier === "qualified");
  const [sel, setSel] = useState<number>(assinantesList[0]?.id ?? 1);
  const u = assinantesList.find((x) => x.id === sel) || assinantesList[0];

  const [hpAmount, setHpAmount] = useState<number>(5);
  const [hpReason, setHpReason] = useState<string>("MVP da semana");
  const [gpWalletId, setGpWalletId] = useState<string>("hezi");
  const [subMode, setSubMode] = useState<"lista" | "avaliar">("lista");

  const getStatusLabel = (st?: HeziUser["st"]) => {
    if (st === "ex_aluno") return " Ex-Assinante (Comum)";
    if (st === "pendente" || st === "inativo") return " Mensalidade Pendente";
    return " Matrícula Regular";
  };

  const getStatusChipClass = (st?: HeziUser["st"]) => {
    if (st === "ex_aluno") return "bg-[#F4F5F7] text-[#6E7381]";
    if (st === "pendente" || st === "inativo") return RED;
    return GRN;
  };

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setSubMode("lista")}
          className={
            "rounded-xl py-2.5 px-3 text-xs font-extrabold transition " +
            (subMode === "lista"
              ? "bg-[#111317] text-white"
              : "bg-white border border-[#EAEBEF] text-[#6E7381]")
          }
        >
           Lista &amp; Pontos
        </button>
        <button
          type="button"
          onClick={() => setSubMode("avaliar")}
          className={
            "rounded-xl py-2.5 px-3 text-xs font-extrabold transition " +
            (subMode === "avaliar"
              ? "bg-[#FF5400] text-white"
              : "bg-white border border-[#EAEBEF] text-[#6E7381]")
          }
        >
           Avaliar Aluno
        </button>
      </div>

      {subMode === "avaliar" ? (
        <Avaliar S={S} />
      ) : (
        <>
      <div className={C + " p-3.5 flex items-center justify-between gap-2"}>
        <div>
          <p className="font-extrabold text-sm text-[#111317]">
             Gestão de Alunos ({assinantesList.length})
          </p>
          <p className="text-xs text-[#6E7381]">
            Alunos vinculados ao projeto aparecem aqui. Usuários gerais ficam no
            bloco &ldquo;Usuários&rdquo;.
          </p>
        </div>
      </div>

      {assinantesList.length === 0 ? (
        <div className={C + " p-5 text-center space-y-1"}>
          <p className="font-bold text-sm text-[#111317]">
            Nenhum aluno cadastrado no momento
          </p>
          <p className="text-xs text-[#6E7381]">
            Você pode vincular um usuário existente na aba
            &ldquo;Usuários&rdquo;.
          </p>
        </div>
      ) : (
        assinantesList.map((x) => (
          <div
            key={x.id}
            onClick={() => setSel(x.id)}
            className={
              C +
              " p-3 space-y-2.5 cursor-pointer transition " +
              (u && x.id === u.id ? "ring-2 ring-[#FF5400] bg-[#FFF4EE]/30" : "")
            }
          >
            <div className="flex items-center gap-3">
              <Av u={x} s="w-10 h-10 text-sm" />
              <div className="flex-1 min-w-0">
                <p className="font-bold text-sm text-[#111317] truncate">
                  {x.nome}{" "}
                  {x.username && (
                    <span className="text-xs font-normal text-[#6E7381]">
                      @{x.username}
                    </span>
                  )}
                </p>
                <p className="text-xs text-[#6E7381]">
                  {x.st === "ex_aluno"
                    ? "Ex-Aluno (Exibido como Comum)"
                    : "Aluno Hezi Skills"}{" "}
                  · <span className="n font-bold text-[#10B981]">{x.gp ?? 0} GP</span>
                  {x.st !== "ex_aluno" ? ` · ${x.of ?? 0} sem.` : ""}
                </p>
              </div>

              <Chip c={getStatusChipClass(x.st)}>{getStatusLabel(x.st)}</Chip>
            </div>

            {S.role === "admin" && (
              <div
                className="pt-2 border-t border-[#EAEBEF] flex flex-wrap items-center justify-between gap-1.5"
                onClick={(e) => e.stopPropagation()}
              >
                <span className="text-[11px] font-extrabold uppercase text-[#6E7381]">
                  Situação da Assinatura:
                </span>
                <div className="flex flex-wrap gap-1">
                  {(
                    [
                      ["ativo", " Regular"],
                      ["pendente", " Pendente"],
                      ["ex_aluno", " Ex-Assinante"],
                    ] as const
                  ).map(([stKey, label]) => {
                    const active =
                      (x.st === "inativo" ? "pendente" : x.st ?? "ativo") ===
                      stKey;
                    return (
                      <button
                        key={stKey}
                        type="button"
                        onClick={() => {
                          S.upd(x.id, { st: stKey });
                          S.say(
                            `${x.nome}: atualizado para ${
                              stKey === "ativo"
                                ? "Matrícula Regular"
                                : stKey === "pendente"
                                  ? "Mensalidade Pendente (acesso liberado com aviso em vermelho)"
                                  : "Ex-Assinante (dados preservados, exibido como usuário comum)"
                            }`,
                          );
                        }}
                        className={
                          "text-[11px] font-extrabold rounded-lg px-2.5 py-1 transition " +
                          (active
                            ? "bg-[#111317] text-white"
                            : "bg-[#F4F5F7] text-[#6E7381] hover:text-[#111317]")
                        }
                      >
                        {label}
                      </button>
                    );
                  })}
                  {/* Botão de Remover Assinatura */}
                  <button
                    type="button"
                    onClick={() => {
                      S.upd(x.id, { tipo: "jogador", st: undefined });
                      S.say(`${x.nome} não é mais Assinante (movido para Usuários).`);
                    }}
                    className="text-[11px] font-extrabold rounded-lg px-2.5 py-1 bg-[#F4F5F7] text-[#6E7381] hover:bg-[#FEF2F2] hover:text-[#EF4444] transition"
                    title="Remover assinatura e voltar para usuário comum"
                  >
                    Remover Assinatura
                  </button>
                  {/* Botão de Excluir Assinante */}
                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Tem certeza que deseja excluir o assinante "${x.nome}"? Esta ação removerá a conta do banco de dados.`,
                        )
                      ) {
                        S.deleteUser(x.id);
                      }
                    }}
                    className="text-[11px] font-extrabold rounded-lg px-2.5 py-1 text-[#EF4444] hover:bg-[#FEF2F2] flex items-center gap-1 transition"
                    title="Excluir assinante do banco de dados"
                  >
                    <Trash2 className="w-3 h-3" />
                    Excluir
                  </button>
                </div>
              </div>
            )}
          </div>
        ))
      )}

      {u && (
        <div className={C + " p-4 space-y-3"}>
          <p className="font-extrabold text-sm text-[#111317]">
            Lançar Grind Points (Aluno):{" "}
            <span className="text-[#FF5400]">{u.nome}</span>
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div>
              <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
                Carteira (Passe)
              </label>
              <select
                value={gpWalletId}
                onChange={(e) => setGpWalletId(e.target.value)}
                className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
              >
                <option value="hezi">Passe Global HEZI</option>
                {S.partners
                  .filter((p) => p.modules.heziPass)
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
                Quantidade de GP
              </label>
              <input
                type="number"
                min={1}
                value={hpAmount}
                onChange={(e) => setHpAmount(Math.max(1, Number(e.target.value) || 0))}
                className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm font-bold outline-none"
              />
            </div>
            <div>
              <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
                Motivo dos ganhos
              </label>
              <select
                value={hpReason}
                onChange={(e) => setHpReason(e.target.value)}
                className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
              >
                <option value="MVP da semana">MVP da semana</option>
                <option value="Grind Points por mérito">Grind Points por mérito</option>
                <option value="Presença em Evento">Presença em Evento</option>
              </select>
            </div>
          </div>
          <Btn
            onClick={() => {
              const targetPrt = S.partners.find((p) => p.id === gpWalletId);
              const seasonId =
                gpWalletId === "hezi"
                  ? "2026-T1"
                  : targetPrt?.gpConfig?.seasonId || "2026-T1";
              const nowTs = Date.now();
              const entry = {
                id: `gp-${nowTs}`,
                amount: hpAmount,
                baseAmount: hpAmount,
                reason: hpReason,
                date: new Date(nowTs).toISOString(),
                dateKey: getBrazilDateKey(nowTs),
                partnerId: gpWalletId,
                seasonId,
                doubled: false,
              };
              const nextHistory = [entry, ...(u.gpHistory || [])];
              const nextGpByPartner = recomputeGpByPartner(
                { ...u, gpHistory: nextHistory },
                S.partners,
              );
              S.upd(u.id, {
                gp: nextGpByPartner["hezi"] ?? u.gp ?? 0,
                gpByPartner: nextGpByPartner,
                gpHistory: nextHistory,
              });
              S.say(
                `${u.nome}: +${hpAmount} GP em ${gpWalletId === "hezi" ? "Passe Global HEZI" : targetPrt?.name || gpWalletId} (${hpReason}) ✓`,
              );
            }}
            c={OB}
          >
            Adicionar +{hpAmount} GP
          </Btn>

          {/* Histórico de ganhos de GP */}
          <div className="pt-2 border-t border-[#EAEBEF] space-y-1.5">
            <p className="text-[11px] font-extrabold text-[#6E7381] uppercase">
               Histórico de Ganhos de Grind Points ({(u.gpHistory || []).length})
            </p>
            {(!u.gpHistory || u.gpHistory.length === 0) ? (
              <p className="text-xs text-[#9CA3AF]">Nenhum ganho registrado ainda.</p>
            ) : (
              <div className="space-y-1 max-h-40 overflow-y-auto">
                {u.gpHistory.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between text-xs bg-[#F4F5F7] rounded-lg px-2.5 py-1.5"
                  >
                    <div>
                      <span className="font-bold text-[#111317]">{h.reason}</span>
                      <span className="block text-[10px] text-[#6E7381]">
                        {Number.isNaN(new Date(h.date).getTime()) ? h.date : new Date(h.date).toLocaleString("pt-BR")}
                      </span>
                    </div>
                    <span className="font-extrabold text-[#10B981]">+{h.amount} GP</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {S.role !== "admin" && (
            <p className="text-xs text-[#6E7381] pt-1 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5" />
              Modo Professor: apenas o Administrador pode alterar situação de
              assinatura.
            </p>
          )}
        </div>
      )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// NOVO BLOCO ADMINISTRATIVO: "USUÁRIOS" NO GERAL (SEPARADO DE ALUNOS)
// ---------------------------------------------------------------------------
export function UsuariosGeral({ S }: { S: AppContextProps }) {
  const generalUsers = S.users;
  const [search, setSearch] = useState("");
  const [partnerFilter, setPartnerFilter] = useState<string>("all");
  const [sel, setSel] = useState<number>(generalUsers[0]?.id ?? 0);
  const [creatingMock, setCreatingMock] = useState(false);
  const [showTechAdjust, setShowTechAdjust] = useState(false);
  const [techOfInput, setTechOfInput] = useState<string>("");
  const [mockForm, setMockForm] = useState({
    tipo: "jogador" as "jogador" | "aluno" | "professor",
    nome: "",
    username: "",
    apelido: "",
    email: "",
    pos: "Armador",
    st: "ativo" as "ativo" | "pendente" | "ex_aluno",
    hp: 20,
  });

  const filtered = generalUsers.filter((x) => {
    const pid = x.basePartnerId || x.base_partner_id || "";
    if (partnerFilter === "none" && pid) return false;
    if (partnerFilter === "alunos" && x.tipo !== "aluno" && !pid) return false;
    if (
      partnerFilter !== "all" &&
      partnerFilter !== "none" &&
      partnerFilter !== "alunos" &&
      pid !== partnerFilter
    ) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      x.nome.toLowerCase().includes(q) ||
      (x.username || "").toLowerCase().includes(q) ||
      (x.email || "").toLowerCase().includes(q) ||
      (x.apelido || "").toLowerCase().includes(q)
    );
  });

  const u =
    filtered.find((x) => x.id === sel) ||
    generalUsers.find((x) => x.id === sel) ||
    filtered[0] ||
    null;

  const [hpAmount, setHpAmount] = useState<number>(5);
  const [hpReason, setHpReason] = useState<string>("MVP da semana");
  const [gpWalletId, setGpWalletId] = useState<string>("hezi");
  const [subMode, setSubMode] = useState<"lista" | "avaliar">("lista");

  const handleCreateMockUser = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUser = sanitizeUsername(mockForm.username || mockForm.nome);
    if (!cleanUser || !mockForm.nome.trim()) {
      S.say("Informe o nome do usuário.");
      return;
    }

    const newId = Date.now();
    const newUser: HeziUser = {
      id: newId,
      tipo: mockForm.tipo,
      nome: mockForm.nome.trim(),
      username: cleanUser,
      apelido: mockForm.apelido.trim() || mockForm.nome.split(" ")[0],
      email:
        mockForm.email.trim().toLowerCase() ||
        `${cleanUser}@simulado.hezi.com`,
      senha: "Hezi@2026",
      emailVerified: true,
      dataNascimento: "2000-01-01",
      wpp: "(21) 99999-0000",
      pos: mockForm.pos,
      st: mockForm.tipo === "aluno" ? mockForm.st : undefined,
      hp: 0,
      gp: Number(mockForm.hp) || 0,
      of: mockForm.tipo === "aluno" ? 1 : 0,
      sub: mockForm.tipo === "aluno" ? baseSub : undefined,
      r: mockForm.tipo === "aluno" ? mkR(baseSub) : undefined,
      bd: mockForm.tipo === "aluno" ? B0() : undefined,
    };

    S.addUser(newUser);
    setCreatingMock(false);
    setMockForm({
      tipo: "jogador",
      nome: "",
      username: "",
      apelido: "",
      email: "",
      pos: "Armador",
      st: "ativo",
      hp: 20,
    });
    setSel(newId);
    S.say(
      `Conta de simulação (${newUser.tipo.toUpperCase()}) "${newUser.nome}" criada com sucesso!`,
    );
  };

  return (
    <div className="space-y-3">
      <div className={C + " p-4 space-y-3"}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-extrabold text-sm text-[#111317]">
               Gestão de Usuários no Geral ({generalUsers.length})
            </p>
            <p className="text-xs text-[#6E7381]">
              Gerencie atletas, vínculos com Centros Oficiais, permissões de gestor/moderador ou crie contas de teste.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {S.role === "admin" && (
              <button
                type="button"
                onClick={() => setCreatingMock(!creatingMock)}
                className="rounded-xl bg-[#FF5400] text-white text-xs font-extrabold px-3 py-2 flex items-center gap-1 hover:bg-[#E04A00] transition active:scale-95 shadow-sm"
              >
                <UserPlus className="w-3.5 h-3.5" />
                {creatingMock ? "Cancelar" : "+ Simular Usuário"}
              </button>
            )}
            <Chip c="bg-[#111317] text-white">{generalUsers.length} contas</Chip>
          </div>
        </div>

        {/* Modal / Bloco de Criação de Usuário de Teste / Simulação */}
        {creatingMock && S.role === "admin" && (
          <form
            onSubmit={handleCreateMockUser}
            className="bg-[#FFF4EE] border border-[#FFD8C2] rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold text-[#111317] flex items-center gap-1.5">
                <Sparkles className="w-4 h-4 text-[#FF5400]" />
                Criar Usuário para Simulação / Teste
              </p>
              <button
                type="button"
                onClick={() => setCreatingMock(false)}
                className="text-[#6E7381] hover:text-[#111317] p-1"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                  Tipo de Usuário
                </label>
                <select
                  value={mockForm.tipo}
                  onChange={(e) =>
                    setMockForm({
                      ...mockForm,
                      tipo: e.target.value as "jogador" | "aluno" | "professor",
                    })
                  }
                  className="w-full bg-white rounded-xl px-3 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
                >
                  <option value="jogador"> Jogador / Usuário Comum</option>
                  <option value="professor"> Professor (Staff)</option>
                  <option value="aluno"> Assinante Assinante Hezi Skills</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                  Nome Completo
                </label>
                <input
                  value={mockForm.nome}
                  placeholder="ex: João Teste"
                  onChange={(e) =>
                    setMockForm({ ...mockForm, nome: e.target.value })
                  }
                  className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                  Nome de Usuário (login)
                </label>
                <input
                  value={mockForm.username}
                  placeholder="ex: joao_teste"
                  onChange={(e) =>
                    setMockForm({ ...mockForm, username: e.target.value })
                  }
                  className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF]"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div>
                <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                  Posição
                </label>
                <select
                  value={mockForm.pos}
                  onChange={(e) =>
                    setMockForm({ ...mockForm, pos: e.target.value })
                  }
                  className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF]"
                >
                  <option value="Armador">Armador</option>
                  <option value="Ala">Ala</option>
                  <option value="Ala-Armador">Ala-Armador</option>
                  <option value="Ala-Pivô">Ala-Pivô</option>
                  <option value="Pivô">Pivô</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                  GP Inicial (Grind Points)
                </label>
                <input
                  type="number"
                  value={mockForm.hp}
                  onChange={(e) =>
                    setMockForm({
                      ...mockForm,
                      hp: Math.max(0, parseInt(e.target.value, 10) || 0),
                    })
                  }
                  className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                  E-mail (opcional)
                </label>
                <input
                  value={mockForm.email}
                  placeholder="joao@teste.com"
                  onChange={(e) =>
                    setMockForm({ ...mockForm, email: e.target.value })
                  }
                  className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF]"
                />
              </div>

              {mockForm.tipo === "aluno" ? (
                <div>
                  <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                    Situação Matrícula
                  </label>
                  <select
                    value={mockForm.st}
                    onChange={(e) =>
                      setMockForm({
                        ...mockForm,
                        st: e.target.value as "ativo" | "pendente" | "ex_aluno",
                      })
                    }
                    className="w-full bg-white rounded-xl px-3 py-2 text-xs font-bold outline-none border border-[#EAEBEF]"
                  >
                    <option value="ativo"> Regular</option>
                    <option value="pendente"> Pendente</option>
                    <option value="ex_aluno"> Ex-Assinante</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                    Senha Padrão
                  </label>
                  <input
                    value="Hezi@2026"
                    disabled
                    className="w-full bg-[#EAEBEF] rounded-xl px-3 py-2 text-xs font-bold text-[#6E7381] outline-none"
                  />
                </div>
              )}
            </div>

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setCreatingMock(false)}
                className="rounded-xl bg-white border border-[#EAEBEF] text-[#6E7381] text-xs font-bold px-3 py-2 hover:bg-[#F4F5F7] transition"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="rounded-xl bg-[#111317] hover:bg-[#FF5400] text-white text-xs font-extrabold px-4 py-2 transition shadow-sm"
              >
                Criar Usuário Simulado
              </button>
            </div>
          </form>
        )}

        <div className="flex flex-col sm:flex-row gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar por nome, @usuario, apelido ou e-mail..."
            className="flex-1 bg-[#F4F5F7] border border-[#EAEBEF] rounded-xl px-3.5 py-2.5 text-xs font-medium outline-none focus:ring-2 ring-[#FF5400]"
          />
          <select
            value={partnerFilter}
            onChange={(e) => setPartnerFilter(e.target.value)}
            className="bg-[#F4F5F7] border border-[#EAEBEF] rounded-xl px-3 py-2.5 text-xs font-bold text-[#111317] outline-none"
          >
            <option value="all">Todos ({generalUsers.length})</option>
            <option value="alunos">Vinculados / Alunos</option>
            <option value="none">Sem parceiro</option>
            {S.partners.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className={C + " p-5 text-center space-y-1"}>
          <p className="font-bold text-sm text-[#111317]">
            Nenhum usuário geral encontrado
          </p>
          <p className="text-xs text-[#6E7381]">
            Novos usuários que criarem conta na plataforma aparecerão neste
            bloco automaticamente.
          </p>
        </div>
      ) : (
        filtered.map((x) => (
          <div
            key={x.id}
            onClick={() => setSel(x.id)}
            className={
              C +
              " p-3.5 space-y-2.5 cursor-pointer transition " +
              (u && x.id === u.id ? "ring-2 ring-[#FF5400] bg-[#FFF4EE]/30" : "")
            }
          >
            <div className="flex items-center gap-3">
              <Av u={x} s="w-11 h-11 text-sm" />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <p className="font-extrabold text-sm text-[#111317] truncate">
                    {x.nome}
                  </p>
                  {x.username && (
                    <span className="text-xs font-bold text-[#FF5400]">
                      @{x.username}
                    </span>
                  )}
                  {x.emailVerified ? (
                    <span
                      className="text-[10px] font-extrabold bg-[#ECFDF5] text-[#10B981] px-2 py-0.5 rounded-full"
                      title="E-mail confirmado"
                    >
                      ✓ E-mail Ativo
                    </span>
                  ) : (
                    <span className="text-[10px] font-extrabold bg-[#FFF4EE] text-[#FF5400] px-2 py-0.5 rounded-full">
                      Pendente E-mail
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#6E7381] truncate">
                  {x.tipo === "professor"
                    ? " Professor (Organizador)"
                    : " Usuário Comum"}{" "}
                  · <span className="n font-bold text-[#10B981]">{x.gp ?? 0} GP</span>
                  {x.email ? ` · ${x.email}` : ""}
                </p>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                {x.isModerator && (
                  <Chip c="bg-[#FFF4EE] text-[#FF5400]"> Moderador</Chip>
                )}
                {x.tipo === "professor" ? (
                  <Chip c="bg-[#ECFDF5] text-[#10B981]"> Professor</Chip>
                ) : (
                  <Chip c="bg-[#F4F5F7] text-[#6E7381]">Usuário</Chip>
                )}
              </div>
            </div>

            {S.role === "admin" && (
              <div
                className="pt-2 border-t border-[#EAEBEF] flex flex-wrap items-center justify-between gap-2"
                onClick={(e) => e.stopPropagation()}
              >
                <div className="flex flex-wrap gap-1.5">
                  {x.isModerator ? (
                    <button
                      type="button"
                      onClick={() => {
                        S.upd(x.id, { isModerator: false });
                        S.say(`${x.nome} não é mais Moderador.`);
                      }}
                      className="text-xs font-extrabold rounded-xl bg-[#FEF2F2] hover:bg-[#FEE2E2] text-[#EF4444] px-3 py-1.5 transition"
                    >
                      Remover Moderador
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        S.upd(x.id, { isModerator: true });
                        S.say(
                          ` ${x.nome} foi promovido a Moderador! Agora possui os mesmos poderes de Administrador.`,
                        );
                      }}
                      className="text-xs font-extrabold rounded-xl bg-[#FF5400] hover:bg-[#E04800] text-white px-3 py-1.5 transition flex items-center gap-1.5"
                    >
                       Promover a Moderador
                    </button>
                  )}

                  {x.tipo === "professor" && (
                    <button
                      type="button"
                      onClick={() => {
                        S.upd(x.id, { tipo: "jogador" });
                        S.say(`${x.nome} voltou a ser Usuário Comum.`);
                      }}
                      className="text-xs font-extrabold rounded-xl bg-[#F4F5F7] hover:bg-[#FEF2F2] text-[#6E7381] hover:text-[#EF4444] px-3 py-1.5 transition"
                    >
                      Remover cargo de Professor
                    </button>
                  )}
                </div>

                {(() => {
                  const legacyPartners = usePartnerStore.getState().partners || [];
                  const partnerOptions = [
                    ...S.partners.map((p) => ({ id: p.id, name: p.name, slug: p.slug })),
                    ...legacyPartners
                      .filter(
                        (lp) =>
                          !S.partners.some((sp) => sp.id === lp.id || sp.slug === lp.slug),
                      )
                      .map((lp) => ({ id: lp.id, name: lp.name, slug: lp.slug })),
                  ];
                  const resolveCanonicalId = (rawId?: string | null) => {
                    if (!rawId) return "";
                    if (partnerOptions.some((o) => o.id === rawId)) return rawId;
                    const lp = legacyPartners.find((p) => p.id === rawId);
                    if (lp) {
                      const bySlug = partnerOptions.find((o) => o.slug === lp.slug);
                      if (bySlug) return bySlug.id;
                    }
                    return rawId;
                  };
                  const currentBaseId = resolveCanonicalId(
                    x.basePartnerId || x.base_partner_id,
                  );
                  const ownedLegacy = legacyPartners.find((lp) => lp.user_id === x.id);
                  const currentManagedId = resolveCanonicalId(
                    x.managedPartnerId || ownedLegacy?.id,
                  );
                  return (
                    <div className="w-full grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 pt-2 border-t border-[#EAEBEF]">
                      <div>
                        <label className="block text-[10px] font-extrabold uppercase text-[#6E7381] mb-1">
                          Parceiro Base (Aluno)
                        </label>
                        <select
                          value={currentBaseId}
                          onChange={(e) => {
                            const nextPid = e.target.value;
                            S.upd(x.id, {
                              basePartnerId: nextPid || undefined,
                              base_partner_id: nextPid || undefined,
                              enrollment_status: nextPid
                                ? x.enrollment_status && x.enrollment_status !== "none"
                                  ? x.enrollment_status
                                  : "regular"
                                : "none",
                            });
                            S.say(
                              nextPid
                                ? `${x.nome} vinculado ao parceiro.`
                                : `${x.nome} desvinculado do parceiro.`,
                            );
                          }}
                          className="w-full bg-[#F4F5F7] border border-[#EAEBEF] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#111317]"
                        >
                          <option value="">Sem vínculo</option>
                          {partnerOptions.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                          {currentBaseId &&
                            !partnerOptions.some((p) => p.id === currentBaseId) && (
                              <option value={currentBaseId}>{currentBaseId}</option>
                            )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-extrabold uppercase text-[#6E7381] mb-1">
                          Matrícula no Parceiro
                        </label>
                        <select
                          value={x.enrollment_status || "none"}
                          onChange={(e) => {
                            const nextStatus = e.target.value as "regular" | "pendente" | "none";
                            S.upd(x.id, { enrollment_status: nextStatus });
                            S.say(`Matrícula de ${x.nome} atualizada para ${nextStatus}.`);
                          }}
                          className="w-full bg-[#F4F5F7] border border-[#EAEBEF] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#111317]"
                        >
                          <option value="none">Nenhuma</option>
                          <option value="regular">Regular</option>
                          <option value="pendente">Pendente</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-extrabold uppercase text-[#6E7381] mb-1">
                          Gestor de Parceiro
                        </label>
                        <select
                          value={currentManagedId}
                          onChange={(e) => {
                            const nextManaged = e.target.value;
                            S.upd(x.id, { managedPartnerId: nextManaged || undefined });
                            S.say(
                              nextManaged
                                ? `${x.nome} definido como gestor do parceiro.`
                                : `Permissão de gestor removida de ${x.nome}.`,
                            );
                          }}
                          className="w-full bg-[#F4F5F7] border border-[#EAEBEF] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#111317]"
                        >
                          <option value="">Não é gestor</option>
                          {partnerOptions.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name}
                            </option>
                          ))}
                          {currentManagedId &&
                            !partnerOptions.some((p) => p.id === currentManagedId) && (
                              <option value={currentManagedId}>{currentManagedId}</option>
                            )}
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-extrabold uppercase text-[#6E7381] mb-1">
                          Ofensiva (sem.)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={x.of ?? 0}
                          onChange={(e) =>
                            S.upd(x.id, { of: Math.max(0, Number(e.target.value) || 0) })
                          }
                          className="w-full bg-[#F4F5F7] border border-[#EAEBEF] rounded-lg px-2.5 py-1.5 text-xs font-bold text-[#111317]"
                        />
                      </div>
                    </div>
                  );
                })()}

                <div className="flex items-center gap-2">
                  {!x.emailVerified && (
                    <button
                      type="button"
                      onClick={() => {
                        S.upd(x.id, { emailVerified: true });
                        S.say(`Conta de ${x.nome} ativada manualmente!`);
                      }}
                      className="text-[11px] font-extrabold text-[#10B981] hover:underline"
                    >
                      ✓ Ativar E-mail
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      if (
                        window.confirm(
                          `Deseja realmente excluir o usuário "${x.nome}"? Esta ação removerá a conta do banco de dados.`,
                        )
                      ) {
                        S.deleteUser(x.id);
                      }
                    }}
                    className="text-[11px] font-extrabold text-[#EF4444] hover:bg-[#FEF2F2] px-2 py-1 rounded-lg flex items-center gap-1 transition"
                    title="Excluir usuário do banco de dados"
                  >
                    <Trash2 className="w-3 h-3" />
                    Excluir
                  </button>
                </div>
              </div>
            )}
          </div>
        ))
      )}

      {u && (
        <>
          <div className={C + " p-4 space-y-3"}>
            <div className="flex items-center justify-between border-b border-[#EAEBEF] pb-2">
              <p className="font-extrabold text-sm text-[#111317]">
                Dados do Usuário Selecionado
              </p>
              <Chip c={u.isModerator ? "bg-[#FFF4EE] text-[#FF5400]" : "bg-[#F4F5F7] text-[#6E7381]"}>
                {u.isModerator ? " Moderador (Admin)" : u.tipo === "professor" ? " Professor" : " Usuário"}
              </Chip>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
              <div>
                <span className="text-[#6E7381] block">Nome completo</span>
                <span className="font-bold text-[#111317]">{u.nome}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">Apelido (Vulgo)</span>
                <span className="font-bold text-[#111317]">{u.apelido || "—"}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">Nome de usuário</span>
                <span className="font-bold text-[#111317]">@{u.username || "—"}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">E-mail</span>
                <span className="font-bold text-[#111317] break-all">{u.email || "—"}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">WhatsApp</span>
                <span className="font-bold text-[#111317]">{u.wpp || "—"}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">Instagram</span>
                <span className="font-bold text-[#111317]">{u.instagram || "—"}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">Data de Nascimento</span>
                <span className="font-bold text-[#111317]">{u.dataNascimento || "—"}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">Posição em Quadra</span>
                <span className="font-bold text-[#111317]">{u.pos || "—"}</span>
              </div>
              <div>
                <span className="text-[#6E7381] block">Grind Points / Ofensiva</span>
                <span className="font-bold text-[#10B981]">{u.gp ?? 0} GP · {u.of || 0} ofensiva (automática)</span>
                {S.role === "admin" && (
                  <div className="mt-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setShowTechAdjust((v) => !v);
                        setTechOfInput(String(u.of || 0));
                      }}
                      className="text-[10px] font-bold text-[#6E7381] hover:text-[#111317] underline"
                    >
                      {showTechAdjust ? "Fechar Ajuste Técnico (Admin)" : "Ajuste Técnico (Admin)"}
                    </button>
                    {showTechAdjust && (
                      <div className="mt-1.5 flex items-center gap-1.5">
                        <input
                          type="number"
                          min={0}
                          value={techOfInput}
                          onChange={(e) => setTechOfInput(e.target.value)}
                          className="w-20 bg-[#F4F5F7] border border-[#EAEBEF] rounded-lg px-2 py-1 text-xs font-bold outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            const val = Math.max(0, Math.floor(Number(techOfInput) || 0));
                            S.upd(u.id, { of: val });
                            S.say(`Ajuste técnico: Ofensiva de ${u.nome} definida para ${val} semana(s).`);
                            setShowTechAdjust(false);
                          }}
                          className="text-[10px] font-extrabold bg-[#111317] text-white px-2.5 py-1 rounded-lg hover:bg-[#FF5400] transition"
                        >
                          Salvar
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
              <div>
                <span className="text-[#6E7381] block">Status do E-mail</span>
                <span className="font-bold text-[#111317]">{u.emailVerified === false ? "Pendente" : "Verificado ✓"}</span>
              </div>
              <div className="sm:col-span-2">
                <span className="text-[#6E7381] block">Autorização de Imagem e Voz</span>
                <span className="font-bold text-[#111317]">
                  {u.autorizacaoImagem ? `Aceito ✓${u.autorizacaoImagemData ? ` (${new Date(u.autorizacaoImagemData).toLocaleString("pt-BR")})` : ""}` : "Não informado"}
                </span>
              </div>
            </div>
          </div>

          <div className={C + " p-4 space-y-3"}>
            <p className="font-extrabold text-sm text-[#111317]">
              Lançar Grind Points:{" "}
              <span className="text-[#FF5400]">{u.nome}</span>
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div>
                <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
                  Carteira (Passe)
                </label>
                <select
                  value={gpWalletId}
                  onChange={(e) => setGpWalletId(e.target.value)}
                  className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
                >
                  <option value="hezi">Passe Global HEZI</option>
                  {S.partners
                    .filter((p) => p.modules.heziPass)
                    .map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
                  Quantidade de GP
                </label>
                <input
                  type="number"
                  min={1}
                  value={hpAmount}
                  onChange={(e) => setHpAmount(Math.max(1, Number(e.target.value) || 0))}
                  className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm font-bold outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
                  Motivo dos ganhos
                </label>
                <select
                  value={hpReason}
                  onChange={(e) => setHpReason(e.target.value)}
                  className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm font-semibold outline-none"
                >
                  <option value="MVP da semana">MVP da semana</option>
                  <option value="Grind Points por mérito">Grind Points por mérito</option>
                  <option value="Presença em Evento">Presença em Evento</option>
                </select>
              </div>
            </div>
            <Btn
              onClick={() => {
                const targetPrt = S.partners.find((p) => p.id === gpWalletId);
                const seasonId =
                  gpWalletId === "hezi"
                    ? "2026-T1"
                    : targetPrt?.gpConfig?.seasonId || "2026-T1";
                const nowTs = Date.now();
                const entry = {
                  id: `gp-${nowTs}`,
                  amount: hpAmount,
                  baseAmount: hpAmount,
                  reason: hpReason,
                  date: new Date(nowTs).toISOString(),
                  dateKey: getBrazilDateKey(nowTs),
                  partnerId: gpWalletId,
                  seasonId,
                  doubled: false,
                };
                const nextHistory = [entry, ...(u.gpHistory || [])];
                const nextGpByPartner = recomputeGpByPartner(
                  { ...u, gpHistory: nextHistory },
                  S.partners,
                );
                S.upd(u.id, {
                  gp: nextGpByPartner["hezi"] ?? u.gp ?? 0,
                  gpByPartner: nextGpByPartner,
                  gpHistory: nextHistory,
                });
                S.say(
                  `${u.nome}: +${hpAmount} GP em ${gpWalletId === "hezi" ? "Passe Global HEZI" : targetPrt?.name || gpWalletId} (${hpReason}) ✓`,
                );
              }}
              c={OB}
            >
              Adicionar +{hpAmount} GP
            </Btn>

            {/* Histórico de ganhos de GP */}
            <div className="pt-2 border-t border-[#EAEBEF] space-y-1.5">
              <p className="text-[11px] font-extrabold text-[#6E7381] uppercase">
                 Histórico de Ganhos de Grind Points ({(u.gpHistory || []).length})
              </p>
              {(!u.gpHistory || u.gpHistory.length === 0) ? (
                <p className="text-xs text-[#9CA3AF]">Nenhum ganho registrado ainda.</p>
              ) : (
                <div className="space-y-1 max-h-40 overflow-y-auto">
                  {u.gpHistory.map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between text-xs bg-[#F4F5F7] rounded-lg px-2.5 py-1.5"
                    >
                      <div>
                        <span className="font-bold text-[#111317]">{h.reason}</span>
                        <span className="block text-[10px] text-[#6E7381]">
                          {Number.isNaN(new Date(h.date).getTime()) ? h.date : new Date(h.date).toLocaleString("pt-BR")}
                        </span>
                      </div>
                      <span className="font-extrabold text-[#10B981]">+{h.amount} GP</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

export function Eventos({ S }: { S: AppContextProps }) {
  const isPartnerRole = S.role === "partner" && Boolean(S.currentPartner);
  const [f, setF] = useState({
    t: "",
    tp: "Pelada",
    dia: "",
    hora: "",
    l: "",
    city: S.currentPartner?.city || "",
    r: "",
    partnerId: S.currentPartner?.id || "",
    courtMasterEnabled: false,
  });

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState({
    t: "",
    tp: "Pelada",
    q: "",
    l: "",
    city: "",
    r: "",
    partnerId: "",
    courtMasterEnabled: false,
  });

  const peladaStore = usePelada();
  const maxTeamSize = getMaxTeamSize(peladaStore.gameFormat);
  const [openCourtEventId, setOpenCourtEventId] = useState<number | null>(null);

  const visibleEvents = isPartnerRole
    ? S.evs.filter((ev) => ev.partnerId === S.currentPartner!.id)
    : S.evs;

  return (
    <div className="space-y-3">
      <div className={C + " p-4 space-y-2.5"}>
        <p className="font-extrabold text-sm text-[#111317]">
          Criar Novo Evento / Abrir Pelada
        </p>
        <input
          value={f.t}
          placeholder="Título (ex: Pelada Oficial Hezi)"
          onChange={(e) => setF({ ...f, t: e.target.value })}
          className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm outline-none"
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <select
            value={f.tp}
            onChange={(e) => setF({ ...f, tp: e.target.value })}
            className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm font-semibold outline-none"
          >
            {["Pelada", "Treino", "Torneio"].map((p) => (
              <option key={p} value={p}>
                Tipo: {p}
              </option>
            ))}
          </select>
          {!isPartnerRole ? (
            <select
              value={f.partnerId}
              onChange={(e) => {
                const pid = e.target.value;
                const p = S.partners.find((x) => x.id === pid);
                setF({ ...f, partnerId: pid, city: p?.city || f.city });
              }}
              className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm font-semibold outline-none"
            >
              <option value="">Organizador: HEZI Oficial</option>
              {S.partners.map((p) => (
                <option key={p.id} value={p.id}>
                  Parceiro: {p.name}
                </option>
              ))}
            </select>
          ) : (
            <div className="bg-[#FFF4EE] border border-[#FF5400]/30 rounded-xl px-4 py-3 text-xs font-extrabold text-[#FF5400] flex items-center">
              🏢 Parceiro: {S.currentPartner?.name}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
              Dia do Evento
            </label>
            <input
              type="date"
              value={f.dia}
              onChange={(e) => setF({ ...f, dia: e.target.value })}
              className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm outline-none"
            />
          </div>
          <div>
            <label className="text-[11px] font-bold text-[#6E7381] block mb-1">
              Horário
            </label>
            <input
              type="time"
              value={f.hora}
              onChange={(e) => setF({ ...f, hora: e.target.value })}
              className="w-full bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-sm outline-none"
            />
          </div>
        </div>
        <p className="text-[11px] text-[#6E7381]">
           Eventos aparecem automaticamente na Página Inicial com o destaque{" "}
          <strong>&ldquo;Está rolando&rdquo;</strong> a partir de{" "}
          <strong>30 minutos antes</strong> do horário programado.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={f.l}
            placeholder="Quadra / local (ex: Quadra Central)"
            onChange={(e) => setF({ ...f, l: e.target.value })}
            className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm outline-none"
          />
          <input
            value={f.city}
            placeholder="Cidade (ex: São Paulo)"
            onChange={(e) => setF({ ...f, city: e.target.value })}
            className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm outline-none"
          />
        </div>
        <input
          value={f.r}
          placeholder="Descrição / Regras (ex: Regras FIBA, 7 pontos ou 7 minutos)"
          onChange={(e) => setF({ ...f, r: e.target.value })}
          className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm outline-none"
        />
        <label className="flex items-center gap-2.5 bg-[#F4F5F7] rounded-xl px-4 py-3 cursor-pointer">
          <input
            type="checkbox"
            checked={f.courtMasterEnabled}
            onChange={(e) =>
              setF({ ...f, courtMasterEnabled: e.target.checked })
            }
            className="w-4 h-4 accent-[#FF5400]"
          />
          <div className="text-xs">
            <span className="font-extrabold text-[#111317]">
              Ativar Court Master (opcional)
            </span>
            <p className="text-[11px] text-[#6E7381]">
              Cria uma quadra isolada para gerenciar fila, times e cronômetro deste evento.
            </p>
          </div>
        </label>
        <Btn
          dis={!f.t.trim() || !f.dia || !f.hora}
          onClick={() => {
            const [yyyy, mm, dd] = f.dia.split("-");
            const formattedQ = `${dd}/${mm}/${yyyy} · ${f.hora}`;
            const newId = Date.now();
            const resolvedPartnerId = isPartnerRole
              ? S.currentPartner?.id
              : f.partnerId || undefined;
            if (f.courtMasterEnabled) {
              peladaStore.setActiveEventId(newId);
              peladaStore.resetNight();
            }
            S.setEvs([
              ...S.evs,
              {
                id: newId,
                t: f.t,
                tp: f.tp,
                q: formattedQ,
                l: f.l,
                city: f.city.trim() || undefined,
                r: f.r,
                f: [],
                rewardedUids: [],
                partnerId: resolvedPartnerId,
                courtMasterEnabled: f.courtMasterEnabled,
              },
            ]);
            setF({
              t: "",
              tp: "Pelada",
              dia: "",
              hora: "",
              l: "",
              city: S.currentPartner?.city || "",
              r: "",
              partnerId: S.currentPartner?.id || "",
              courtMasterEnabled: false,
            });
            S.say("Evento criado e publicado!");
          }}
          c={OB}
        >
          <Plus className="w-4 h-4" />
          Criar evento
        </Btn>
      </div>

      {visibleEvents.map((e) => {
        const rolling = isEventRollingNow(e, new Date());
        const orgName = e.partnerId
          ? S.partners.find((p) => p.id === e.partnerId)?.name || "Parceiro"
          : "HEZI Oficial";
        return (
          <div key={e.id} className={C + " p-4 space-y-2.5"}>
            <div className="flex justify-between items-start gap-2">
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-sm text-[#111317]">
                    {e.t}{" "}
                    <span className="text-[#6E7381] font-medium">
                      · {e.f.length} na fila
                    </span>
                  </p>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
                    {orgName}
                  </span>
                  {e.courtMasterEnabled && (
                    <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#FFF4EE] text-[#FF5400]">
                      Court Master
                    </span>
                  )}
                  {rolling && (
                    <Chip c="bg-[#EF4444] text-white"> Está rolando</Chip>
                  )}
                </div>
                <p className="text-xs text-[#6E7381]">
                  {e.q} · {e.l}{e.city ? ` (${e.city})` : ""}
                </p>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (editingId === e.id) {
                      setEditingId(null);
                    } else {
                      setEditingId(e.id);
                      setEditForm({
                        t: e.t,
                        tp: e.tp || "Pelada",
                        q: e.q,
                        l: e.l,
                        city: e.city || "",
                        r: e.r,
                        partnerId: e.partnerId || "",
                        courtMasterEnabled: Boolean(e.courtMasterEnabled),
                      });
                    }
                  }}
                  className={
                    "text-xs font-bold flex items-center gap-1 px-2.5 py-1 rounded-lg transition " +
                    (editingId === e.id
                      ? "bg-[#FFF4EE] text-[#FF5400] ring-1 ring-[#FF5400]"
                      : "text-[#6E7381] hover:text-[#111317] hover:bg-[#F4F5F7]")
                  }
                  title="Editar dados deste evento / pelada"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  {editingId === e.id ? "Fechar" : "Editar"}
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    const nextLive = !e.aoVivoAgora;
                    const nextEvs = S.evs.map((x) =>
                      x.id === e.id ? { ...x, aoVivoAgora: nextLive } : x,
                    );
                    S.setEvs(nextEvs);
                    S.say(
                      nextLive
                        ? `"${e.t}" destacado como "Está rolando" na Home!`
                        : `Destaque manual removido de "${e.t}".`,
                    );
                    try {
                      const cur = useHeziPlatform.getState();
                      await fetch("/api/hezi-sync", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({
                          hezi: {
                            lastModified: cur.lastModified,
                            users: cur.users,
                            evs: nextEvs,
                            notifications: cur.notifications,
                          },
                          heziUpdatedAt: cur.lastModified,
                        }),
                      });
                    } catch {
                      /* sync em segundo plano */
                    }
                  }}
                  className={
                    "text-xs font-extrabold px-2.5 py-1 rounded-lg transition " +
                    (e.aoVivoAgora
                      ? "bg-[#EF4444] text-white"
                      : "bg-[#F4F5F7] text-[#111317] hover:bg-[#EAEBEF]")
                  }
                  title="Alternar destaque 'Está rolando' na Página Inicial"
                >
                  {e.aoVivoAgora ? " Ao Vivo" : "Destacar"}
                </button>
                <button
                  type="button"
                  onClick={() => S.setEvs(S.evs.filter((x) => x.id !== e.id))}
                  className="text-[#EF4444] text-xs font-bold flex items-center gap-1 px-2 py-1 rounded-lg hover:bg-[#FEF2F2]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  excluir
                </button>
              </div>
            </div>

            {/* Bloco de Edição do Evento / Pelada */}
            {editingId === e.id && (
              <div className="bg-[#FFF4EE] border border-[#FFD8C2] rounded-2xl p-3.5 space-y-2 mt-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-extrabold text-[#111317]">
                    Editar Evento / Pelada
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="text-[#6E7381] hover:text-[#111317] p-1"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                    Título
                  </label>
                  <input
                    value={editForm.t}
                    placeholder="Título do evento"
                    onChange={(ev) =>
                      setEditForm({ ...editForm, t: ev.target.value })
                    }
                    className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF] focus:ring-2 ring-[#FF5400]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                      Tipo
                    </label>
                    <select
                      value={editForm.tp}
                      onChange={(ev) =>
                        setEditForm({ ...editForm, tp: ev.target.value })
                      }
                      className="w-full bg-white rounded-xl px-3 py-2 text-xs font-bold outline-none border border-[#EAEBEF] focus:ring-2 ring-[#FF5400]"
                    >
                      {["Pelada", "Treino", "Torneio"].map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                      Dia e horário
                    </label>
                    <input
                      value={editForm.q}
                      placeholder="ex: Terça · 19:00"
                      onChange={(ev) =>
                        setEditForm({ ...editForm, q: ev.target.value })
                      }
                      className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF] focus:ring-2 ring-[#FF5400]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                      Quadra / Local
                    </label>
                    <input
                      value={editForm.l}
                      placeholder="ex: Quadra Central"
                      onChange={(ev) =>
                        setEditForm({ ...editForm, l: ev.target.value })
                      }
                      className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF] focus:ring-2 ring-[#FF5400]"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                      Descrição / Regras do jogo
                    </label>
                    <input
                      value={editForm.r}
                      placeholder="ex: Regras FIBA, 7 pontos ou 7 minutos"
                      onChange={(ev) =>
                        setEditForm({ ...editForm, r: ev.target.value })
                      }
                      className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF] focus:ring-2 ring-[#FF5400]"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                      Cidade
                    </label>
                    <input
                      value={editForm.city}
                      placeholder="ex: São Paulo"
                      onChange={(ev) =>
                        setEditForm({ ...editForm, city: ev.target.value })
                      }
                      className="w-full bg-white rounded-xl px-3 py-2 text-xs font-medium outline-none border border-[#EAEBEF] focus:ring-2 ring-[#FF5400]"
                    />
                  </div>
                  {!isPartnerRole && (
                    <div>
                      <label className="block text-[11px] font-bold text-[#6E7381] mb-1">
                        Organizador
                      </label>
                      <select
                        value={editForm.partnerId}
                        onChange={(ev) =>
                          setEditForm({ ...editForm, partnerId: ev.target.value })
                        }
                        className="w-full bg-white rounded-xl px-3 py-2 text-xs font-bold outline-none border border-[#EAEBEF] focus:ring-2 ring-[#FF5400]"
                      >
                        <option value="">HEZI Oficial</option>
                        {S.partners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>
                <label className="flex items-center gap-2 bg-white rounded-xl px-3 py-2 border border-[#EAEBEF] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editForm.courtMasterEnabled}
                    onChange={(ev) =>
                      setEditForm({
                        ...editForm,
                        courtMasterEnabled: ev.target.checked,
                      })
                    }
                    className="w-4 h-4 accent-[#FF5400]"
                  />
                  <span className="text-xs font-bold text-[#111317]">
                    Ativar Court Master neste evento
                  </span>
                </label>
                <div className="flex items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={async () => {
                      if (!editForm.t.trim() || !editForm.q.trim()) return;
                      const nextEvs = S.evs.map((x) =>
                        x.id === e.id
                          ? {
                              ...x,
                              t: editForm.t,
                              tp: editForm.tp,
                              q: editForm.q,
                              l: editForm.l,
                              city: editForm.city.trim() || undefined,
                              r: editForm.r,
                              partnerId: isPartnerRole
                                ? x.partnerId
                                : editForm.partnerId || undefined,
                              courtMasterEnabled: editForm.courtMasterEnabled,
                            }
                          : x,
                      );
                      S.setEvs(nextEvs);
                      setEditingId(null);
                      S.say("Evento atualizado com sucesso!");
                      try {
                        const cur = useHeziPlatform.getState();
                        await fetch("/api/hezi-sync", {
                          method: "POST",
                          headers: { "content-type": "application/json" },
                          body: JSON.stringify({
                            hezi: {
                              lastModified: cur.lastModified,
                              users: cur.users,
                              evs: nextEvs,
                              partners: cur.partners,
                              notifications: cur.notifications,
                            },
                            heziUpdatedAt: cur.lastModified,
                          }),
                        });
                      } catch {
                        /* sync em segundo plano */
                      }
                    }}
                    className="flex-1 rounded-xl bg-[#FF5400] hover:bg-[#E04A00] text-white text-xs font-extrabold py-2 px-3 transition active:scale-95 shadow-sm"
                  >
                    Salvar alterações
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditingId(null)}
                    className="rounded-xl bg-white text-[#6E7381] text-xs font-bold py-2 px-3 transition active:scale-95 border border-[#EAEBEF]"
                  >
                    Cancelar
                  </button>
                </div>
              </div>
            )}
            <div className={`grid ${e.tp === "Treino" ? "grid-cols-1" : "grid-cols-2"} gap-2 pt-1`}>
              {e.tp !== "Treino" && (
                <button
                  type="button"
                  onClick={() => {
                    const calledUsers = e.f
                      .slice(0, maxTeamSize)
                      .map((i) => S.users.find((u) => u.id === i))
                      .filter(Boolean) as HeziUser[];
                    if (e.courtMasterEnabled) {
                      peladaStore.setActiveEventId(e.id);
                      calledUsers.forEach((u) => {
                        peladaStore.addPlayer(u.nome, {
                          role: u.tipo === "aluno" ? "aluno" : "convencional",
                          userId: String(u.id),
                          position: u.pos,
                        });
                      });
                    }
                    const names = calledUsers.map((u) => u.nome);
                    S.setEvs(
                      S.evs.map((x) =>
                        x.id === e.id
                          ? { ...x, f: x.f.slice(maxTeamSize) }
                          : x,
                      ),
                    );
                    S.say(
                      names.length
                        ? "Em quadra: " + names.join(", ")
                        : "Fila vazia",
                    );
                  }}
                  className="rounded-xl bg-[#111317] text-white text-xs font-bold py-3 px-2 transition active:scale-95"
                >
                  Chamar próximo time ({maxTeamSize})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  S.setEvs(
                    S.evs.map((x) => (x.id === e.id ? { ...x, f: [] } : x)),
                  );
                  if (e.courtMasterEnabled) {
                    peladaStore.setActiveEventId(e.id);
                    peladaStore.resetNight();
                  }
                  S.say("Fila limpa com sucesso!");
                }}
                className="rounded-xl bg-[#F4F5F7] text-[#111317] text-xs font-bold py-3 px-2 transition active:scale-95"
              >
                Limpar fila
              </button>
              <button
                type="button"
                onClick={() => {
                  if (
                    !window.confirm(
                      `Encerrar o evento "${e.t}"? Todos os dados serão salvos no histórico e a fila/quadra será zerada para o próximo evento.`,
                    )
                  ) {
                    return;
                  }
                  const evSnap = usePelada.getState().getEventPelada(e.id);
                  const participantSet = new Set<string>();
                  if (e.courtMasterEnabled) {
                    Object.values(evSnap.players).forEach((p) => {
                      if (p.name) participantSet.add(p.name);
                    });
                  }
                  [...(e.f || []), ...(e.rewardedUids || [])].forEach((uid) => {
                    const usr = S.users.find((u) => u.id === uid);
                    if (usr) {
                      participantSet.add((usr.apelido && usr.apelido.trim()) || usr.nome);
                    }
                  });
                  const teamRanking =
                    e.courtMasterEnabled
                      ? Object.values(evSnap.teamStats || {})
                          .map((ts) => ({
                            teamName:
                              ts.customName ||
                              (ts.memberSnapshot?.length
                                ? ts.memberSnapshot.join(", ")
                                : `Time ${ts.number ?? ""}`.trim()),
                            wins: ts.wins,
                            games: (ts.wins || 0) + (ts.losses || 0) + (ts.draws || 0),
                          }))
                          .sort((a, b) => b.wins - a.wins)
                      : [];
                  useHeziPlatform.getState().addEventHistory({
                    id: `hist-${e.id}-${Date.now()}`,
                    eventId: e.id,
                    title: e.t,
                    tp: e.tp,
                    q: e.q,
                    l: e.l,
                    endedAt: new Date().toISOString(),
                    participants: Array.from(participantSet),
                    teamRanking,
                    actionLog: e.courtMasterEnabled ? (evSnap.actionLog || []).map((a: any) => typeof a === "string" ? a : a.text || JSON.stringify(a)) : [],
                  });
                  if (e.courtMasterEnabled) {
                    peladaStore.setActiveEventId(e.id);
                    peladaStore.resetNight();
                  }
                  S.setEvs(S.evs.filter((x) => x.id !== e.id));
                  S.say(`Evento "${e.t}" encerrado e salvo no histórico!`);
                }}
                className="col-span-2 rounded-xl bg-[#FF5400] hover:bg-[#E04800] text-white text-xs font-extrabold py-3 px-3 transition active:scale-95"
              >
                 Encerrar Evento e Salvar Histórico
              </button>
              {e.courtMasterEnabled && (
                <button
                  type="button"
                  onClick={() =>
                    setOpenCourtEventId(openCourtEventId === e.id ? null : e.id)
                  }
                  className="col-span-2 rounded-xl bg-[#111317] hover:bg-black text-white text-xs font-extrabold py-3 px-3 transition active:scale-95"
                >
                  {openCourtEventId === e.id
                    ? "▲ Fechar Court Master deste Evento"
                    : "🏟️ Abrir Court Master deste Evento"}
                </button>
              )}
            </div>
            {e.courtMasterEnabled && openCourtEventId === e.id && (
              <div className="pt-3 border-t border-[#EAEBEF] space-y-2">
                <div className="flex justify-end">
                  <a
                    href={`/pelada?eventId=${e.id}`}
                    className="text-xs font-extrabold text-[#FF5400] hover:underline"
                  >
                    Abrir em tela cheia (/pelada?eventId={e.id}) →
                  </a>
                </div>
                <CourtMasterOrganizer embedded eventId={e.id} />
              </div>
            )}
          </div>
        );
      })}

      {/* Histórico de Eventos & Peladas Encerradas */}
      {(() => {
        const eventHistory = useHeziPlatform.getState().eventHistory || [];
        if (eventHistory.length === 0) return null;
        return (
          <details className={C + " p-4 space-y-3"}>
            <summary className="cursor-pointer list-none flex items-center justify-between gap-2 font-extrabold text-sm text-[#111317] uppercase tracking-wider">
              <span>Histórico de Eventos ({eventHistory.length})</span>
              <span className="text-[11px] font-bold normal-case text-[#FF5400]">
                Expandir / Recolher →
              </span>
            </summary>
            <div className="space-y-3 pt-2">
              {eventHistory.map((h) => (
                <div key={h.id} className="rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] p-3.5 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-extrabold text-sm text-[#111317]">{h.title}</p>
                      <p className="text-xs text-[#6E7381]">
                        {h.tp} · {h.q} · {h.l}
                      </p>
                      <p className="text-[11px] text-[#9CA3AF]">
                        Encerrado em {new Date(h.endedAt).toLocaleString("pt-BR")}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        if (window.confirm(`Excluir "${h.title}" do histórico?`)) {
                          useHeziPlatform.getState().deleteEventHistory(h.id);
                          S.say("Registro removido do histórico.");
                        }
                      }}
                      className="text-xs font-bold text-[#EF4444] hover:bg-[#FEF2F2] px-2.5 py-1 rounded-lg transition"
                    >
                      Excluir
                    </button>
                  </div>

                  {h.teamRanking && h.teamRanking.length > 0 && (
                    <div className="bg-[#FFF4EE] rounded-xl p-2.5 space-y-1">
                      <p className="text-[11px] font-extrabold text-[#FF5400] uppercase">
                        Times com Mais Vitórias
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {h.teamRanking.map((tr, idx) => (
                          <span
                            key={tr.teamName + idx}
                            className="text-xs font-bold bg-white border border-[#FF5400]/20 text-[#111317] px-2.5 py-1 rounded-lg flex items-center justify-between"
                          >
                            <span>{idx + 1}º {tr.teamName}</span>
                            <span className="n font-extrabold text-[#FF5400]">{tr.wins}V ({tr.games}J)</span>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}

                  <div>
                    <p className="text-[11px] font-bold text-[#6E7381] mb-1">
                      Participantes ({h.participants.length}):
                    </p>
                    <p className="text-xs text-[#111317]">
                      {h.participants.length > 0 ? h.participants.join(", ") : "Nenhum participante registrado."}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </details>
        );
      })()}
    </div>
  );
}

export function NotificacoesStaff({ S }: { S: AppContextProps }) {
  const queueRequests = S.notifications.filter(
    (n) => n.type === "queue_request",
  );
  const pendingRequests = queueRequests.filter((n) => n.status === "pending");
  const resolvedRequests = queueRequests.filter((n) => n.status !== "pending");

  return (
    <div className="space-y-4">
      <div className={C + " p-4 flex items-center justify-between"}>
        <div className="flex items-center gap-2.5">
          <div className="w-10 h-10 rounded-xl bg-[#FFF4EE] text-[#FF5400] flex items-center justify-center shrink-0">
            <Bell className="w-5 h-5" />
          </div>
          <div>
            <p className="font-extrabold text-sm text-[#111317]">
              Central de Notificações · Entrada na Fila
            </p>
            <p className="text-xs text-[#6E7381]">
              Aceite solicitações para liberar a fila (+5 HP comuns / +10 HP
              assinantes · 1x por evento)
            </p>
          </div>
        </div>
        <Chip c={pendingRequests.length > 0 ? OB : "bg-[#F4F5F7] text-[#6E7381]"}>
          {pendingRequests.length} pendente(s)
        </Chip>
      </div>

      {/* Solicitações Pendentes */}
      <div className="space-y-2.5">
        <p className="text-xs font-extrabold uppercase tracking-wider text-[#6E7381] px-1">
          Solicitações Aguardando Confirmação ({pendingRequests.length})
        </p>
        {pendingRequests.length === 0 ? (
          <div className={C + " p-5 text-center space-y-1"}>
            <p className="font-bold text-sm text-[#111317]">
              Nenhuma solicitação pendente no momento
            </p>
            <p className="text-xs text-[#6E7381]">
              Toda vez que um usuário clicar em &ldquo;Entrar na fila&rdquo;, a
              solicitação com horário aparecerá aqui.
            </p>
          </div>
        ) : (
          pendingRequests.map((req) => {
            const reqUser = S.users.find((u) => u.id === req.fromUserId);
            const reqEv = S.evs.find((e) => e.id === req.eventId);
            const alreadyRewarded = Boolean(
              reqEv &&
                reqUser &&
                (reqEv.rewardedUids || []).includes(reqUser.id),
            );
            const pts = getEventEntryPoints(reqUser, 5);
            const isSub = isActiveSubscriber(reqUser);

            return (
              <div
                key={req.id}
                className={
                  C + " p-4 border-l-4 border-l-[#FF5400] space-y-3"
                }
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="font-extrabold text-sm text-[#111317]">
                       {req.fromUserName} solicitou entrar na fila
                    </p>
                    <p className="text-xs text-[#6E7381] mt-0.5">
                      Evento:{" "}
                      <strong className="text-[#111317]">
                        {req.eventTitle || "Pelada Oficial Hezi"}
                      </strong>{" "}
                      ·{" "}
                      {alreadyRewarded ? (
                        <span className="font-bold text-[#6E7381]">
                          Reentrada (HP já creditado neste evento)
                        </span>
                      ) : isSub ? (
                        <span className="font-extrabold text-[#FF5400]">
                           Assinante (+{pts} HP · 2x)
                        </span>
                      ) : (
                        <span className="font-bold text-[#10B981]">
                          +{pts} HP
                        </span>
                      )}
                    </p>
                  </div>
                  <Chip c="bg-[#F4F5F7] text-[#111317]">
                     {req.timeLabel}
                  </Chip>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => S.approveQueueRequest(req.id)}
                    className="rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-extrabold py-2.5 px-3 transition active:scale-95 flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" />
                    {alreadyRewarded
                      ? "Aceitar Reentrada (0 HP)"
                      : `Aceitar (+${pts} HP${isSub ? " · 2x" : ""})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => S.rejectQueueRequest(req.id)}
                    className="rounded-xl bg-[#FEF2F2] text-[#EF4444] text-xs font-extrabold py-2.5 px-3 transition active:scale-95"
                  >
                    Recusar
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {(() => {
        const {
          partners = [],
          enrollmentRequests = [],
          approveClassEnrollment,
          rejectClassEnrollment,
        } = usePartnerStore.getState();
        const managedIds = new Set(
          S.role === "admin"
            ? partners.map((p) => p.id)
            : partners
                .filter((p) => p.user_id === S.me?.id || p.coach_user_id === S.me?.id)
                .map((p) => p.id),
        );
        const incoming = enrollmentRequests.filter(
          (r) => r.status === "pendente" && managedIds.has(r.partner_id),
        );
        if (incoming.length === 0) return null;
        return (
          <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-2.5">
            <p className="text-xs font-extrabold uppercase text-[#FF5400]">
              Solicitações de Entrada em Projetos ({incoming.length})
            </p>
            {incoming.map((req) => {
              const proj = partners.find((p) => p.id === req.partner_id);
              return (
                <div
                  key={`staff-enr-${req.id}`}
                  className="bg-[#FFF4EE] border border-[#FF5400]/30 rounded-2xl p-3 space-y-2 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#111317]">
                      {req.student_name} → {proj?.name || "Projeto"}
                    </span>
                    <span className="text-[11px] text-[#6E7381]">
                      {new Date(req.created_at).toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = approveClassEnrollment(req.id);
                        S.say(res.ok ? `${req.student_name} aceito!` : res.error || "Erro");
                      }}
                      className="rounded-xl bg-[#10B981] text-white font-extrabold py-2 px-3"
                    >
                      Aceitar Aluno
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        rejectClassEnrollment(req.id);
                        S.say("Solicitação recusada.");
                      }}
                      className="rounded-xl bg-[#FEF2F2] text-[#EF4444] font-extrabold py-2 px-3"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })()}

      {/* Histórico de Notificações Processadas */}
      {resolvedRequests.length > 0 && (
        <div className="space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#6E7381] px-1">
            Histórico Recente
          </p>
          {resolvedRequests.slice(0, 15).map((req) => (
            <div
              key={req.id}
              className={
                C +
                " p-3 flex items-center justify-between gap-2 opacity-85"
              }
            >
              <div className="min-w-0">
                <p className="font-bold text-xs text-[#111317] truncate">
                  {req.fromUserName} · {req.eventTitle || "Evento"}
                </p>
                <p className="text-[11px] text-[#6E7381]">
                  Data e hora:{" "}
                  <strong>
                    {req.createdAt
                      ? new Date(req.createdAt).toLocaleString("pt-BR")
                      : req.timeLabel}
                  </strong>
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <Chip c={req.status === "accepted" ? GRN : RED}>
                  {req.status === "accepted" ? "✓ Aceito" : "✕ Recusado / Cancelado"}
                </Chip>
                <button
                  type="button"
                  onClick={() => {
                    useHeziPlatform
                      .getState()
                      .setNotifications(
                        S.notifications.filter((x) => x.id !== req.id),
                      );
                    S.say("Notificação excluída.");
                  }}
                  className="p-1.5 rounded-lg text-[#EF4444] hover:bg-[#FEF2F2] transition"
                  title="Excluir notificação"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}


export function BancoDados({ S }: { S: AppContextProps }) {
  const [info, setInfo] = useState<DbStatusSummaryClient | null>(null);
  const [loading, setLoading] = useState(true);

  const loadInfo = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/hezi-db", { cache: "no-store" });
      if (res.ok) {
        const data = (await res.json()) as DbStatusSummaryClient;
        setInfo(data);
      }
    } catch {
      /* ignore */
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadInfo();
  }, [S.users, S.evs]);

  const exportBackup = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            users: S.users,
            events: S.evs,
            pelada: usePelada.getState(),
          },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `hezi-fam-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    S.say("Backup JSON exportado!");
  };

  const resetDb = async () => {
    if (
      !window.confirm(
        "Deseja restaurar o banco de dados SQLite para os dados originais de fábrica?",
      )
    )
      return;
    try {
      const res = await fetch("/api/hezi-db", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "reset" }),
      });
      if (res.ok) {
        const payload = (await res.json()) as {
          state: {
            hezi: {
              lastModified: number;
              users: HeziUser[];
              evs: HeziEventItem[];
            };
          };
          summary: DbStatusSummaryClient;
        };
        useHeziPlatform.getState().hydrateFromRemote(payload.state.hezi);
        setInfo(payload.summary);
        S.say("Banco SQLite restaurado para o estado inicial!");
      }
    } catch {
      S.say("Erro ao restaurar banco");
    }
  };

  return (
    <div className="space-y-3">
      <div className={C + " p-4 space-y-3"}>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#ECFDF5] text-[#10B981] flex items-center justify-center">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <p className="font-extrabold text-sm text-[#111317]">
                Banco de Dados em Nuvem · Supabase Ativo
              </p>
              <p className="text-xs text-[#6E7381]">
                PostgreSQL Cloud + Backups Diários + Criptografia SSL
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void loadInfo()}
            className="p-2 rounded-xl bg-[#F4F5F7] text-[#111317] hover:bg-[#EAEBEF] transition"
            title="Atualizar status do banco"
          >
            <RefreshCw
              className={"w-4 h-4 " + (loading ? "animate-spin" : "")}
            />
          </button>
        </div>

        {info && (
          <>
            {(() => {
              const alunosCount = S.users.filter((u) => u.tipo === "aluno").length;
              const jogadoresCount = S.users.filter((u) => u.tipo === "jogador").length;
              const staffCount = S.users.length - alunosCount - jogadoresCount;
              const histEventsCount = (useHeziPlatform.getState().eventHistory || []).length;
              const totalEventsCount = S.evs.length + histEventsCount;
              return (
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="bg-[#F4F5F7] rounded-xl p-2.5">
                    <p className="n font-extrabold text-xl text-[#111317]">
                      {S.users.length}
                    </p>
                    <p className="text-xs font-bold text-[#6E7381]">
                      USUÁRIOS ({alunosCount}A / {jogadoresCount}J
                      {staffCount > 0 ? ` / ${staffCount}P` : ""})
                    </p>
                  </div>
                  <div className="bg-[#F4F5F7] rounded-xl p-2.5">
                    <p className="n font-extrabold text-xl text-[#FF5400]">
                      {totalEventsCount}
                    </p>
                    <p className="text-xs font-bold text-[#6E7381]">
                      EVENTOS ({S.evs.length} ativos / {histEventsCount} enc.)
                    </p>
                  </div>
                  <div className="bg-[#F4F5F7] rounded-xl p-2.5">
                    <p className="n font-extrabold text-xl text-[#10B981]">
                      {info.counts.evaluationsHistory}
                    </p>
                    <p className="text-xs font-bold text-[#6E7381]">AVALIAÇÕES</p>
                  </div>
                </div>
              );
            })()}

            <div className="text-xs bg-[#F4F5F7] rounded-xl p-2.5 text-[#6E7381] space-y-1 font-mono break-all">
              <div>
                <strong className="text-[#111317]">Cluster:</strong>{" "}
                qoxlbvvyjdtpwnhngkyj.supabase.co
              </div>
              <div>
                <strong className="text-[#111317]">Tabelas:</strong> hezi_users, hezi_events, court_master_state, hezi_platform_state
              </div>
              <div>
                <strong className="text-[#111317]">Status:</strong> Conectado em Nuvem com sincronização contínua
              </div>
            </div>

        <div className="pt-1">
          <button
            type="button"
            onClick={exportBackup}
            className="w-full flex items-center justify-center gap-1.5 rounded-xl bg-[#111317] hover:bg-[#FF5400] text-white text-xs font-bold py-3 px-3 active:scale-95 transition"
          >
            <Download className="w-3.5 h-3.5" />
            Exportar Backup dos Dados
          </button>
        </div>
        </>
      )}
      </div>

      {/* Histórico de Avaliações gravado na tabela evaluations_history */}
      <div className={C + " p-4 space-y-2.5"}>
        <p className="font-extrabold text-sm text-[#111317]">
          Histórico de Avaliações (evaluations_history)
        </p>
        {!info || info.recentEvaluations.length === 0 ? (
          <p className="text-xs text-[#6E7381]">
            Nenhuma avaliação processada nesta sessão ainda. Quando o Professor
            ou Admin salvar uma avaliação na aba &ldquo;Avaliar&rdquo;, o
            registro histórico aparecerá aqui automaticamente.
          </p>
        ) : (
          <div className="space-y-2">
            {info.recentEvaluations.map((ev: any) => (
              <div
                key={ev.id}
                className="bg-[#F4F5F7] rounded-xl p-3 text-xs space-y-1"
              >
                <div className="flex items-center justify-between">
                  <span className="font-extrabold text-[#111317]">
                    {ev.userName}
                  </span>
                  <span className="n font-bold text-[#FF5400]">
                    OVR {ev.ovrBefore} → {ev.ovrAfter}
                  </span>
                </div>
                <p className="text-xs text-[#6E7381]">
                  Ciclo {ev.cycle} · Data: {ev.evalDate}
                </p>
                {ev.notaTecnica && (
                  <p className="text-xs text-[#111317] italic">
                    &ldquo;{ev.notaTecnica}&rdquo;
                  </p>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function ParceirosPanel({
  S,
  onOpenPartnerPanel,
}: {
  S: AppContextProps;
  onOpenPartnerPanel?: (partnerId: string) => void;
}) {
  const globalPassConfig = useHeziPlatform((st) => st.globalPassConfig);
  const setGlobalPassConfig = useHeziPlatform((st) => st.setGlobalPassConfig);
  const [showGlobalPassCfg, setShowGlobalPassCfg] = useState(false);
  const [name, setName] = useState("");
  const [city, setCity] = useState("");
  const [tier, setTier] = useState<PartnerPackageTier>("events_only");
  const [modules, setModules] = useState<PartnerModules>(
    PARTNER_PACKAGE_PRESETS.events_only.modules,
  );
  const [managerSearch, setManagerSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [editingPartnerId, setEditingPartnerId] = useState<string | null>(null);
  const now = new Date();
  const [billingMonth, setBillingMonth] = useState(
    `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
  );
  const [billingSummary, setBillingSummary] = useState<
    Array<{
      partnerId: string;
      monthKey: string;
      activeStudentsCount: number;
      totalCheckins: number;
      trainingActiveStudentsCount?: number;
      trainingCheckins?: number;
      eventActiveStudentsCount?: number;
      eventCheckins?: number;
    }>
  >([]);

  useEffect(() => {
    void fetch(`/api/hezi/billing/summary?month=${encodeURIComponent(billingMonth)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.ok && Array.isArray(data.summary)) {
          setBillingSummary(data.summary);
        }
      })
      .catch(() => {});
  }, [billingMonth]);

  const selectTier = (nextTier: PartnerPackageTier) => {
    setTier(nextTier);
    if (nextTier !== "custom") {
      setModules({ ...PARTNER_PACKAGE_PRESETS[nextTier].modules });
    }
  };

  const slugify = (val: string) =>
    val
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");

  return (
    <div className="space-y-4">
      <div className={C + " p-4 space-y-2.5"}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-extrabold text-sm text-[#111317]">
              📊 Faturamento · Alunos Ativos do Mês (Log Imutável)
            </p>
            <p className="text-[11px] text-[#6E7381]">
              Separado por origem: Treinos (faturável por aluno ativo) vs. Eventos/Peladas (Pacote 1 gratuito).
            </p>
          </div>
          <input
            type="month"
            value={billingMonth}
            onChange={(e) => setBillingMonth(e.target.value)}
            className="min-w-[170px] bg-[#F4F5F7] rounded-xl px-3 py-1.5 text-xs font-bold outline-none"
          />
        </div>
        {billingSummary.length === 0 ? (
          <p className="text-xs text-[#6E7381]">
            Nenhum check-in registrado para {billingMonth} ainda.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {billingSummary.map((b) => {
              const p = S.partners.find((x) => x.id === b.partnerId);
              const trStudents = b.trainingActiveStudentsCount ?? 0;
              const trCheckins = b.trainingCheckins ?? 0;
              const evStudents = b.eventActiveStudentsCount ?? 0;
              const evCheckins = b.eventCheckins ?? 0;
              return (
                <div
                  key={b.partnerId}
                  className="rounded-xl bg-[#F4F5F7] px-3 py-2.5 space-y-1 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-extrabold text-[#111317] truncate">
                      {p?.name || b.partnerId}
                    </span>
                    <span className="font-extrabold text-[#FF5400] shrink-0">
                      {trStudents} faturável(is)
                    </span>
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-[#6E7381]">
                    <span>Treinos: {trStudents} aluno(s) · {trCheckins} check-in(s)</span>
                    <span>Eventos/Pelada: {evStudents} · {evCheckins}</span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className={C + " p-4 space-y-3"}>
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="font-extrabold text-sm text-[#111317]">
              🔥 Passe Global HEZI (&ldquo;hezi&rdquo;) · Temporada {globalPassConfig?.seasonId || "2026-T1"}
            </p>
            <p className="text-[11px] text-[#6E7381]">
              Configure prêmios oficiais e vire a temporada do Passe Global da HEZI sem mexer no código.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowGlobalPassCfg((v) => !v)}
            className="px-3 py-1.5 rounded-xl bg-[#F4F5F7] text-xs font-extrabold text-[#111317] hover:bg-[#EAEBEF]"
          >
            {showGlobalPassCfg ? "Fechar" : "Configurar Passe Global"}
          </button>
        </div>
        {showGlobalPassCfg && (
          <PartnerGpConfigCard
            partner={{
              id: "hezi",
              name: "Passe Global HEZI",
              slug: "hezi",
              city: "Global",
              packageTier: "official_center",
              modules: { events: true, training: true, heziPass: true, ovr: true },
              active: true,
              createdAt: 0,
              gpConfig: globalPassConfig,
            }}
            submitLabel="Salvar Passe Global HEZI"
            onSave={(cfg) => {
              setGlobalPassConfig(cfg);
              S.say(`Passe Global HEZI (${cfg.seasonId}) atualizado!`);
            }}
          />
        )}
      </div>

      {(() => {
        const pendingAudits = S.evs.filter((e) => e.auditStatus === "pending_audit");
        if (pendingAudits.length === 0) return null;
        return (
          <div className="bg-[#FFFBEB] border border-[#FCD34D] rounded-2xl p-4 space-y-2.5">
            <p className="font-extrabold text-sm text-[#92400E]">
              🔍 Auditoria de Eventos Internos ({pendingAudits.length} pendente(s))
            </p>
            <p className="text-[11px] text-[#B45309]">
              Eventos com ≥ 80% de atletas do mesmo projeto ou menos de 2 origens externas tiveram o crédito de HP bloqueado automaticamente.
            </p>
            <div className="space-y-2">
              {pendingAudits.map((ev) => {
                const prt = S.partners.find((p) => p.id === ev.partnerId);
                return (
                  <div
                    key={ev.id}
                    className="bg-white rounded-xl p-3 border border-[#FDE68A] space-y-2 text-xs"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-extrabold text-[#111317]">{ev.t}</p>
                        <p className="text-[11px] text-[#6E7381]">
                          Parceiro: {prt?.name || ev.partnerId} · {ev.auditReason}
                        </p>
                      </div>
                      <span className="px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#92400E] text-[10px] font-black uppercase">
                        Pendente
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          const resp = await fetch("/api/hezi/events/audit-resolve", {
                            method: "POST",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ eventId: ev.id, decision: "approve_hp" }),
                          });
                          const data = (await resp.json().catch(() => ({}))) as any;
                          if (resp.ok && data.ok) {
                            useHeziPlatform.setState((st) => ({
                              ...st,
                              evs: st.evs.map((x) => (x.id === ev.id ? data.event : x)),
                              hpLedger: data.hpLedger ?? st.hpLedger,
                              users: data.users ?? st.users,
                              lastModified: Date.now(),
                            }));
                            S.say(`HP liberado para "${ev.t}"!`);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#047857] text-white text-[11px] font-extrabold"
                      >
                        ✓ Aprovar HP Oficial
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          const resp = await fetch("/api/hezi/events/audit-resolve", {
                            method: "POST",
                            headers: { "content-type": "application/json" },
                            body: JSON.stringify({ eventId: ev.id, decision: "gp_only" }),
                          });
                          const data = (await resp.json().catch(() => ({}))) as any;
                          if (resp.ok && data.ok) {
                            useHeziPlatform.setState((st) => ({
                              ...st,
                              evs: st.evs.map((x) => (x.id === ev.id ? data.event : x)),
                              users: data.users ?? st.users,
                              lastModified: Date.now(),
                            }));
                            S.say(`"${ev.t}" convertido para GP apenas.`);
                          }
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#111317] text-white text-[11px] font-extrabold"
                      >
                        Converter só para GP
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      <div className={C + " p-4 space-y-3"}>
        <div>
          <p className="font-extrabold text-sm text-[#111317]">
            🏢 Cadastrar Novo Parceiro (Hub & Spoke)
          </p>
          <p className="text-xs text-[#6E7381]">
            Configure o pacote modular do parceiro (3 presets ou personalizado com 4 interruptores).
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Nome do projeto / escola / prefeitura"
            className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm outline-none"
          />
          <input
            value={city}
            onChange={(e) => setCity(e.target.value)}
            placeholder="Cidade (ex: São Paulo)"
            className="w-full bg-[#F4F5F7] rounded-xl px-4 py-3 text-sm outline-none"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-[11px] font-extrabold uppercase tracking-wider text-[#6E7381]">
            Pacote Modular
          </label>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              [
                ["events_only", PARTNER_PACKAGE_PRESETS.events_only.label],
                ["project_pass", PARTNER_PACKAGE_PRESETS.project_pass.label],
                ["official_center", PARTNER_PACKAGE_PRESETS.official_center.label],
                ["custom", "4. Personalizado (Custom)"],
              ] as [PartnerPackageTier, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => selectTier(k)}
                className={
                  "text-left rounded-xl px-3 py-2.5 border text-xs font-extrabold transition " +
                  (tier === k
                    ? "border-[#FF5400] bg-[#FFF4EE] text-[#FF5400]"
                    : "border-[#EAEBEF] bg-[#F4F5F7] text-[#111317]")
                }
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              ["events", "Eventos (HP) & Pelada"],
              ["training", "Treinos & Chamada"],
              ["heziPass", "Hezi Pass (GP)"],
              ["ovr", "Avaliador OVR"],
            ] as [keyof PartnerModules, string][]
          ).map(([modKey, modLabel]) => (
            <label
              key={modKey}
              className="flex items-center gap-2 bg-[#F4F5F7] rounded-xl px-3 py-2.5 text-xs font-bold text-[#111317] cursor-pointer"
            >
              <input
                type="checkbox"
                checked={modules[modKey]}
                onChange={(e) => {
                  setTier("custom");
                  setModules({ ...modules, [modKey]: e.target.checked });
                }}
                className="w-4 h-4 accent-[#FF5400]"
              />
              <span className="leading-tight">{modLabel}</span>
            </label>
          ))}
        </div>

        <Btn
          dis={!name.trim() || !city.trim()}
          onClick={() => {
            const newPartner: HeziPartner = {
              id: `prt-${Date.now()}`,
              name: name.trim(),
              slug: slugify(name.trim()) || `parceiro-${Date.now()}`,
              city: city.trim(),
              packageTier: tier,
              modules: { ...modules },
              active: true,
              createdAt: Date.now(),
            };
            S.addPartner(newPartner);
            setName("");
            setCity("");
            selectTier("events_only");
            S.say(`Parceiro "${newPartner.name}" criado com sucesso!`);
          }}
          c={OB}
        >
          <Plus className="w-4 h-4" />
          Cadastrar Parceiro
        </Btn>
      </div>

      {(() => {
        const legacyPartners = usePartnerStore.getState().partners || [];
        const mergedPartners: HeziPartner[] = [
          ...S.partners,
          ...legacyPartners
            .filter(
              (lp) =>
                !S.partners.some((sp) => sp.id === lp.id || sp.slug === lp.slug),
            )
            .map((lp): HeziPartner => ({
              id: lp.id,
              name: lp.name,
              slug: lp.slug,
              city: lp.city || "",
              packageTier: "official_center",
              active: true,
              modules: { events: true, training: true, heziPass: true, ovr: true },
              createdAt: Date.now(),
            })),
        ];
        if (mergedPartners.length === 0) {
          return (
            <div className={C + " p-6 text-center text-xs text-[#6E7381]"}>
              Nenhum parceiro cadastrado ainda.
            </div>
          );
        }
        return (
          <div className="space-y-3">
            {mergedPartners.map((p) => {
            const matchingLegacy = legacyPartners.filter(
              (lp) => lp.id === p.id || lp.slug === p.slug,
            );
            const aliasIds = new Set<string>([
              p.id,
              ...matchingLegacy.map((lp) => lp.id),
            ]);
            const legacyOwnerIds = new Set<number>(
              matchingLegacy
                .map((lp) => lp.user_id)
                .filter((oid): oid is number => typeof oid === "number"),
            );
            const managers = S.users.filter(
              (u) =>
                (u.managedPartnerId && aliasIds.has(u.managedPartnerId)) ||
                legacyOwnerIds.has(u.id),
            );
            const linkedAthletes = S.users.filter((u) => {
              const pid = u.basePartnerId || u.base_partner_id;
              return Boolean(pid && aliasIds.has(pid));
            });
            const isEditing = editingPartnerId === p.id;
            return (
              <div key={p.id} className={C + " p-4 space-y-3"}>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-extrabold text-sm text-[#111317]">
                        {p.name}
                      </p>
                      <Chip
                        c={
                          p.active
                            ? "bg-[#ECFDF5] text-[#10B981]"
                            : "bg-[#FEF2F2] text-[#EF4444]"
                        }
                      >
                        {p.active ? "Ativo" : "Inativo"}
                      </Chip>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
                        {p.packageTier === "custom"
                          ? "Personalizado"
                          : PARTNER_PACKAGE_PRESETS[p.packageTier].label}
                      </span>
                    </div>
                    <p className="text-xs text-[#6E7381] mt-0.5">
                      📍 {p.city} · slug: <code>{p.slug}</code> · {linkedAthletes.length} atletas · {managers.length} gestor(es)
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        S.updPartner(p.id, { active: !p.active })
                      }
                      className="text-xs font-bold px-2.5 py-1.5 rounded-lg bg-[#F4F5F7] text-[#111317]"
                    >
                      {p.active ? "Pausar" : "Ativar"}
                    </button>
                    {onOpenPartnerPanel && (
                      <button
                        type="button"
                        onClick={() => onOpenPartnerPanel(p.id)}
                        className="text-xs font-extrabold px-2.5 py-1.5 rounded-lg bg-[#111317] text-white hover:bg-[#FF5400] transition"
                      >
                        Abrir Painel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPartnerId(isEditing ? null : p.id)
                      }
                      className="text-xs font-bold px-2.5 py-1.5 rounded-lg bg-[#FFF4EE] text-[#FF5400]"
                    >
                      {isEditing ? "Fechar" : "Configurar"}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (
                          window.confirm(
                            `Excluir parceiro "${p.name}"? Os usuários vinculados perderão o vínculo.`,
                          )
                        ) {
                          S.deletePartner(p.id);
                          S.say(`Parceiro "${p.name}" removido.`);
                        }
                      }}
                      className="text-xs font-bold px-2 py-1.5 rounded-lg text-[#EF4444] hover:bg-[#FEF2F2]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(
                    [
                      ["events", "Eventos"],
                      ["training", "Treinos"],
                      ["heziPass", "Hezi Pass"],
                      ["ovr", "OVR"],
                    ] as [keyof PartnerModules, string][]
                  ).map(([mk, ml]) => (
                    <label
                      key={mk}
                      className="flex items-center gap-2 bg-[#F4F5F7] rounded-lg px-2.5 py-1.5 text-[11px] font-bold text-[#111317] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={p.modules[mk]}
                        onChange={(e) =>
                          S.updPartner(p.id, {
                            packageTier: "custom",
                            modules: { ...p.modules, [mk]: e.target.checked },
                          })
                        }
                        className="w-3.5 h-3.5 accent-[#FF5400]"
                      />
                      {ml}
                    </label>
                  ))}
                </div>

                {isEditing && (
                  <div className="bg-[#FFF4EE] border border-[#FFD8C2] rounded-xl p-3 space-y-2.5">
                    <p className="text-xs font-extrabold text-[#111317]">
                      Vincular Gestor do Parceiro (acesso ao Painel do Parceiro)
                    </p>
                    {managers.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {managers.map((m) => (
                          <span
                            key={m.id}
                            className="inline-flex items-center gap-1.5 bg-white border border-[#EAEBEF] rounded-lg px-2.5 py-1 text-xs font-bold text-[#111317]"
                          >
                            🏢 {m.nome}
                            <button
                              type="button"
                              onClick={() => {
                                S.upd(m.id, { managedPartnerId: undefined });
                                S.say(`${m.nome} removido como gestor de ${p.name}.`);
                              }}
                              className="text-[#EF4444] font-extrabold ml-1"
                              title="Remover gestor"
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <input
                      value={managerSearch}
                      onChange={(e) => setManagerSearch(e.target.value)}
                      placeholder="Digite 1+ letra (ex: L, @lucas, e-mail) para sugerir..."
                      className="w-full bg-white rounded-xl px-3 py-2 text-xs outline-none border border-[#EAEBEF]"
                    />
                    {managerSearch.trim().length >= 1 && (
                      <div className="max-h-48 overflow-y-auto space-y-1">
                        {S.users
                          .filter((u) => {
                            if (u.managedPartnerId === p.id) return false;
                            const q = managerSearch.trim().toLowerCase().replace(/^@/, "");
                            return (
                              u.nome.toLowerCase().includes(q) ||
                              (u.apelido || "").toLowerCase().includes(q) ||
                              (u.username || "").toLowerCase().includes(q) ||
                              (u.email || "").toLowerCase().includes(q)
                            );
                          })
                          .slice(0, 8)
                          .map((u) => (
                            <div
                              key={u.id}
                              className="flex items-center justify-between bg-white rounded-lg px-3 py-2 text-xs"
                            >
                              <span className="font-bold text-[#111317] truncate">
                                {u.nome} ({u.email || u.username || `#${u.id}`})
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  S.upd(u.id, {
                                    managedPartnerId: p.id,
                                    basePartnerId: u.basePartnerId || p.id,
                                  });
                                  setManagerSearch("");
                                  S.say(`${u.nome} vinculado como gestor de ${p.name}!`);
                                }}
                                className="shrink-0 rounded-lg bg-[#FF5400] text-white font-extrabold px-2.5 py-1"
                              >
                                + Vincular Gestor
                              </button>
                            </div>
                          ))}
                      </div>
                    )}
                    <div className="pt-2 border-t border-[#FFD8C2]/70 space-y-2">
                      <p className="text-xs font-extrabold text-[#111317]">
                        Alunos do Projeto (Override Admin · {linkedAthletes.length})
                      </p>
                      {linkedAthletes.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {linkedAthletes.map((a) => (
                            <span
                              key={a.id}
                              className="inline-flex items-center gap-1.5 bg-white border border-[#EAEBEF] rounded-lg px-2.5 py-1 text-xs font-bold text-[#111317]"
                            >
                              🏀 {a.apelido || a.nome}
                              <button
                                type="button"
                                onClick={() => {
                                  S.upd(a.id, {
                                    basePartnerId: undefined,
                                    base_partner_id: undefined,
                                    enrollment_status: "none",
                                  });
                                  S.say(`${a.nome} desvinculado de ${p.name}.`);
                                }}
                                className="text-[#EF4444] font-extrabold ml-1"
                                title="Desvincular aluno"
                              >
                                ✕
                              </button>
                            </span>
                          ))}
                        </div>
                      )}
                      <input
                        value={studentSearch}
                        onChange={(e) => setStudentSearch(e.target.value)}
                        placeholder="Digite 1+ letra para vincular aluno direto (override Admin)..."
                        className="w-full bg-white rounded-xl px-3 py-2 text-xs outline-none border border-[#EAEBEF]"
                      />
                      {studentSearch.trim().length >= 1 && (
                        <div className="max-h-48 overflow-y-auto space-y-1">
                          {S.users
                            .filter((u) => {
                              const pid = u.basePartnerId || u.base_partner_id;
                              if (pid && aliasIds.has(pid)) return false;
                              const q = studentSearch.trim().toLowerCase().replace(/^@/, "");
                              return (
                                u.nome.toLowerCase().includes(q) ||
                                (u.apelido || "").toLowerCase().includes(q) ||
                                (u.username || "").toLowerCase().includes(q) ||
                                (u.email || "").toLowerCase().includes(q)
                              );
                            })
                            .slice(0, 8)
                            .map((u) => (
                              <div
                                key={u.id}
                                className="flex items-center justify-between bg-white rounded-lg px-3 py-2 text-xs"
                              >
                                <div className="min-w-0 pr-2">
                                  <p className="font-bold truncate">{u.nome}</p>
                                  <p className="text-[11px] text-[#6E7381] truncate">
                                    {u.username ? `@${u.username}` : u.email || `ID #${u.id}`}
                                  </p>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    S.upd(u.id, {
                                      basePartnerId: p.id,
                                      base_partner_id: p.id,
                                      enrollment_status: "regular",
                                      pendingPartnerInvite: null,
                                    });
                                    setStudentSearch("");
                                    S.say(`${u.nome} vinculado como aluno de ${p.name}!`);
                                  }}
                                  className="shrink-0 rounded-lg bg-[#111317] text-white font-extrabold px-2.5 py-1 hover:bg-[#FF5400] transition"
                                >
                                  + Vincular Aluno
                                </button>
                              </div>
                            ))}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {isEditing && p.modules.heziPass && (
                  <PartnerGpConfigCard
                    partner={p}
                    onSave={(gpConfig) => {
                      S.updPartner(p.id, { gpConfig });
                      S.say(`Hezi Pass de "${p.name}" atualizado!`);
                    }}
                  />
                )}
              </div>
            );
          })}
          </div>
        );
      })()}
    </div>
  );
}

export function Staff({
  S,
  initialSubTab,
  onSubTabChange,
  profileSubTab = "perfil",
  onOpenPartnerPanel,
}: {
  S: AppContextProps;
  initialSubTab?: StaffSubTabKey;
  onSubTabChange?: (st: StaffSubTabKey) => void;
  profileSubTab?: "perfil" | "pass";
  onOpenPartnerPanel?: (partnerId: string) => void;
}) {
  const adm = S.role === "admin";
  const isPartner = S.role === "partner" && Boolean(S.currentPartner);
  const activePartner = S.currentPartner;

  const scopedS: AppContextProps = isPartner && activePartner
    ? {
        ...S,
        users: S.users.filter((u) => u.basePartnerId === activePartner.id),
        evs: S.evs.filter((e) => e.partnerId === activePartner.id),
        notifications: S.notifications.filter((n) => {
          if (!n.eventId) return true;
          const ev = S.evs.find((x) => x.id === n.eventId);
          return ev?.partnerId === activePartner.id;
        }),
      }
    : S;

  const defaultTab: StaffSubTabKey = isPartner
    ? activePartner?.modules.events
      ? "ev"
      : activePartner?.modules.training
        ? "al"
        : activePartner?.modules.ovr
          ? "av"
          : "nf"
    : "ev";

  const [t, setT] = useState<StaffSubTabKey>(
    initialSubTab && initialSubTab !== "cm" ? initialSubTab : defaultTab,
  );

  useEffect(() => {
    if (initialSubTab) setT(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    if (isPartner && activePartner) {
      void fetch("/api/hezi/partner/check", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ partnerId: activePartner.id }),
      }).catch(() => {});
    }
  }, [isPartner, activePartner?.id]);

  const cmEvents = scopedS.evs.filter((e) => Boolean(e.courtMasterEnabled));
  const [selectedCmEventId, setSelectedCmEventId] = useState<number | null>(null);
  const activeCmEvent =
    cmEvents.find((e) => e.id === selectedCmEventId) || cmEvents[0] || null;

  const partnerTabAllowed = (key: StaffSubTabKey): boolean => {
    if (!isPartner || !activePartner) return true;
    if (key === "ev") return activePartner.modules.events;
    if (key === "al") return activePartner.modules.training;
    if (key === "av") return activePartner.modules.ovr;
    if (key === "cm") return activePartner.modules.events;
    if (key === "nf" || key === "perfil") return true;
    return false;
  };

  return (
    <div className="p-4 space-y-4">
      {isPartner && activePartner && t !== "perfil" && (
        <div className={C + " p-3.5 flex flex-wrap items-center justify-between gap-2 border-l-4 border-l-[#FF5400]"}>
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF5400]">
              🏢 Painel do Parceiro · {activePartner.name}
            </p>
            <p className="text-[11px] text-[#6E7381]">
              Módulos ativos:{" "}
              {[
                activePartner.modules.events && "Eventos",
                activePartner.modules.training && "Treinos",
                activePartner.modules.heziPass && "Hezi Pass",
                activePartner.modules.ovr && "OVR",
              ]
                .filter(Boolean)
                .join(" · ") || "Nenhum"}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {activePartner.modules.events && (
              <button
                type="button"
                onClick={() => {
                  setT("ev");
                  onSubTabChange?.("ev");
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold ${t === "ev" ? "bg-[#FF5400] text-white" : "bg-[#F4F5F7] text-[#111317]"}`}
              >
                📅 Eventos
              </button>
            )}
            {activePartner.modules.training && (
              <button
                type="button"
                onClick={() => {
                  setT("al");
                  onSubTabChange?.("al");
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold ${t === "al" ? "bg-[#FF5400] text-white" : "bg-[#F4F5F7] text-[#111317]"}`}
              >
                ⚡ Alunos & Treinos
              </button>
            )}
            {activePartner.modules.ovr && (
              <button
                type="button"
                onClick={() => {
                  setT("av");
                  onSubTabChange?.("av");
                }}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold ${t === "av" ? "bg-[#FF5400] text-white" : "bg-[#F4F5F7] text-[#111317]"}`}
              >
                📊 Avaliar OVR
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setT("nf");
                onSubTabChange?.("nf");
              }}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-extrabold ${t === "nf" ? "bg-[#FF5400] text-white" : "bg-[#F4F5F7] text-[#111317]"}`}
            >
              🔔 Notificações
            </button>
          </div>
        </div>
      )}

      {!partnerTabAllowed(t) ? (
        <div className={C + " p-6 text-center space-y-2"}>
          <Lock className="w-7 h-7 text-[#FF5400] mx-auto" />
          <h3 className="font-extrabold text-base text-[#111317]">
            Módulo não habilitado no seu pacote
          </h3>
          <p className="text-xs text-[#6E7381]">
            Este recurso não está ativo para o parceiro {activePartner?.name}.
          </p>
        </div>
      ) : t === "nf" ? (
        <NotificacoesStaff S={scopedS} />
      ) : t === "av" ? (
        <Avaliar S={scopedS} />
      ) : t === "al" ? (
        <Assinantes S={scopedS} />
      ) : t === "us" && !isPartner ? (
        <UsuariosGeral S={S} />
      ) : t === "ev" ? (
        <Eventos S={scopedS} />
      ) : t === "pa" && adm ? (
        <ParceirosPanel S={S} onOpenPartnerPanel={onOpenPartnerPanel} />
      ) : t === "db" && adm ? (
        <BancoDados S={S} />
      ) : t === "perfil" && S.me ? (
        <Painel S={S} initialSubTab={profileSubTab} />
      ) : !activeCmEvent ? (
        <div className={C + " p-6 text-center space-y-3"}>
          <div className="w-12 h-12 rounded-full bg-[#FFF4EE] text-[#FF5400] flex items-center justify-center mx-auto">
            <Lock className="w-6 h-6" />
          </div>
          <h3 className="font-extrabold text-base text-[#111317]">
            Nenhum evento com Court Master ativo
          </h3>
          <p className="text-xs text-[#6E7381] max-w-sm mx-auto">
            O organizador de quadra Court Master é opcional por evento. Crie ou edite um evento na aba <b>Eventos</b> marcando <b>Ativar Court Master</b>.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className={C + " p-3 flex flex-wrap items-center justify-between gap-2"}>
            <div>
              <p className="font-extrabold text-sm text-[#111317]">
                Court Master · {activeCmEvent.t}
              </p>
              <p className="text-xs text-[#6E7381]">
                Instância isolada do evento #{activeCmEvent.id}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {cmEvents.length > 1 && (
                <select
                  value={activeCmEvent.id}
                  onChange={(e) => setSelectedCmEventId(Number(e.target.value))}
                  className="bg-[#F4F5F7] rounded-xl px-3 py-2 text-xs font-bold outline-none"
                >
                  {cmEvents.map((ev) => (
                    <option key={ev.id} value={ev.id}>
                      {ev.t}
                    </option>
                  ))}
                </select>
              )}
              {(adm || isPartner) && (
                <button
                  type="button"
                  onClick={() => {
                    if (
                      !window.confirm(
                        `Encerrar "${activeCmEvent.t}" no Court Master, salvar no histórico e limpar jogadores/fila?`,
                      )
                    ) {
                      return;
                    }
                    const evSnap = usePelada.getState().getEventPelada(activeCmEvent.id);
                    const participantSet = new Set<string>();
                    Object.values(evSnap.players).forEach((p) => {
                      if (p.name) participantSet.add(p.name);
                    });
                    [...(activeCmEvent.f || []), ...(activeCmEvent.rewardedUids || [])].forEach((uid) => {
                      const usr = S.users.find((u) => u.id === uid);
                      if (usr) participantSet.add((usr.apelido && usr.apelido.trim()) || usr.nome);
                    });
                    const teamRanking = Object.values(evSnap.teamStats || {})
                      .map((ts) => ({
                        teamName: (ts as any).name || (ts as any).teamName || "Time",
                        wins: ts.wins,
                        games: ((ts as any).wins || 0) + ((ts as any).losses || 0),
                      }))
                      .sort((a, b) => b.wins - a.wins);
                    if (participantSet.size > 0 || teamRanking.length > 0) {
                      useHeziPlatform.getState().addEventHistory({
                        id: `hist-cm-${Date.now()}`,
                        eventId: activeCmEvent.id,
                        title: activeCmEvent.t,
                        tp: activeCmEvent.tp,
                        q: activeCmEvent.q,
                        l: activeCmEvent.l,
                        endedAt: new Date().toISOString(),
                        participants: Array.from(participantSet),
                        teamRanking,
                        actionLog: (evSnap.actionLog || []).map((a: any) =>
                          typeof a === "string" ? a : a.text || JSON.stringify(a),
                        ),
                      });
                    }
                    const peladaStore = usePelada.getState();
                    peladaStore.setActiveEventId(activeCmEvent.id);
                    peladaStore.resetNight();
                    S.setEvs(S.evs.filter((ev) => ev.id !== activeCmEvent.id));
                    S.say("Evento encerrado, salvo no histórico e Court Master limpo!");
                  }}
                  className="rounded-xl bg-[#FF5400] hover:bg-[#E04800] text-white text-xs font-extrabold px-3 py-2 transition active:scale-95"
                >
                   Encerrar e Limpar
                </button>
              )}
              <Users className="w-5 h-5 text-[#FF5400]" />
            </div>
          </div>
          <CourtMasterOrganizer embedded eventId={activeCmEvent.id} />
        </div>
      )}
    </div>
  );
}

