import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { usePartnerStore } from "@/features/partners/services/partnerService";
import { ActivityModal } from "@/features/partners/pages/ActivityModal";
import { countTournamentsPlayed } from "@/features/partners/utils/tournamentStats";
import { CATEGORY_LABELS, TIER_LABELS } from "@/features/partners/constants/hpTable";
import type { CategoryCode } from "@/features/partners/types";
import { useTeamStore } from "@/features/teams/services/teamService";
import {
  computeOfficialHpRanking,
  type RankedEntity,
  type RankingModalityTab,
  type RankingPeriodFilter,
} from "@/features/rankings/services/rankingService";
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
  hasEvaluatedOvr,
  formatOvrDisplay,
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
  isActiveMember,
  getEventEntryPoints,
  buildDefaultGpConfig,
  getUserSeasonGp,
  type CatKey,
  type NanoKey,
  type HeziUser,
  type HeziEventItem,
  type HeziNotification,
  type HeziPartner,
} from "@/lib/hezi/store";
import {
  usePelada,
  getPlayerPeladaStatus,
  currentDurationMs,
  computeElapsed,
  getMaxTeamSize,
} from "@/lib/pelada/store";
import { useRealtimeSync } from "@/lib/hezi/sync";
import { CourtMasterOrganizer, useTick } from "@/routes/pelada";
import { RadarHabilidades } from "@/components/hezi/RadarHabilidades";
import { AssinantePage } from "@/components/hezi/AssinantePage";
import type { AppContextProps, AppTab, StaffSubTabKey } from "@/components/hezi/types";
import { C, OB, btBase, Btn, Chip, Hd } from "@/components/hezi/shared";
import { Av, GRN, RED, AVATAR_ICONS, compressImageFileToDataUrl } from "@/routes/index";
import { sanitizeUsername, validatePasswordRules, formatDateInput } from "./AuthComponents";

