import { createFileRoute, Link } from "@tanstack/react-router";
import { usePartnerStore } from "@/features/partners/services/partnerService";
import { MODALITY_LABELS, TIER_LABELS } from "@/features/partners/constants/hpTable";
import { useEffect, useState } from "react";
import { HomePartnerBanner } from "@/features/partners/components/HomePartnerBanner";
import { TodayTrainingCard } from "@/features/partners/components/TodayTrainingCard";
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
  getEventEntryPoints,
  type CatKey,
  type NanoKey,
  type HeziUser,
  type HeziEventItem,
  type HeziNotification,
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
import { Av, SHIRT_FRONT_IMG, SHIRT_BACK_IMG } from "@/routes/index";

export function Home({ S }: { S: AppContextProps }) {
  useTick(15000);
  const peladaStore = usePelada();
  const { circuits: partnerCircuits, subEvents: partnerSubEvents, partners } = usePartnerStore();
  const [shirtSize, setShirtSize] = useState<"P" | "M" | "G" | "GG">("G");
  const rollingEvents = S.evs.filter((ev) => isEventRollingNow(ev, new Date()));

  return (
    <div className="p-4 space-y-6">
      {/* Hero */}
      {S.me ? (
        <div className={C + " p-5 flex flex-wrap items-center justify-between gap-3"}>
          <div>
            <p className="text-[11px] font-extrabold uppercase text-[#FF5400]">
              Bem-vindo de volta
            </p>
            <h1 className="font-extrabold text-2xl leading-tight tracking-tight text-[#111317]">
              {S.me.apelido || S.me.nome}
            </h1>
            <p className="text-xs text-[#6E7381] mt-0.5">
              OVR{" "}
              <span className="font-extrabold text-[#111317]">
                {formatOvrDisplay(S.me)}
              </span>
              {!hasEvaluatedOvr(S.me) && (
                <Link
                  to="/treinos"
                  className="ml-1 text-[11px] font-bold text-[#FF5400] hover:underline"
                >
                  (agendar avaliação)
                </Link>
              )}{" "}
              · {S.me.of ?? 0} sem. de ofensiva
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Btn onClick={() => S.setTab("pelada")} c={OB}>
              Eventos
            </Btn>
            <Btn onClick={S.goMeuPerfil} c="bg-[#111317] text-white whitespace-nowrap">
              Meu Perfil
            </Btn>
          </div>
        </div>
      ) : (
        <div className={C + " p-6"}>
          <img src={LOGO} className="h-14 invert mb-2 object-contain" alt="HEZI FAM" />
          <h1 className="font-extrabold text-4xl leading-tight tracking-tight text-[#111317]">
            Moving the game.
          </h1>
          <p className="text-[#6E7381] text-sm mt-2 mb-5">
            Cadastre-se e participe do Hezi Pass para ganhar prêmios, entrar na fila pelo celular
          </p>
          <div className="grid grid-cols-2 gap-3">
            <Btn onClick={() => { S.setSelectedEventId(null); S.setTab("pelada"); }} c={OB}>
              Jogar
            </Btn>
            <Btn onClick={S.goMeuPerfil} c="bg-[#111317] text-white">
              Entrar
            </Btn>
          </div>
        </div>
      )}

      {/* Treino Hoje (Prioritário) */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#6E7381] px-1">
          Agenda de Hoje
        </h2>
        <TodayTrainingCard me={S.me} />
      </div>

      {/* Circuitos Licenciados Fixados na Home */}
      <HomePartnerBanner />

      {/* Destaque "Está rolando" (exibido a partir de 30 minutos antes do horário do evento) */}
      {rollingEvents.length > 0 && (
        <div className="space-y-2.5">
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1.5 bg-[#EF4444] text-white text-xs font-extrabold uppercase px-3 py-1 rounded-full shadow-xs">
              <span className="w-2 h-2 rounded-full bg-white animate-ping" />
              Está rolando
            </span>
            <span className="text-xs font-bold text-[#6E7381]">
              Evento acontecendo ou prestes a começar
            </span>
          </div>

          {rollingEvents.map((ev) => {
            const evPelada = peladaStore.getEventPelada(ev.id);
            const evWaitingPlayers = evPelada.queue.reduce((acc, entry) => {
              if (entry.kind === "player") return acc + 1;
              const t = evPelada.teams[entry.id];
              return acc + (t ? t.memberIds.length : 0);
            }, 0);
            const queueCount = ev.courtMasterEnabled
              ? Math.max(ev.f.length, evWaitingPlayers)
              : ev.f.length;
            const orgName = ev.partnerId
              ? S.partners.find((p) => p.id === ev.partnerId)?.name || "Parceiro"
              : "HEZI";
            return (
              <button
                key={ev.id}
                type="button"
                onClick={() => {
                  const evPartner = ev.partnerId
                    ? S.partners.find((p) => p.id === ev.partnerId)
                    : undefined;
                  if (ev.tp === "Campeonato" && evPartner?.slug) {
                    window.location.href = `/parceiros/${evPartner.slug}`;
                    return;
                  }
                  S.setSelectedEventId(ev.id);
                  S.setTab("pelada");
                }}
                className={
                  C +
                  " w-full p-4 text-left border-2 border-[#FF5400] bg-gradient-to-br from-white to-[#FFF4EE]/60 transition active:scale-[0.99] space-y-2"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#FF5400] flex items-center gap-1">
                      <Radio className="w-3.5 h-3.5" />
                      {ev.tp}
                    </span>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
                      {orgName}
                    </span>
                  </div>
                  <Chip c="bg-[#111317] text-white">
                    {ev.tp === "Campeonato"
                      ? "Inscrições Abertas"
                      : `${queueCount} ${ev.tp === "Treino" ? "na lista" : ev.tp === "Campeonato" ? "inscritos" : "na fila"}`}
                  </Chip>
                </div>

                <div>
                  <h3 className="font-extrabold text-lg text-[#111317]">
                    {ev.t}
                  </h3>
                  <p className="text-xs text-[#6E7381] mt-0.5">
                     {ev.q} · {ev.l}
                  </p>
                </div>

                {ev.r && (
                  <p className="text-xs bg-white/90 border border-[#EAEBEF] rounded-lg px-2.5 py-1.5 text-[#111317] font-medium">
                     {ev.r}
                  </p>
                )}

                <div className="pt-1 flex items-center justify-between text-xs font-extrabold text-[#FF5400]">
                  <span>
                    {ev.tp === "Campeonato"
                      ? "Toque para abrir e se inscrever"
                      : ev.tp === "Treino"
                        ? "Toque para abrir e entrar na lista"
                        : "Toque para abrir e entrar na fila"}
                  </span>
                  <span>→</span>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Próximos Eventos & Treinos (Padrão UTR / FIBA 3x3) */}
      {(() => {
        const rollingIds = new Set(rollingEvents.map((e) => e.id));
        const upcomingEvents = S.evs.filter((ev) => !rollingIds.has(ev.id)).slice(0, 3);
        if (upcomingEvents.length === 0) return null;
        return (
          <div className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="font-extrabold text-base text-[#111317]">
                Próximos Eventos &amp; Treinos
              </h2>
              <button
                type="button"
                onClick={() => {
                  S.setSelectedEventId(null);
                  S.setTab("pelada");
                }}
                className="text-xs font-extrabold text-[#FF5400] hover:underline"
              >
                Ver todos →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {upcomingEvents.map((ev, idx) => {
                const orgName = ev.partnerId
                  ? S.partners.find((p) => p.id === ev.partnerId)?.name || "Parceiro"
                  : "HEZI";
                const isLead = idx === 0;
                return (
                  <button
                    key={ev.id}
                    type="button"
                    onClick={() => {
                      S.setSelectedEventId(ev.id);
                      S.setTab("pelada");
                    }}
                    className={
                      isLead
                        ? "rounded-2xl bg-[#111317] text-white border border-[#111317] p-4 text-left space-y-2 hover:border-[#FF5400] transition active:scale-[0.99] shadow-sm"
                        : C +
                          " p-3.5 text-left space-y-1.5 hover:border-[#FF5400] transition active:scale-[0.99]"
                    }
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <span
                        className={
                          isLead
                            ? "text-[10px] font-extrabold uppercase tracking-wider text-[#FF5400]"
                            : "text-[10px] font-extrabold uppercase text-[#FF5400]"
                        }
                      >
                        {ev.tp} · {orgName}
                      </span>
                      <span
                        className={
                          isLead
                            ? "text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-white/10 text-white"
                            : "text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#111317]"
                        }
                      >
                        {ev.f.length} {ev.tp === "Treino" ? "na lista" : ev.tp === "Campeonato" ? "inscritos" : "na fila"}
                      </span>
                    </div>
                    <p
                      className={
                        isLead
                          ? "font-black text-base text-white truncate"
                          : "font-extrabold text-sm text-[#111317] truncate"
                      }
                    >
                      {ev.t}
                    </p>
                    <div className="flex items-center justify-between gap-2">
                      <p
                        className={
                          isLead
                            ? "text-xs text-[#9CA3AF] truncate"
                            : "text-[11px] text-[#6E7381] truncate"
                        }
                      >
                        {ev.q} · {ev.l}
                      </p>
                      {isLead && (
                        <span className="text-xs font-extrabold text-[#FF5400] shrink-0">
                          Abrir →
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Ecossistema HEZI: Rankings & Centros Oficiais */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onClick={() => {
            S.setSelectedEventId(null);
            S.setTab("rankings");
          }}
          className="rounded-2xl bg-[#F8F9FA] border border-[#EAEBEF] p-4 text-left space-y-1 hover:border-[#FF5400] hover:bg-white transition active:scale-[0.99]"
        >
          <p className="text-[10px] font-extrabold uppercase tracking-wider text-[#FF5400]">
            Ranking Oficial
          </p>
          <p className="font-extrabold text-sm text-[#111317]">
            Hezi Points &amp; OVR
          </p>
          <p className="text-[11px] text-[#6E7381]">
            Veja os líderes e perfis de atletas
          </p>
        </button>
        <a
          href="/treinos"
          className="rounded-2xl bg-[#F8F9FA] border border-[#EAEBEF] p-4 text-left space-y-1 hover:border-[#FF5400] hover:bg-white transition active:scale-[0.99] block"
        >
          <p className="text-[10px] font-extrabold uppercase text-[#FF5400]">
            Centros Oficiais
          </p>
          <p className="font-extrabold text-sm text-[#111317]">
            Onde Treinar
          </p>
          <p className="text-[11px] text-[#6E7381]">
            Escolas, projetos e quadras parceiras
          </p>
        </a>
      </div>

      {/* Drop 001 : Basic Collection — Apenas Hezi Shirt 001 com fotos reais anexadas */}
      <div>
        <Hd>Drop 001 : Basic Collection</Hd>
        <div className={C + " p-4 space-y-3"}>
          {/* Fotos da Blusa (Frente e Costas limpas, sem badges ou botões de alternância) */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="rounded-2xl overflow-hidden bg-[#111317] aspect-square">
              <img
                src={SHIRT_FRONT_IMG}
                alt="Hezi Shirt 001"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="rounded-2xl overflow-hidden bg-[#111317] aspect-square">
              <img
                src={SHIRT_BACK_IMG}
                alt="Hezi Shirt 001"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Info e Botão Reservar */}
          <div className="pt-1 flex items-center justify-between">
            <div>
              <p className="font-extrabold text-lg text-[#111317]">
                Hezi Shirt 001
              </p>
            </div>
            <p className="n font-extrabold text-[#FF5400] text-2xl">
              R$ 70,00
            </p>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs font-extrabold text-[#6E7381] uppercase">
              Tamanho
            </span>
            <div className="flex gap-1.5">
              {(["P", "M", "G", "GG"] as const).map((sz) => (
                <button
                  key={sz}
                  type="button"
                  onClick={() => setShirtSize(sz)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-extrabold border transition ${
                    shirtSize === sz
                      ? "bg-[#111317] text-white border-[#111317]"
                      : "bg-[#F4F5F7] text-[#6E7381] border-[#EAEBEF] hover:text-[#111317]"
                  }`}
                >
                  {sz}
                </button>
              ))}
            </div>
          </div>

          <Btn
            href={wa(`Quero reservar: Hezi Shirt 001 · Tamanho ${shirtSize} (R$ 70,00)`)}
            c={OB}
          >
            <MessageCircle className="w-4 h-4" />
            Reservar via WhatsApp ({shirtSize})
          </Btn>
        </div>
      </div>

      {/* Contato Rápido Oficial WhatsApp */}
      <div className={C + " p-4 flex items-center justify-between gap-3"}>
        <div className="min-w-0">
          <p className="font-extrabold text-sm text-[#111317]">
            Atendimento Oficial HEZI FAM
          </p>
          <p className="text-xs text-[#6E7381]">
            Dúvidas sobre eventos, treinos ou reservas? Fale diretamente com nossa equipe no WhatsApp oficial.
          </p>
        </div>
        <a
          href={wa("Olá! Vim pela plataforma HEZI FAM e gostaria de atendimento.")}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 rounded-xl bg-[#10B981] hover:bg-[#059669] text-white text-xs font-extrabold px-3.5 py-2.5 flex items-center gap-1.5 transition"
        >
          <MessageCircle className="w-4 h-4" />
          WhatsApp
        </a>
      </div>
    </div>
  );
}

export function formatClockMs(ms: number) {
  const clamped = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function Pelada({ S }: { S: AppContextProps }) {
  const peladaStore = usePelada();
  const { circuits: partnerCircuits, subEvents: partnerSubEvents, partners } = usePartnerStore();
  useTick();

  const { selectedEventId, setSelectedEventId } = S;
  const [courtMasterMode, setCourtMasterMode] = useState(false);

  const selectedEvent =
    selectedEventId !== null
      ? S.evs.find((e) => e.id === selectedEventId) || null
      : null;

  const canOperateEventCourtMaster = Boolean(
    selectedEvent &&
      selectedEvent.courtMasterEnabled &&
      (S.role === "admin" ||
        S.role === "professor" ||
        Boolean(S.me?.isModerator) ||
        Boolean(
          S.me?.managedPartnerId &&
            selectedEvent.partnerId === S.me.managedPartnerId,
        )),
  );

  if (selectedEvent && canOperateEventCourtMaster && courtMasterMode) {
    const evPelada = peladaStore.getEventPelada(selectedEvent.id);
    const maxTeamSize = getMaxTeamSize(evPelada.gameFormat);
    return (
      <div className="p-4 space-y-4">
        <div className={C + " p-3.5 flex items-center justify-between gap-2"}>
          <div className="min-w-0">
            <p className="font-extrabold text-sm text-[#111317] truncate">
              Court Master · {selectedEvent.t} ({evPelada.gameFormat.toUpperCase()} · Máx {maxTeamSize}/time)
            </p>
            <p className="text-xs text-[#6E7381]">
              Instância isolada do evento #{selectedEvent.id}.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setCourtMasterMode(false)}
            className="shrink-0 rounded-xl bg-[#F4F5F7] border border-[#EAEBEF] px-3 py-2 text-xs font-extrabold text-[#111317]"
          >
            ← Voltar ao Evento
          </button>
        </div>
        <CourtMasterOrganizer embedded eventId={selectedEvent.id} />
      </div>
    );
  }

  const availablePartnerStages = partnerSubEvents
    .filter((st) => st.status === "inscricoes_abertas" || st.status === "em_andamento")
    .map((st) => {
      const circuit = partnerCircuits.find((c) => c.id === st.circuit_id);
      const partner = partners.find((p) => p.id === st.partner_id);
      return circuit && circuit.status !== "encerrado" ? { stage: st, circuit, partner } : null;
    })
    .filter((item): item is NonNullable<typeof item> => item !== null);
  // 1) LISTA DE EVENTOS DISPONÍVEIS (quando nenhum evento foi clicado ainda)
  if (!selectedEvent) {
    return (
      <div className="p-4 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-extrabold text-xl text-[#111317]">
              Eventos Disponíveis
            </h2>
            <p className="text-xs text-[#6E7381]">
              Toque em um evento abaixo para ver os detalhes e entrar na fila
            </p>
          </div>
        </div>

        <TodayTrainingCard me={S.me} />

        {S.evs.length === 0 && availablePartnerStages.length === 0 ? (
          <div className={C + " p-6 text-center space-y-2"}>
            <p className="font-extrabold text-base text-[#111317]">
              Nenhum evento disponível no momento
            </p>
            <p className="text-xs text-[#6E7381]">
              Novos eventos criados pelo administrador ou professor aparecerão aqui.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {S.evs.map((ev) => {
              const evPelada = peladaStore.getEventPelada(ev.id);
              const evWaitingPlayers = evPelada.queue.reduce((acc, entry) => {
                if (entry.kind === "player") return acc + 1;
                const t = evPelada.teams[entry.id];
                return acc + (t ? t.memberIds.length : 0);
              }, 0);
              const queueCount = ev.courtMasterEnabled
                ? Math.max(ev.f.length, evWaitingPlayers)
                : ev.f.length;
              const rolling = isEventRollingNow(ev, new Date());
              const orgName = ev.partnerId
                ? S.partners.find((p) => p.id === ev.partnerId)?.name || "Parceiro"
                : "HEZI";
              return (
                <button
                  key={ev.id}
                  type="button"
                  onClick={() => {
                    setCourtMasterMode(false);
                    setSelectedEventId(ev.id);
                  }}
                  className={
                    C +
                    " w-full p-4 text-left border-l-4 border-l-[#FF5400] hover:border-[#FF5400] transition active:scale-[0.99] space-y-2.5"
                  }
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-extrabold uppercase tracking-wider text-[#FF5400]">
                        {ev.tp}
                      </span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#F4F5F7] text-[#6E7381]">
                        {orgName}
                      </span>
                      {rolling && (
                        <Chip c="bg-[#EF4444] text-white"> Está rolando</Chip>
                      )}
                    </div>
                    <Chip c="bg-[#F4F5F7] text-[#111317]">
                      {queueCount} {ev.tp === "Treino" ? "na lista" : ev.tp === "Campeonato" ? "inscritos" : "na fila"}
                    </Chip>
                  </div>

                  <div>
                    <h3 className="font-extrabold text-lg text-[#111317]">
                      {ev.t}
                    </h3>
                    <p className="text-xs text-[#6E7381] mt-0.5">
                       {ev.q} · {ev.l}
                    </p>
                  </div>

                  {ev.r && (
                    <p className="text-xs bg-[#F4F5F7] rounded-lg px-2.5 py-1.5 text-[#111317] font-medium">
                       {ev.r}
                    </p>
                  )}

                  <div className="pt-1 flex items-center justify-between text-xs font-extrabold text-[#FF5400]">
                    <span>
                      {ev.tp === "Campeonato"
                        ? "Abrir torneio e ver inscritos"
                        : ev.tp === "Treino"
                          ? "Abrir treino e ver lista"
                          : "Abrir evento e ver fila"}
                    </span>
          </div>
                    <span>→</span>
                </button>
              );
            })}

            {availablePartnerStages.map(({ stage, circuit, partner }) => (
              <Link
                key={stage.id}
                to="/circuito/$slug"
                params={{ slug: circuit.slug }}
                className={
                  C +
                  " w-full p-4 text-left border-l-4 border-l-[#111317] hover:border-[#FF5400] transition active:scale-[0.99] space-y-2.5 block"
                }
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-extrabold uppercase tracking-wider text-[#FF5400]">
                      {MODALITY_LABELS[circuit.modality]} · {TIER_LABELS[circuit.sanction_tier]}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[10px] font-extrabold uppercase">
                      {stage.status === "em_andamento" ? "Em andamento" : "Inscrições abertas"}
                    </span>
                  </div>
                </div>
                <p className="font-extrabold text-base text-[#111317] leading-snug">
                  {stage.title}
                </p>
                <p className="text-xs text-[#6E7381]">
                  {circuit.title} {partner ? `· ${partner.name}` : ""} ·{" "}
                  {new Date(stage.start_date).toLocaleDateString("pt-BR")} · {stage.location}
                </p>
                <div className="flex items-center justify-between text-xs font-extrabold text-[#FF5400] pt-1">
                  <span>Abrir circuito e se inscrever</span>
                  <span>→</span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    );
  }

  // 2) PÁGINA INTERNA DO EVENTO SELECIONADO
  const evPelada = peladaStore.getEventPelada(selectedEvent.id);
  const maxTeamSize = getMaxTeamSize(evPelada.gameFormat);
  const totalWaitingPlayers = evPelada.queue.reduce((acc, entry) => {
    if (entry.kind === "player") return acc + 1;
    const t = evPelada.teams[entry.id];
    return acc + (t ? t.memberIds.length : 0);
  }, 0);

  const myCourtStatus = S.me
    ? getPlayerPeladaStatus(evPelada, {
        userId: String(S.me.id),
        name: S.me.nome,
      })
    : null;

  const duration = currentDurationMs(evPelada);
  const elapsed = computeElapsed(evPelada.court, Date.now());
  const remaining = Math.max(0, duration - elapsed);
  const isRunning = Boolean(evPelada.court.runningSince);

  const teamA = evPelada.court.teamAId
    ? evPelada.teams[evPelada.court.teamAId]
    : null;
  const teamB = evPelada.court.teamBId
    ? evPelada.teams[evPelada.court.teamBId]
    : null;
  const champTeam = evPelada.waitingChampion
    ? evPelada.teams[evPelada.waitingChampion]
    : null;

  const isPeladaOfficial = Boolean(selectedEvent.courtMasterEnabled);
  const isInSimpleEventQueue = S.me
    ? selectedEvent.f.includes(S.me.id)
    : false;

  const myPendingQueueRequest = S.me
    ? S.notifications.find(
        (n) =>
          n.type === "queue_request" &&
          n.status === "pending" &&
          n.fromUserId === S.me!.id &&
          n.eventId === selectedEvent.id,
      )
    : undefined;

  const myIncomingGroupInvites = S.me
    ? S.notifications.filter(
        (n) =>
          n.type === "group_invite" &&
          n.status === "pending" &&
          n.toUserId === S.me!.id,
      )
    : [];

  const amIInQueue =
    myCourtStatus?.status === "in-queue" || isInSimpleEventQueue;
  const myQueueTeamCount =
    myCourtStatus?.status === "in-queue" && myCourtStatus.team
      ? myCourtStatus.team.memberIds.length
      : 1;
  const canInviteOthers = amIInQueue && myQueueTeamCount < maxTeamSize;

  const myRewardPoints = getEventEntryPoints(S.me, 5);
  const alreadyRewardedThisEvent = S.me
    ? (selectedEvent.rewardedUids || []).includes(S.me.id)
    : false;

  return (
    <div className="p-4 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            setCourtMasterMode(false);
            setSelectedEventId(null);
          }}
          className="text-xs font-extrabold text-[#6E7381] hover:text-[#111317] bg-white border border-[#EAEBEF] rounded-xl px-3 py-2 transition"
        >
          ← Voltar para Eventos
        </button>

        {canOperateEventCourtMaster && (
          <button
            type="button"
            onClick={() => setCourtMasterMode(true)}
            className="text-xs font-extrabold bg-[#111317] text-white px-3 py-2 rounded-xl flex items-center gap-1.5"
          >
            <Timer className="w-3.5 h-3.5 text-[#FF5400]" />
            Abrir Court Master
          </button>
        )}
      </div>

      <div>
        <h2 className="font-extrabold text-xl text-[#111317]">
          {selectedEvent.t}
        </h2>
        <p className="text-xs text-[#6E7381]">
          📅 {selectedEvent.q} · 📍 {selectedEvent.l}
          {isPeladaOfficial
            ? ` · Modalidade ${evPelada.gameFormat.toUpperCase()} (Máx ${maxTeamSize}/time)`
            : ""}
        </p>
      </div>

      {/* Solicitações de Grupo Recebidas pelo Jogador */}
      {myIncomingGroupInvites.length > 0 && (
        <div className="space-y-2">
          {myIncomingGroupInvites.map((inv) => (
            <div
              key={inv.id}
              className="bg-[#FFF4EE] border-2 border-[#FF5400] rounded-2xl p-3.5 space-y-2.5 shadow-xs"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold uppercase text-[#FF5400] flex items-center gap-1.5">
                  <UsersRound className="w-4 h-4" />
                  Convite para Grupo na Fila
                </span>
                <span className="n text-xs font-bold text-[#6E7381]">
                   {inv.timeLabel}
                </span>
              </div>
              <p className="text-xs text-[#111317] font-semibold">
                <strong>{inv.fromUserName}</strong> convidou você para formar um
                time na fila ({peladaStore.gameFormat.toUpperCase()} · máx{" "}
                {maxTeamSize} jogadores).
              </p>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => S.acceptGroupInvite(inv.id)}
                  className="rounded-xl bg-[#10B981] text-white text-xs font-extrabold py-2.5 px-3 transition active:scale-95"
                >
                  ✓ Aceitar e Formar Time
                </button>
                <button
                  type="button"
                  onClick={() => S.rejectGroupInvite(inv.id)}
                  className="rounded-xl bg-white border border-[#EAEBEF] text-[#6E7381] text-xs font-extrabold py-2.5 px-3 transition active:scale-95"
                >
                  Recusar
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Card Principal: Regras + Botão Entrar / Sair da fila */}
      <div className={C + " p-4 space-y-3"}>
        {selectedEvent.r && (
          <p className="text-xs bg-[#F4F5F7] rounded-lg p-2.5 text-[#111317] font-medium">
             {selectedEvent.r}
          </p>
        )}

        {isPeladaOfficial ? (
          myCourtStatus && myCourtStatus.status !== "not-in-pelada" ? (
            <div className="bg-[#ECFDF5] border border-[#10B981]/40 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#10B981]">
                  ✓ Seu Status na Pelada (
                  {alreadyRewardedThisEvent
                    ? `GP deste evento creditado: +${myRewardPoints} GP`
                    : `+${myRewardPoints} GP`}
                  )
                </p>
              </div>
              <p className="text-base font-extrabold text-[#111317]">
                {myCourtStatus.status === "on-court"
                  ? ` Você está EM QUADRA AGORA (${myCourtStatus.teamLabel} · Lado ${myCourtStatus.side})`
                  : myCourtStatus.status === "champion-waiting"
                    ? ` Você está no Time Campeão aguardando desafiante (${myCourtStatus.teamLabel})`
                    : myCourtStatus.entryKind === "team"
                      ? ` Você está na fila no ${myCourtStatus.teamLabel} — Posição #${myCourtStatus.position}`
                      : `✓ Você está na fila — Posição #${myCourtStatus.position} (${myCourtStatus.playersAheadCount} na sua frente)`}
              </p>
              {canInviteOthers && (
                <p className="text-xs text-[#6E7381]">
                   Quer jogar junto com alguém da fila? Toque em{" "}
                  <strong className="text-[#FF5400]">+ Grupo</strong> ao lado do
                  nome do jogador abaixo para enviar solicitação de time!
                </p>
              )}
              <button
                type="button"
                onClick={() => S.leaveQueue(selectedEvent.id)}
                className="w-full rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#EF4444]/40 text-[#EF4444] text-xs font-extrabold py-2.5 px-3 transition active:scale-95 flex items-center justify-center gap-1.5"
              >
                <DoorOpen className="w-4 h-4" />
                Sair da {selectedEvent.tp === "Treino" ? "lista" : "fila"}
              </button>
            </div>
          ) : myPendingQueueRequest ? (
            <div className="bg-[#FFF4EE] border border-[#FF5400]/40 rounded-xl p-3.5 space-y-2.5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF5400]">
                   Solicitação Enviada ao Organizador
                </p>
                <span className="n text-xs font-bold text-[#6E7381]">
                   {myPendingQueueRequest.timeLabel}
                </span>
              </div>
              <p className="text-xs text-[#111317] font-medium">
                {alreadyRewardedThisEvent ? (
                  <>
                    {selectedEvent.tp === "Campeonato"
                      ? "Assim que o Administrador ou Professor aceitar sua solicitação, sua inscrição será confirmada (os Grind Points deste torneio já foram creditados anteriormente)."
                      : selectedEvent.tp === "Treino"
                        ? "Assim que o Administrador ou Professor aceitar sua entrada, você retornará à lista (os Grind Points deste treino já foram creditados anteriormente)."
                        : "Assim que o Administrador ou Professor aceitar sua entrada, você retornará à fila (os Grind Points deste evento já foram creditados anteriormente)."}
                  </>
                ) : (
                  <>
                    {selectedEvent.tp === "Campeonato"
                      ? "Assim que o Administrador ou Professor aceitar sua solicitação, sua inscrição será confirmada e você ganhará "
                      : selectedEvent.tp === "Treino"
                        ? "Assim que o Administrador ou Professor aceitar sua entrada nas notificações, você entrará na lista e ganhará "
                        : "Assim que o Administrador ou Professor aceitar sua entrada nas notificações, você entrará na fila e ganhará "}
                    <strong className="text-[#FF5400]">
                      +{myRewardPoints} Grind Points (GP)
                    </strong>
                    !
                  </>
                )}
              </p>
              <button
                type="button"
                onClick={() => S.cancelQueueRequest(myPendingQueueRequest.id)}
                className="w-full rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#EF4444]/30 text-[#EF4444] text-xs font-extrabold py-2 px-3 transition active:scale-95 flex items-center justify-center gap-1.5"
              >
                <X className="w-3.5 h-3.5" />
                {selectedEvent.tp === "Campeonato"
                  ? "Cancelar inscrição"
                  : selectedEvent.tp === "Treino"
                    ? "Cancelar solicitação / Sair da lista"
                    : "Cancelar solicitação / Sair da fila"}
              </button>
            </div>
          ) : (
            <div className="space-y-2">
              <Btn onClick={() => S.join(selectedEvent.id)} c={OB}>
                Entrar na {selectedEvent.tp === "Treino" ? "lista" : "fila"}
              </Btn>
              {S.me && (
                <p className="text-[11px] text-center text-[#6E7381]">
                  {alreadyRewardedThisEvent
                    ? "ℹ️ Você já recebeu os Grind Points (GP) deste evento (liberados 1 vez por evento)."
                    : "🏀 Ganhe +5 GP ao ter sua entrada confirmada neste evento (1x por evento)."}
                </p>
              )}
            </div>
          )
        ) : isInSimpleEventQueue ? (
          <div className="bg-[#ECFDF5] border border-[#10B981]/40 rounded-xl p-3.5 space-y-2.5">
            <p className="text-xs font-extrabold uppercase tracking-wider text-[#10B981]">
              ✓ Presença Confirmada na {selectedEvent.tp === "Treino" ? "Lista" : "Fila"} (
              {alreadyRewardedThisEvent
                ? `GP creditado: +${myRewardPoints} GP`
                : `+${myRewardPoints} GP`}
              )
            </p>
            <p className="text-sm font-extrabold text-[#111317]">
              Você está na posição #{selectedEvent.f.indexOf(S.me!.id) + 1} deste evento.
            </p>
            <button
              type="button"
              onClick={() => S.leaveQueue(selectedEvent.id)}
              className="w-full rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#EF4444]/40 text-[#EF4444] text-xs font-extrabold py-2.5 px-3 transition active:scale-95 flex items-center justify-center gap-1.5"
            >
              <DoorOpen className="w-4 h-4" />
              Sair da {selectedEvent.tp === "Treino" ? "lista" : "fila"}
            </button>
          </div>
        ) : myPendingQueueRequest ? (
          <div className="bg-[#FFF4EE] border border-[#FF5400]/40 rounded-xl p-3.5 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-extrabold uppercase tracking-wider text-[#FF5400]">
                 Solicitação Enviada ao Organizador
              </p>
              <span className="n text-xs font-bold text-[#6E7381]">
                 {myPendingQueueRequest.timeLabel}
              </span>
            </div>
            <p className="text-xs text-[#111317] font-medium">
              {alreadyRewardedThisEvent ? (
                <>
                  Aguardando confirmação do Administrador/Professor para
                  retornar à {selectedEvent.tp === "Treino" ? "lista" : "fila"} (GP deste evento já liberado anteriormente).
                </>
              ) : (
                <>
                  Aguardando confirmação do Administrador/Professor para entrar
                  na {selectedEvent.tp === "Treino" ? "lista" : "fila"} e receber{" "}
                  <strong className="text-[#FF5400]">
                    +{myRewardPoints} Grind Points (GP)
                  </strong>
                  .
                </>
              )}
            </p>
            <button
              type="button"
              onClick={() => S.cancelQueueRequest(myPendingQueueRequest.id)}
              className="w-full rounded-xl bg-white hover:bg-[#FEF2F2] border border-[#EF4444]/30 text-[#EF4444] text-xs font-extrabold py-2 px-3 transition active:scale-95 flex items-center justify-center gap-1.5"
            >
              <X className="w-3.5 h-3.5" />
              Cancelar solicitação / Sair da {selectedEvent.tp === "Treino" ? "lista" : "fila"}
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <Btn onClick={() => S.join(selectedEvent.id)} c={OB}>
              Entrar na {selectedEvent.tp === "Treino" ? "lista" : "fila"}
            </Btn>
            {S.me && (
              <p className="text-[11px] text-center text-[#6E7381]">
                {alreadyRewardedThisEvent
                  ? "ℹ️ Você já recebeu os Grind Points (GP) deste evento (liberados 1 vez por evento)."
                  : "🏀 Ganhe +5 GP ao ter sua entrada confirmada neste evento (1x por evento)."}
              </p>
            )}
          </div>
        )}
      </div>

      {isPeladaOfficial ? (
        <>
          {/* Resumo Somente Leitura da Quadra Agora (Time A vs Time B + Cronômetro) */}
          <div className={C + " p-4 space-y-3"}>
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-[#6E7381]">
                 Em Quadra Agora
              </span>
              <span
                className={
                  "n text-sm font-extrabold px-2.5 py-0.5 rounded-lg " +
                  (isRunning
                    ? "bg-[#ECFDF5] text-[#10B981]"
                    : "bg-[#F4F5F7] text-[#111317]")
                }
              >
                 {formatClockMs(remaining)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              {/* Lado A */}
              <div className="bg-[#F4F5F7] rounded-xl p-3">
                <p className="text-xs font-extrabold uppercase text-[#FF5400] mb-1">
                  Lado A{" "}
                  {teamA
                    ? `· ${evPelada.teamNames[teamA.id] ?? `TIME ${teamA.number}`}`
                    : ""}
                </p>
                {!teamA ? (
                  <p className="text-xs text-[#6E7381]">Aguardando time...</p>
                ) : (
                  <div className="space-y-1">
                    {teamA.memberIds.map((pid) => {
                      const p = evPelada.players[pid];
                      if (!p) return null;
                      const isMe =
                        S.me &&
                        (p.userId === String(S.me.id) || p.name === S.me.nome);
                      return (
                        <p
                          key={pid}
                          className={
                            "text-xs font-bold truncate " +
                            (isMe ? "text-[#FF5400]" : "text-[#111317]")
                          }
                        >
                          • {p.name} {isMe ? "(Você)" : ""}
                        </p>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Lado B */}
              <div className="bg-[#F4F5F7] rounded-xl p-3">
                <p className="text-xs font-extrabold uppercase text-[#111317] mb-1">
                  Lado B{" "}
                  {teamB
                    ? `· ${evPelada.teamNames[teamB.id] ?? `TIME ${teamB.number}`}`
                    : ""}
                </p>
                {!teamB ? (
                  <p className="text-xs text-[#6E7381]">Aguardando time...</p>
                ) : (
                  <div className="space-y-1">
                    {teamB.memberIds.map((pid) => {
                      const p = evPelada.players[pid];
                      if (!p) return null;
                      const isMe =
                        S.me &&
                        (p.userId === String(S.me.id) || p.name === S.me.nome);
                      return (
                        <p
                          key={pid}
                          className={
                            "text-xs font-bold truncate " +
                            (isMe ? "text-[#FF5400]" : "text-[#111317]")
                          }
                        >
                          • {p.name} {isMe ? "(Você)" : ""}
                        </p>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Campeão Aguardando (se houver) */}
            {champTeam && (
              <div className="bg-[#FFF4EE] border border-[#FF5400]/30 rounded-xl p-2.5 flex items-center justify-between">
                <div>
                  <p className="text-xs font-extrabold text-[#FF5400]">
                     CAMPEÃO AGUARDANDO PRÓXIMO JOGO
                  </p>
                  <p className="text-xs font-bold text-[#111317]">
                    {evPelada.teamNames[champTeam.id] ??
                      `TIME ${champTeam.number}`}
                    :{" "}
                    {champTeam.memberIds
                      .map((pid) => evPelada.players[pid]?.name)
                      .filter(Boolean)
                      .join(", ")}
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* FILA COMPLETA DA PELADA (Somente Visualização para o Usuário) */}
          <div className={C + " p-4"}>
            <div className="flex items-center justify-between mb-3">
              <p className="text-xs font-extrabold text-[#111317] uppercase tracking-wider">
                 FILA COMPLETA DE ESPERA
              </p>
              <span className="n text-xs font-bold text-[#FF5400]">
                {evPelada.queue.length} posições · {totalWaitingPlayers}{" "}
                jogadores
              </span>
            </div>

            {evPelada.queue.length === 0 ? (
              <p className="text-xs text-[#6E7381] py-3 text-center">
                Nenhum jogador na {selectedEvent.tp === "Treino" ? "lista" : "fila de espera"} no momento. Toque em
                &ldquo;Entrar na {selectedEvent.tp === "Treino" ? "lista" : "fila"}&rdquo; acima!
              </p>
            ) : (
              <div className="divide-y divide-[#EAEBEF]">
                {evPelada.queue.map((entry, idx) => {
                  if (entry.kind === "player") {
                    const p = evPelada.players[entry.id];
                    if (!p) return null;
                    const isMe =
                      S.me &&
                      (p.userId === String(S.me.id) ||
                        p.name.toLowerCase() === S.me.nome.toLowerCase());
                    const heziUser = S.users.find(
                      (u) =>
                        String(u.id) === p.userId ||
                        u.nome.toLowerCase() === p.name.toLowerCase(),
                    );
                    return (
                      <div
                        key={`p-${entry.id}`}
                        className={
                          "flex items-center gap-2.5 py-2.5 text-sm " +
                          (isMe ? "bg-[#FFF4EE] -mx-2 px-2 rounded-xl" : "")
                        }
                      >
                        <span className="n font-extrabold text-[#FF5400] w-8">
                          #{idx + 1}
                        </span>
                        <div className="flex-1 min-w-0">
                          <p className="font-bold text-sm text-[#111317] truncate">
                            {p.name}{" "}
                            {isMe && (
                              <span className="text-xs font-extrabold text-[#FF5400]">
                                (Você)
                              </span>
                            )}
                          </p>
                        </div>
                        {p.justPlayed && (
                          <Chip c="bg-[#F4F5F7] text-[#6E7381]">
                             Jogou a última
                          </Chip>
                        )}
                        {!isMe && canInviteOthers && heziUser && (
                          <button
                            type="button"
                            onClick={() =>
                              S.sendGroupInvite(heziUser.id, selectedEvent.id)
                            }
                            className="shrink-0 rounded-xl bg-[#111317] hover:bg-[#FF5400] text-white text-xs font-extrabold px-2.5 py-1.5 transition active:scale-95 flex items-center gap-1"
                            title="Convidar jogador para formar time na fila"
                          >
                            <UsersRound className="w-3.5 h-3.5 text-[#FF5400]" />
                            + Grupo
                          </button>
                        )}
                      </div>
                    );
                  }

                  const t = evPelada.teams[entry.id];
                  if (!t) return null;
                  const teamLabel =
                    evPelada.teamNames[t.id] ?? `TIME ${t.number}`;
                  const hasMe =
                    S.me &&
                    t.memberIds.some((pid) => {
                      const pl = evPelada.players[pid];
                      return (
                        pl &&
                        (pl.userId === String(S.me!.id) ||
                          pl.name.toLowerCase() === S.me!.nome.toLowerCase())
                      );
                    });

                  return (
                    <div
                      key={`t-${entry.id}`}
                      className={
                        "py-3 space-y-1.5 " +
                        (hasMe ? "bg-[#FFF4EE] -mx-2 px-2 rounded-xl" : "")
                      }
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="n font-extrabold text-[#FF5400] w-8">
                            #{idx + 1}
                          </span>
                          <span className="font-extrabold text-sm text-[#111317]">
                             {teamLabel}
                          </span>
                          {hasMe && (
                            <Chip c="bg-[#FF5400] text-white">SEU TIME</Chip>
                          )}
                        </div>
                        <Chip c="bg-[#F4F5F7] text-[#6E7381]">
                          {t.memberIds.length}/{maxTeamSize} jogadores
                        </Chip>
                      </div>
                      <div className="pl-10 flex flex-wrap gap-1.5">
                        {t.memberIds.map((pid) => {
                          const pl = evPelada.players[pid];
                          if (!pl) return null;
                          const isMe =
                            S.me &&
                            (pl.userId === String(S.me.id) ||
                              pl.name.toLowerCase() ===
                                S.me.nome.toLowerCase());
                          return (
                            <span
                              key={pid}
                              className={
                                "text-xs font-semibold px-2.5 py-1 rounded-lg " +
                                (isMe
                                  ? "bg-[#FF5400] text-white"
                                  : "bg-[#F4F5F7] text-[#111317]")
                              }
                            >
                              {pl.name}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </>
      ) : (
        /* Fila de outros eventos criados pelo Administrador */
        <div className={C + " p-4"}>
          <div className="flex items-center justify-between mb-3">
            <p className="text-xs font-extrabold text-[#111317] uppercase tracking-wider">
              {selectedEvent.tp === "Campeonato" ? "INSCRITOS NO TORNEIO" : "FILA DO EVENTO"}
            </p>
            <span className="n text-xs font-bold text-[#FF5400]">
              {selectedEvent.f.length} inscritos
            </span>
          </div>
          {selectedEvent.f.length === 0 ? (
            <p className="text-xs text-[#6E7381] py-3 text-center">
              {selectedEvent.tp === "Campeonato"
                ? "Nenhum inscrito ainda. Toque no botão acima para se inscrever!"
                : "Ninguém na fila ainda. Toque em \u201CEntrar na fila\u201D acima!"}
            </p>
          ) : (
            <div className="divide-y divide-[#EAEBEF]">
              {selectedEvent.f.map((uid, idx) => {
                const usr = S.users.find((u) => u.id === uid);
                if (!usr) return null;
                const isMe = S.me && S.me.id === usr.id;
                return (
                  <div
                    key={uid}
                    className={
                      "flex items-center gap-2.5 py-2.5 text-sm " +
                      (isMe ? "bg-[#FFF4EE] -mx-2 px-2 rounded-xl" : "")
                    }
                  >
                    <span className="n font-extrabold text-[#FF5400] w-8">
                      #{idx + 1}
                    </span>
                    <div className="flex-1 min-w-0">
                      <p className="font-bold text-sm text-[#111317] truncate">
                        {usr.nome}{" "}
                        {isMe && (
                          <span className="text-xs font-extrabold text-[#FF5400]">
                            (Você)
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