export function Pass({
  u,
  partners = [],
  selectedWalletId,
  onSelectWallet,
}: {
  u: HeziUser;
  partners?: HeziPartner[];
  selectedWalletId?: string;
  onSelectWallet?: (id: string) => void;
}) {
  const linkedPartner = u.basePartnerId
    ? partners.find((p) => p.id === u.basePartnerId && p.active && p.modules?.heziPass)
    : undefined;

  const [internalWalletId, setInternalWalletId] = useState<string>(
    () => linkedPartner?.id || "hezi",
  );
  const activeWalletId = selectedWalletId ?? internalWalletId;
  const setWalletId = (id: string) => {
    setInternalWalletId(id);
    onSelectWallet?.(id);
  };

  const globalPassConfig = useHeziPlatform((s) => s.globalPassConfig);
  const activePartner =
    activeWalletId !== "hezi"
      ? partners.find((p) => p.id === activeWalletId && p.active && p.modules?.heziPass)
      : undefined;

  const effectiveWalletId = activePartner ? activePartner.id : "hezi";
  const partnerCfg = activePartner
    ? activePartner.gpConfig || buildDefaultGpConfig()
    : globalPassConfig || null;
  const seasonId = partnerCfg ? partnerCfg.seasonId : "2026-T1";

  const gpVal = getUserSeasonGp(u, effectiveWalletId, seasonId);
  const milestones: [number, string][] = partnerCfg
    ? partnerCfg.rewards.map((rw) => [rw.targetGp, rw.title])
    : PASS;

  const nx = milestones.find((p) => gpVal < p[0]);
  const pct = nx ? Math.min(100, Math.round((gpVal / nx[0]) * 100)) : 100;

  return (
    <div className={C + " p-4 space-y-3"}>
      {linkedPartner && (
        <div className="flex items-center gap-1.5 bg-[#F4F5F7] p-1 rounded-xl">
          <button
            type="button"
            onClick={() => setWalletId(linkedPartner.id)}
            className={
              "flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-extrabold transition " +
              (effectiveWalletId === linkedPartner.id
                ? "bg-white text-[#FF5400] shadow-sm"
                : "text-[#6E7381] hover:text-[#111317]")
            }
          >
            🏢 {linkedPartner.name}
          </button>
          <button
            type="button"
            onClick={() => setWalletId("hezi")}
            className={
              "flex-1 py-1.5 px-2.5 rounded-lg text-[11px] font-extrabold transition " +
              (effectiveWalletId === "hezi"
                ? "bg-white text-[#FF5400] shadow-sm"
                : "text-[#6E7381] hover:text-[#111317]")
            }
          >
            🔥 Passe Global HEZI
          </button>
        </div>
      )}

      <div>
        <div className="flex items-center justify-between mb-1.5">
          <p className="font-extrabold text-[#111317] flex items-center gap-1.5">
            <Trophy className="w-4 h-4 text-[#FF5400]" />
            {activePartner
              ? `Passe · ${activePartner.name} (${seasonId})`
              : `Hezi Pass · ${seasonId}`}
          </p>
          <span className="n text-xs font-bold text-[#FF5400]">{pct}%</span>
        </div>
        <div className="h-3 rounded-full bg-[#F4F5F7] overflow-hidden">
          <div
            className="h-full bg-gradient-to-r from-[#FF5400] to-[#FF8800] rounded-full transition-all duration-700"
            style={{ width: pct + "%" }}
          />
        </div>
        <p className="text-xs text-[#6E7381] mt-2">
          <span className="n font-bold text-[#111317]">{gpVal}</span> GP (Grind Points)
          acumulados ·{" "}
          {nx
            ? `faltam ${nx[0] - gpVal} GP para desbloquear o Nível ${milestones.indexOf(nx) + 1}`
            : "Passe completo!"}
        </p>
      </div>

      <div>
        {milestones.map(([h, r], i) => {
          const ok = gpVal >= h;
          const isClaimed = (u.claimedRewards || []).some(
            (c) =>
              c.partnerId === effectiveWalletId &&
              c.seasonId === seasonId &&
              c.level === i + 1,
          );
          return (
            <div
              key={`${i}-${h}`}
              className={
                "flex items-center gap-3 py-2.5 border-t border-[#EAEBEF] " +
                (ok ? "" : "opacity-75")
              }
            >
              <span
                className={
                  "w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 " +
                  (ok ? GRN : "bg-[#F4F5F7] text-[#6E7381]")
                }
              >
                {ok ? "✓" : i + 1}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-bold text-[#111317]">
                    Nível {i + 1} · <span className="n">{h} GP</span>
                  </p>
                  <span
                    className={
                      "text-xs font-extrabold uppercase px-2 py-0.5 rounded-full " +
                      (isClaimed
                        ? "bg-emerald-600 text-white"
                        : ok
                          ? GRN
                          : "bg-[#F4F5F7] text-[#6E7381]")
                    }
                  >
                    {isClaimed ? "Entregue ✓" : ok ? "Desbloqueado" : "Em progresso"}
                  </span>
                </div>
                <p className="text-xs text-[#6E7381]">{r}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function Boletim({ u }: { u: HeziUser }) {
  const [o, setO] = useState<string>("ban");
  const sub = u.sub || baseSub;
  const r = u.r || mkR(sub);
  const bd = u.bd || B0();
  const latestEval = u.evalHistory?.[0];
  const isLatestV2 = latestEval?.version === 2 && Boolean(latestEval.rawV2);

  const handleRadarSelect = (k: CatKey) => {
    setO(k);
    window.setTimeout(() => {
      document
        .getElementById(`boletim-cat-${k}`)
        ?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 60);
  };

  return (
    <div>
      <RadarHabilidades u={u} selectedKey={o} onSelectCat={handleRadarSelect} />
      <Hd>Boletim de Habilidades & Badges</Hd>
      <p className="text-xs text-[#6E7381] mb-3">
        {u.ev
          ? `Última avaliação: ${u.ev.d} · Ciclo ${u.ev.c}`
          : "Atleta ainda não avaliado (???). Agende uma avaliação presencial em /treinos."}
      </p>

      {isLatestV2 && latestEval?.rawV2 && (
        <div className="space-y-3 mb-4">
          <div className={C + " p-3.5 space-y-2"}>
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#111317]">
              Dados Reais Medidos (Combine v2)
            </p>
            <div className="flex flex-wrap gap-1.5 text-[11px] font-bold">
              {typeof latestEval.rawV2.t1_verticalJumpCm === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Salto: {latestEval.rawV2.t1_verticalJumpCm} cm
                </span>
              )}
              {typeof latestEval.rawV2.t2_sprint34Sec === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Sprint 3/4: {latestEval.rawV2.t2_sprint34Sec.toFixed(2)}s
                </span>
              )}
              {typeof latestEval.rawV2.t3_laneAgilitySec === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Lane Agility: {(latestEval.rawV2.t3_laneAgilitySec + (latestEval.rawV2.t3_laneAgilityPenalties || 0)).toFixed(2)}s
                </span>
              )}
              {typeof latestEval.rawV2.t4_slalomSec === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Slalom: {(latestEval.rawV2.t4_slalomSec + (latestEval.rawV2.t4_slalomDrops || 0) * 1.5).toFixed(2)}s
                </span>
              )}
              {(typeof latestEval.rawV2.t5_finishRight === "number" ||
                typeof latestEval.rawV2.t5_finishLeft === "number") && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Finalização: {latestEval.rawV2.t5_finishRight ?? "—"}/10 Dir ·{" "}
                  {latestEval.rawV2.t5_finishLeft ?? "—"}/10 Esq
                </span>
              )}
              {(typeof latestEval.rawV2.t6_passRight === "number" ||
                typeof latestEval.rawV2.t6_passLeft === "number") && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Passe: {latestEval.rawV2.t6_passRight ?? "—"}/5 Dir ·{" "}
                  {latestEval.rawV2.t6_passLeft ?? "—"}/5 Esq
                </span>
              )}
              {typeof latestEval.rawV2.t7_readReact === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Read &amp; React: {latestEval.rawV2.t7_readReact}/10
                </span>
              )}
              {typeof latestEval.rawV2.t8_midRange === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Meia Distância: {latestEval.rawV2.t8_midRange}/10
                </span>
              )}
              {typeof latestEval.rawV2.t9_threePt === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  3 Pontos: {latestEval.rawV2.t9_threePt}/10
                </span>
              )}
              {typeof latestEval.rawV2.t10_freeThrow === "number" && (
                <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#111317] n">
                  Lance Livre: {latestEval.rawV2.t10_freeThrow}/10
                </span>
              )}
            </div>
          </div>

          {Array.isArray(latestEval.diagnostics) && latestEval.diagnostics.length > 0 && (
            <div className="bg-[#FFF4EE] border border-[#FF5400]/25 rounded-2xl p-3.5 space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF5400]">
                Diagnóstico Técnico &amp; Próximo Foco
              </p>
              <div className="space-y-2">
                {latestEval.diagnostics.map((tip) => (
                  <div key={tip.code} className="bg-white rounded-xl p-2.5 text-xs space-y-1">
                    <p className="font-extrabold text-[#111317]">{tip.title}</p>
                    <p className="text-[#6E7381]">{tip.advice}</p>
                    <p className="font-bold text-[#FF5400]">Treino sugerido: {tip.drill}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {CATS.map((c) => {
          const open = o === c.k;
          const catScore = sub[c.k] ?? 65;
          const b = catScore >= 90 ? 3 : catScore >= 80 ? 2 : catScore >= 70 ? 1 : 0;
          const sCount = bd[c.k]?.s ?? 0;
          const asym =
            c.k === "ban" && Math.abs((r.dir ?? 0) - (r.esq ?? 0)) > 4;
          return (
            <div key={c.k} id={`boletim-cat-${c.k}`} className={C}>
              <button
                type="button"
                onClick={() => setO(open ? "" : c.k)}
                className="w-full flex items-center gap-3 p-3.5 text-left"
              >
                <img
                  src={`/badges/${c.k}.png`}
                  alt={c.t}
                  className={`w-12 h-12 object-contain shrink-0 transition ${
                    b === 0 ? "opacity-45 grayscale" : ""
                  }`}
                />
                <div className="flex-1 min-w-0">
                  <p className="font-bold text-[13px] leading-tight text-[#111317]">
                    {c.t}
                  </p>
                  <p className="text-xs text-[#6E7381]">
                    Badge: {BE[b]} {BN[b]}
                    {b === 0
                      ? " · Atinja 70 pts para desbloquear Bronze"
                      : b === 3
                        ? " · Nível máximo atingido!"
                        : ` · Peso ${Math.round(W[c.k] * 100)}%`}
                  </p>
                </div>
                <span className="text-lg">{BE[b]}</span>
                <span className="n font-bold text-xl w-9 text-right text-[#111317]">
                  {sub[c.k]}
                </span>
                {open ? (
                  <ChevronUp className="w-4 h-4 text-[#6E7381]" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-[#6E7381]" />
                )}
              </button>
              {open && (
                <div className="px-3.5 pb-3.5 space-y-2 border-t border-[#EAEBEF] pt-2.5">
                  {c.n.map(([k, nm]) => (
                    <div
                      key={k}
                      className="flex justify-between items-center text-sm bg-[#F4F5F7] rounded-lg px-3 py-2"
                    >
                      <span className="font-medium text-[#111317]">{nm}</span>
                      <span className="n font-bold text-[#111317]">
                        {!u.ev ? (
                          <span className="text-xs text-[#6E7381]">— /20 (Aguardando avaliação)</span>
                        ) : (
                          <>
                            {r[k] ?? 0}/20 →{" "}
                            <span className="text-[#FF5400]">
                              {nano(r[k] ?? 0)} pts
                            </span>
                          </>
                        )}
                      </span>
                    </div>
                  ))}
                  {asym && (
                    <div className="bg-[#FEF2F2] text-[#EF4444] text-xs font-bold rounded-lg p-3">
                       Assimetria detectada:{" "}
                      {Math.abs((r.dir ?? 0) - (r.esq ?? 0))} acertos de
                      diferença entre mão direita ({r.dir}/20) e esquerda (
                      {r.esq}/20).
                    </div>
                  )}
                  <p className="text-xs text-[#6E7381]">
                    Status da Badge:{" "}
                    <strong className="text-[#111317]">
                      {BE[b]} {BN[b]}
                    </strong>
                    {b < 3
                      ? ` · próxima (${BN[b + 1]}) aos ${THR[b]} pts (2 avaliações seguidas — atual: ${sCount}/2)`
                      : " · Nível máximo atingido!"}
                  </p>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className={C + " p-4 mt-3"}>
        <p className="font-extrabold text-sm mb-1 text-[#111317]">
          Recado Técnico do Professor
        </p>
        <p className="text-sm text-[#6E7381]">
          {u.nota || "Sem recado técnico registrado ainda."}
        </p>
      </div>

      {Array.isArray(u.evalHistory) && u.evalHistory.length > 0 && (
        <details className={C + " p-4 mt-3"}>
          <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-extrabold uppercase tracking-wider text-[#111317]">
            <span>Histórico de Avaliações ({u.evalHistory.length})</span>
            <span className="text-[#FF5400] normal-case">Ver evolução →</span>
          </summary>
          <div className="space-y-2 pt-3">
            {u.evalHistory.map((evItem) => (
              <div
                key={evItem.id}
                className="flex items-center justify-between gap-2 rounded-xl bg-[#F4F5F7] px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <p className="font-bold text-[#111317] truncate">
                    {evItem.date} · {evItem.cycle}
                    {evItem.partnerName ? ` · ${evItem.partnerName}` : ""}
                  </p>
                  {evItem.nota && (
                    <p className="text-[11px] text-[#6E7381] truncate">&ldquo;{evItem.nota}&rdquo;</p>
                  )}
                </div>
                <span className="n font-extrabold text-[#FF5400] shrink-0">
                  {evItem.prevOvr} → {evItem.nextOvr} OVR
                </span>
              </div>
            ))}
          </div>
        </details>
      )}
      <p className="text-center text-xs text-[#6E7381] mt-3">
         Ficha individual privada · Ciclo de avaliação técnica Mensal.
      </p>
    </div>
  );
}

export function ProfileEditModal({
  u,
  existingUsernames,
  close,
  save,
}: {
  u: HeziUser;
  existingUsernames: string[];
  close: () => void;
  save: (patch: Partial<HeziUser>) => void;
}) {
  const [f, setF] = useState({
    nome: u.nome || "",
    username: u.username || "",
    apelido: u.apelido || "",
    dataNascimento: u.dataNascimento || "",
    wpp: u.wpp || "",
    instagram: u.instagram || "",
    email: u.email || "",
    foto: u.foto || "",
    avatarIcon: u.avatarIcon || "",
    novaSenha: "",
  });
  const [uploading, setUploading] = useState(false);

  const canUploadCustomPhoto =
    (u.tipo === "aluno" && u.st !== "ex_aluno") ||
    u.tipo === "professor" ||
    Boolean(u.isModerator);

  const cleanUsername = sanitizeUsername(f.username);
  const usernameTaken =
    cleanUsername.length > 0 &&
    cleanUsername !== sanitizeUsername(u.username || "") &&
    (existingUsernames.includes(cleanUsername) ||
      cleanUsername === "admin" ||
      cleanUsername === "professor" ||
      cleanUsername === "prof");

  const pwdValid =
    f.novaSenha.length === 0 || validatePasswordRules(f.novaSenha).valid;

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 256);
      setF((prev) => ({
        ...prev,
        foto: dataUrl,
        avatarIcon: "",
      }));
    } catch {
      /* ignore */
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-[480px] max-h-[92dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 shadow-2xl border border-[#EAEBEF]">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-[#FF5400]" />
            <h3 className="font-extrabold text-xl text-[#111317]">
              Editar Meu Perfil
            </h3>
          </div>
          <button
            type="button"
            onClick={close}
            className="text-[#6E7381] hover:text-[#111317] p-1.5 rounded-lg"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload de Imagem de Perfil + Seleção de Ícone */}
        <div className="bg-[#F4F5F7] rounded-2xl p-3.5 space-y-3">
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#6E7381]">
            Foto ou Ícone de Perfil
          </p>

          <div className="flex items-center gap-3 bg-white border border-[#EAEBEF] rounded-xl p-2.5">
            <Av
              u={{
                ...u,
                nome: f.nome || u.nome,
                foto: f.foto || undefined,
                avatarIcon: f.avatarIcon || undefined,
              }}
              s="w-12 h-12 text-base"
            />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-extrabold text-[#111317]">
                Imagem de Perfil
              </p>
              <p className="text-[11px] text-[#6E7381] truncate">
                {f.avatarIcon
                  ? `Ícone selecionado: ${f.avatarIcon}`
                  : f.foto
                    ? "Foto anexada ativa"
                    : "Iniciais automáticas"}
              </p>
            </div>
            {canUploadCustomPhoto && (
              <label className="cursor-pointer shrink-0 rounded-xl bg-[#FF5400] hover:bg-[#E04800] text-white text-xs font-extrabold px-3 py-2 flex items-center gap-1.5 transition">
                <Camera className="w-3.5 h-3.5" />
                <span>{uploading ? "..." : "Anexar Imagem"}</span>
                <input
                  type="file"
                  accept="image/*"
                  onChange={handleFileChange}
                  className="hidden"
                />
              </label>
            )}
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setF({ ...f, avatarIcon: "" })}
              className={
                "px-3 py-1.5 rounded-xl text-xs font-extrabold transition " +
                (!f.avatarIcon
                  ? "bg-[#111317] text-white"
                  : "bg-white text-[#6E7381] border border-[#EAEBEF]")
              }
            >
              Usar Foto / Iniciais
            </button>
            {AVATAR_ICONS.map((ic) => (
              <button
                key={ic}
                type="button"
                onClick={() => setF({ ...f, avatarIcon: ic })}
                className={
                  "w-10 h-10 rounded-xl text-lg flex items-center justify-center transition " +
                  (f.avatarIcon === ic
                    ? "bg-[#FF5400] text-white ring-2 ring-[#111317]"
                    : "bg-white border border-[#EAEBEF]")
                }
              >
                {ic}
              </button>
            ))}
          </div>
          {!f.avatarIcon && (
            <div className="flex gap-2">
              <input
                value={f.foto.startsWith("data:") ? "" : f.foto}
                placeholder="Ou cole a URL de uma imagem (opcional)"
                onChange={(e) => setF({ ...f, foto: e.target.value })}
                className="flex-1 bg-white border border-[#EAEBEF] rounded-xl px-3.5 py-2 text-xs font-medium outline-none focus:ring-2 ring-[#FF5400]"
              />
              {f.foto && (
                <button
                  type="button"
                  onClick={() => setF({ ...f, foto: "" })}
                  className="shrink-0 rounded-xl bg-white border border-[#EAEBEF] text-[#EF4444] text-xs font-bold px-2.5 py-2"
                >
                  Remover foto
                </button>
              )}
            </div>
          )}
        </div>

        <div className="space-y-2.5">
          <div>
            <label className="block text-xs font-bold text-[#6E7381] mb-1">
              Nome completo
            </label>
            <input
              value={f.nome}
              onChange={(e) => setF({ ...f, nome: e.target.value })}
              className="w-full bg-[#F4F5F7] rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6E7381] mb-1">
              Nome de usuário (para login)
            </label>
            <input
              value={f.username}
              placeholder="ex: lucas_silva"
              onChange={(e) =>
                setF({ ...f, username: sanitizeUsername(e.target.value) })
              }
              className="w-full bg-[#F4F5F7] rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400]"
            />
            {usernameTaken && (
              <p className="text-xs font-bold text-[#EF4444] mt-1">
                Este nome de usuário já está em uso.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#6E7381] mb-1">
                Apelido
              </label>
              <input
                value={f.apelido}
                onChange={(e) => setF({ ...f, apelido: e.target.value })}
                className="w-full bg-[#F4F5F7] rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6E7381] mb-1">
                Data de nascimento (DD/MM/AAAA)
              </label>
              <div className="relative">
                <input
                  type="text"
                  inputMode="numeric"
                  value={f.dataNascimento}
                  placeholder="DD/MM/AAAA"
                  onChange={(e) =>
                    setF({
                      ...f,
                      dataNascimento: formatDateInput(e.target.value),
                    })
                  }
                  className="w-full bg-[#F4F5F7] rounded-xl px-3.5 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400] pr-8"
                />
                <label
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer text-[#6E7381] hover:text-[#FF5400] p-1"
                  title="Escolher no calendário"
                >
                  <Calendar className="w-4 h-4" />
                  <input
                    type="date"
                    className="sr-only"
                    onChange={(e) => {
                      if (e.target.value) {
                        const [y, m, d] = e.target.value.split("-");
                        setF({ ...f, dataNascimento: `${d}/${m}/${y}` });
                      }
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-xs font-bold text-[#6E7381] mb-1">
                Celular
              </label>
              <input
                value={f.wpp}
                onChange={(e) => setF({ ...f, wpp: e.target.value })}
                className="w-full bg-[#F4F5F7] rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400]"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#6E7381] mb-1">
                Instagram
              </label>
              <input
                value={f.instagram}
                onChange={(e) => setF({ ...f, instagram: e.target.value })}
                className="w-full bg-[#F4F5F7] rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400]"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6E7381] mb-1">
              E-mail
            </label>
            <input
              type="email"
              value={f.email}
              onChange={(e) => setF({ ...f, email: e.target.value })}
              className="w-full bg-[#F4F5F7] rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400]"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[#6E7381] mb-1">
              Nova senha (deixe em branco para manter a atual)
            </label>
            <input
              type="password"
              value={f.novaSenha}
              placeholder="Mín. 8 caracteres, 1 número e 1 especial"
              onChange={(e) => setF({ ...f, novaSenha: e.target.value })}
              className="w-full bg-[#F4F5F7] rounded-xl px-4 py-2.5 text-sm font-medium outline-none focus:ring-2 ring-[#FF5400]"
            />
            {!pwdValid && (
              <p className="text-xs font-bold text-[#EF4444] mt-1">
                A nova senha precisa ter no mínimo 8 caracteres, 1 número e 1
                caractere especial.
              </p>
            )}
          </div>
        </div>

        <Btn
          dis={!f.nome.trim() || !pwdValid || usernameTaken}
          onClick={() => {
            const patch: Partial<HeziUser> = {
              nome: f.nome.trim(),
              username: cleanUsername || undefined,
              apelido: f.apelido.trim(),
              dataNascimento: f.dataNascimento,
              wpp: f.wpp.trim(),
              instagram: f.instagram.trim(),
              email: f.email.trim().toLowerCase(),
              foto: f.foto.trim() || undefined,
              avatarIcon: f.avatarIcon || undefined,
            };
            if (f.novaSenha) {
              patch.senha = f.novaSenha;
            }
            save(patch);
          }}
          c={OB}
        >
          <CheckCircle2 className="w-4 h-4" />
          Salvar Alterações
        </Btn>
      </div>
    </div>
  );
}

export function RankingsPage({ S }: { S: AppContextProps }) {
  const u = S.me;
  const platformHpLedger = useHeziPlatform((st) => st.hpLedger || []);
  const {
    partners: partnerList,
    hpLedger: legacyHpLedger,
    subEvents,
    circuits,
    registrations,
    matches,
    registrations: allRegs = [],
    matches: allMatches = [],
    acceptPartnerInvite,
    rejectPartnerInvite,
    leavePartnerProject,
  } = usePartnerStore();
  const [activityOpen, setActivityOpen] = useState(false);
  const { teams, rosterMembers } = useTeamStore();

  const hpLedger = useMemo(() => {
    const map = new Map<string, (typeof legacyHpLedger)[number]>();
    for (const e of legacyHpLedger) {
      if (e?.id) map.set(e.id, e);
    }
    for (const e of platformHpLedger) {
      if (!e?.id) continue;
      map.set(e.id, {
        id: e.id,
        user_id: e.userId ?? null,
        team_id: e.teamId ?? null,
        entry_scope: e.teamId ? "team" : "individual",
        circuit_id: String(e.eventId),
        sub_event_id: String(e.eventId),
        modality: e.modality,
        category: (e.category || "open_masc") as CategoryCode,
        season_year: e.seasonYear,
        effective_tier: "HEZI_100",
        final_placement: 1,
        real_wins_count: Math.round((Number(e.winBonusHp) || 0) / 2),
        real_losses_count: 0,
        point_diff_sum: 0,
        placement_hp: e.placementHp,
        win_bonus_hp: e.winBonusHp,
        total_hp: e.totalHp,
        status: e.status,
        revoke_reason: null,
        created_at: new Date(e.createdAt).toISOString(),
        participant_name: e.participantName,
        circuit_title: e.eventTitle,
      });
    }
    return Array.from(map.values());
  }, [legacyHpLedger, platformHpLedger]);

  const [modalityTab, setModalityTab] = useState<RankingModalityTab>("all_around");
  const [teamFilter, setTeamFilter] = useState<"3x3" | "5x5">("3x3");
  const [period, setPeriod] = useState<RankingPeriodFilter>("current_season");
  const [category, setCategory] = useState<CategoryCode | "all">("all");
  const [selectedEntity, setSelectedEntity] = useState<RankedEntity | null>(null);

  const userById = useMemo(() => new Map(S.users.map((usr) => [usr.id, usr])), [S.users]);
  const teamById = useMemo(() => new Map(teams.map((t) => [t.id, t])), [teams]);
  const subEventById = useMemo(() => new Map(subEvents.map((s) => [s.id, s])), [subEvents]);
  const circuitById = useMemo(() => new Map(circuits.map((c) => [c.id, c])), [circuits]);

  const ranked = useMemo(() => {
    return computeOfficialHpRanking({
      ledger: hpLedger,
      modalityTab,
      teamFilter,
      period,
      category,
      resolveName: (userId, teamId, fallback) => {
        if (teamId) return teamById.get(teamId)?.name || fallback || "Time Oficial";
        if (userId) {
          const usr = userById.get(userId);
          return usr ? usr.apelido?.trim() || usr.nome.split(" ")[0] : fallback || `Atleta #${userId}`;
        }
        return fallback || "Competidor";
      },
    });
  }, [hpLedger, modalityTab, teamFilter, period, category, userById, teamById]);

  const myRank = u ? ranked.findIndex((r) => r.user_id === u.id) + 1 : 0;

  if (selectedEntity) {
    const matchedUser = selectedEntity.user_id ? userById.get(selectedEntity.user_id) || null : null;
    const targetRank = ranked.findIndex((r) => r.key === selectedEntity.key) + 1;

    return (
      <div className="p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between">
          <button
            type="button"
            onClick={() => setSelectedEntity(null)}
            className="text-xs font-extrabold text-[#FF5400] hover:underline"
          >
            ← Voltar ao Ranking Oficial
          </button>
          <span className="text-[11px] font-extrabold text-[#6E7381]">
            Posição #{targetRank > 0 ? targetRank : "—"}
          </span>
        </div>

        <div className={C + " p-4 space-y-3"}>
          <div className="flex items-center gap-3">
            {matchedUser ? (
              <Av u={matchedUser} s="w-14 h-14 text-lg" />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-[#FFF4EE] border border-[#FF5400]/30 flex items-center justify-center font-black text-[#FF5400] text-lg">
                {selectedEntity.display_name.slice(0, 2).toUpperCase()}
              </div>
            )}
            <div className="flex-1 min-w-0">
              <p className="font-extrabold text-base text-[#111317] truncate">
                {selectedEntity.display_name}
              </p>
              <p className="text-[11px] font-bold text-[#6E7381]">
                {selectedEntity.titles_count} título(s) · {selectedEntity.real_wins}V-{selectedEntity.real_losses}D ({(selectedEntity.win_rate * 100).toFixed(0)}%) · {selectedEntity.stages_played} etapa(s)
              </p>
            </div>
            <div className="text-right">
              <p className="n font-black text-xl text-[#FF5400]">{selectedEntity.total_hp}</p>
              <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">HP Oficial</p>
            </div>
          </div>

          {matchedUser && (() => {
            const targetOvr = formatOvrDisplay(matchedUser);
            const tournamentsCount = countTournamentsPlayed({
              userId: matchedUser.id,
              registrations,
              matches,
              hpLedger,
            });
            const activeTeams = rosterMembers
              .filter((m) => m.user_id === matchedUser.id && m.is_active)
              .map((m) => teamById.get(m.team_id))
              .filter((t): t is NonNullable<typeof t> => Boolean(t));
            return (
              <div className="space-y-3 pt-2 border-t border-[#EAEBEF]">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div className="bg-[#F4F5F7] rounded-xl p-2.5 text-center">
                    <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">Overall</p>
                    <p className="n font-extrabold text-lg text-[#111317]">{targetOvr}</p>
                  </div>
                  <div className="bg-[#F4F5F7] rounded-xl p-2.5 text-center">
                    <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">Torneios</p>
                    <p className="n font-extrabold text-lg text-[#FF5400]">{tournamentsCount}</p>
                  </div>
                  <div className="bg-[#F4F5F7] rounded-xl p-2.5 text-center">
                    <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">Ofensiva</p>
                    <p className="n font-extrabold text-lg text-[#111317]">{matchedUser.st === "ex_aluno" ? 0 : (matchedUser.of ?? 0)}</p>
                  </div>
                  <div className="bg-[#F4F5F7] rounded-xl p-2.5 text-center">
                    <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">GP Geral</p>
                    <p className="n font-extrabold text-lg text-[#10B981]">{matchedUser.gp ?? 0}</p>
                  </div>
                </div>
                {(() => {
                  const basePid = matchedUser.basePartnerId || matchedUser.base_partner_id;
                  const baseCenter = basePid
                    ? S.partners.find((p) => p.id === basePid)
                    : null;
                  const latestEval = matchedUser.evalHistory?.[0];
                  return (
                    <div className="flex flex-wrap items-center gap-1.5">
                      {baseCenter && (
                        <span className="px-2.5 py-1 rounded-lg bg-[#FFF4EE] border border-[#FF5400]/25 text-[#FF5400] text-[11px] font-extrabold">
                          Centro Oficial: {baseCenter.name}
                        </span>
                      )}
                      {hasEvaluatedOvr(matchedUser) ? (
                        <span className="px-2.5 py-1 rounded-lg bg-[#ECFDF5] border border-[#10B981]/25 text-[#047857] text-[11px] font-extrabold">
                          OVR Verificado
                          {latestEval?.partnerName ? ` · ${latestEval.partnerName}` : ""}
                          {latestEval?.date ? ` (${latestEval.date})` : ""}
                        </span>
                      ) : (
                        <span className="px-2.5 py-1 rounded-lg bg-[#F4F5F7] text-[#6E7381] text-[11px] font-bold">
                          OVR não avaliado (???)
                        </span>
                      )}
                      {activeTeams.map((t) => (
                        <span
                          key={t.id}
                          className="px-2.5 py-1 rounded-lg bg-[#111317] text-white text-[11px] font-extrabold"
                        >
                          Time Oficial ({t.modality}): {t.name}
                        </span>
                      ))}
                    </div>
                  );
                })()}
                <RadarHabilidades u={matchedUser} selectedKey="" onSelectCat={() => {}} />
              </div>
            );
          })()}

          {(() => {
            const entityRegIds = new Set(
              registrations
                .filter((r) =>
                  selectedEntity.team_id
                    ? r.team_id === selectedEntity.team_id
                    : r.user_id === selectedEntity.user_id,
                )
                .map((r) => r.id),
            );
            const entityMatches = matches.filter(
              (m) =>
                m.status === "finalizado" &&
                (entityRegIds.has(m.player_a_id) ||
                  (m.player_b_id ? entityRegIds.has(m.player_b_id) : false)),
            );
            if (entityMatches.length === 0) return null;
            const regMap = new Map(registrations.map((r) => [r.id, r.participant_name]));
            return (
              <div className="pt-3 border-t border-[#EAEBEF] space-y-2">
                <h3 className="text-xs font-black uppercase text-[#111317]">
                  Histórico de Partidas Oficiais ({entityMatches.length})
                </h3>
                <div className="space-y-1.5">
                  {entityMatches.slice(0, 10).map((m) => {
                    const won = entityRegIds.has(m.winner_id || "");
                    return (
                      <div
                        key={m.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-xs"
                      >
                        <span className="font-bold text-[#111317] truncate">
                          {m.round_name}: {regMap.get(m.player_a_id) || "A"} {m.score_a} × {m.score_b}{" "}
                          {m.player_b_id ? regMap.get(m.player_b_id) || "B" : "BYE"}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-md text-[10px] font-black uppercase shrink-0 ${
                            won ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                          }`}
                        >
                          {won ? "Vitória" : "Derrota"}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          <div className="pt-3 border-t border-[#EAEBEF] space-y-2">
            <h3 className="text-xs font-black uppercase text-[#111317]">
              Extrato Oficial de Hezi Points (hp_ledger)
            </h3>
            <div className="space-y-2">
              {selectedEntity.entries.map((entry) => {
                const stage = subEventById.get(entry.sub_event_id);
                const circuit = circuitById.get(entry.circuit_id);
                return (
                  <div
                    key={entry.id}
                    className="p-3 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <p className="font-extrabold text-[#111317]">
                        {stage?.title || entry.sub_event_title || "Etapa"} · {entry.final_placement}º lugar
                      </p>
                      <p className="text-[11px] text-[#6E7381]">
                        {circuit?.title || entry.circuit_title || "Circuito"} · {entry.modality} · {TIER_LABELS[entry.effective_tier]}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="n font-black text-sm text-[#FF5400]">+{entry.total_hp} HP</p>
                      <p className="text-[10px] text-[#6E7381]">
                        Base {entry.placement_hp} + {entry.win_bonus_hp} ({entry.real_wins_count}V)
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="p-3 sm:p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="font-extrabold text-base text-[#111317]">
             Ranking Hezi Points (HP)
          </h2>
          <p className="text-[11px] text-[#6E7381]">
            Extrato Oficial (hp_ledger) · Competitivo (Torneios)
            {myRank > 0 ? ` · Sua posição: #${myRank}` : ""}
          </p>
        </div>
      </div>

      {/* Modality Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {(
          [
            { id: "all_around", label: "Geral (All-Around)" },
            { id: "1x1", label: "1x1" },
            { id: "3x3", label: "3x3" },
            { id: "5x5", label: "5x5" },
            { id: "teams", label: "Times" },
          ] as const
        ).map((t) => (
          <button
            type="button"
            key={t.id}
            onClick={() => setModalityTab(t.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-extrabold border transition ${
              modalityTab === t.id
                ? "bg-[#111317] text-white border-[#111317]"
                : "bg-white text-[#6E7381] border-[#EAEBEF] hover:text-[#111317]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Filters Row */}
      <div className="flex flex-wrap items-center gap-2">
        {modalityTab === "teams" && (
          <div className="flex rounded-xl border border-[#EAEBEF] bg-white p-0.5">
            {(["3x3", "5x5"] as const).map((tf) => (
              <button
                type="button"
                key={tf}
                onClick={() => setTeamFilter(tf)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-black ${
                  teamFilter === tf ? "bg-[#FF5400] text-white" : "text-[#6E7381]"
                }`}
              >
                Times {tf}
              </button>
            ))}
          </div>
        )}

        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as RankingPeriodFilter)}
          className="px-2.5 py-1.5 rounded-xl border border-[#EAEBEF] bg-white text-[11px] font-bold text-[#111317]"
        >
          <option value="current_season">Temporada Atual ({new Date().getFullYear()})</option>
          <option value="previous_years">Anos Anteriores</option>
          <option value="all_time">Histórico Geral (All-Time)</option>
        </select>

        <select
          value={category}
          onChange={(e) => setCategory(e.target.value as CategoryCode | "all")}
          className="px-2.5 py-1.5 rounded-xl border border-[#EAEBEF] bg-white text-[11px] font-bold text-[#111317]"
        >
          <option value="all">Todas Categorias</option>
          {Object.entries(CATEGORY_LABELS).map(([k, label]) => (
            <option key={k} value={k}>
              {label}
            </option>
          ))}
        </select>
      </div>

      {ranked.length === 0 ? (
        <div className="space-y-3">
          <div className={C + " p-5 text-center space-y-1"}>
            <p className="text-sm font-extrabold text-[#111317]">
              Nenhum lançamento oficial de HP nesta categoria/período
            </p>
            <p className="text-xs text-[#6E7381]">
              Assim que uma etapa for homologada pela HEZI, os Hezi Points aparecerão aqui.
            </p>
          </div>
          {(() => {
            const ovrRanked = [...S.users]
              .filter(
                (usr) =>
                  usr.st !== "ex_aluno" &&
                  usr.tipo !== "partner" &&
                  hasEvaluatedOvr(usr),
              )
              .map((usr) => ({ usr, score: ovr(usr.sub || baseSub) }))
              .sort((a, b) => b.score - a.score || (a.usr.nome || "").localeCompare(b.usr.nome || "", "pt-BR"))
              .slice(0, 15);
            if (ovrRanked.length === 0) return null;
            return (
              <div className={C + " p-4 space-y-2.5"}>
                <div>
                  <p className="text-sm font-extrabold text-[#111317]">
                    Destaques Técnicos · OVR Oficial
                  </p>
                  <p className="text-[11px] text-[#6E7381]">
                    Toque em qualquer atleta para ver o perfil público resumido
                  </p>
                </div>
                <div className="space-y-1.5">
                  {ovrRanked.map(({ usr, score }, idx) => {
                    const isMe = u && usr.id === u.id;
                    const nick = usr.apelido?.trim() || (usr.nome || "Atleta").split(" ")[0];
                    const prtName = S.partners.find(
                      (p) => p.id === (usr.basePartnerId || usr.base_partner_id),
                    )?.name;
                    return (
                      <button
                        key={usr.id}
                        type="button"
                        onClick={() =>
                          setSelectedEntity({
                            key: `ovr-${usr.id}`,
                            user_id: usr.id,
                            team_id: null,
                            display_name: nick,
                            total_hp: usr.hp ?? 0,
                            titles_count: 0,
                            best_single_stage_hp: 0,
                            real_wins: 0,
                            real_losses: 0,
                            win_rate: 0,
                            avg_point_diff: 0,
                            stages_played: 0,
                            entries: [],
                          })
                        }
                        className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-xl border transition hover:border-[#FF5400] ${
                          isMe
                            ? "bg-[#FFF4EE] border-[#FF5400]"
                            : "bg-[#F4F5F7] border-transparent"
                        }`}
                      >
                        <span className="w-7 text-center font-extrabold text-xs text-[#111317]">
                          #{idx + 1}
                        </span>
                        <Av u={usr} s="w-8 h-8 text-[11px]" />
                        <div className="flex-1 min-w-0">
                          <p className="font-extrabold text-xs text-[#111317] truncate">
                            {nick}
                            {isMe && <span className="ml-1 text-[10px] text-[#FF5400]">(Você)</span>}
                          </p>
                          <p className="text-[10px] text-[#6E7381] truncate">
                            {prtName || usr.pos || "Atleta HEZI"} · {usr.of ?? 0} sem.
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="n font-black text-sm text-[#FF5400]">{score}</p>
                          <p className="text-[9px] font-extrabold uppercase text-[#6E7381]">OVR</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}
        </div>
      ) : (
        <div className="flex flex-col gap-2.5">
          {ranked.map((item, idx) => {
            const pos = idx + 1;
            const isMe = u && item.user_id === u.id;
            const posLabel = `#${pos}`;
            const posColor =
              pos === 1
                ? "text-[#FF5400]"
                : pos === 2
                  ? "text-[#4B5563]"
                  : pos === 3
                    ? "text-[#B45309]"
                    : "text-[#111317]";
            const matchedUser = item.user_id ? userById.get(item.user_id) || null : null;

            return (
              <button
                type="button"
                key={item.key}
                onClick={() => setSelectedEntity(item)}
                className={`w-full text-left flex items-center gap-2.5 p-2.5 rounded-2xl border transition hover:border-[#FF5400] ${
                  isMe
                    ? "bg-[#FFF4EE] border-[#FF5400] shadow-xs"
                    : "bg-white border-[#EAEBEF]"
                }`}
              >
                <div className={`w-8 text-center font-extrabold text-sm shrink-0 ${posColor}`}>
                  {posLabel}
                </div>
                {matchedUser ? (
                  <Av u={matchedUser} s="w-9 h-9 text-xs" />
                ) : (
                  <div className="w-9 h-9 rounded-full bg-[#FFF4EE] border border-[#FF5400]/30 flex items-center justify-center font-black text-xs text-[#FF5400] shrink-0">
                    {item.display_name.slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="flex-1 min-w-0">
                  <p className="font-extrabold text-xs text-[#111317] truncate">
                    {item.display_name}
                    {isMe && (
                      <span className="ml-1.5 text-[10px] text-[#FF5400]">
                        (Você)
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-[#6E7381] truncate">
                    {item.titles_count} {item.titles_count === 1 ? "título" : "títulos"} · {item.real_wins}V-{item.real_losses}D · Saldo{" "}
                    {item.avg_point_diff >= 0 ? `+${item.avg_point_diff.toFixed(1)}` : item.avg_point_diff.toFixed(1)}
                  </p>
                </div>
                <div className="text-right shrink-0">
                  <span className="n font-extrabold text-sm text-[#FF5400]">
                    {item.total_hp}
                  </span>
                  <span className="block text-[10px] font-bold text-[#6E7381]">
                    HP
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function Painel({
  S,
  initialSubTab = "perfil",
}: {
  S: AppContextProps;
  initialSubTab?: "perfil" | "pass";
}) {
  const u = S.me;
  const {
    partners: partnerList,
    registrations: allRegs = [],
    matches: allMatches = [],
    hpLedger: allLedger = [],
    acceptPartnerInvite,
    rejectPartnerInvite,
    leavePartnerProject,
  } = usePartnerStore();
  const [activityOpen, setActivityOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [subTab, setSubTab] = useState<"perfil" | "pass">(initialSubTab);
  const [histSeasonFilter, setHistSeasonFilter] = useState<"current" | "all">("current");
  const globalPassConfig = useHeziPlatform((s) => s.globalPassConfig);
  const linkedPassPartner = u?.basePartnerId
    ? S.partners.find((p) => p.id === u.basePartnerId && p.active && p.modules?.heziPass)
    : undefined;
  const [passWalletId, setPassWalletId] = useState<string>(
    () => linkedPassPartner?.id || "hezi",
  );

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  if (!u) {
    return (
      <div className="p-4 space-y-4">
        <div className={C + " p-6 text-center space-y-3"}>
          <div className="w-14 h-14 rounded-full bg-[#FFF4EE] text-[#FF5400] flex items-center justify-center mx-auto">
            <Lock className="w-7 h-7" />
          </div>
          <h2 className="font-extrabold text-xl text-[#111317]">
            Meu Perfil Bloqueado
          </h2>
          <p className="text-sm text-[#6E7381]">
            Crie uma conta para desbloquear seu perfil, participar do Hezi Pass
            e entrar na fila dos eventos.
          </p>
          <div className="space-y-2.5 pt-1">
            <Btn onClick={() => S.setCad(true)} c={OB}>
              Criar Conta
            </Btn>
            <Btn
              onClick={() => S.setTab("login")}
              c="bg-[#111317] text-white"
            >
              Já tenho conta · Fazer Login
            </Btn>
          </div>
        </div>
      </div>
    );
  }

  if (subTab === "pass") {
    return (
      <div className="p-3 sm:p-4 space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-base text-[#111317]">
            Parceiros · Hezi Pass
          </h2>
          <button
            type="button"
            onClick={() => setSubTab("perfil")}
            className="text-xs font-extrabold text-[#FF5400] hover:underline"
          >
            ← Voltar ao Perfil
          </button>
        </div>
        {(() => {
          const legacyPartners = usePartnerStore.getState().partners || [];
          const myPartnerIds = new Set(
            [
              ...(u.basePartnerId ? [u.basePartnerId] : []),
              ...(u.base_partner_id ? [u.base_partner_id] : []),
              ...Object.keys(u.gpByPartner || {}).filter((id) => id !== "hezi"),
            ].filter(Boolean),
          );
          const allProjects: HeziPartner[] = [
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
          const myProjects = allProjects.filter((p) => {
            if (!p.active) return false;
            const matchingLegacy = legacyPartners.filter(
              (lp) => lp.id === p.id || lp.slug === p.slug,
            );
            return (
              myPartnerIds.has(p.id) ||
              myPartnerIds.has(p.slug) ||
              matchingLegacy.some((lp) => myPartnerIds.has(lp.id))
            );
          });
          const selectedProject =
            myProjects.find((p) => p.id === passWalletId) || myProjects[0];

          if (myProjects.length === 0) {
            return (
              <div className={C + " p-6 text-center space-y-2"}>
                <p className="font-extrabold text-sm text-[#111317]">
                  Nenhum projeto parceiro vinculado
                </p>
                <p className="text-xs text-[#6E7381]">
                  Quando você participar de um projeto parceiro, o Hezi Pass e o ranking de GP daquele projeto aparecerão aqui.
                </p>
              </div>
            );
          }

          return (
            <>
              <div className={C + " p-3 space-y-2"}>
                <p className="text-[10px] font-extrabold uppercase text-[#6E7381]">
                  Projetos que você participa ({myProjects.length})
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {myProjects.map((proj) => {
                    const active = selectedProject?.id === proj.id;
                    const projGp = getUserSeasonGp(
                      u,
                      proj.id,
                      proj.gpConfig?.seasonId || "2026-T1",
                    );
                    return (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => setPassWalletId(proj.id)}
                        className={`px-3 py-2 rounded-xl text-xs font-extrabold border transition flex items-center gap-2 ${
                          active
                            ? "bg-[#111317] text-white border-[#111317]"
                            : "bg-[#F8F9FA] text-[#111317] border-[#EAEBEF] hover:border-[#FF5400]"
                        }`}
                      >
                        <span>{proj.name}</span>
                        <span className="text-[#FF5400]">{projGp} GP</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <Pass
                u={u}
                partners={S.partners}
                selectedWalletId={selectedProject.id}
                onSelectWallet={setPassWalletId}
              />
            </>
          );
        })()}

        {(() => {
          const myPartnerIds = new Set([
            ...(u.basePartnerId ? [u.basePartnerId] : []),
            ...(u.base_partner_id ? [u.base_partner_id] : []),
            ...Object.keys(u.gpByPartner || {}).filter((id) => id !== "hezi"),
          ]);
          const myProjects = S.partners.filter(
            (p) => p.active && myPartnerIds.has(p.id),
          );
          const activePassPartner =
            myProjects.find((p) => p.id === passWalletId) || myProjects[0];
          if (!activePassPartner) return null;
          const rankWalletId = activePassPartner.id;
          const rankSeasonId = activePassPartner.gpConfig?.seasonId || "2026-T1";
          const rankPool = S.users.filter(
            (x) =>
              x.basePartnerId === activePassPartner.id ||
              x.base_partner_id === activePassPartner.id,
          );

          const grindRanked = [...rankPool].sort((a, b) => {
            const diff =
              getUserSeasonGp(b, rankWalletId, rankSeasonId) -
              getUserSeasonGp(a, rankWalletId, rankSeasonId);
            if (diff !== 0) return diff;
            return (a.nome || "").localeCompare(b.nome || "", "pt-BR");
          });
          const myGrindRank = grindRanked.findIndex((x) => x.id === u.id) + 1;
          const myRankGp = getUserSeasonGp(u, rankWalletId, rankSeasonId);
          return (
            <div className={C + " p-4 space-y-2.5"}>
              <div>
                <p className="font-extrabold text-sm text-[#111317]">
                  Grind Points · {activePassPartner ? activePassPartner.name : "Ranking Global HEZI"}
                </p>
                <p className="text-[11px] text-[#6E7381]">
                  Líderes da temporada ({rankSeasonId}) · Sua posição:{" "}
                  {myGrindRank > 0 ? `#${myGrindRank}` : "—"} ({myRankGp} GP)
                </p>
              </div>
              <div className="space-y-1.5 max-h-80 overflow-y-auto">
                {grindRanked.map((item, idx) => {
                  const pos = idx + 1;
                  const isMe = item.id === u.id;
                  const medal =
                    pos === 1 ? "🥇" : pos === 2 ? "🥈" : pos === 3 ? "🥉" : `#${pos}`;
                  const nick = item.apelido?.trim() || (item.nome || "Atleta").split(" ")[0];
                  const itemGp = getUserSeasonGp(item, rankWalletId, rankSeasonId);
                  return (
                    <div
                      key={item.id}
                      className={`flex items-center gap-2.5 p-2 rounded-xl border ${
                        isMe
                          ? "bg-[#FFF4EE] border-[#FF5400]"
                          : "bg-[#F4F5F7] border-transparent"
                      }`}
                    >
                      <span className="w-7 text-center font-extrabold text-xs shrink-0 text-[#111317]">
                        {medal}
                      </span>
                      <Av u={item} s="w-8 h-8 text-[11px]" />
                      <span className="flex-1 min-w-0 font-bold text-xs text-[#111317] truncate">
                        {nick}
                        {isMe && (
                          <span className="ml-1 text-[10px] text-[#FF5400]">
                            (Você)
                          </span>
                        )}
                      </span>
                      <span className="n font-extrabold text-xs text-[#10B981] shrink-0">
                        {itemGp} GP
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })()}
        {(() => {
          const activePassPartner =
            passWalletId !== "hezi"
              ? S.partners.find((p) => p.id === passWalletId && p.active && p.modules?.heziPass)
              : undefined;
          const histWalletId = activePassPartner ? activePassPartner.id : "hezi";
          const histSeasonId = activePassPartner
            ? activePassPartner.gpConfig?.seasonId || "2026-T1"
            : globalPassConfig?.seasonId || "2026-T1";
          const walletHistory = (u.gpHistory || []).filter(
            (h) => (h.partnerId || "hezi") === histWalletId,
          );
          const filteredHistory =
            histSeasonFilter === "all"
              ? walletHistory
              : walletHistory.filter(
                  (h) => (h.seasonId || "2026-T1") === histSeasonId,
                );
          if (walletHistory.length === 0) return null;
          return (
            <div className={C + " p-3.5 space-y-2"}>
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-[#111317] uppercase">
                  Histórico de Grind Points ({filteredHistory.length})
                </p>
                <select
                  value={histSeasonFilter}
                  onChange={(e) =>
                    setHistSeasonFilter(e.target.value as "current" | "all")
                  }
                  className="bg-[#F4F5F7] border border-[#EAEBEF] rounded-lg px-2 py-1 text-[11px] font-bold text-[#111317] outline-none"
                >
                  <option value="current">Temporada {histSeasonId}</option>
                  <option value="all">Todas as temporadas</option>
                </select>
              </div>
              <div className="space-y-1.5 max-h-60 overflow-y-auto">
                {filteredHistory.map((h) => (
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
            </div>
          );
        })()}
      </div>
    );
  }

  const existingUsernames = S.users
    .filter((x) => x.id !== u.id)
    .map((x) => sanitizeUsername(x.username || ""))
    .filter(Boolean);

  // Área do Usuário Comum OU Ex-Assinante (cujos dados de assinante continuam salvos no banco, mas exibe perfil comum)
  if (!isActiveMember(u) && (u.tipo === "jogador" || (u.tipo === "aluno" && u.st === "ex_aluno"))) {
    return (
      <div className="p-4 space-y-4">
        {u.emailVerified === false && (
          <div className="bg-[#FFF4EE] border border-[#FF5400]/40 rounded-2xl p-3.5 flex items-center justify-between gap-2">
            <div>
              <p className="text-xs font-extrabold text-[#FF5400]">
                 Confirmação de E-mail Pendente
              </p>
              <p className="text-xs text-[#6E7381]">
                Confirme o código enviado para {u.email} para ativar totalmente sua conta.
              </p>
            </div>
            <button
              type="button"
              onClick={() => S.openEmailVerifyForUser(u)}
              className="shrink-0 rounded-xl bg-[#FF5400] text-white text-xs font-extrabold px-3 py-2"
            >
              Ativar Conta
            </button>
          </div>
        )}

        <div className={C + " p-4 flex gap-3 items-center"}>
          <Av u={u} />
          <div className="flex-1 min-w-0">
            <p className="font-extrabold text-base text-[#111317] truncate">
              {u.nome}
            </p>
            <p className="text-xs text-[#6E7381] truncate">
              {[
                u.username ? `@${u.username}` : null,
                u.apelido,
                u.instagram,
                u.class_label,
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="w-10 h-10 rounded-xl bg-[#F4F5F7] hover:bg-[#EAEBEF] text-[#111317] flex items-center justify-center shrink-0 transition"
            title="Configurações do Perfil (Alterar dados e foto)"
            aria-label="Editar Perfil"
          >
            <Settings className="w-5 h-5 text-[#111317]" />
          </button>
        </div>

        {(() => {
          const pid = u.basePartnerId || u.base_partner_id;
          const heziPrt = pid ? S.partners.find((p) => p.id === pid) : null;
          const legacyPrt = pid ? partnerList.find((p) => p.id === pid) : null;
          if (!heziPrt && !legacyPrt) {
            return (
              <a
                href="/treinos"
                className={C + " p-3.5 flex items-center justify-between gap-3 hover:border-[#FF5400] transition"}
              >
                <div>
                  <p className="text-[11px] font-extrabold uppercase text-[#6E7381]">
                    Meu Projeto / Escola Base
                  </p>
                  <p className="text-xs font-bold text-[#111317] mt-0.5">
                    Nenhum centro de treino vinculado · Ver quadras qualificadas em /treinos
                  </p>
                </div>
                <span className="text-xs font-extrabold text-[#FF5400] shrink-0">Ver mapa →</span>
              </a>
            );
          }
          const prtName = heziPrt?.name || legacyPrt?.name || "Projeto";
          const prtAddress = heziPrt?.address || legacyPrt?.address || "Endereço não informado";
          const prtSchedule =
            heziPrt?.trainingScheduleSummary || legacyPrt?.training_schedule_summary;
          const isRegular = isActiveMember(u);
          return (
            <div className={C + " p-4 space-y-2"}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-extrabold uppercase text-[#6E7381]">
                  Meu Projeto / Escola Base
                </p>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                    isRegular
                      ? "bg-emerald-100 text-emerald-800"
                      : "bg-amber-100 text-amber-800"
                  }`}
                >
                  {isRegular ? "Matrícula Regular" : "Matrícula Pendente"}
                </span>
              </div>
              <p className="font-extrabold text-sm text-[#111317]">{prtName}</p>
              <p className="text-xs text-[#6E7381]">
                {prtAddress}
                {legacyPrt?.coach_display_name ? ` · Prof. ${legacyPrt.coach_display_name}` : ""}
              </p>
              {prtSchedule && (
                <p className="text-xs font-bold text-[#FF5400]">{prtSchedule}</p>
              )}
              {(() => {
                const prtId = heziPrt?.id || legacyPrt?.id || u.basePartnerId || u.base_partner_id || "";
                const seasonId = heziPrt?.gpConfig?.seasonId || "2026-T1";
                const projGp = prtId ? getUserSeasonGp(u, prtId, seasonId) : 0;
                const pct = Math.min(100, Math.round((projGp / 150) * 100));
                return (
                  <div className="bg-[#F8F9FA] border border-[#EAEBEF] rounded-xl p-3 space-y-1.5 mt-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-extrabold text-[#111317]">Hezi Pass · {prtName}</span>
                      <span className="n font-black text-[#FF5400]">{projGp} GP</span>
                    </div>
                    <div className="h-2 rounded-full bg-[#EAEBEF] overflow-hidden">
                      <div className="h-full bg-[#FF5400] rounded-full transition-all" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })()}
              {!isRegular && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 font-semibold">
                  Novas atualizações de OVR estão pausadas até a regularização, mas sua inscrição em torneios na aba EVENTOS segue 100% liberada.
                </p>
              )}
              <div className="pt-1 flex justify-end">
                <button
                  type="button"
                  onClick={async () => {
                    if (!window.confirm(`Deseja sair do projeto "${prtName}"?`)) return;
                    const resp = await fetch("/api/hezi/partner/unlink-student", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({ userId: u.id, partnerId: pid }),
                    });
                    if (resp.ok) {
                      S.upd(u.id, {
                        basePartnerId: undefined,
                        base_partner_id: undefined,
                        enrollment_status: "none",
                      });
                      void fetch("/api/hezi-sync", { cache: "no-store" })
                        .then((r) => (r.ok ? r.json() : null))
                        .then((d) => {
                          if (d?.hezi) useHeziPlatform.getState().hydrateFromRemote(d.hezi);
                        })
                        .catch(() => {});
                      S.say(`Você saiu do projeto "${prtName}".`);
                    }
                  }}
                  className="text-[11px] font-bold text-[#6E7381] hover:text-[#EF4444] underline"
                >
                  Sair do Projeto
                </button>
              </div>
            </div>
          );
        })()}

        {editOpen && (
          <ProfileEditModal
            u={u}
            existingUsernames={existingUsernames}
            close={() => setEditOpen(false)}
            save={(patch) => {
              S.upd(u.id, patch);
              setEditOpen(false);
              S.say("Dados e foto de perfil atualizados!");
            }}
          />
        )}
      </div>
    );
  }

  // Assinante Hezi Skills (Assinante Regular ou com Mensalidade Pendente — sem bloqueio de acesso!)
  const sub = u.sub || baseSub;
  const isEnrollmentPending = !isActiveMember(u) && u.enrollment_status === "pendente";
  const isPaymentPending =
    !isActiveMember(u) &&
    (u.st === "pendente" || u.st === "inativo" || isEnrollmentPending);
  const linkedPartnerId = u.basePartnerId || u.base_partner_id;
  const linkedPartner = linkedPartnerId
    ? S.partners.find((p) => p.id === linkedPartnerId)
    : undefined;
  const partnerWhatsappDigits = (linkedPartner?.whatsappContact || "").replace(/\D/g, "");

  return (
    <div className="p-4 space-y-4">
      {u.emailVerified === false && (
        <div className="bg-[#FFF4EE] border border-[#FF5400]/40 rounded-2xl p-3.5 flex items-center justify-between gap-2">
          <div>
            <p className="text-xs font-extrabold text-[#FF5400]">
               Confirmação de E-mail Pendente
            </p>
            <p className="text-xs text-[#6E7381]">
              Confirme o código enviado para {u.email} para ativar totalmente sua conta.
            </p>
          </div>
          <button
            type="button"
            onClick={() => S.openEmailVerifyForUser(u)}
            className="shrink-0 rounded-xl bg-[#FF5400] text-white text-xs font-extrabold px-3 py-2"
          >
            Ativar Conta
          </button>
        </div>
      )}

      <div className={C + " p-4"}>
        <div className="flex gap-3 items-center">
          <Av u={u} />
          <div className="flex-1 min-w-0">
            <p className="font-extrabold text-base text-[#111317] truncate">
              {u.nome}
            </p>
            <p className="text-xs text-[#6E7381] mb-1.5 truncate">
              {u.username ? `@${u.username} · ` : ""}
              {u.class_label || "Sem turma definida"}
            </p>
            <div className="flex flex-wrap gap-1.5 items-center">
              {isPaymentPending ? (
                <>
                  <Chip c={RED}>
                    {isEnrollmentPending ? " Matrícula Pendente" : " Mensalidade Pendente"}
                  </Chip>
                  {isEnrollmentPending && partnerWhatsappDigits.length >= 10 && (
                    <a
                      href={`https://wa.me/${
                        partnerWhatsappDigits.startsWith("55")
                          ? partnerWhatsappDigits
                          : `55${partnerWhatsappDigits}`
                      }`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-[11px] font-extrabold text-[#FF5400] underline"
                    >
                      Falar com o Projeto
                    </a>
                  )}
                </>
              ) : (
                <Chip c={GRN}> Matrícula Regular</Chip>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="w-10 h-10 rounded-xl bg-[#F4F5F7] hover:bg-[#EAEBEF] text-[#111317] flex items-center justify-center shrink-0 transition"
            title="Configurações do Perfil (Alterar dados e foto)"
            aria-label="Editar Perfil"
          >
            <Settings className="w-5 h-5 text-[#111317]" />
          </button>
        </div>
      </div>

      {/* Convite Pendente de Parceiro */}
      {u.pendingPartnerInvite && (
        <div className="bg-[#FFF4EE] border-2 border-[#FF5400] rounded-2xl p-4 space-y-2.5">
          <p className="text-xs font-black uppercase text-[#FF5400]">
            Convite Oficial de Projeto
          </p>
          <p className="text-xs font-semibold text-[#111317]">
            <strong>{u.pendingPartnerInvite.partnerName}</strong> convidou você para fazer parte do projeto como aluno.
          </p>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                const res = acceptPartnerInvite(u.id);
                S.say(res.ok ? `Você agora faz parte de ${u.pendingPartnerInvite?.partnerName}!` : res.error || "Erro");
              }}
              className="py-2 rounded-xl bg-[#10B981] text-white text-xs font-black uppercase"
            >
              Aceitar Convite
            </button>
            <button
              type="button"
              onClick={() => {
                rejectPartnerInvite(u.id);
                S.say("Convite recusado.");
              }}
              className="py-2 rounded-xl bg-white border border-[#EAEBEF] text-[#6E7381] text-xs font-black uppercase"
            >
              Recusar
            </button>
          </div>
        </div>
      )}

      {/* HUD de Estatísticas */}
      <div className="grid grid-cols-3 gap-2.5">
        <button
          type="button"
          onClick={() => setActivityOpen(true)}
          className={C + " p-3.5 text-left hover:border-[#FF5400] transition"}
        >
          <p className="text-[11px] font-semibold text-[#6E7381] flex items-center gap-1">
            <Flame className="w-3.5 h-3.5 text-[#FF5400]" />
            Ofensiva
          </p>
          <p className="n font-bold text-xl sm:text-2xl text-[#111317] mt-1">
            {u.of ?? 0}{" "}
            <span className="text-[11px] font-medium text-[#6E7381]">sem</span>
          </p>
          <p className="text-[10px] font-bold text-[#FF5400] mt-0.5">Ver calendário →</p>
        </button>
        <div className={C + " p-3.5"}>
          <p className="text-[11px] font-semibold text-[#6E7381] flex items-center gap-1">
            <Trophy className="w-3.5 h-3.5 text-[#FF5400]" />
            Overall
          </p>
          <p className="n font-bold text-xl sm:text-2xl text-[#FF5400] mt-1">
            {formatOvrDisplay(u)} <span className="text-[11px] font-medium">OVR</span>
          </p>
          {!hasEvaluatedOvr(u) && (
            <a
              href="/treinos"
              className="inline-block text-[10px] font-bold text-[#6E7381] hover:text-[#FF5400] mt-0.5"
            >
              Agendar avaliação →
            </a>
          )}
        </div>
        <div className={C + " p-3.5"}>
          <p className="text-[11px] font-semibold text-[#6E7381]">
            Torneios Disputados
          </p>
          <p className="n font-bold text-xl sm:text-2xl text-[#111317] mt-1">
            {countTournamentsPlayed({
              userId: u.id,
              registrations: allRegs,
              matches: allMatches,
              hpLedger: allLedger,
            })}
          </p>
        </div>
      </div>

      {(() => {
        const basePartner = u.base_partner_id
          ? partnerList.find((p) => p.id === u.base_partner_id)
          : null;
        const alreadyRenderedAbove = Boolean(
          u.basePartnerId || u.base_partner_id,
        );
        if (!basePartner || alreadyRenderedAbove) return null;
        const projGp = getUserSeasonGp(u, basePartner.id);
        const pct = Math.min(100, Math.round((projGp / 150) * 100));
        return (
          <div className={C + " p-4 space-y-2"}>
            <div className="flex items-center justify-between text-xs">
              <span className="font-extrabold text-[#111317]">
                Hezi Pass · {basePartner.name}
              </span>
              <span className="n font-black text-[#FF5400]">{projGp} GP</span>
            </div>
            <div className="h-2 rounded-full bg-[#EAEBEF] overflow-hidden">
              <div className="h-full bg-[#FF5400] rounded-full transition-all" style={{ width: `${pct}%` }} />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#6E7381]">
              <span>{basePartner.coach_display_name ? `Prof. ${basePartner.coach_display_name}` : basePartner.address || ""}</span>
              <button
                type="button"
                onClick={() => {
                  if (window.confirm(`Deseja sair do projeto ${basePartner.name}?`)) {
                    leavePartnerProject(u.id);
                    S.say(`Você saiu de ${basePartner.name}.`);
                  }
                }}
                className="font-bold text-[#EF4444] hover:underline"
              >
                Sair do Projeto
              </button>
            </div>
          </div>
        );
      })()}

      {activityOpen && (
        <ActivityModal
          user={u}
          onClose={() => setActivityOpen(false)}
          onShareFeedback={(m) => S.say(m)}
        />
      )}

      <Boletim u={u} />

      {editOpen && (
        <ProfileEditModal
          u={u}
          existingUsernames={existingUsernames}
          close={() => setEditOpen(false)}
          save={(patch) => {
            S.upd(u.id, patch);
            setEditOpen(false);
            S.say("Dados e foto de perfil atualizados!");
          }}
        />
      )}
    </div>
  );
}


export function NotificacoesPlayerModal({
  S,
  close,
}: {
  S: AppContextProps;
  close: () => void;
}) {
  const myId = S.me?.id;
  const {
    enrollmentRequests = [],
    trainingCheckins = [],
    trainingSlots = [],
    partners = [],
    approveClassEnrollment,
    rejectClassEnrollment,
    confirmTrainingCheckin,
  } = usePartnerStore();
  const managedPartnerIds = new Set([
    ...partners
      .filter((p) => p.user_id === myId || p.coach_user_id === myId)
      .map((p) => p.id),
    ...(S.me?.managedPartnerId ? [S.me.managedPartnerId] : []),
  ]);
  const partnerIncomingRequests = enrollmentRequests.filter(
    (r) => r.status === "pendente" && managedPartnerIds.has(r.partner_id),
  );
  const partnerPendingCheckins = trainingCheckins.filter(
    (c) => c.status === "pending" && managedPartnerIds.has(c.partner_id),
  );
  const myClassRequests = enrollmentRequests.filter((r) => r.user_id === myId);
  const myNotifs = S.notifications.filter(
    (n) =>
      (n.toUserId !== undefined && n.toUserId === myId) ||
      (n.type === "queue_request" && n.fromUserId === myId),
  );

  return (
    <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full max-w-[480px] max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-3.5 shadow-2xl border border-[#EAEBEF]">
        <div className="flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Bell className="w-5 h-5 text-[#FF5400]" />
            <h3 className="font-extrabold text-xl text-[#111317]">
              Minhas Notificações
            </h3>
          </div>
          <button
            type="button"
            onClick={close}
            className="text-[#6E7381] hover:text-[#111317] p-1.5 rounded-lg"
            aria-label="Fechar"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {myNotifs.length === 0 &&
        myClassRequests.length === 0 &&
        partnerIncomingRequests.length === 0 &&
        partnerPendingCheckins.length === 0 ? (
          <p className="text-xs text-[#6E7381] py-6 text-center">
            Você ainda não possui notificações. Convites de grupo na fila e
            confirmações de entrada aparecerão aqui com horário.
          </p>
        ) : (
          <div className="space-y-2.5">
            {partnerPendingCheckins.map((chk) => {
              const proj = partners.find((p) => p.id === chk.partner_id);
              const student = S.users.find((u) => u.id === chk.user_id);
              const slot = trainingSlots.find((sl) => sl.id === chk.slot_id);
              return (
                <div
                  key={`pchk-${chk.id}`}
                  className="bg-[#FFF4EE] border-2 border-[#FF5400]/40 rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase text-[#FF5400]">
                      Check-in de Treino · {proj?.name || "Projeto"}
                    </span>
                    <span className="n text-[11px] font-bold text-[#6E7381]">
                      {chk.session_date}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#111317]">
                    <strong>{student?.apelido || student?.nome || `Aluno #${chk.user_id}`}</strong> solicitou check-in
                    {slot ? ` em ${slot.title} (${slot.start_time.slice(0, 5)})` : ""}.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      const res = confirmTrainingCheckin({
                        partner_id: chk.partner_id,
                        user_id: chk.user_id,
                        confirmed_by: myId || 0,
                        slot_id: chk.slot_id,
                        session_date: chk.session_date,
                      });
                      S.say(
                        res.ok
                          ? `Presença confirmada! +${res.gpAwarded} GP creditado.`
                          : res.cappedReason || "Não foi possível confirmar.",
                      );
                    }}
                    className="w-full py-2 rounded-xl bg-[#FF5400] hover:bg-[#e04b00] text-white text-xs font-extrabold uppercase transition"
                  >
                    Confirmar Presença (+GP)
                  </button>
                </div>
              );
            })}
            {partnerIncomingRequests.map((req) => {
              const proj = partners.find((p) => p.id === req.partner_id);
              return (
                <div
                  key={`pin-${req.id}`}
                  className="bg-[#FFF4EE] border-2 border-[#FF5400]/40 rounded-2xl p-3.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase text-[#FF5400]">
                      Novo Aluno · {proj?.name || "Projeto"}
                    </span>
                    <span className="n text-[11px] font-bold text-[#6E7381]">
                      {new Date(req.created_at).toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#111317]">
                    <strong>{req.student_name}</strong> ({req.student_wpp || "sem WhatsApp"}) solicitou entrada em{" "}
                    <strong>{req.slot_title}</strong>.
                  </p>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const res = approveClassEnrollment(req.id);
                        S.say(res.ok ? `${req.student_name} aceito no projeto!` : res.error || "Erro");
                      }}
                      className="rounded-xl bg-[#10B981] text-white text-xs font-extrabold py-2 px-3"
                    >
                      Aceitar Aluno
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        rejectClassEnrollment(req.id);
                        S.say("Solicitação recusada.");
                      }}
                      className="rounded-xl bg-white border border-[#EAEBEF] text-[#EF4444] text-xs font-extrabold py-2 px-3"
                    >
                      Recusar
                    </button>
                  </div>
                </div>
              );
            })}
            {myClassRequests.map((req) => {
              const proj = partners.find((p) => p.id === req.partner_id);
              return (
                <div
                  key={req.id}
                  className="bg-[#FFF4EE] border border-[#FF5400]/30 rounded-2xl p-3.5 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold uppercase text-[#FF5400]">
                      Solicitação de Entrada na Turma
                    </span>
                    <span className="n text-[11px] font-bold text-[#6E7381]">
                      {new Date(req.created_at).toLocaleString("pt-BR")}
                    </span>
                  </div>
                  <p className="text-xs font-semibold text-[#111317]">
                    Você enviou um pedido para entrar em{" "}
                    <strong>{proj?.name || "Projeto Parceiro"}</strong> (Turma:{" "}
                    <strong>{req.slot_title}</strong>).
                  </p>
                  <span
                    className={`inline-block px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                      req.status === "aprovado"
                        ? "bg-emerald-100 text-emerald-800"
                        : req.status === "recusado"
                          ? "bg-red-100 text-red-700"
                          : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {req.status === "aprovado"
                      ? "Aprovado pelo professor"
                      : req.status === "recusado"
                        ? "Recusado"
                        : "Pedido enviado · Aguardando professor"}
                  </span>
                </div>
              );
            })}
            {myNotifs.map((n) => (
              <div
                key={n.id}
                className="bg-[#F4F5F7] border border-[#EAEBEF] rounded-2xl p-3.5 space-y-2"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-[#FF5400]">
                    {n.type === "group_invite"
                      ? " Convite para Grupo na Fila"
                      : n.type === "queue_request"
                        ? " Solicitação de Fila"
                        : " Aviso Hezi"}
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="n text-[11px] font-bold text-[#6E7381]">
                      {" "}
                      {n.createdAt
                        ? new Date(n.createdAt).toLocaleString("pt-BR")
                        : n.timeLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        useHeziPlatform
                          .getState()
                          .setNotifications(
                            S.notifications.filter((x) => x.id !== n.id),
                          );
                        S.say("Notificação excluída.");
                      }}
                      className="p-1 rounded-lg text-[#EF4444] hover:bg-[#FEF2F2] transition"
                      title="Excluir notificação"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-xs font-semibold text-[#111317]">
                  {n.message ||
                    (n.type === "group_invite"
                      ? `${n.fromUserName} convidou você para formar um time na fila (${n.eventTitle || "Pelada"}).`
                      : `Solicitação para entrar em ${n.eventTitle || "Evento"}: ${
                          n.status === "pending"
                            ? "Aguardando aceitação do organizador"
                            : n.status === "accepted"
                              ? "Confirmada! Você entrou na fila!"
                              : "Cancelada / Não aprovada"
                        }`)}
                </p>

                {n.type === "group_invite" && n.status === "pending" && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => {
                        S.acceptGroupInvite(n.id);
                        close();
                      }}
                      className="rounded-xl bg-[#10B981] text-white text-xs font-extrabold py-2 px-3 transition"
                    >
                      ✓ Aceitar e Formar Time
                    </button>
                    <button
                      type="button"
                      onClick={() => S.rejectGroupInvite(n.id)}
                      className="rounded-xl bg-white border border-[#EAEBEF] text-[#6E7381] text-xs font-extrabold py-2 px-3 transition"
                    >
                      Recusar
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

interface DbStatusSummaryClient {
  engine: string;
  dbPath: string;
  fileSizeBytes: number;
  counts: {
    users: number;
    assinantes: number;
    jogadores: number;
    events: number;
    queueEntries: number;
    evaluationsHistory: number;
  };
  heziUpdatedAt: number;
  peladaUpdatedAt: number;
  recentEvaluations: Array<{
    id: number;
    userId: number;
    userName: string;
    evalDate: string;
    cycle: string;
    ovrBefore: number;
    ovrAfter: number;
    notaTecnica: string;
    createdAt: number;
  }>;
}

