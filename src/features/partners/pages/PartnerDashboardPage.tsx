import { useEffect, useMemo, useState } from "react";
import { matchesExactUserQuery } from "@/lib/hezi/userSearch";
import {
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  Flag,
  MapPin,
  Plus,
  Send,
  ShieldCheck,
  Trophy,
  UserCheck,
  Users,
  AlertCircle,
  Copy,
  Link2,
  Trash2,
} from "lucide-react";
import {
  baseSub,
  getBrazilDateKey,
  getUserSeasonGp,
  hasConfirmedTrainingCheckinToday,
  ovr,
  formatOvrDisplay,
  useHeziPlatform,
  type HeziEventItem,
  type HeziPartner,
  type HeziPartnerTrainingSlot,
} from "../../../lib/hezi/store";
import { Avaliar } from "../../../components/hezi/AdminPanels";
import { PartnerGpConfigCard } from "../../../components/hezi/PartnerGpConfigCard";
import type { AppContextProps } from "../../../components/hezi/types";
import { formatCpf, isValidCpf, normalizeCpf } from "../../../lib/hezi/cpf";
import { ImageUploadField } from "../../../components/hezi/ImageUploadField";
import { useTeamStore } from "../../teams/services/teamService";
import { CATEGORY_LABELS, MODALITY_LABELS, TIER_LABELS } from "../constants/hpTable";
import { usePartnerStore } from "../services/partnerService";
import { usePelada } from "../../../lib/pelada/store";
import type { CategoryCode, Partner, PartnerModality } from "../types";

interface PartnerDashboardPageProps {
  currentUserId: number | null;
  isAdmin?: boolean;
  initialPartnerId?: string | null;
  appContext?: AppContextProps;
  onBack?: () => void;
}

type PartnerTab = "identidade" | "circuitos" | "torneios" | "inscricoes" | "sumula" | "turmas" | "avaliar";

export function PartnerDashboardPage({
  currentUserId,
  isAdmin = false,
  initialPartnerId = null,
  appContext,
  onBack,
}: PartnerDashboardPageProps) {
  const users = useHeziPlatform((s) => s.users);
  const heziPartners = useHeziPlatform((s) => s.partners);
  const heziEvents = useHeziPlatform((s) => s.evs);
  const updUser = useHeziPlatform((s) => s.updUser);
  const updPartner = useHeziPlatform((s) => s.updPartner);
  const [alunosSubTab, setAlunosSubTab] = useState<"lista" | "avaliar">("lista");
  const [preselectedEvalStudentId, setPreselectedEvalStudentId] = useState<number | undefined>(
    undefined,
  );
  const [linkSearch, setLinkSearch] = useState("");
  const [linkingBusy, setLinkingBusy] = useState(false);
  const [sessionKey, setSessionKey] = useState("default");
  const [checkinBusyId, setCheckinBusyId] = useState<number | null>(null);
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(null);
  const [showCreateEvent, setShowCreateEvent] = useState(false);
  const [showCreateSlot, setShowCreateSlot] = useState(false);
  const [showCreateStage, setShowCreateStage] = useState(false);
  const [eventCreateMode, setEventCreateMode] = useState<"pelada" | "treino" | "torneio_unico" | "circuito">(
    "pelada",
  );
  const [treinoRecurrenceDays, setTreinoRecurrenceDays] = useState<number[]>([]);
  const [peladaTitle, setPeladaTitle] = useState("");
  const [peladaDate, setPeladaDate] = useState("");
  const [peladaTime, setPeladaTime] = useState("");
  const [peladaLocation, setPeladaLocation] = useState("");
  const [peladaRules, setPeladaRules] = useState("");
  const [peladaCourtMaster, setPeladaCourtMaster] = useState(true);
  const [editingPeladaId, setEditingPeladaId] = useState<number | null>(null);
  const [singleTitle, setSingleTitle] = useState("");
  const [singleModality, setSingleModality] = useState<PartnerModality>("3x3");
  const [singleCategory, setSingleCategory] = useState<CategoryCode>("open_masc");
  const [singleDate, setSingleDate] = useState("");
  const [singleLocation, setSingleLocation] = useState("");
  const [editingStageId, setEditingStageId] = useState<string | null>(null);
  const [editStageTitle, setEditStageTitle] = useState("");
  const [editStageDate, setEditStageDate] = useState("");
  const [editStageLocation, setEditStageLocation] = useState("");
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editSlotTitle, setEditSlotTitle] = useState("");
  const [editSlotWeekday, setEditSlotWeekday] = useState<number>(2);
  const [editSlotStart, setEditSlotStart] = useState("16:30");
  const [editSlotEnd, setEditSlotEnd] = useState("18:00");
  const { teams, rosterMembers } = useTeamStore();
  const {
    partners: legacyPartners,
    circuits,
    subEvents,
    registrations,
    matches,
    playerStats,
    trainingSlots = [],
    trainingCheckins = [],
    enrollmentRequests = [],
    updatePartner,
    createCircuit,
    updateCircuit,
    createSubEvent,
    updateSubEvent,
    deleteSubEvent,
    registerParticipant,
    updateRegistration,
    createMatch,
    updateMatch,
    upsertPlayerStat,
    addTrainingSlot,
    toggleTrainingSlot,
    updateTrainingSlot,
    deleteTrainingSlot,
    confirmTrainingCheckin,
    approveClassEnrollment,
    rejectClassEnrollment,
    inviteStudentToPartner,
  } = usePartnerStore();

  const [tab, setTab] = useState<PartnerTab>("circuitos");
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const currentUserObj = useMemo(
    () => users.find((u) => u.id === currentUserId) || null,
    [users, currentUserId],
  );

  // Fonte única de parceiros: useHeziPlatform().partners (HeziPartner)
  const myPartners = useMemo<Partner[]>(() => {
    const activeHezi = heziPartners.filter((p) => p.active);
    const canManageAny = isAdmin || Boolean(currentUserObj?.isModerator);
    const scoped = canManageAny
      ? activeHezi
      : activeHezi.filter((p) => currentUserObj?.managedPartnerId === p.id);

    if (scoped.length > 0) {
      return scoped.map((hp) => {
        const legacy = legacyPartners.find((lp) => lp.id === hp.id);
        return {
          id: hp.id,
          user_id: currentUserId || 0,
          name: hp.name,
          slug: hp.slug,
          bio: legacy?.bio || "",
          instagram: legacy?.instagram || "",
          logo_url: legacy?.logo_url || "",
          banner_url: legacy?.banner_url || "",
          is_active: hp.active,
          created_at: new Date(hp.createdAt).toISOString(),
          partner_tier: hp.modules?.training ? "qualified" : "event_only",
          city: hp.city,
          address: legacy?.address,
          neighborhood: legacy?.neighborhood,
          state: legacy?.state,
          latitude: legacy?.latitude,
          longitude: legacy?.longitude,
          training_schedule_summary: legacy?.training_schedule_summary,
          whatsapp_contact: legacy?.whatsapp_contact,
        };
      });
    }

    if (canManageAny) return legacyPartners;
    return legacyPartners.filter(
      (p) => p.user_id === currentUserId || p.coach_user_id === currentUserId,
    );
  }, [heziPartners, legacyPartners, isAdmin, currentUserId, currentUserObj]);

  const [selectedPartnerId, setSelectedPartnerId] = useState<string>(initialPartnerId || "");
  useEffect(() => {
    if (initialPartnerId) {
      setSelectedPartnerId(initialPartnerId);
    }
  }, [initialPartnerId]);
  const activePartner = useMemo(() => {
    if (selectedPartnerId) {
      const found = myPartners.find((p) => p.id === selectedPartnerId);
      if (found) return found;
    }
    return myPartners[0] || null;
  }, [myPartners, selectedPartnerId]);

  const activeHeziPartner: HeziPartner | undefined = useMemo(
    () => heziPartners.find((p) => p.id === activePartner?.id),
    [heziPartners, activePartner?.id],
  );

  // Identity editor state
  const [editName, setEditName] = useState("");
  const [editBio, setEditBio] = useState("");
  const [editInsta, setEditInsta] = useState("");
  const [editLogo, setEditLogo] = useState("");
  const [editBanner, setEditBanner] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [editNeighborhood, setEditNeighborhood] = useState("");
  const [editCity, setEditCity] = useState("");
  const [editLat, setEditLat] = useState("");
  const [editMapsText, setEditMapsText] = useState("");
  const [editLng, setEditLng] = useState("");
  const [editCoachName, setEditCoachName] = useState("");
  const [editSchedule, setEditSchedule] = useState("");
  const [editWpp, setEditWpp] = useState("");
  const [identityLoadedFor, setIdentityLoadedFor] = useState("");

  // Turmas & Treinos
  const [slotTitle, setSlotTitle] = useState("Treino Fundamentos & Competição");
  const [slotWeekday, setSlotWeekday] = useState(2);
  const [inviteQuery, setInviteQuery] = useState("");
  const [slotStart, setSlotStart] = useState("16:30");
  const [slotEnd, setSlotEnd] = useState("18:00");

  if (activePartner && identityLoadedFor !== activePartner.id) {
    const lat = activeHeziPartner?.latitude ?? activePartner.latitude;
    const lng = activeHeziPartner?.longitude ?? activePartner.longitude;
    setEditName(activeHeziPartner?.name || activePartner.name);
    setEditBio(activeHeziPartner?.bio ?? activePartner.bio ?? "");
    setEditInsta(activeHeziPartner?.instagram ?? activePartner.instagram ?? "");
    setEditLogo(activeHeziPartner?.logoUrl ?? activePartner.logo_url ?? "");
    setEditBanner(activeHeziPartner?.bannerUrl ?? activePartner.banner_url ?? "");
    setEditAddress(activeHeziPartner?.address ?? activePartner.address ?? "");
    setEditNeighborhood(activeHeziPartner?.neighborhood ?? activePartner.neighborhood ?? "");
    setEditCity(activeHeziPartner?.city ?? activePartner.city ?? "");
    setEditLat(lat != null ? String(lat) : "");
    setEditMapsText(lat != null && lng != null ? `${lat}, ${lng}` : "");
    setEditLng(lng != null ? String(lng) : "");
    setEditCoachName(activeHeziPartner?.coachDisplayName ?? activePartner.coach_display_name ?? "");
    setEditSchedule(activeHeziPartner?.trainingScheduleSummary ?? activePartner.training_schedule_summary ?? "");
    setEditWpp(activeHeziPartner?.whatsappContact ?? activePartner.whatsapp_contact ?? "");
    setIdentityLoadedFor(activePartner.id);
  }

  // Circuit creation
  const [newCircuitTitle, setNewCircuitTitle] = useState("");
  const [newCircuitModality, setNewCircuitModality] = useState<PartnerModality>("1x1");
  const [newCircuitDesc, setNewCircuitDesc] = useState("");
  const [newCircuitRules, setNewCircuitRules] = useState("");

  // Circuit editing
  const [editingCircuitId, setEditingCircuitId] = useState<string | null>(null);
  const [editCircuitTitle, setEditCircuitTitle] = useState("");
  const [editCircuitModality, setEditCircuitModality] = useState<PartnerModality>("1x1");
  const [editCircuitDesc, setEditCircuitDesc] = useState("");
  const [editCircuitRules, setEditCircuitRules] = useState("");

  // Stage creation
  const [stageCircuitId, setStageCircuitId] = useState("");
  const [stageTitle, setStageTitle] = useState("");
  const [stageCategory, setStageCategory] = useState<CategoryCode>("open_masc");
  const [stageStart, setStageStart] = useState("");
  const [stageEnd, setStageEnd] = useState("");
  const [stageLocation, setStageLocation] = useState("");
  const [stageMax, setStageMax] = useState(16);
  const [stageThirdPlace, setStageThirdPlace] = useState(true);

  // Active sub-event for Inscrições & Súmula
  const partnerCircuits = useMemo(
    () => (activePartner ? circuits.filter((c) => c.partner_id === activePartner.id) : []),
    [circuits, activePartner],
  );
  const partnerStages = useMemo(
    () =>
      activePartner
        ? subEvents
            .filter((s) => s.partner_id === activePartner.id)
            .sort((a, b) => a.stage_order - b.stage_order)
        : [],
    [subEvents, activePartner],
  );

  const [selectedStageId, setSelectedStageId] = useState<string>("");
  const activeStage = useMemo(() => {
    if (selectedStageId) {
      const found = partnerStages.find((s) => s.id === selectedStageId);
      if (found) return found;
    }
    return partnerStages[0] || null;
  }, [partnerStages, selectedStageId]);

  const activeStageCircuit = useMemo(
    () => (activeStage ? circuits.find((c) => c.id === activeStage.circuit_id) || null : null),
    [activeStage, circuits],
  );

  const stageRegs = useMemo(
    () => (activeStage ? registrations.filter((r) => r.sub_event_id === activeStage.id) : []),
    [registrations, activeStage],
  );

  const stageMatches = useMemo(
    () => (activeStage ? matches.filter((m) => m.sub_event_id === activeStage.id) : []),
    [matches, activeStage],
  );

  // Manual registration form
  const [regUserId, setRegUserId] = useState<string>("");
  const [regTeamId, setRegTeamId] = useState<string>("");
  const [regName, setRegName] = useState("");
  const [regWhatsapp, setRegWhatsapp] = useState("");
  const [regCpf, setRegCpf] = useState("");

  // New Match form
  const [matchRound, setMatchRound] = useState("Quartas");
  const [matchBracket, setMatchBracket] = useState<"main_draw" | "repechage" | "consolation">("main_draw");
  const [matchIsFinal, setMatchIsFinal] = useState(false);
  const [matchIsThird, setMatchIsThird] = useState(false);
  const [matchPlayerA, setMatchPlayerA] = useState("");
  const [matchPlayerB, setMatchPlayerB] = useState("");

  // Active match for live scoreboard & stats
  const [activeMatchId, setActiveMatchId] = useState<string>("");
  const activeMatch = useMemo(
    () => stageMatches.find((m) => m.id === activeMatchId) || stageMatches[0] || null,
    [stageMatches, activeMatchId],
  );

  const [statRegId, setStatRegId] = useState("");
  const [statPts, setStatPts] = useState(0);
  const [statReb, setStatReb] = useState(0);
  const [statAst, setStatAst] = useState(0);
  const [statBlkStl, setStatBlkStl] = useState(0);
  const [statMvp, setStatMvp] = useState(false);

  if (!activePartner) {
    return (
      <div className="min-h-screen bg-[#F8F9FA] text-[#111317] p-6">
        <div className="max-w-xl mx-auto bg-white border border-[#EAEBEF] rounded-2xl p-6 text-center space-y-3">
          <ShieldCheck className="w-10 h-10 text-[#FF5500] mx-auto" />
          <h2 className="text-base font-black uppercase">Acesso Restrito ao Parceiro</h2>
          <p className="text-xs text-[#6B7280]">
            Sua conta ainda não possui um projeto parceiro licenciado vinculado. Solicite ao Admin Master HEZI.
          </p>
          {onBack && (
            <button
              onClick={onBack}
              className="px-4 py-2 rounded-xl bg-[#111317] text-white text-xs font-black uppercase"
            >
              Voltar
            </button>
          )}
        </div>
      </div>
    );
  }

  const regNameById = new Map(stageRegs.map((r) => [r.id, r.participant_name]));
  const isTeamModality =
    activeStageCircuit?.modality === "3x3" || activeStageCircuit?.modality === "5x5";

  const syncPartnerToPlatform = (patch: Partial<HeziPartner>) => {
    if (activeHeziPartner) {
      updPartner(activeHeziPartner.id, patch);
    } else {
      useHeziPlatform.getState().addPartner({
        id: activePartner.id,
        name: patch.name || activePartner.name,
        slug: activePartner.slug,
        city: patch.city || activePartner.city || "",
        packageTier: "official_center",
        modules: { events: true, training: true, heziPass: true, ovr: true },
        active: true,
        createdAt: Date.now(),
        ...patch,
      });
    }
  };

  const handleSaveIdentity = (e: React.FormEvent) => {
    e.preventDefault();
    const nextName = editName.trim() || activePartner.name;
    const nextLat = editLat.trim() ? Number(editLat) : null;
    const nextLng = editLng.trim() ? Number(editLng) : null;
    updatePartner(activePartner.id, {
      name: nextName,
      bio: editBio,
      instagram: editInsta,
      logo_url: editLogo,
      banner_url: editBanner,
      address: editAddress.trim(),
      neighborhood: editNeighborhood.trim(),
      city: editCity.trim(),
      latitude: nextLat,
      longitude: nextLng,
      coach_display_name: editCoachName.trim(),
      training_schedule_summary: editSchedule.trim(),
      whatsapp_contact: editWpp.trim(),
    });
    syncPartnerToPlatform({
      name: nextName,
      bio: editBio,
      instagram: editInsta,
      logoUrl: editLogo,
      bannerUrl: editBanner,
      city: editCity.trim() || activeHeziPartner?.city || "",
      address: editAddress.trim(),
      neighborhood: editNeighborhood.trim(),
      mapsUrl: editMapsText.trim(),
      latitude: nextLat,
      longitude: nextLng,
      coachDisplayName: editCoachName.trim(),
      trainingScheduleSummary: editSchedule.trim(),
      whatsappContact: editWpp.trim(),
    });
    setFeedback({ ok: true, msg: "Identidade do parceiro salva e sincronizada no servidor!" });
  };

  const handleCreateCircuit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = createCircuit({
      partner_id: activePartner.id,
      title: newCircuitTitle,
      modality: newCircuitModality,
      description: newCircuitDesc,
      rules_summary: newCircuitRules,
    });
    if (!res.ok) {
      setFeedback({ ok: false, msg: res.error || "Erro ao criar circuito." });
      return;
    }
    setFeedback({
      ok: true,
      msg: `Circuito "${res.circuit?.title}" criado! Aguarde definição de Tier pelo Admin HEZI.`,
    });
    setNewCircuitTitle("");
    setNewCircuitDesc("");
    setNewCircuitRules("");
  };

  const handleCreateStage = async (e: React.FormEvent) => {
    e.preventDefault();
    const cid = stageCircuitId || partnerCircuits[0]?.id;
    if (!cid) {
      setFeedback({ ok: false, msg: "Crie um circuito antes de adicionar uma etapa." });
      return;
    }
    const res = createSubEvent({
      circuit_id: cid,
      partner_id: activePartner.id,
      title: stageTitle,
      category: stageCategory,
      has_third_place_match: stageThirdPlace,
      start_date: stageStart ? new Date(stageStart).toISOString() : new Date().toISOString(),
      end_date: stageEnd ? new Date(stageEnd).toISOString() : new Date().toISOString(),
      location: stageLocation,
      max_participants: stageMax,
    });
    if (!res.ok) {
      setFeedback({ ok: false, msg: res.error || "Erro ao criar etapa." });
      return;
    }
    setFeedback({ ok: true, msg: `Etapa "${res.subEvent?.title}" criada com sucesso!` });
    setStageTitle("");
    setStageLocation("");
    if (res.subEvent) {
      setSelectedStageId(res.subEvent.id);
      const circuitObj = partnerCircuits.find((c) => c.id === cid);
      const mod = circuitObj?.modality || "3x3";
      const dateStr = stageStart
        ? new Date(stageStart).toLocaleDateString("pt-BR")
        : new Date().toLocaleDateString("pt-BR");
      try {
        const evResp = await fetch("/api/hezi/partner/events", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "create",
            event: {
              t: `${circuitObj?.title ? `${circuitObj.title} · ` : ""}${res.subEvent.title}`,
              tp: "Campeonato",
              q: dateStr,
              l: stageLocation || activePartner.address || "Quadra Parceira",
              r: `Etapa oficial ${mod} · ${activePartner.name}`,
              partnerId: activePartner.id,
              city: activePartner.city,
              modality: mod,
              category: stageCategory,
              courtMasterEnabled: false,
            },
          }),
        });
        const evData = (await evResp.json().catch(() => ({}))) as {
          ok?: boolean;
          event?: { id?: number };
        };
        if (evResp.ok && evData.ok && typeof evData.event?.id === "number") {
          updateSubEvent(res.subEvent.id, { heziEventId: evData.event.id });
        }
      } catch {
        /* fallback local */
      }
    }
  };

  const handleAddRegistration = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStage || !activeStageCircuit) return;

    if (isTeamModality && regTeamId) {
      const team = teams.find((t) => t.id === regTeamId);
      if (!team) return;
      const roster = rosterMembers.filter((m) => m.team_id === team.id && m.is_active);
      const rosterCheckins = roster.map((m) => {
        const u = users.find((usr) => usr.id === m.user_id);
        return {
          user_id: m.user_id,
          name: u ? u.apelido || u.nome : `Atleta #${m.user_id}`,
          checked_in: false,
        };
      });
      const res = registerParticipant({
        sub_event_id: activeStage.id,
        circuit_id: activeStageCircuit.id,
        user_id: team.captain_user_id,
        team_id: team.id,
        participant_name: team.name,
        roster_checkins: rosterCheckins,
        contact_whatsapp: regWhatsapp,
        autoConfirm: true,
      });
      setFeedback({
        ok: res.ok,
        msg: res.ok ? `Time "${team.name}" inscrito!` : res.error || "Erro na inscrição.",
      });
      setRegTeamId("");
      return;
    }

    const chosenUser = regUserId ? users.find((u) => u.id === Number(regUserId)) : null;
    const finalName = chosenUser ? chosenUser.apelido || chosenUser.nome : regName.trim();
    if (!finalName) {
      setFeedback({ ok: false, msg: "Selecione um atleta ou informe o nome." });
      return;
    }
    if (!chosenUser && !regWhatsapp.trim()) {
      setFeedback({
        ok: false,
        msg: "Para atleta avulso sem cadastro, informe o WhatsApp para vincular os Hezi Points depois.",
      });
      return;
    }
    const cpfDigits = normalizeCpf(regCpf);
    if (cpfDigits && !isValidCpf(cpfDigits)) {
      setFeedback({ ok: false, msg: "CPF inválido na inscrição avulsa." });
      return;
    }
    const res = registerParticipant({
      sub_event_id: activeStage.id,
      circuit_id: activeStageCircuit.id,
      user_id: chosenUser ? chosenUser.id : null,
      team_id: null,
      participant_name: finalName,
      contact_whatsapp: regWhatsapp,
      instagram: chosenUser?.instagram || "",
      autoConfirm: true,
    });
    setFeedback({
      ok: res.ok,
      msg: res.ok ? `"${finalName}" inscrito na etapa!` : res.error || "Erro na inscrição.",
    });
    setRegUserId("");
    setRegName("");
    setRegWhatsapp("");
    setRegCpf("");
  };

  const toggleRosterMemberCheckin = (regId: string, uid: number) => {
    const reg = stageRegs.find((r) => r.id === regId);
    if (!reg) return;
    const updated = reg.roster_checkins.map((rc) =>
      rc.user_id === uid ? { ...rc, checked_in: !rc.checked_in } : rc,
    );
    const anyChecked = updated.some((rc) => rc.checked_in);
    updateRegistration(regId, {
      roster_checkins: updated,
      checked_in: anyChecked,
    });
  };

  const handleCreateMatch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStage || !matchPlayerA) {
      setFeedback({ ok: false, msg: "Selecione ao menos o Competidor A." });
      return;
    }
    const isBye = !matchPlayerB;
    const created = createMatch({
      sub_event_id: activeStage.id,
      round_name: matchRound.trim() || "Confronto",
      bracket_type: matchBracket,
      is_final: matchIsFinal,
      is_third_place: matchIsThird,
      player_a_id: matchPlayerA,
      player_b_id: matchPlayerB || null,
      score_a: 0,
      score_b: 0,
      winner_id: isBye ? matchPlayerA : null,
      result_type: isBye ? "bye" : "played",
      status: isBye ? "finalizado" : "ao_vivo",
    });
    setActiveMatchId(created.id);
    setFeedback({ ok: true, msg: `Partida "${created.round_name}" criada!` });
  };

  const adjustScore = (side: "a" | "b", delta: number) => {
    if (!activeMatch) return;
    const nextA = side === "a" ? Math.max(0, activeMatch.score_a + delta) : activeMatch.score_a;
    const nextB = side === "b" ? Math.max(0, activeMatch.score_b + delta) : activeMatch.score_b;
    updateMatch(activeMatch.id, {
      score_a: nextA,
      score_b: nextB,
      status: "ao_vivo",
    });
  };

  const finishMatch = (resultType: "played" | "wo", explicitWinnerId?: string | null) => {
    if (!activeMatch) return;
    const winnerId =
      explicitWinnerId !== undefined
        ? explicitWinnerId
        : activeMatch.score_a >= activeMatch.score_b
          ? activeMatch.player_a_id
          : activeMatch.player_b_id;
    updateMatch(activeMatch.id, {
      result_type: resultType,
      winner_id: winnerId,
      status: "finalizado",
    });
    setFeedback({ ok: true, msg: "Placar finalizado e salvo!" });
  };

  const handleSaveStat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeMatch || !activeStage || !activeStageCircuit || !statRegId) return;
    const reg = stageRegs.find((r) => r.id === statRegId);
    if (!reg) return;
    upsertPlayerStat({
      match_id: activeMatch.id,
      sub_event_id: activeStage.id,
      circuit_id: activeStageCircuit.id,
      registration_id: reg.id,
      user_id: reg.user_id,
      player_name: reg.participant_name,
      points: statPts,
      two_pointers: 0,
      three_pointers: 0,
      rebounds: statReb,
      assists: statAst,
      blocks_steals: statBlkStl,
      is_mvp: statMvp,
    });
    setFeedback({ ok: true, msg: `Scout de ${reg.participant_name} salvo!` });
  };

  const handleSendToHomologation = async () => {
    if (!activeStage || !activePartner) return;
    const circuitObj = partnerCircuits.find((c) => c.id === activeStage.circuit_id);
    const mod = circuitObj?.modality || "3x3";
    const participantsPayload = stageRegs.map((reg) => {
      const checkedRosterIds = (reg.roster_checkins || [])
        .filter((rc) => rc.checked_in)
        .map((rc) => rc.user_id);
      const allRosterIds = (reg.roster_checkins || []).map((rc) => rc.user_id);
      const rosterUserIds =
        checkedRosterIds.length > 0
          ? checkedRosterIds
          : allRosterIds.length > 0
            ? allRosterIds
            : reg.user_id
              ? [reg.user_id]
              : undefined;
      const realWins = stageMatches.filter(
        (m) =>
          m.status === "finalizado" &&
          m.result_type !== "wo" &&
          m.winner_id === reg.id,
      ).length;
      return {
        userId: reg.user_id ?? undefined,
        rosterUserIds,
        name: reg.participant_name,
        whatsapp: reg.contact_whatsapp || undefined,
        status: (reg.checked_in ? "played" : "wo") as "played" | "wo",
        finalPlacement: reg.final_placement ?? undefined,
        winsCount: realWins,
      };
    });

    let targetEventId = activeStage.heziEventId;
    try {
      if (!targetEventId) {
        const createResp = await fetch("/api/hezi/partner/events", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "create",
            event: {
              t: `${circuitObj?.title ? `${circuitObj.title} · ` : ""}${activeStage.title}`,
              tp: "Campeonato",
              q: activeStage.start_date
                ? new Date(activeStage.start_date).toLocaleDateString("pt-BR")
                : new Date().toLocaleDateString("pt-BR"),
              l: activeStage.location || activePartner.address || "Quadra Parceira",
              r: `Etapa oficial ${mod} · ${activePartner.name}`,
              partnerId: activePartner.id,
              city: activePartner.city,
              modality: mod,
              category: activeStage.category,
              courtMasterEnabled: false,
              participants: participantsPayload,
            },
          }),
        });
        const createData = (await createResp.json().catch(() => ({}))) as {
          ok?: boolean;
          event?: { id?: number };
        };
        if (createResp.ok && createData.ok && typeof createData.event?.id === "number") {
          targetEventId = createData.event.id;
          updateSubEvent(activeStage.id, { heziEventId: targetEventId });
        }
      } else {
        await fetch("/api/hezi/partner/events", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            action: "update",
            event: {
              id: targetEventId,
              modality: mod,
              category: activeStage.category,
              participants: participantsPayload,
            },
          }),
        });
      }

      updateSubEvent(activeStage.id, { status: "aguardando_homologacao" });

      if (targetEventId) {
        const homResp = await fetch("/api/hezi/events/homologate", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ eventId: targetEventId }),
        });
        const homData = (await homResp.json().catch(() => ({}))) as {
          ok?: boolean;
          auditStatus?: string;
          error?: string;
          hpLedger?: ReturnType<typeof useHeziPlatform.getState>["hpLedger"];
          users?: ReturnType<typeof useHeziPlatform.getState>["users"];
        };
        if (homResp.ok && homData.ok) {
          if (Array.isArray(homData.hpLedger)) {
            useHeziPlatform.setState({
              hpLedger: homData.hpLedger,
              ...(Array.isArray(homData.users) ? { users: homData.users } : {}),
            });
          }
          if (homData.auditStatus === "pending_audit") {
            setFeedback({
              ok: true,
              msg: `Etapa "${activeStage.title}" encerrada e enviada para auditoria da HEZI (≥ 80% de alunos do mesmo projeto) antes de creditar HP no Ranking Oficial.`,
            });
            return;
          }
          updateSubEvent(activeStage.id, { status: "homologada" });
          setFeedback({
            ok: true,
            msg: `Etapa "${activeStage.title}" homologada e HP creditado no Ranking Oficial!`,
          });
          return;
        }
        if (homData.error) {
          setFeedback({
            ok: false,
            msg: `Etapa encerrada, mas homologação retornou: ${homData.error}.`,
          });
          return;
        }
      }

      setFeedback({
        ok: true,
        msg: `Etapa "${activeStage.title}" encerrada, participantes sincronizados e enviada para homologação/auditoria da HEZI!`,
      });
    } catch {
      updateSubEvent(activeStage.id, { status: "aguardando_homologacao" });
      setFeedback({
        ok: true,
        msg: `Etapa "${activeStage.title}" salva localmente como aguardando homologação.`,
      });
    }
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-[#111317] pb-24">
      <div className="max-w-4xl mx-auto px-3 sm:px-5 pt-4 space-y-4">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white border border-[#EAEBEF] rounded-2xl p-3.5 shadow-sm">
          <div className="flex items-center gap-3">
            {onBack && (
              <button
                onClick={onBack}
                className="w-10 h-10 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] flex items-center justify-center hover:bg-gray-100"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
            )}
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="px-2 py-0.5 rounded-md bg-[#FF5500] text-white text-[10px] font-black uppercase">
                  Parceiro
                </span>
                <h1 className="text-base sm:text-lg font-black tracking-tight">{activePartner.name}</h1>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#ECFDF5] text-[#047857] text-[10px] font-bold">
                  <span className="w-1.5 h-1.5 rounded-full bg-[#10B981]" />
                  Sincronizado
                </span>
              </div>
              <p className="text-[11px] text-[#6B7280] font-medium">
                Painel Operacional · Beira de Quadra
              </p>
            </div>
          </div>

          {isAdmin && myPartners.length > 1 && (
            <select
              value={activePartner.id}
              onChange={(e) => setSelectedPartnerId(e.target.value)}
              className="px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
            >
              {myPartners.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          )}
        </div>

        {/* Feedback */}
        {feedback && (
          <div
            className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-xs font-bold ${
              feedback.ok
                ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {feedback.ok ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
            <span>{feedback.msg}</span>
          </div>
        )}

        {/* Navegação Unificada em 4 Pilares */}
        {(() => {
          const modEvents = activeHeziPartner ? activeHeziPartner.modules?.events !== false : true;
          const modTraining = activeHeziPartner
            ? activeHeziPartner.modules?.training === true
            : activePartner.partner_tier === "qualified";
          const modAlunos = activeHeziPartner
            ? Boolean(
                activeHeziPartner.modules?.training ||
                  activeHeziPartner.modules?.ovr ||
                  activeHeziPartner.modules?.heziPass,
              )
            : activePartner.partner_tier === "qualified";

          const pillars: {
            key: "eventos" | "torneios" | "turmas" | "alunos" | "projeto";
            label: string;
            icon: typeof Trophy;
            targetTab: PartnerTab;
            active: boolean;
            visible: boolean;
          }[] = [
            {
              key: "eventos",
              label: "Eventos",
              icon: Calendar,
              targetTab: "circuitos",
              active: tab === "circuitos",
              visible: modEvents,
            },
            {
              key: "torneios",
              label: "Torneios & Circuitos",
              icon: Trophy,
              targetTab: "torneios",
              active: tab === "torneios" || tab === "inscricoes" || tab === "sumula",
              visible: modEvents,
            },
            {
              key: "turmas",
              label: "Turmas & Chamada",
              icon: Users,
              targetTab: "turmas",
              active: tab === "turmas",
              visible: modTraining,
            },
            {
              key: "alunos",
              label: "Alunos & OVR",
              icon: Award,
              targetTab: "avaliar",
              active: tab === "avaliar",
              visible: modAlunos,
            },
            {
              key: "projeto",
              label: "Projeto & Hezi Pass",
              icon: Edit3,
              targetTab: "identidade",
              active: tab === "identidade",
              visible: true,
            },
          ];

          return (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-white border border-[#EAEBEF] rounded-2xl p-1.5">
              {pillars
                .filter((p) => p.visible)
                .map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        if (item.key === "alunos") setAlunosSubTab("lista");
                        setTab(item.targetTab);
                      }}
                      className={`flex items-center justify-center gap-1.5 py-2.5 px-2 rounded-xl text-[11px] font-black uppercase transition ${
                        item.active
                          ? "bg-[#111317] text-white"
                          : "text-[#6B7280] hover:bg-[#F8F9FA] hover:text-[#111317]"
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span className="truncate">{item.label}</span>
                    </button>
                  );
                })}
            </div>
          );
        })()}

        {/* Centro de Comando do Evento (Sub-abas internas para Torneio / Etapa) */}
        {(tab === "inscricoes" || tab === "sumula") && partnerStages.length > 0 && (
          <div className="bg-white border border-[#EAEBEF] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setTab("circuitos")}
                className="px-2.5 py-1.5 rounded-lg bg-[#F8F9FA] border border-[#EAEBEF] text-[11px] font-black uppercase text-[#111317]"
              >
                ← Eventos
              </button>
              <select
                value={activeStage?.id || ""}
                onChange={(e) => setSelectedStageId(e.target.value)}
                className="px-3 py-1.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold max-w-[240px]"
              >
                {partnerStages.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({s.status})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setTab("inscricoes")}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase ${
                  tab === "inscricoes" ? "bg-[#111317] text-white" : "bg-[#F8F9FA] text-[#6B7280]"
                }`}
              >
                Inscritos &amp; Check-in
              </button>
              <button
                type="button"
                onClick={() => setTab("sumula")}
                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase ${
                  tab === "sumula" ? "bg-[#FF5500] text-white" : "bg-[#F8F9FA] text-[#6B7280]"
                }`}
              >
                Súmula &amp; Homologar
              </button>
            </div>
          </div>
        )}

        {/* PILAR 4: PROJETO & HEZI PASS */}
        {tab === "identidade" && (
          <>
          <form onSubmit={handleSaveIdentity} className="bg-white border border-[#EAEBEF] rounded-2xl p-5 space-y-4">
            <h2 className="text-sm font-black uppercase">Identidade do Projeto Parceiro</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#6B7280] mb-1">
                  Nome do Projeto
                </label>
                <input
                  type="text"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-extrabold uppercase text-[#6B7280] mb-1">
                  Instagram
                </label>
                <input
                  type="text"
                  value={editInsta}
                  onChange={(e) => setEditInsta(e.target.value)}
                  placeholder="@projeto"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-sm font-semibold"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-extrabold uppercase text-[#6B7280] mb-1">Bio</label>
              <textarea
                rows={3}
                value={editBio}
                onChange={(e) => setEditBio(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-medium"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <ImageUploadField
                label="Logo do Projeto"
                value={editLogo}
                onChange={setEditLogo}
                maxSize={384}
              />
              <ImageUploadField
                label="Banner do Projeto"
                value={editBanner}
                onChange={setEditBanner}
                maxSize={1024}
                previewClassName="w-24 h-14 rounded-xl object-cover border border-[#EAEBEF]"
              />
            </div>
            {(activeHeziPartner
              ? Boolean(activeHeziPartner.modules?.training || activeHeziPartner.modules?.ovr)
              : activePartner.partner_tier === "qualified") && (
            <div className="pt-3 border-t border-[#EAEBEF] space-y-3">
              <p className="text-xs font-black uppercase text-[#FF5500]">
                Dados do Local &amp; Treinos (Vitrine /treinos)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-black uppercase text-[#6B7280] mb-1">
                    Professor Responsável
                  </label>
                  <input
                    type="text"
                    value={editCoachName}
                    onChange={(e) => setEditCoachName(e.target.value)}
                    placeholder="Nome do Professor Responsável"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-[#6B7280] mb-1">
                    WhatsApp de Matrícula
                  </label>
                  <input
                    type="text"
                    value={editWpp}
                    onChange={(e) => setEditWpp(e.target.value)}
                    placeholder="WhatsApp de matrícula (ex: 21999999999)"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-[#6B7280] mb-1">
                  Endereço da Quadra
                </label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  placeholder="Endereço completo da quadra"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <label className="block text-[10px] font-black uppercase text-[#6B7280] mb-1">
                    Bairro
                  </label>
                  <input
                    type="text"
                    value={editNeighborhood}
                    onChange={(e) => setEditNeighborhood(e.target.value)}
                    placeholder="Bairro"
                    className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-[#6B7280] mb-1">
                    Cidade
                  </label>
                  <input
                    type="text"
                    value={editCity}
                    onChange={(e) => setEditCity(e.target.value)}
                    placeholder="Cidade"
                    className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-black uppercase text-[#6B7280] mb-1">
                    Google Maps ou Coordenadas
                  </label>
                  <input
                    type="text"
                    value={editMapsText}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setEditMapsText(raw);
                      const val = raw.trim();
                      const atMatch = val.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
                      const plainMatch = val.match(/^(-?\d+\.\d+)\s*,\s*(-?\d+\.\d+)$/);
                      const m = atMatch || plainMatch;
                      if (m) {
                        setEditLat(m[1]);
                        setEditLng(m[2]);
                      } else if (!val) {
                        setEditLat("");
                        setEditLng("");
                      }
                    }}
                    placeholder="Link do Google Maps ou lat, lng"
                    className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                  />
                </div>
              </div>
              <div>
                <label className="block text-[10px] font-black uppercase text-[#6B7280] mb-1">
                  Resumo dos Horários (Vitrine /treinos)
                </label>
                <input
                  type="text"
                  value={editSchedule}
                  onChange={(e) => setEditSchedule(e.target.value)}
                  placeholder="Resumo dos horários (ex: Terça e Quinta • 16:30 às 18:00)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                />
              </div>
            </div>
            )}
            <button
              type="submit"
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#FF5500] text-white text-xs font-black uppercase"
            >
              Salvar Identidade
            </button>
          </form>
          {(activeHeziPartner
            ? activeHeziPartner.modules?.heziPass === true
            : activePartner.partner_tier === "qualified") && (() => {
            const heziPassTarget: HeziPartner = activeHeziPartner || {
              id: activePartner.id,
              name: activePartner.name,
              slug: activePartner.slug,
              city: activePartner.city || "",
              packageTier: "official_center",
              active: true,
              modules: { events: true, training: true, heziPass: true, ovr: true },
              createdAt: Date.now(),
            };
            return (
              <div className="mt-4">
                <PartnerGpConfigCard
                  partner={heziPassTarget}
                  onSave={(gpConfig) => {
                    if (activeHeziPartner) {
                      updPartner(activeHeziPartner.id, { gpConfig });
                    } else {
                      useHeziPlatform.setState((s) => ({
                        ...s,
                        partners: [...s.partners, { ...heziPassTarget, gpConfig }],
                        lastModified: Date.now(),
                      }));
                    }
                    setFeedback({
                      ok: true,
                      msg: `Configuração do Hezi Pass de "${heziPassTarget.name}" salva!`,
                    });
                  }}
                />
              </div>
            );
          })()}
        </>
        )}

        {/* PILAR 2: TURMAS & CHAMADA */}
        {tab === "turmas" && (activeHeziPartner ? activeHeziPartner.modules?.training === true : activePartner.partner_tier === "qualified") && (() => {
          const baseSlotsMap = new Map<string, HeziPartnerTrainingSlot>();
          for (const sl of activeHeziPartner?.trainingSlots || []) {
            baseSlotsMap.set(sl.id, sl);
          }
          for (const sl of trainingSlots) {
            if (sl.partner_id === activePartner.id && !baseSlotsMap.has(sl.id)) {
              baseSlotsMap.set(sl.id, {
                id: sl.id,
                title: sl.title,
                weekday: sl.weekday,
                start_time: sl.start_time,
                end_time: sl.end_time,
                max_capacity: sl.max_capacity,
                is_active: sl.is_active,
              });
            }
          }
          const baseSlots: HeziPartnerTrainingSlot[] = Array.from(baseSlotsMap.values());
          return (
          <div className="space-y-4">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const created = addTrainingSlot({
                  partner_id: activePartner.id,
                  title: slotTitle,
                  weekday: slotWeekday,
                  start_time: slotStart,
                  end_time: slotEnd,
                });
                const latestHeziPartner = useHeziPlatform
                  .getState()
                  .partners.find(
                    (p) => p.id === activePartner.id || p.slug === activePartner.slug,
                  );
                const latestStoreSlots = (usePartnerStore.getState().trainingSlots || [])
                  .filter((sl) => sl.partner_id === activePartner.id)
                  .map((sl) => ({
                    id: sl.id,
                    title: sl.title,
                    weekday: sl.weekday,
                    start_time: sl.start_time,
                    end_time: sl.end_time,
                    max_capacity: sl.max_capacity,
                    is_active: sl.is_active,
                  }));
                const mergedMap = new Map<string, HeziPartnerTrainingSlot>();
                for (const sl of [...(latestHeziPartner?.trainingSlots || []), ...latestStoreSlots]) {
                  mergedMap.set(sl.id, sl);
                }
                mergedMap.set(created.id, {
                  id: created.id,
                  title: created.title,
                  weekday: created.weekday,
                  start_time: created.start_time,
                  end_time: created.end_time,
                  max_capacity: created.max_capacity,
                  is_active: created.is_active,
                });
                const nextSlots = Array.from(mergedMap.values());
                syncPartnerToPlatform({ trainingSlots: nextSlots });
                setSlotTitle("");
                setShowCreateSlot(false);
                setFeedback({ ok: true, msg: "Turma adicionada e sincronizada no projeto!" });
              }}
              className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-black uppercase">Minhas Turmas ({baseSlots.length})</h2>
                <button
                  type="button"
                  onClick={() => setShowCreateSlot((v) => !v)}
                  className="px-3 py-1.5 rounded-xl bg-[#FF5500] text-white text-[11px] font-black uppercase"
                >
                  {showCreateSlot ? "Fechar" : "+ Nova Turma"}
                </button>
              </div>
              {showCreateSlot && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                    <input
                      type="text"
                      required
                      value={slotTitle}
                      onChange={(e) => setSlotTitle(e.target.value)}
                      placeholder="Nome da Turma"
                      className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                    />
                    <select
                      value={slotWeekday}
                      onChange={(e) => setSlotWeekday(Number(e.target.value))}
                      className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    >
                      {["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"].map(
                        (d, idx) => (
                          <option key={d} value={idx}>
                            {d}
                          </option>
                        ),
                      )}
                    </select>
                    <div className="flex gap-1.5">
                      <input
                        type="time"
                        value={slotStart}
                        onChange={(e) => setSlotStart(e.target.value)}
                        className="flex-1 px-2 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                      />
                      <input
                        type="time"
                        value={slotEnd}
                        onChange={(e) => setSlotEnd(e.target.value)}
                        className="flex-1 px-2 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                      />
                    </div>
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#111317] text-white text-xs font-black uppercase"
                  >
                    Salvar Turma
                  </button>
                </>
              )}

              {baseSlots.length > 0 && (
                <div className="pt-2 border-t border-[#EAEBEF] space-y-2">
                  {baseSlots.map((sl) => {
                    const isEditingSlot = editingSlotId === sl.id;
                    return (
                      <div
                        key={sl.id}
                        className="px-3 py-2.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-xs space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold">
                            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][sl.weekday]} ·{" "}
                            {sl.start_time}–{sl.end_time} · {sl.title}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                const link = `${window.location.origin}/?turma=${activePartner.id}:${sl.id}`;
                                void navigator.clipboard?.writeText(link);
                                setFeedback({
                                  ok: true,
                                  msg: `Link da turma "${sl.title}" copiado! Envie para seus alunos solicitarem entrada.`,
                                });
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#111317] text-white text-[10px] font-black uppercase"
                            >
                              <Link2 className="w-3 h-3" />
                              Copiar Link
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (isEditingSlot) {
                                  setEditingSlotId(null);
                                } else {
                                  setEditingSlotId(sl.id);
                                  setEditSlotTitle(sl.title);
                                  setEditSlotWeekday(sl.weekday);
                                  setEditSlotStart(sl.start_time);
                                  setEditSlotEnd(sl.end_time);
                                }
                              }}
                              className="px-2.5 py-1 rounded-lg bg-white border border-[#EAEBEF] text-[#111317] text-[10px] font-black uppercase"
                            >
                              {isEditingSlot ? "Fechar" : "Editar"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                toggleTrainingSlot(sl.id);
                                const nextSlots = baseSlots.map((item) =>
                                  item.id === sl.id ? { ...item, is_active: !item.is_active } : item,
                                );
                                syncPartnerToPlatform({ trainingSlots: nextSlots });
                              }}
                              className={`px-2.5 py-1 rounded-lg text-[10px] font-black uppercase ${
                                sl.is_active
                                  ? "bg-emerald-100 text-emerald-800"
                                  : "bg-gray-200 text-gray-600"
                              }`}
                            >
                              {sl.is_active ? "Ativa" : "Pausada"}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (!window.confirm(`Excluir a turma "${sl.title}"? Os check-ins já confirmados no histórico serão mantidos.`)) return;
                                deleteTrainingSlot(sl.id);
                                const nextSlots = baseSlots.filter((item) => item.id !== sl.id);
                                syncPartnerToPlatform({ trainingSlots: nextSlots });
                                if (isEditingSlot) setEditingSlotId(null);
                                setFeedback({ ok: true, msg: `Turma "${sl.title}" excluída.` });
                              }}
                              className="p-1 rounded-lg text-red-600 hover:bg-red-50"
                              title="Excluir Turma"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                        {isEditingSlot && (
                          <div className="pt-2 border-t border-[#EAEBEF] grid grid-cols-1 sm:grid-cols-5 gap-2">
                            <input
                              type="text"
                              value={editSlotTitle}
                              onChange={(e) => setEditSlotTitle(e.target.value)}
                              placeholder="Nome da turma"
                              className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs font-semibold"
                            />
                            <select
                              value={editSlotWeekday}
                              onChange={(e) => setEditSlotWeekday(Number(e.target.value))}
                              className="px-2 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs font-bold"
                            >
                              {["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"].map((d, i) => (
                                <option key={d} value={i}>{d}</option>
                              ))}
                            </select>
                            <div className="flex gap-1">
                              <input
                                type="time"
                                value={editSlotStart}
                                onChange={(e) => setEditSlotStart(e.target.value)}
                                className="flex-1 px-1.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs"
                              />
                              <input
                                type="time"
                                value={editSlotEnd}
                                onChange={(e) => setEditSlotEnd(e.target.value)}
                                className="flex-1 px-1.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                const patch = {
                                  title: editSlotTitle.trim() || sl.title,
                                  weekday: editSlotWeekday,
                                  start_time: editSlotStart,
                                  end_time: editSlotEnd,
                                };
                                updateTrainingSlot(sl.id, patch);
                                const nextSlots = baseSlots.map((item) =>
                                  item.id === sl.id ? { ...item, ...patch } : item,
                                );
                                syncPartnerToPlatform({ trainingSlots: nextSlots });
                                setEditingSlotId(null);
                                setFeedback({ ok: true, msg: "Turma atualizada!" });
                              }}
                              className="px-3 py-1.5 rounded-lg bg-[#FF5500] text-white text-[11px] font-black uppercase"
                            >
                              Salvar
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </form>

            <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-black uppercase">Presença de Hoje (Check-in Diário)</h3>
                  <p className="text-[11px] text-[#6B7280] mt-0.5">
                    1 check-in por sessão/dia · credita GP no Passe do Projeto e garante a Ofensiva semanal.
                  </p>
                </div>
                <select
                  value={sessionKey}
                  onChange={(e) => setSessionKey(e.target.value)}
                  className="bg-[#F8F9FA] border border-[#EAEBEF] rounded-xl px-2.5 py-1.5 text-[11px] font-bold text-[#111317] outline-none"
                  title="Sessão do dia (permite treinos separados no mesmo dia)"
                >
                  <option value="default">Sessão Padrão</option>
                  <option value="manha">Sessão Manhã</option>
                  <option value="tarde">Sessão Tarde</option>
                  <option value="noite">Sessão Noite</option>
                </select>
              </div>

              <div className="bg-[#F8F9FA] border border-[#EAEBEF] rounded-xl px-3 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] text-[#6B7280] font-semibold">
                  Para adicionar um novo aluno, envie um convite oficial (consentimento bidirecional).
                </p>
                <button
                  type="button"
                  onClick={() => setTab("avaliar")}
                  className="px-3 py-1.5 rounded-lg bg-[#111317] text-white text-[11px] font-extrabold hover:bg-[#FF5500] transition shrink-0"
                >
                  Ir para Alunos &amp; Convite →
                </button>
              </div>

              {users.filter((u) => u.basePartnerId === activePartner.id || u.base_partner_id === activePartner.id).length === 0 ? (
                <p className="text-xs text-[#6B7280]">
                  Nenhum aluno vinculado a este projeto ainda. Informe o e-mail, @username ou WhatsApp acima para vincular.
                </p>
              ) : (
                <div className="space-y-2">
                  {users
                    .filter((u) => u.basePartnerId === activePartner.id || u.base_partner_id === activePartner.id)
                    .map((student) => {
                      const todayKey = getBrazilDateKey();
                      const alreadyCheckedIn = hasConfirmedTrainingCheckinToday(
                        student,
                        activePartner.id,
                        [],
                        todayKey,
                        sessionKey,
                      );
                      const isReg = student.enrollment_status
                        ? student.enrollment_status === "regular"
                        : student.tipo === "aluno" && student.st === "ativo";
                      const isBusy = checkinBusyId === student.id;
                      const partnerSeasonId = activeHeziPartner?.gpConfig?.seasonId || "2026-T1";
                      const studentSeasonGp = getUserSeasonGp(
                        student,
                        activePartner.id,
                        partnerSeasonId,
                      );
                      const unlockedRewards = (activeHeziPartner?.gpConfig?.rewards || []).filter(
                        (rw) => studentSeasonGp >= rw.targetGp,
                      );
                      return (
                        <div
                          key={student.id}
                          className="p-3 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-xs space-y-2"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                              <p className="font-black text-[#111317]">
                                {student.apelido || student.nome}
                              </p>
                              <div className="flex items-center gap-1.5 mt-0.5">
                                <button
                                  type="button"
                                  onClick={async () => {
                                    const nextStatus = isReg ? "pendente" : "regular";
                                    const resp = await fetch("/api/hezi/partner/enrollment", {
                                      method: "POST",
                                      headers: { "content-type": "application/json" },
                                      body: JSON.stringify({
                                        userId: student.id,
                                        partnerId: activePartner.id,
                                        enrollmentStatus: nextStatus,
                                      }),
                                    });
                                    const data = (await resp.json().catch(() => ({}))) as {
                                      ok?: boolean;
                                      user?: Partial<typeof student>;
                                    };
                                    if (resp.ok && data.ok && data.user) {
                                      updUser(student.id, data.user);
                                      setFeedback({
                                        ok: true,
                                        msg: `Matrícula de ${student.apelido || student.nome} alterada para ${nextStatus === "regular" ? "Regular" : "Pendente"}.`,
                                      });
                                    }
                                  }}
                                  title="Clique para alternar entre Matrícula Regular e Pendente"
                                  className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-black cursor-pointer transition ${
                                    isReg
                                      ? "bg-emerald-100 text-emerald-800 hover:bg-emerald-200"
                                      : "bg-red-100 text-red-700 hover:bg-red-200"
                                  }`}
                                >
                                  {isReg ? "Regular ⇄" : "Pendente ⇄"}
                                </button>
                                {activeHeziPartner?.modules?.heziPass && (
                                  <span className="text-[10px] font-extrabold text-[#FF5400]">
                                    {studentSeasonGp} GP
                                  </span>
                                )}
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Desvincular ${student.apelido || student.nome} deste projeto?`)) {
                                      return;
                                    }
                                    const resp = await fetch("/api/hezi/partner/unlink-student", {
                                      method: "POST",
                                      headers: { "content-type": "application/json" },
                                      body: JSON.stringify({
                                        userId: student.id,
                                        partnerId: activePartner.id,
                                      }),
                                    });
                                    const data = (await resp.json().catch(() => ({}))) as {
                                      ok?: boolean;
                                      user?: Partial<typeof student>;
                                    };
                                    if (resp.ok && data.ok) {
                                      updUser(student.id, {
                                        basePartnerId: undefined,
                                        base_partner_id: undefined,
                                        ...(data.user || {}),
                                      });
                                      setFeedback({
                                        ok: true,
                                        msg: `${student.apelido || student.nome} desvinculado de ${activePartner.name}.`,
                                      });
                                    }
                                  }}
                                  className="text-[10px] font-bold text-[#6E7381] hover:text-[#EF4444] underline ml-1"
                                >
                                  Desvincular
                                </button>
                              </div>
                            </div>
                            {alreadyCheckedIn ? (
                              <span className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-black uppercase">
                                Presença Confirmada ✓
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={async () => {
                                  setCheckinBusyId(student.id);
                                  try {
                                    const resp = await fetch("/api/hezi/training/checkin", {
                                      method: "POST",
                                      headers: { "content-type": "application/json" },
                                      body: JSON.stringify({
                                        userId: student.id,
                                        partnerId: activePartner.id,
                                        sessionKey,
                                      }),
                                    });
                                    const data = (await resp.json().catch(() => ({}))) as {
                                      ok?: boolean;
                                      error?: string;
                                      gpAwarded?: number;
                                      user?: Partial<typeof student>;
                                    };
                                    if (!resp.ok || !data.ok) {
                                      setFeedback({
                                        ok: false,
                                        msg:
                                          data.error === "already_checked_in_today"
                                            ? `${student.apelido || student.nome} já teve presença confirmada nesta sessão hoje.`
                                            : data.error === "student_not_linked"
                                              ? "Aluno não vinculado a este projeto no servidor."
                                              : `Erro ao confirmar presença (${data.error || resp.status}).`,
                                      });
                                      return;
                                    }
                                    if (data.user) {
                                      updUser(student.id, data.user);
                                    }
                                    const awarded = Number(data.gpAwarded ?? 0);
                                    setFeedback({
                                      ok: true,
                                      msg:
                                        awarded > 0
                                          ? `Presença de ${student.apelido || student.nome} confirmada (+${awarded} GP e +1 Ofensiva)!`
                                          : `Presença de ${student.apelido || student.nome} confirmada (+1 Ofensiva)!`,
                                    });
                                  } finally {
                                    setCheckinBusyId(null);
                                  }
                                }}
                                className="px-3.5 py-2 rounded-xl bg-[#FF5500] text-white text-[11px] font-black uppercase disabled:opacity-50"
                              >
                                {isBusy ? "Confirmando..." : "Confirmar Presença (+GP)"}
                              </button>
                            )}
                          </div>

                          {activeHeziPartner?.modules?.heziPass && unlockedRewards.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1 border-t border-[#EAEBEF]">
                              {unlockedRewards.map((rw) => {
                                const claimed = (student.claimedRewards || []).some(
                                  (c) =>
                                    c.partnerId === activePartner.id &&
                                    c.seasonId === partnerSeasonId &&
                                    c.level === rw.level,
                                );
                                return claimed ? (
                                  <span
                                    key={rw.id}
                                    className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-extrabold"
                                  >
                                    ✓ Nível {rw.level} Entregue
                                  </span>
                                ) : (
                                  <button
                                    key={rw.id}
                                    type="button"
                                    onClick={async () => {
                                      const resp = await fetch("/api/hezi/pass/claim-reward", {
                                        method: "POST",
                                        headers: { "content-type": "application/json" },
                                        body: JSON.stringify({
                                          userId: student.id,
                                          partnerId: activePartner.id,
                                          seasonId: partnerSeasonId,
                                          level: rw.level,
                                          title: rw.title,
                                        }),
                                      });
                                      const data = (await resp.json().catch(() => ({}))) as {
                                        ok?: boolean;
                                        user?: Partial<typeof student>;
                                      };
                                      if (resp.ok && data.ok && data.user) {
                                        updUser(student.id, data.user);
                                        setFeedback({
                                          ok: true,
                                          msg: `Prêmio Nível ${rw.level} marcado como entregue para ${student.apelido || student.nome}!`,
                                        });
                                      }
                                    }}
                                    className="px-2 py-1 rounded-lg bg-[#FFF4EE] border border-[#FFD8C2] text-[#FF5400] text-[10px] font-extrabold hover:bg-[#FFE6D6]"
                                  >
                                    🎁 Entregar Nível {rw.level}
                                  </button>
                                );
                              })}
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
        })()}

        {/* PILAR 3: ALUNOS & OVR (CRM UNIFICADO) */}
        {tab === "avaliar" && (activeHeziPartner ? Boolean(activeHeziPartner.modules?.training || activeHeziPartner.modules?.ovr || activeHeziPartner.modules?.heziPass) : activePartner.partner_tier === "qualified") && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-2 bg-white border border-[#EAEBEF] rounded-2xl p-1.5">
              <button
                type="button"
                onClick={() => setAlunosSubTab("lista")}
                className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase transition ${
                  alunosSubTab === "lista"
                    ? "bg-[#111317] text-white"
                    : "text-[#6B7280] hover:bg-[#F8F9FA]"
                }`}
              >
                Alunos &amp; Convite
              </button>
              {(!activeHeziPartner || activeHeziPartner.modules?.ovr) && (
                <button
                  type="button"
                  onClick={() => setAlunosSubTab("avaliar")}
                  className={`py-2.5 px-3 rounded-xl text-xs font-black uppercase transition ${
                    alunosSubTab === "avaliar"
                      ? "bg-[#FF5500] text-white"
                      : "text-[#6B7280] hover:bg-[#F8F9FA]"
                  }`}
                >
                  Avaliar Alunos
                </button>
              )}
            </div>

            {alunosSubTab === "lista" ? (
              <div className="space-y-4">
                {/* Link único de convite do Projeto */}
                <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-sm font-black uppercase text-[#111317]">
                      Link de Convite · {activePartner.name}
                    </p>
                    <p className="text-xs text-[#6B7280]">
                      Envie este link para seus alunos criarem conta e solicitarem entrada no seu projeto.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const link = `${window.location.origin}/?projeto=${activePartner.id}`;
                      void navigator.clipboard?.writeText(link);
                      setFeedback({
                        ok: true,
                        msg: `Link de convite de "${activePartner.name}" copiado!`,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#FF5500] text-white text-xs font-black uppercase"
                  >
                    <Link2 className="w-4 h-4" />
                    Copiar Link do Projeto
                  </button>
                </div>

                {/* Solicitações pendentes */}
                {enrollmentRequests.filter(
                  (r) => r.partner_id === activePartner.id && r.status === "pendente",
                ).length > 0 && (
                  <div className="bg-white border-2 border-[#FF5500]/40 rounded-2xl p-4 space-y-3">
                    <h3 className="text-sm font-black uppercase text-[#FF5500]">
                      Solicitações Aguardando Aceite
                    </h3>
                    <div className="space-y-2">
                      {enrollmentRequests
                        .filter((r) => r.partner_id === activePartner.id && r.status === "pendente")
                        .map((req) => (
                          <div
                            key={req.id}
                            className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-xs"
                          >
                            <div>
                              <p className="font-black text-[#111317]">{req.student_name}</p>
                              <p className="text-[11px] text-[#6B7280]">
                                {req.student_wpp || "Sem WhatsApp"} · {req.slot_title}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  const res = approveClassEnrollment(req.id);
                                  setFeedback({
                                    ok: res.ok,
                                    msg: res.ok
                                      ? `${req.student_name} aceito como aluno de ${activePartner.name}!`
                                      : res.error || "Erro ao aceitar aluno.",
                                  });
                                }}
                                className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white text-[11px] font-black uppercase"
                              >
                                Aceitar Aluno
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  rejectClassEnrollment(req.id);
                                  setFeedback({
                                    ok: true,
                                    msg: `Solicitação de ${req.student_name} recusada.`,
                                  });
                                }}
                                className="px-3 py-1.5 rounded-xl bg-red-600 text-white text-[11px] font-black uppercase"
                              >
                                Recusar
                              </button>
                            </div>
                          </div>
                        ))}
                    </div>
                  </div>
                )}

                {/* Convidar Aluno Existente */}
                <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-black uppercase">
                      + Convidar Aluno (Usuário já cadastrado)
                    </h3>
                  </div>
                  <input
                    value={inviteQuery}
                    onChange={(e) => setInviteQuery(e.target.value)}
                    placeholder="Digite o @username exato, e-mail completo ou WhatsApp (DDD + número)..."
                    className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold outline-none focus:border-[#FF5400]"
                  />
                  {inviteQuery.trim().length >= 2 && (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {users
                        .filter((cand) => {
                          if (cand.base_partner_id === activePartner.id) return false;
                          return matchesExactUserQuery(cand, inviteQuery);
                        })
                        .slice(0, 8)
                        .map((cand) => {
                          const alreadyInvited = cand.pendingPartnerInvite?.partnerId === activePartner.id;
                          return (
                            <div
                              key={cand.id}
                              className="p-2.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] flex items-center justify-between gap-2 text-xs"
                            >
                              <div>
                                <p className="font-black text-[#111317]">
                                  {cand.apelido || cand.nome}
                                </p>
                                <p className="text-[11px] text-[#6B7280]">
                                  @{cand.username || "atleta"}
                                </p>
                              </div>
                              <button
                                type="button"
                                disabled={alreadyInvited}
                                onClick={() => {
                                  const res = inviteStudentToPartner(activePartner.id, cand.id);
                                  setFeedback({
                                    ok: res.ok,
                                    msg: res.ok
                                      ? `Convite enviado para ${cand.apelido || cand.nome}! O usuário verá o card no Perfil para aceitar.`
                                      : res.error || "Não foi possível enviar o convite.",
                                  });
                                }}
                                className={`px-3 py-1.5 rounded-lg text-[11px] font-black uppercase transition ${
                                  alreadyInvited
                                    ? "bg-amber-100 text-amber-800 cursor-default"
                                    : "bg-[#FF5400] hover:bg-[#E04800] text-white"
                                }`}
                              >
                                {alreadyInvited ? "Convidado" : "Enviar Convite"}
                              </button>
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>

                {/* CRM Unificado de Alunos do Projeto */}
                <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
                  <h3 className="text-sm font-black uppercase">
                    Alunos de {activePartner.name} (
                    {
                      users.filter(
                        (u) =>
                          u.basePartnerId === activePartner.id ||
                          u.base_partner_id === activePartner.id,
                      ).length
                    }
                    )
                  </h3>
                  {users.filter(
                    (u) =>
                      u.basePartnerId === activePartner.id ||
                      u.base_partner_id === activePartner.id,
                  ).length === 0 ? (
                    <p className="text-xs text-[#6B7280]">
                      Nenhum aluno aceito ainda. Copie o link acima ou vincule na aba Turmas &amp; Chamada.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {users
                        .filter(
                          (u) =>
                            u.basePartnerId === activePartner.id ||
                            u.base_partner_id === activePartner.id,
                        )
                        .map((student) => {
                          const slots =
                            activeHeziPartner?.trainingSlots && activeHeziPartner.trainingSlots.length > 0
                              ? activeHeziPartner.trainingSlots
                              : trainingSlots.filter((sl) => sl.partner_id === activePartner.id);
                          const isReg = student.enrollment_status === "regular";
                          const partnerSeasonId = activeHeziPartner?.gpConfig?.seasonId || "2026-T1";
                          const studentSeasonGp = getUserSeasonGp(
                            student,
                            activePartner.id,
                            partnerSeasonId,
                          );
                          const rewards = activeHeziPartner?.gpConfig?.rewards || [];
                          const nextReward = rewards.find((rw) => studentSeasonGp < rw.targetGp);
                          const unlockedRewards = rewards.filter((rw) => studentSeasonGp >= rw.targetGp);
                          const passPct = nextReward
                            ? Math.min(100, Math.round((studentSeasonGp / nextReward.targetGp) * 100))
                            : 100;

                          return (
                            <div
                              key={student.id}
                              className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] space-y-2.5 text-xs"
                            >
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                  <p className="font-black text-sm text-[#111317]">
                                    {student.apelido || student.nome}
                                  </p>
                                  <p className="text-[11px] text-[#6B7280]">
                                    @{student.username || "atleta"} · OVR{" "}
                                    <span className="font-black text-[#FF5500]">
                                      {formatOvrDisplay(student)}
                                    </span>{" "}
                                    · {student.class_label ||
                                      (student.enrolledSlotIds && student.enrolledSlotIds.length > 0
                                        ? `${student.enrolledSlotIds.length} turma(s)`
                                        : "Sem turma definida")}
                                  </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <div className="flex flex-wrap items-center gap-1">
                                    {slots.length === 0 ? (
                                      <span className="text-[10px] text-[#9CA3AF] font-semibold">Sem turmas</span>
                                    ) : (
                                      slots.map((sl) => {
                                        const label = `${["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][sl.weekday]} ${sl.start_time.slice(0, 5)} · ${sl.title}`;
                                        const currentIds = student.enrolledSlotIds || [];
                                        const isEnrolled =
                                          currentIds.includes(sl.id) ||
                                          (currentIds.length === 0 && student.class_label === label);
                                        return (
                                          <button
                                            key={sl.id}
                                            type="button"
                                            onClick={() => {
                                              const nextIds = isEnrolled
                                                ? currentIds.filter((id) => id !== sl.id)
                                                : [...new Set([...currentIds, sl.id])];
                                              const nextLabels = slots
                                                .filter((s2) => nextIds.includes(s2.id))
                                                .map(
                                                  (s2) =>
                                                    `${["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][s2.weekday]} ${s2.start_time.slice(0, 5)}`,
                                                );
                                              updUser(student.id, {
                                                enrolledSlotIds: nextIds,
                                                class_label: nextLabels.join(", "),
                                              });
                                            }}
                                            className={`px-2 py-1 rounded-lg text-[10px] font-extrabold border transition ${
                                              isEnrolled
                                                ? "bg-[#111317] text-white border-[#111317]"
                                                : "bg-white text-[#6B7280] border-[#EAEBEF] hover:border-[#FF5500]"
                                            }`}
                                          >
                                            {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][sl.weekday]} {sl.start_time.slice(0, 5)}
                                          </button>
                                        );
                                      })
                                    )}
                                  </div>
                                  <select
                                    value={student.enrollment_status || "regular"}
                                    onChange={(e) =>
                                      updUser(student.id, {
                                        enrollment_status: e.target.value as "regular" | "pendente" | "cancelada",
                                      })
                                    }
                                    className={`px-2.5 py-1.5 rounded-lg text-[10px] font-black uppercase border border-[#EAEBEF] outline-none ${
                                      isReg
                                        ? "bg-emerald-100 text-emerald-800"
                                        : student.enrollment_status === "cancelada"
                                          ? "bg-zinc-200 text-zinc-700"
                                          : "bg-amber-100 text-amber-800"
                                    }`}
                                  >
                                    <option value="regular">Regular</option>
                                    <option value="pendente">Pendente</option>
                                    <option value="cancelada">Matrícula Cancelada</option>
                                  </select>
                                  {(!activeHeziPartner || activeHeziPartner.modules?.ovr) && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setPreselectedEvalStudentId(student.id);
                                        setAlunosSubTab("avaliar");
                                      }}
                                      className="px-2.5 py-1.5 rounded-lg bg-[#111317] text-white text-[10px] font-black uppercase hover:bg-[#FF5500] transition"
                                    >
                                      Avaliar
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      if (!window.confirm(`Desvincular ${student.apelido || student.nome} de ${activePartner.name}?`)) {
                                        return;
                                      }
                                      const resp = await fetch("/api/hezi/partner/unlink-student", {
                                        method: "POST",
                                        headers: { "content-type": "application/json" },
                                        body: JSON.stringify({
                                          partnerId: activePartner.id,
                                          userId: student.id,
                                        }),
                                      });
                                      const data = (await resp.json().catch(() => ({}))) as {
                                        ok?: boolean;
                                        user?: Partial<typeof student>;
                                      };
                                      if (resp.ok && data.ok && data.user) {
                                        updUser(student.id, data.user);
                                        setFeedback({
                                          ok: true,
                                          msg: `${student.apelido || student.nome} desvinculado.`,
                                        });
                                      }
                                    }}
                                    className="px-2 py-1.5 rounded-lg bg-white border border-[#EAEBEF] text-red-600 text-[10px] font-black uppercase hover:bg-red-50"
                                  >
                                    Desvincular
                                  </button>
                                </div>
                              </div>

                              {activeHeziPartner?.modules?.heziPass && (
                                <div className="pt-2 border-t border-[#EAEBEF] space-y-1.5">
                                  <div className="flex items-center justify-between text-[11px]">
                                    <span className="font-bold text-[#6B7280]">
                                      Hezi Pass ({partnerSeasonId}):{" "}
                                      <span className="text-[#111317] font-black">{studentSeasonGp} GP</span>
                                      {nextReward
                                        ? ` / ${nextReward.targetGp} GP (${nextReward.title})`
                                        : studentSeasonGp > 0
                                          ? " · Completo"
                                          : " / 225 GP"}
                                    </span>
                                    <span className="font-black text-[#FF5500]">{passPct}%</span>
                                  </div>
                                  <div className="h-2 rounded-full bg-white overflow-hidden border border-[#EAEBEF]">
                                    <div
                                      className="h-full bg-[#FF5500] rounded-full"
                                      style={{ width: `${passPct}%` }}
                                    />
                                  </div>
                                  {unlockedRewards.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-1">
                                      {unlockedRewards.map((rw) => {
                                        const claimed = (student.claimedRewards || []).some(
                                          (c) =>
                                            c.partnerId === activePartner.id &&
                                            c.seasonId === partnerSeasonId &&
                                            c.level === rw.level,
                                        );
                                        return claimed ? (
                                          <span
                                            key={rw.id}
                                            className="px-2 py-1 rounded-lg bg-emerald-100 text-emerald-800 text-[10px] font-extrabold"
                                          >
                                            ✓ Nível {rw.level} Entregue
                                          </span>
                                        ) : (
                                          <button
                                            key={rw.id}
                                            type="button"
                                            onClick={async () => {
                                              const resp = await fetch("/api/hezi/pass/claim-reward", {
                                                method: "POST",
                                                headers: { "content-type": "application/json" },
                                                body: JSON.stringify({
                                                  userId: student.id,
                                                  partnerId: activePartner.id,
                                                  seasonId: partnerSeasonId,
                                                  level: rw.level,
                                                  title: rw.title,
                                                }),
                                              });
                                              const data = (await resp.json().catch(() => ({}))) as {
                                                ok?: boolean;
                                                user?: Partial<typeof student>;
                                              };
                                              if (resp.ok && data.ok && data.user) {
                                                updUser(student.id, data.user);
                                                setFeedback({
                                                  ok: true,
                                                  msg: `Prêmio Nível ${rw.level} marcado como entregue para ${student.apelido || student.nome}!`,
                                                });
                                              }
                                            }}
                                            className="px-2 py-1 rounded-lg bg-[#FFF4EE] border border-[#FFD8C2] text-[#FF5400] text-[10px] font-extrabold hover:bg-[#FFE6D6]"
                                          >
                                            🎁 Entregar Prêmio Nível {rw.level}
                                          </button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              appContext && (
                <div className="bg-white border border-[#EAEBEF] rounded-2xl p-3 sm:p-4">
                  <Avaliar
                    S={appContext}
                    filterPartnerId={activePartner.id}
                    preselectedStudentId={preselectedEvalStudentId}
                  />
                </div>
              )
            )}
          </div>
        )}

        {/* PILAR 1: EVENTOS & PELADAS */}
        {tab === "circuitos" && (
          <div className="space-y-4">
            {/* + Novo Evento (recolhível para painel limpo beira de quadra) */}
            <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-black uppercase">Eventos &amp; Peladas do Bloco</h2>
                  <p className="text-[11px] text-[#6B7280]">
                    Crie Peladas (com Court Master), Treinos, Torneios Únicos ou Circuitos
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (showCreateEvent || editingPeladaId !== null) {
                      setShowCreateEvent(false);
                      setEditingPeladaId(null);
                    } else {
                      setShowCreateEvent(true);
                    }
                  }}
                  className="px-3.5 py-2 rounded-xl bg-[#FF5500] text-white text-[11px] font-black uppercase shrink-0"
                >
                  {showCreateEvent || editingPeladaId !== null ? "Fechar" : "+ Novo Evento"}
                </button>
              </div>

              {(showCreateEvent || editingPeladaId !== null) && (
                <>
                  <div className="flex flex-wrap gap-1.5 pt-2 border-t border-[#EAEBEF]">
                    {(
                      [
                        ["pelada", "Pelada / Racha"],
                        ["treino", "Treino"],
                        ["torneio_unico", "Torneio Único"],
                        ["circuito", "Circuito"],
                      ] as const
                    ).map(([mode, label]) => (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => setEventCreateMode(mode)}
                        className={`px-3 py-1.5 rounded-xl text-[11px] font-black uppercase transition ${
                          eventCreateMode === mode
                            ? "bg-[#111317] text-white"
                            : "bg-[#F8F9FA] text-[#6B7280] border border-[#EAEBEF]"
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>

              {(eventCreateMode === "pelada" || eventCreateMode === "treino") && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!peladaTitle.trim()) return;
                    const isTreino = eventCreateMode === "treino";
                    const dayNames = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
                    const recLabel =
                      isTreino && treinoRecurrenceDays.length > 0
                        ? `${treinoRecurrenceDays
                            .slice()
                            .sort((a, b) => a - b)
                            .map((d) => dayNames[d])
                            .join(", ")} · `
                        : "";
                    const formattedDate = peladaDate.includes("-")
                      ? peladaDate.split("-").reverse().join("/")
                      : peladaDate.trim();
                    const dateTimeLabel = [
                      formattedDate || new Date().toLocaleDateString("pt-BR"),
                      peladaTime.trim(),
                    ]
                      .filter(Boolean)
                      .join(" · ");
                    const payload = {
                      id: editingPeladaId ?? undefined,
                      t: peladaTitle.trim(),
                      tp: isTreino ? "Treino" : "Pelada",
                      q: `${recLabel}${dateTimeLabel}`,
                      l: peladaLocation.trim() || activePartner.address || "Quadra do Projeto",
                      r:
                        peladaRules.trim() ||
                        (isTreino
                          ? `Treino oficial · ${activePartner.name}`
                          : `Pelada oficial · ${activePartner.name}`),
                      partnerId: activePartner.id,
                      city: activePartner.city,
                      courtMasterEnabled: isTreino ? false : peladaCourtMaster,
                    };
                    const resp = await fetch("/api/hezi/partner/events", {
                      method: "POST",
                      headers: { "content-type": "application/json" },
                      body: JSON.stringify({
                        action: editingPeladaId ? "update" : "create",
                        event: payload,
                      }),
                    });
                    const data = (await resp.json().catch(() => ({}))) as {
                      ok?: boolean;
                      evs?: HeziEventItem[];
                    };
                    if (resp.ok && data.ok) {
                      if (Array.isArray(data.evs)) {
                        useHeziPlatform.setState({ evs: data.evs });
                      }
                      setFeedback({
                        ok: true,
                        msg: editingPeladaId
                          ? "Pelada atualizada com sucesso!"
                          : "Pelada publicada na Home e pronta para Court Master!",
                      });
                      setPeladaTitle("");
                      setPeladaDate("");
                      setPeladaLocation("");
                      setEditingPeladaId(null);
                    } else {
                      setFeedback({ ok: false, msg: "Não foi possível salvar a pelada." });
                    }
                  }}
                  className="space-y-2.5 pt-2 border-t border-[#EAEBEF]"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {eventCreateMode === "treino" &&
                      trainingSlots.filter((sl) => sl.partner_id === activePartner.id).length > 0 && (
                        <select
                          defaultValue=""
                          onChange={(e) => {
                            const sl = trainingSlots.find((s) => s.id === e.target.value);
                            if (!sl) return;
                            setPeladaTitle(sl.title);
                            setPeladaDate(`${sl.start_time.slice(0, 5)} às ${sl.end_time.slice(0, 5)}`);
                            setPeladaLocation(activePartner.address || "");
                            setTreinoRecurrenceDays([sl.weekday]);
                          }}
                          className="sm:col-span-3 px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#FFF4EE] text-xs font-bold text-[#111317]"
                        >
                          <option value="">Puxar dados de uma Turma (opcional)...</option>
                          {trainingSlots
                            .filter((sl) => sl.partner_id === activePartner.id)
                            .map((sl) => (
                              <option key={sl.id} value={sl.id}>
                                {["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"][sl.weekday]} {sl.start_time.slice(0, 5)} · {sl.title}
                              </option>
                            ))}
                        </select>
                      )}
                    <input
                      type="text"
                      required
                      value={peladaTitle}
                      onChange={(e) => setPeladaTitle(e.target.value)}
                      placeholder={
                        eventCreateMode === "treino"
                          ? "Nome do Treino (ex: Treino Fundamentos)"
                          : "Nome da Pelada (ex: Racha de Sexta)"
                      }
                      className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="date"
                        value={peladaDate}
                        onChange={(e) => setPeladaDate(e.target.value)}
                        aria-label="Dia do Evento"
                        className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                      />
                      <input
                        type="time"
                        value={peladaTime}
                        onChange={(e) => setPeladaTime(e.target.value)}
                        aria-label="Horário"
                        className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                      />
                    </div>
                  </div>
                  <input
                    type="text"
                    value={peladaRules}
                    onChange={(e) => setPeladaRules(e.target.value)}
                    placeholder="Descrição / Regras (ex: Regras FIBA, 7 pontos ou 7 minutos)"
                    className="w-full px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                  />
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 items-center">
                    <input
                      type="text"
                      value={peladaLocation}
                      onChange={(e) => setPeladaLocation(e.target.value)}
                      placeholder="Local / Quadra"
                      className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                    />
                    {eventCreateMode === "pelada" ? (
                      <label className="flex items-center gap-2 text-xs font-bold text-[#111317] px-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={peladaCourtMaster}
                          onChange={(e) => setPeladaCourtMaster(e.target.checked)}
                          className="w-4 h-4 accent-[#FF5500]"
                        />
                        Ativar Court Master (Fila + Placar + Cronômetro)
                      </label>
                    ) : (
                      <label className="flex items-center gap-2 text-xs font-bold text-[#111317] px-2 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={treinoRecurrenceDays.length > 0}
                          onChange={(e) =>
                            setTreinoRecurrenceDays(e.target.checked ? [new Date().getDay()] : [])
                          }
                          className="w-4 h-4 accent-[#FF5500]"
                        />
                        Repetir toda semana
                      </label>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#111317] text-white text-xs font-black uppercase"
                    >
                      {editingPeladaId
                        ? "Salvar Alterações"
                        : eventCreateMode === "treino"
                          ? "Publicar Treino"
                          : "Publicar Pelada"}
                    </button>
                    {editingPeladaId && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPeladaId(null);
                          setPeladaTitle("");
                          setPeladaDate("");
                          setPeladaLocation("");
                        }}
                        className="px-3 py-2 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-xs font-bold"
                      >
                        Cancelar
                      </button>
                    )}
                  </div>
                </form>
              )}

              {eventCreateMode === "torneio_unico" && (
                <form
                  onSubmit={async (e) => {
                    e.preventDefault();
                    if (!singleTitle.trim()) return;
                    const cRes = createCircuit({
                      partner_id: activePartner.id,
                      title: singleTitle.trim(),
                      modality: singleModality,
                      description: `Torneio único ${singleModality} · ${activePartner.name}`,
                      rules_summary: "Regras oficiais HEZI",
                      pin_on_home: false,
                      isImplicitSingle: true,
                    });
                    if (!cRes.ok || !cRes.circuit) {
                      setFeedback({ ok: false, msg: cRes.error || "Erro ao criar torneio." });
                      return;
                    }
                    const sRes = createSubEvent({
                      circuit_id: cRes.circuit.id,
                      partner_id: activePartner.id,
                      title: singleTitle.trim(),
                      category: singleCategory,
                      has_third_place_match: true,
                      start_date: singleDate ? new Date(singleDate).toISOString() : new Date().toISOString(),
                      end_date: singleDate ? new Date(singleDate).toISOString() : new Date().toISOString(),
                      location: singleLocation || activePartner.address || "Quadra Parceira",
                      max_participants: 16,
                    });
                    if (!sRes.ok || !sRes.subEvent) {
                      setFeedback({ ok: false, msg: sRes.error || "Erro ao criar etapa." });
                      return;
                    }
                    try {
                      const evResp = await fetch("/api/hezi/partner/events", {
                        method: "POST",
                        headers: { "content-type": "application/json" },
                        body: JSON.stringify({
                          action: "create",
                          event: {
                            t: singleTitle.trim(),
                            tp: "Campeonato",
                            q: singleDate
                              ? new Date(singleDate).toLocaleDateString("pt-BR")
                              : new Date().toLocaleDateString("pt-BR"),
                            l: singleLocation || activePartner.address || "Quadra Parceira",
                            r: `Torneio Único ${singleModality} · ${activePartner.name}`,
                            partnerId: activePartner.id,
                            city: activePartner.city,
                            modality: singleModality,
                            category: singleCategory,
                            courtMasterEnabled: false,
                          },
                        }),
                      });
                      const evData = (await evResp.json().catch(() => ({}))) as {
                        ok?: boolean;
                        event?: { id?: number };
                        evs?: HeziEventItem[];
                      };
                      if (evResp.ok && evData.ok) {
                        if (typeof evData.event?.id === "number") {
                          updateSubEvent(sRes.subEvent.id, { heziEventId: evData.event.id });
                        }
                        if (Array.isArray(evData.evs)) {
                          useHeziPlatform.setState({ evs: evData.evs });
                        }
                      }
                    } catch {
                      /* fallback local */
                    }
                    setSingleTitle("");
                    setSingleLocation("");
                    setSelectedStageId(sRes.subEvent.id);
                    setTab("inscricoes");
                    setFeedback({ ok: true, msg: `Torneio "${sRes.subEvent.title}" criado!` });
                  }}
                  className="space-y-2.5 pt-2 border-t border-[#EAEBEF]"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      required
                      value={singleTitle}
                      onChange={(e) => setSingleTitle(e.target.value)}
                      placeholder="Nome do Torneio Único (ex: Copa Bairro 3x3)"
                      className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                    />
                    <select
                      value={singleModality}
                      onChange={(e) => setSingleModality(e.target.value as PartnerModality)}
                      className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    >
                      <option value="1x1">1x1</option>
                      <option value="3x3">3x3</option>
                      <option value="5x5">5x5</option>
                    </select>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <select
                      value={singleCategory}
                      onChange={(e) => setSingleCategory(e.target.value as CategoryCode)}
                      className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    >
                      {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={singleDate}
                      onChange={(e) => setSingleDate(e.target.value)}
                      className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                    />
                    <input
                      type="text"
                      value={singleLocation}
                      onChange={(e) => setSingleLocation(e.target.value)}
                      placeholder="Local / Quadra"
                      className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                    />
                  </div>
                  <button
                    type="submit"
                    className="px-4 py-2 rounded-xl bg-[#FF5500] text-white text-xs font-black uppercase"
                  >
                    Criar Torneio Único
                  </button>
                </form>
              )}
                </>
              )}
            </div>

            {/* Peladas & Rachas do Bloco */}
            {(() => {
              const partnerPeladas = heziEvents.filter(
                (ev) => ev.partnerId === activePartner.id && (ev.tp === "Pelada" || ev.tp === "Treino" || ev.tp === "Evento"),
              );
              const eventHistory = (useHeziPlatform.getState().eventHistory || []).filter(
                (h) => h.tp === "Pelada" && (!activePartner || h.l === activePartner.city || partnerPeladas.length >= 0),
              );
              if (partnerPeladas.length === 0 && eventHistory.length === 0) return null;
              return (
                <>
                  {partnerPeladas.filter((ev) => ev.tp !== "Treino").length > 0 && (
                    <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-2.5">
                      <h2 className="text-sm font-black uppercase">
                        Peladas &amp; Rachas ({partnerPeladas.filter((ev) => ev.tp !== "Treino").length})
                      </h2>
                      {partnerPeladas
                        .filter((ev) => ev.tp !== "Treino")
                        .map((ev) => {
                        const peladaStore = usePelada.getState();
                        const maxTeamSize = peladaStore.getEventPelada(ev.id).gameFormat === "5x5" ? 5 : 3;
                        return (
                          <div
                            key={ev.id}
                            className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] space-y-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <div className="flex items-center gap-1.5">
                                  <p className="font-black text-sm text-[#111317]">{ev.t}</p>
                                  {ev.courtMasterEnabled && (
                                    <span className="px-2 py-0.5 rounded-full bg-orange-100 text-[#FF5500] text-[10px] font-black uppercase">
                                      Court Master
                                    </span>
                                  )}
                                </div>
                                <p className="text-[11px] text-[#6B7280]">
                                  {ev.q} · {ev.l} · {ev.f.length} na fila
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEventCreateMode("pelada");
                                    setEditingPeladaId(ev.id);
                                    setPeladaTitle(ev.t);
                                    setPeladaDate(ev.q);
                                    setPeladaLocation(ev.l);
                                    setPeladaCourtMaster(Boolean(ev.courtMasterEnabled));
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#EAEBEF] text-[11px] font-black uppercase"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Excluir pelada "${ev.t}"?`)) return;
                                    const resp = await fetch("/api/hezi/partner/events", {
                                      method: "POST",
                                      headers: { "content-type": "application/json" },
                                      body: JSON.stringify({ action: "delete", event: { id: ev.id } }),
                                    });
                                    const data = (await resp.json().catch(() => ({}))) as {
                                      ok?: boolean;
                                      evs?: HeziEventItem[];
                                    };
                                    if (resp.ok && data.ok && Array.isArray(data.evs)) {
                                      useHeziPlatform.setState({ evs: data.evs });
                                      setFeedback({ ok: true, msg: `Pelada "${ev.t}" excluída.` });
                                    }
                                  }}
                                  className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                                  title="Excluir Pelada"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>

                            <div className="grid grid-cols-2 gap-1.5">
                              <button
                                type="button"
                                onClick={async () => {
                                  const calledIds = ev.f.slice(0, maxTeamSize);
                                  const calledUsers = calledIds
                                    .map((uid) => users.find((u) => u.id === uid))
                                    .filter(Boolean);
                                  if (ev.courtMasterEnabled) {
                                    peladaStore.setActiveEventId(ev.id);
                                    calledUsers.forEach((u) => {
                                      if (!u) return;
                                      peladaStore.addPlayer(u.nome, {
                                        role: u.tipo === "aluno" ? "aluno" : "convencional",
                                        userId: String(u.id),
                                        position: u.pos,
                                      });
                                    });
                                  }
                                  const nextF = ev.f.slice(maxTeamSize);
                                  useHeziPlatform.setState({
                                    evs: heziEvents.map((x) => (x.id === ev.id ? { ...x, f: nextF } : x)),
                                  });
                                  await fetch("/api/hezi/partner/events", {
                                    method: "POST",
                                    headers: { "content-type": "application/json" },
                                    body: JSON.stringify({ action: "update", event: { id: ev.id, f: nextF } }),
                                  }).catch(() => {});
                                  setFeedback({
                                    ok: true,
                                    msg: calledUsers.length
                                      ? `Em quadra: ${calledUsers.map((u) => u?.nome).join(", ")}`
                                      : "Fila vazia no momento.",
                                  });
                                }}
                                className="rounded-xl bg-[#111317] text-white text-[11px] font-black uppercase py-2.5 px-2"
                              >
                                Chamar próximo time ({maxTeamSize})
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  useHeziPlatform.setState({
                                    evs: heziEvents.map((x) => (x.id === ev.id ? { ...x, f: [] } : x)),
                                  });
                                  if (ev.courtMasterEnabled) {
                                    peladaStore.setActiveEventId(ev.id);
                                    peladaStore.resetNight();
                                  }
                                  await fetch("/api/hezi/partner/events", {
                                    method: "POST",
                                    headers: { "content-type": "application/json" },
                                    body: JSON.stringify({ action: "update", event: { id: ev.id, f: [] } }),
                                  }).catch(() => {});
                                  setFeedback({ ok: true, msg: "Fila limpa com sucesso!" });
                                }}
                                className="rounded-xl bg-white border border-[#EAEBEF] text-[#111317] text-[11px] font-black uppercase py-2.5 px-2"
                              >
                                Limpar fila
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (
                                    !window.confirm(
                                      `Encerrar o evento "${ev.t}"? Todos os dados serão salvos no histórico e a fila/quadra será zerada.`,
                                    )
                                  ) {
                                    return;
                                  }
                                  const evSnap = peladaStore.getEventPelada(ev.id);
                                  const participantSet = new Set<string>();
                                  if (ev.courtMasterEnabled) {
                                    Object.values(evSnap.players).forEach((p) => {
                                      if (p.name) participantSet.add(p.name);
                                    });
                                  }
                                  [...(ev.f || []), ...(ev.rewardedUids || [])].forEach((uid) => {
                                    const usr = users.find((u) => u.id === uid);
                                    if (usr) participantSet.add((usr.apelido && usr.apelido.trim()) || usr.nome);
                                  });
                                  const teamRanking = ev.courtMasterEnabled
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
                                    id: `hist-${ev.id}-${Date.now()}`,
                                    eventId: ev.id,
                                    title: ev.t,
                                    tp: ev.tp,
                                    q: ev.q,
                                    l: ev.l,
                                    endedAt: new Date().toISOString(),
                                    participants: Array.from(participantSet),
                                    teamRanking,
                                    actionLog: ev.courtMasterEnabled
                                      ? (evSnap.actionLog || []).map((a: any) =>
                                          typeof a === "string" ? a : a.text || JSON.stringify(a),
                                        )
                                      : [],
                                  });
                                  if (ev.courtMasterEnabled) {
                                    peladaStore.setActiveEventId(ev.id);
                                    peladaStore.resetNight();
                                  }
                                  const resp = await fetch("/api/hezi/partner/events", {
                                    method: "POST",
                                    headers: { "content-type": "application/json" },
                                    body: JSON.stringify({ action: "delete", event: { id: ev.id } }),
                                  }).catch(() => null);
                                  if (resp && resp.ok) {
                                    const data = (await resp.json().catch(() => ({}))) as { evs?: HeziEventItem[] };
                                    if (Array.isArray(data.evs)) useHeziPlatform.setState({ evs: data.evs });
                                  } else {
                                    useHeziPlatform.setState({ evs: heziEvents.filter((x) => x.id !== ev.id) });
                                  }
                                  setFeedback({ ok: true, msg: `Evento "${ev.t}" encerrado e salvo no histórico!` });
                                }}
                                className="col-span-2 rounded-xl bg-[#FF5500] hover:bg-[#e04b00] text-white text-[11px] font-black uppercase py-2.5 px-3"
                              >
                                Encerrar Evento e Salvar Histórico
                              </button>
                              {ev.courtMasterEnabled && appContext && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    appContext.setSelectedEventId(ev.id);
                                    appContext.setTab("pelada");
                                  }}
                                  className="col-span-2 rounded-xl bg-[#111317] text-white text-[11px] font-black uppercase py-2.5 px-3"
                                >
                                  🏟️ Abrir Court Master deste Evento
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {partnerPeladas.filter((ev) => ev.tp === "Treino").length > 0 && (
                    <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-2.5">
                      <h2 className="text-sm font-black uppercase">
                        Treinos ({partnerPeladas.filter((ev) => ev.tp === "Treino").length})
                      </h2>
                      {partnerPeladas
                        .filter((ev) => ev.tp === "Treino")
                        .map((ev) => (
                          <div
                            key={ev.id}
                            className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] space-y-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="font-black text-sm text-[#111317]">{ev.t}</p>
                                <p className="text-[11px] text-[#6B7280]">
                                  {ev.q} · {ev.l} · {ev.f.length} na lista
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setEventCreateMode("treino");
                                    setEditingPeladaId(ev.id);
                                    setPeladaTitle(ev.t);
                                    setPeladaDate(ev.q);
                                    setPeladaLocation(ev.l);
                                    setPeladaRules(ev.r || "");
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-[#EAEBEF] text-[11px] font-black uppercase"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={async () => {
                                    if (!window.confirm(`Excluir treino "${ev.t}"?`)) return;
                                    const resp = await fetch("/api/hezi/partner/events", {
                                      method: "POST",
                                      headers: { "content-type": "application/json" },
                                      body: JSON.stringify({ action: "delete", event: { id: ev.id } }),
                                    });
                                    const data = (await resp.json().catch(() => ({}))) as {
                                      ok?: boolean;
                                      evs?: HeziEventItem[];
                                    };
                                    if (resp.ok && data.ok && Array.isArray(data.evs)) {
                                      useHeziPlatform.setState({ evs: data.evs });
                                      setFeedback({ ok: true, msg: `Treino "${ev.t}" excluído.` });
                                    }
                                  }}
                                  className="px-2.5 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 text-[11px] font-black uppercase"
                                >
                                  Excluir
                                </button>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`Encerrar treino "${ev.t}" e salvar no histórico?`)) return;
                                const resp = await fetch("/api/hezi/partner/events", {
                                  method: "POST",
                                  headers: { "content-type": "application/json" },
                                  body: JSON.stringify({ action: "delete", event: { id: ev.id } }),
                                }).catch(() => null);
                                if (resp && resp.ok) {
                                  const data = (await resp.json().catch(() => ({}))) as { evs?: HeziEventItem[] };
                                  if (Array.isArray(data.evs)) useHeziPlatform.setState({ evs: data.evs });
                                } else {
                                  useHeziPlatform.setState({ evs: heziEvents.filter((x) => x.id !== ev.id) });
                                }
                                setFeedback({ ok: true, msg: `Treino "${ev.t}" encerrado e salvo no histórico!` });
                              }}
                              className="w-full rounded-xl bg-[#FF5500] hover:bg-[#e04b00] text-white text-[11px] font-black uppercase py-2.5 px-3"
                            >
                              Encerrar Treino e Salvar Histórico
                            </button>
                          </div>
                        ))}
                    </div>
                  )}

                  {eventHistory.length > 0 && (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedHistoryId(null);
                          setHistoryModalOpen(true);
                        }}
                        className="w-full bg-white border border-[#EAEBEF] hover:border-[#FF5500] rounded-2xl p-4 flex items-center justify-between transition"
                      >
                        <div className="text-left">
                          <p className="text-sm font-black uppercase text-[#111317]">
                            Histórico de Eventos ({eventHistory.length})
                          </p>
                          <p className="text-[11px] text-[#6B7280]">
                            Toque para ver a lista de eventos encerrados e seus resultados completos
                          </p>
                        </div>
                        <span className="px-3 py-1.5 rounded-xl bg-[#F8F9FA] text-xs font-black text-[#111317]">
                          Abrir →
                        </span>
                      </button>

                      {historyModalOpen && (
                        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-0 sm:p-4">
                          <div className="bg-white w-full max-w-[520px] max-h-[88dvh] overflow-y-auto rounded-t-3xl sm:rounded-3xl p-5 space-y-3 shadow-2xl border border-[#EAEBEF]">
                            <div className="flex items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                {selectedHistoryId && (
                                  <button
                                    type="button"
                                    onClick={() => setSelectedHistoryId(null)}
                                    className="px-2.5 py-1 rounded-lg bg-[#F8F9FA] text-xs font-black text-[#111317]"
                                  >
                                    ← Lista
                                  </button>
                                )}
                                <h3 className="text-base font-black uppercase text-[#111317]">
                                  {selectedHistoryId ? "Detalhes do Evento" : `Histórico de Eventos (${eventHistory.length})`}
                                </h3>
                              </div>
                              <button
                                type="button"
                                onClick={() => setHistoryModalOpen(false)}
                                className="px-2.5 py-1 rounded-lg bg-[#F8F9FA] text-xs font-bold text-[#6B7280]"
                              >
                                Fechar
                              </button>
                            </div>

                            {selectedHistoryId ? (
                              (() => {
                                const h = eventHistory.find((item) => item.id === selectedHistoryId);
                                if (!h) return null;
                                return (
                                  <div className="space-y-3 text-xs">
                                    <div className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] space-y-1">
                                      <p className="font-black text-sm text-[#111317]">{h.title}</p>
                                      <p className="text-[11px] text-[#6B7280]">
                                        {h.tp} · {h.q} · {h.l}
                                      </p>
                                      <p className="text-[10px] text-[#9CA3AF]">
                                        Encerrado em {new Date(h.endedAt).toLocaleString("pt-BR")}
                                      </p>
                                    </div>

                                    {h.teamRanking.length > 0 && (
                                      <div className="bg-[#F8F9FA] border border-[#EAEBEF] rounded-xl p-3 space-y-1.5">
                                        <p className="text-[10px] font-black uppercase text-[#FF5500]">
                                          Times com mais vitórias
                                        </p>
                                        {h.teamRanking.map((t, idx) => (
                                          <div key={`${h.id}-${idx}`} className="flex justify-between text-[11px]">
                                            <span className="font-bold text-[#111317]">{t.teamName}</span>
                                            <span className="font-extrabold text-[#FF5500]">
                                              {t.wins}V ({t.games}J)
                                            </span>
                                          </div>
                                        ))}
                                      </div>
                                    )}

                                    {h.participants.length > 0 && (
                                      <div className="bg-[#F8F9FA] border border-[#EAEBEF] rounded-xl p-3 space-y-1">
                                        <p className="text-[10px] font-black uppercase text-[#111317]">
                                          Participantes ({h.participants.length})
                                        </p>
                                        <p className="text-[11px] text-[#6B7280] leading-relaxed">
                                          {h.participants.join(", ")}
                                        </p>
                                      </div>
                                    )}

                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (!window.confirm(`Excluir "${h.title}" do histórico?`)) return;
                                        useHeziPlatform.setState({
                                          eventHistory: (useHeziPlatform.getState().eventHistory || []).filter(
                                            (item) => item.id !== h.id,
                                          ),
                                        });
                                        setSelectedHistoryId(null);
                                      }}
                                      className="w-full py-2 rounded-xl bg-red-50 text-red-600 text-xs font-black uppercase"
                                    >
                                      Excluir do Histórico
                                    </button>
                                  </div>
                                );
                              })()
                            ) : (
                              <div className="space-y-2">
                                {eventHistory.map((h) => (
                                  <button
                                    key={h.id}
                                    type="button"
                                    onClick={() => setSelectedHistoryId(h.id)}
                                    className="w-full text-left p-3.5 rounded-xl bg-[#F8F9FA] hover:bg-[#FFF4EE] border border-[#EAEBEF] flex items-center justify-between gap-2 transition"
                                  >
                                    <div>
                                      <p className="font-black text-xs text-[#111317]">{h.title}</p>
                                      <p className="text-[11px] text-[#6B7280]">
                                        {h.tp} · {h.q} · {h.participants.length} participantes
                                      </p>
                                    </div>
                                    <span className="text-xs font-black text-[#FF5500]">Ver →</span>
                                  </button>
                                ))}
                              </div>
                            )}
                          </div>
                        </div>
                      )}
                    </>
                  )}
                </>
              );
            })()}

            {/* Existing Circuits (only explicit circuits, or when creating Circuito) */}
            {(partnerCircuits.some((c) => !c.isImplicitSingle) || eventCreateMode === "circuito") && (
            <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-black uppercase">Circuitos (Série de Etapas)</h2>
              {partnerCircuits.filter((c) => !c.isImplicitSingle).map((c) => (
                <div key={c.id} className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-black">{c.title}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded bg-[#111317] text-white text-[10px] font-black">
                        {MODALITY_LABELS[c.modality]}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-orange-100 text-[#FF5500] text-[10px] font-black">
                        {TIER_LABELS[c.sanction_tier]}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingCircuitId === c.id) {
                            setEditingCircuitId(null);
                          } else {
                            setEditingCircuitId(c.id);
                            setEditCircuitTitle(c.title);
                            setEditCircuitModality(c.modality);
                            setEditCircuitDesc(c.description);
                            setEditCircuitRules(c.rules_summary);
                          }
                        }}
                        className="px-2.5 py-0.5 rounded border border-[#EAEBEF] bg-white text-[10px] font-black uppercase hover:border-[#FF5500] hover:text-[#FF5500] transition"
                      >
                        {editingCircuitId === c.id ? "Fechar" : "Editar"}
                      </button>
                    </div>
                  </div>
                  <p className="text-xs text-[#6B7280]">{c.description}</p>
                  {editingCircuitId === c.id && (
                    <div className="pt-2 border-t border-[#EAEBEF] space-y-2">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <input
                          type="text"
                          value={editCircuitTitle}
                          onChange={(e) => setEditCircuitTitle(e.target.value)}
                          placeholder="Título do Circuito"
                          className="sm:col-span-2 px-3 py-2 rounded-xl border border-[#EAEBEF] bg-white text-xs font-semibold"
                        />
                        <select
                          value={editCircuitModality}
                          onChange={(e) => setEditCircuitModality(e.target.value as PartnerModality)}
                          className="px-3 py-2 rounded-xl border border-[#EAEBEF] bg-white text-xs font-bold"
                        >
                          <option value="1x1">1x1</option>
                          <option value="3x3">3x3</option>
                          <option value="5x5">5x5</option>
                          <option value="dunk">Desafio Dunk (0 HP)</option>
                          <option value="3pt">Desafio 3 Pts (0 HP)</option>
                          <option value="skills">Desafio Skills (0 HP)</option>
                        </select>
                      </div>
                      <input
                        type="text"
                        value={editCircuitDesc}
                        onChange={(e) => setEditCircuitDesc(e.target.value)}
                        placeholder="Descrição resumida..."
                        className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-white text-xs"
                      />
                      <input
                        type="text"
                        value={editCircuitRules}
                        onChange={(e) => setEditCircuitRules(e.target.value)}
                        placeholder="Regras principais..."
                        className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-white text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!editCircuitTitle.trim()) return;
                          updateCircuit(c.id, {
                            title: editCircuitTitle.trim(),
                            modality: editCircuitModality,
                            description: editCircuitDesc,
                            rules_summary: editCircuitRules,
                          });
                          setEditingCircuitId(null);
                          setFeedback({ ok: true, msg: "Circuito atualizado com sucesso!" });
                        }}
                        className="px-4 py-2 rounded-xl bg-[#FF5500] text-white text-xs font-black uppercase"
                      >
                        Salvar Alterações
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {/* New Circuit Form */}
              <form onSubmit={handleCreateCircuit} className="pt-3 border-t border-[#EAEBEF] space-y-3">
                <p className="text-xs font-black uppercase text-[#FF5500]">+ Novo Circuito</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    required
                    value={newCircuitTitle}
                    onChange={(e) => setNewCircuitTitle(e.target.value)}
                    placeholder="Nome do Circuito (ex: Copa Rua 2026)"
                    className="sm:col-span-2 px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                  />
                  <select
                    value={newCircuitModality}
                    onChange={(e) => setNewCircuitModality(e.target.value as PartnerModality)}
                    className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                  >
                    <option value="1x1">1x1</option>
                    <option value="3x3">3x3</option>
                    <option value="5x5">5x5</option>
                    <option value="dunk">Desafio Dunk (0 HP)</option>
                    <option value="3pt">Desafio 3 Pts (0 HP)</option>
                    <option value="skills">Desafio Skills (0 HP)</option>
                  </select>
                </div>
                <input
                  type="text"
                  value={newCircuitDesc}
                  onChange={(e) => setNewCircuitDesc(e.target.value)}
                  placeholder="Descrição resumida..."
                  className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                />
                <input
                  type="text"
                  value={newCircuitRules}
                  onChange={(e) => setNewCircuitRules(e.target.value)}
                  placeholder="Regras principais..."
                  className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                />
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#111317] text-white text-xs font-black uppercase"
                >
                  Criar Circuito
                </button>
              </form>
            </div>
            )}

          </div>
        )}

        {tab === "torneios" && (
          <div className="space-y-4">
            <div className="bg-white border border-[#EAEBEF] rounded-2xl p-3 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-black uppercase text-[#111317]">
                  Competições Oficiais
                </p>
                <p className="text-[11px] text-[#6B7280]">
                  Torneio Único (1 etapa isolada) ou Circuito (temporada com múltiplas etapas).
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setEventCreateMode("torneio_unico");
                    setShowCreateEvent(true);
                    setTab("circuitos");
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#111317] text-white text-[11px] font-black uppercase hover:bg-[#FF5500] transition"
                >
                  + Novo Torneio Único
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEventCreateMode("circuito");
                    setShowCreateEvent(true);
                    setTab("circuitos");
                  }}
                  className="px-3 py-1.5 rounded-xl bg-[#FF5500] text-white text-[11px] font-black uppercase hover:bg-[#E04A00] transition"
                >
                  + Novo Circuito
                </button>
              </div>
            </div>

            {/* Torneios & Etapas */}
            <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-black uppercase">Etapas &amp; Torneios ({partnerStages.length})</h2>
                <span className="text-[11px] text-[#6B7280] font-semibold">Auditoria HEZI na chancela de HP</span>
              </div>

              <div className="space-y-2">
                {partnerStages.map((s) => {
                  const isEditingStage = editingStageId === s.id;
                  return (
                  <div
                    key={s.id}
                    className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-black">
                          #{s.stage_order} · {s.title}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-white border border-[#EAEBEF] text-[10px] font-bold">
                          {CATEGORY_LABELS[s.category]}
                        </span>
                        <span className="px-2 py-0.5 rounded bg-orange-50 text-[#FF5500] text-[10px] font-black uppercase">
                          {s.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-[#6B7280] flex items-center gap-2 mt-1">
                        <Calendar className="w-3 h-3" /> {new Date(s.start_date).toLocaleDateString("pt-BR")}
                        <MapPin className="w-3 h-3 ml-1" /> {s.location}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {s.status === "inscricoes_abertas" && (
                        <button
                          type="button"
                          onClick={() => updateSubEvent(s.id, { status: "em_andamento" })}
                          className="px-3 py-1.5 rounded-lg bg-[#111317] text-white text-[11px] font-black uppercase"
                        >
                          Iniciar Etapa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedStageId(s.id);
                          setTab("inscricoes");
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#FF5500] text-white text-[11px] font-black uppercase"
                      >
                        Gerenciar Evento
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (isEditingStage) {
                            setEditingStageId(null);
                          } else {
                            setEditingStageId(s.id);
                            setEditStageTitle(s.title);
                            setEditStageDate(s.start_date.slice(0, 10));
                            setEditStageLocation(s.location);
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-white border border-[#EAEBEF] text-[11px] font-black uppercase"
                      >
                        {isEditingStage ? "Fechar" : "Editar"}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Excluir etapa "${s.title}"?`)) return;
                          if (s.heziEventId) {
                            const resp = await fetch("/api/hezi/partner/events", {
                              method: "POST",
                              headers: { "content-type": "application/json" },
                              body: JSON.stringify({
                                action: "delete",
                                event: { id: s.heziEventId },
                              }),
                            });
                            const data = (await resp.json().catch(() => ({}))) as {
                              ok?: boolean;
                              evs?: HeziEventItem[];
                            };
                            if (resp.ok && data.ok && Array.isArray(data.evs)) {
                              useHeziPlatform.setState({ evs: data.evs });
                            }
                          }
                          deleteSubEvent(s.id);
                          setFeedback({ ok: true, msg: `Etapa "${s.title}" excluída.` });
                        }}
                        className="p-1.5 rounded-lg text-red-600 hover:bg-red-50"
                        title="Excluir Etapa"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    </div>

                    {isEditingStage && (
                      <div className="pt-2 border-t border-[#EAEBEF] grid grid-cols-1 sm:grid-cols-4 gap-2">
                        <input
                          type="text"
                          value={editStageTitle}
                          onChange={(e) => setEditStageTitle(e.target.value)}
                          placeholder="Título"
                          className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs font-semibold"
                        />
                        <input
                          type="date"
                          value={editStageDate}
                          onChange={(e) => setEditStageDate(e.target.value)}
                          className="px-2.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs"
                        />
                        <div className="flex gap-1.5">
                          <input
                            type="text"
                            value={editStageLocation}
                            onChange={(e) => setEditStageLocation(e.target.value)}
                            placeholder="Local"
                            className="flex-1 px-2.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs"
                          />
                          <button
                            type="button"
                            onClick={async () => {
                              const nextIso = editStageDate
                                ? new Date(editStageDate).toISOString()
                                : s.start_date;
                              updateSubEvent(s.id, {
                                title: editStageTitle.trim() || s.title,
                                start_date: nextIso,
                                end_date: nextIso,
                                location: editStageLocation.trim() || s.location,
                              });
                              if (s.heziEventId) {
                                const resp = await fetch("/api/hezi/partner/events", {
                                  method: "POST",
                                  headers: { "content-type": "application/json" },
                                  body: JSON.stringify({
                                    action: "update",
                                    event: {
                                      id: s.heziEventId,
                                      t: editStageTitle.trim() || s.title,
                                      q: new Date(nextIso).toLocaleDateString("pt-BR"),
                                      l: editStageLocation.trim() || s.location,
                                    },
                                  }),
                                });
                                const data = (await resp.json().catch(() => ({}))) as {
                                  ok?: boolean;
                                  evs?: HeziEventItem[];
                                };
                                if (resp.ok && data.ok && Array.isArray(data.evs)) {
                                  useHeziPlatform.setState({ evs: data.evs });
                                }
                              }
                              setEditingStageId(null);
                              setFeedback({ ok: true, msg: "Evento atualizado!" });
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#FF5500] text-white text-[11px] font-black uppercase"
                          >
                            Salvar
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[#EAEBEF] space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-black uppercase text-[#FF5500]">Adicionar Etapa</p>
                  <button
                    type="button"
                    onClick={() => setShowCreateStage((v) => !v)}
                    className="px-3 py-1.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-[#111317] text-[11px] font-black uppercase"
                  >
                    {showCreateStage ? "Fechar" : "+ Nova Etapa"}
                  </button>
                </div>
                {showCreateStage && (
              <form onSubmit={handleCreateStage} className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={stageCircuitId || partnerCircuits[0]?.id || ""}
                    onChange={(e) => setStageCircuitId(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                  >
                    {partnerCircuits.length === 0 ? (
                      <option value="">Torneio / Circuito (criado automaticamente)</option>
                    ) : (
                      partnerCircuits.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.title}
                        </option>
                      ))
                    )}
                  </select>
                  <input
                    type="text"
                    required
                    value={stageTitle}
                    onChange={(e) => setStageTitle(e.target.value)}
                    placeholder="Título da Etapa (ex: Etapa 03 — Outono)"
                    className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                  />
                  <select
                    value={stageCategory}
                    onChange={(e) => setStageCategory(e.target.value as CategoryCode)}
                    className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                  >
                    {Object.entries(CATEGORY_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    required
                    value={stageLocation}
                    onChange={(e) => setStageLocation(e.target.value)}
                    placeholder="Local / Quadra"
                    className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                  />
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#6B7280] mb-1">
                      Data e hora de início
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={stageStart}
                      onChange={(e) => setStageStart(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold uppercase text-[#6B7280] mb-1">
                      Data e hora de término
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={stageEnd}
                      onChange={(e) => setStageEnd(e.target.value)}
                      className="w-full px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-semibold"
                    />
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-xs font-bold">
                    <span>Vagas:</span>
                    <input
                      type="number"
                      min={4}
                      max={128}
                      value={stageMax}
                      onChange={(e) => setStageMax(Number(e.target.value))}
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={stageThirdPlace}
                      onChange={(e) => setStageThirdPlace(e.target.checked)}
                    />
                    <span>Haverá disputa de 3º lugar</span>
                  </label>
                </div>
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-xl bg-[#FF5500] text-white text-xs font-black uppercase"
                >
                  Publicar Etapa
                </button>
              </form>
                )}
              </div>
            </div>
          </div>
        )}

        {/* TAB 3: INSCRIÇÕES & CHECK-IN PRESENCIAL */}
        {tab === "inscricoes" && activeStage && (
          <div className="space-y-4">
            {/* Add participant / team */}
            <form onSubmit={handleAddRegistration} className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-black uppercase flex items-center gap-2">
                <Plus className="w-4 h-4 text-[#FF5500]" />
                Inscrever {isTeamModality ? "Time Oficial" : "Atleta"} na Etapa
              </h2>

              {isTeamModality ? (
                <select
                  value={regTeamId}
                  onChange={(e) => setRegTeamId(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                >
                  <option value="">Selecionar Time Oficial ({activeStageCircuit?.modality})...</option>
                  {teams
                    .filter((t) => t.modality === activeStageCircuit?.modality)
                    .map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name} ({t.modality})
                      </option>
                    ))}
                </select>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <select
                    value={regUserId}
                    onChange={(e) => setRegUserId(e.target.value)}
                    className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                  >
                    <option value="">Atleta cadastrado HEZI (opcional)...</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.apelido || u.nome} (@{u.username})
                      </option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={regName}
                    onChange={(e) => setRegName(e.target.value)}
                    placeholder="Ou nome avulso..."
                    disabled={Boolean(regUserId)}
                    className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs disabled:opacity-50"
                  />
                </div>
              )}

              <div className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={regWhatsapp}
                  onChange={(e) => setRegWhatsapp(e.target.value)}
                  placeholder={regUserId ? "WhatsApp (opcional)" : "WhatsApp (obrigatório p/ avulso)"}
                  className="flex-1 min-w-[160px] px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                />
                {!regUserId && (
                  <input
                    type="text"
                    value={regCpf}
                    onChange={(e) => setRegCpf(formatCpf(e.target.value))}
                    placeholder="CPF (opcional)"
                    className="w-40 px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs"
                  />
                )}
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#FF5500] text-white text-xs font-black uppercase"
                >
                  Inscrever
                </button>
              </div>
            </form>

            {/* Registrations list with Check-in Presencial */}
            <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-black uppercase">
                  Lista de Inscritos ({stageRegs.length})
                </h3>
                <span className="text-xs font-bold text-emerald-700">
                  {stageRegs.filter((r) => r.checked_in).length} presentes
                </span>
              </div>

              <div className="space-y-2.5">
                {stageRegs.map((reg) => (
                  <div
                    key={reg.id}
                    className="p-3.5 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-black text-[#111317]">{reg.participant_name}</p>
                        <p className="text-[11px] text-[#6B7280]">
                          Status: <strong>{reg.approval_status}</strong>{" "}
                          {reg.instagram && `· ${reg.instagram}`}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        {reg.approval_status === "pendente" && (
                          <button
                            onClick={() => updateRegistration(reg.id, { approval_status: "confirmado" })}
                            className="px-3 py-1.5 rounded-lg bg-[#111317] text-white text-[11px] font-black"
                          >
                            Aprovar
                          </button>
                        )}
                        <button
                          onClick={() => updateRegistration(reg.id, { checked_in: !reg.checked_in })}
                          className={`px-3.5 py-2 rounded-xl text-xs font-black uppercase transition ${
                            reg.checked_in
                              ? "bg-emerald-600 text-white"
                              : "bg-white border border-[#EAEBEF] text-[#111317]"
                          }`}
                        >
                          {reg.checked_in ? "Check-in OK" : "Fazer Check-in"}
                        </button>
                      </div>
                    </div>

                    {/* Roster check-ins for 3x3 / 5x5 teams */}
                    {reg.roster_checkins && reg.roster_checkins.length > 0 && (
                      <div className="pt-2 border-t border-[#EAEBEF] space-y-1">
                        <p className="text-[10px] font-black uppercase text-[#6B7280] flex items-center gap-1">
                          <Users className="w-3 h-3" /> Check-in Individual do Elenco (recebem HP/GP):
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {reg.roster_checkins.map((rc) => (
                            <button
                              type="button"
                              key={rc.user_id}
                              onClick={() => toggleRosterMemberCheckin(reg.id, rc.user_id)}
                              className={`px-2.5 py-1.5 rounded-lg text-[11px] font-bold border transition ${
                                rc.checked_in
                                  ? "bg-emerald-50 border-emerald-300 text-emerald-800"
                                  : "bg-white border-[#EAEBEF] text-[#6B7280]"
                              }`}
                            >
                              {rc.checked_in ? "✓ " : ""}
                              {rc.name}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TAB 4: SÚMULA DIGITAL MOBILE */}
        {tab === "sumula" && activeStage && (
          <div className="space-y-4">
            {/* Create Match */}
            <form onSubmit={handleCreateMatch} className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <h2 className="text-sm font-black uppercase">Nova Partida / Confronto</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  type="text"
                  value={matchRound}
                  onChange={(e) => setMatchRound(e.target.value)}
                  placeholder="Fase (ex: Oitavas, Quartas, Semifinal, Final)"
                  className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                />
                <select
                  value={matchBracket}
                  onChange={(e) => setMatchBracket(e.target.value as "main_draw" | "repechage" | "consolation")}
                  className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                >
                  <option value="main_draw">Chave Principal (Main Draw)</option>
                  <option value="repechage">Repescagem (Repechage)</option>
                  <option value="consolation">Consolação (0 HP bônus)</option>
                </select>
                <select
                  value={matchPlayerA}
                  onChange={(e) => setMatchPlayerA(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                >
                  <option value="">Competidor A...</option>
                  {stageRegs.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.participant_name}
                    </option>
                  ))}
                </select>
                <select
                  value={matchPlayerB}
                  onChange={(e) => setMatchPlayerB(e.target.value)}
                  className="px-3 py-2.5 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                >
                  <option value="">Competidor B (vazio = BYE)...</option>
                  {stageRegs
                    .filter((r) => r.id !== matchPlayerA)
                    .map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.participant_name}
                      </option>
                    ))}
                </select>
              </div>
              <div className="flex flex-wrap items-center gap-4 text-xs font-bold">
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={matchIsFinal}
                    onChange={(e) => {
                      setMatchIsFinal(e.target.checked);
                      if (e.target.checked) setMatchIsThird(false);
                    }}
                  />
                  <span>É a Final</span>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={matchIsThird}
                    onChange={(e) => {
                      setMatchIsThird(e.target.checked);
                      if (e.target.checked) setMatchIsFinal(false);
                    }}
                  />
                  <span>Disputa de 3º Lugar</span>
                </label>
              </div>
              <button
                type="submit"
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-[#111317] text-white text-xs font-black uppercase"
              >
                Abrir Confronto na Súmula
              </button>
            </form>

            {/* Match Switcher */}
            {stageMatches.length > 0 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {stageMatches.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setActiveMatchId(m.id)}
                    className={`shrink-0 px-3 py-2 rounded-xl border text-xs font-bold transition ${
                      activeMatch?.id === m.id
                        ? "bg-[#FF5500] text-white border-[#FF5500]"
                        : "bg-white text-[#111317] border-[#EAEBEF]"
                    }`}
                  >
                    {m.round_name}: {regNameById.get(m.player_a_id) || "A"} vs{" "}
                    {m.player_b_id ? regNameById.get(m.player_b_id) || "B" : "BYE"} ({m.score_a}-{m.score_b})
                  </button>
                ))}
              </div>
            )}

            {/* Live Touch Scoreboard */}
            {activeMatch && (
              <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-4 shadow-sm">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-black uppercase text-[#FF5500]">
                    {activeMatch.round_name} · {activeMatch.status.toUpperCase()}
                  </span>
                  <span className="text-[11px] font-bold text-[#6B7280] uppercase">
                    {activeMatch.result_type}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  {/* Side A */}
                  <div className="p-3 rounded-2xl bg-[#F8F9FA] border border-[#EAEBEF] text-center space-y-2.5">
                    <p className="text-xs font-black truncate">
                      {regNameById.get(activeMatch.player_a_id) || "Competidor A"}
                    </p>
                    <p className="text-4xl font-black text-[#111317]">{activeMatch.score_a}</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[1, 2, 3].map((pts) => (
                        <button
                          key={pts}
                          onClick={() => adjustScore("a", pts)}
                          className="py-3 rounded-xl bg-[#FF5500] text-white text-sm font-black active:scale-95 transition"
                        >
                          +{pts}
                        </button>
                      ))}
                    </div>
                    <button
                      onClick={() => adjustScore("a", -1)}
                      className="w-full py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-[11px] font-bold text-[#6B7280]"
                    >
                      -1 ponto
                    </button>
                  </div>

                  {/* Side B */}
                  <div className="p-3 rounded-2xl bg-[#F8F9FA] border border-[#EAEBEF] text-center space-y-2.5">
                    <p className="text-xs font-black truncate">
                      {activeMatch.player_b_id ? regNameById.get(activeMatch.player_b_id) || "Competidor B" : "BYE"}
                    </p>
                    <p className="text-4xl font-black text-[#111317]">{activeMatch.score_b}</p>
                    <div className="grid grid-cols-3 gap-1.5">
                      {[1, 2, 3].map((pts) => (
                        <button
                          key={pts}
                          disabled={!activeMatch.player_b_id}
                          onClick={() => adjustScore("b", pts)}
                          className="py-3 rounded-xl bg-[#111317] text-white text-sm font-black active:scale-95 transition disabled:opacity-30"
                        >
                          +{pts}
                        </button>
                      ))}
                    </div>
                    <button
                      disabled={!activeMatch.player_b_id}
                      onClick={() => adjustScore("b", -1)}
                      className="w-full py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-[11px] font-bold text-[#6B7280] disabled:opacity-30"
                    >
                      -1 ponto
                    </button>
                  </div>
                </div>

                {/* Finish Match Actions */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <button
                    onClick={() => finishMatch("played")}
                    className="py-3 rounded-xl bg-emerald-600 text-white text-xs font-black uppercase"
                  >
                    Encerrar Placar Oficial
                  </button>
                  <button
                    onClick={() => finishMatch("wo", activeMatch.player_a_id)}
                    className="py-3 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-black uppercase"
                  >
                    W.O. Vitória A
                  </button>
                  <button
                    onClick={() => finishMatch("wo", activeMatch.player_b_id)}
                    disabled={!activeMatch.player_b_id}
                    className="py-3 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-black uppercase disabled:opacity-40"
                  >
                    W.O. Vitória B
                  </button>
                </div>

                {/* Quick Scout / MVP */}
                <form onSubmit={handleSaveStat} className="pt-3 border-t border-[#EAEBEF] space-y-2.5">
                  <p className="text-xs font-black uppercase flex items-center gap-1.5">
                    <Award className="w-4 h-4 text-[#FF5500]" /> Scout & MVP da Partida
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2">
                    <select
                      value={statRegId}
                      onChange={(e) => setStatRegId(e.target.value)}
                      className="col-span-2 px-3 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    >
                      <option value="">Selecionar atleta...</option>
                      {[activeMatch.player_a_id, activeMatch.player_b_id]
                        .filter(Boolean)
                        .map((rid) => (
                          <option key={rid!} value={rid!}>
                            {regNameById.get(rid!) || rid}
                          </option>
                        ))}
                    </select>
                    <input
                      type="number"
                      min={0}
                      value={statPts}
                      onChange={(e) => setStatPts(Number(e.target.value))}
                      placeholder="PTS"
                      className="px-2.5 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={statReb}
                      onChange={(e) => setStatReb(Number(e.target.value))}
                      placeholder="REB"
                      className="px-2.5 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={statAst}
                      onChange={(e) => setStatAst(Number(e.target.value))}
                      placeholder="AST"
                      className="px-2.5 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    />
                    <input
                      type="number"
                      min={0}
                      value={statBlkStl}
                      onChange={(e) => setStatBlkStl(Number(e.target.value))}
                      placeholder="DEF"
                      className="px-2.5 py-2 rounded-xl border border-[#EAEBEF] bg-[#F8F9FA] text-xs font-bold"
                    />
                  </div>
                  <div className="flex items-center justify-between">
                    <label className="flex items-center gap-2 text-xs font-bold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={statMvp}
                        onChange={(e) => setStatMvp(e.target.checked)}
                      />
                      <span>Eleger MVP do Jogo</span>
                    </label>
                    <button
                      type="submit"
                      className="px-4 py-2 rounded-xl bg-[#111317] text-white text-xs font-black uppercase"
                    >
                      Salvar Scout
                    </button>
                  </div>
                  {playerStats.filter((st) => st.match_id === activeMatch.id).length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {playerStats
                        .filter((st) => st.match_id === activeMatch.id)
                        .map((st) => (
                          <span
                            key={st.id}
                            className="px-2.5 py-1 rounded-lg bg-[#F8F9FA] border border-[#EAEBEF] text-[11px] font-bold"
                          >
                            {st.player_name}: {st.points}pts · {st.rebounds}reb · {st.assists}ast
                            {st.is_mvp ? " · MVP" : ""}
                          </span>
                        ))}
                    </div>
                  )}
                </form>
              </div>
            )}

            {/* Finalize Placements & Send for Homologation */}
            <div className="bg-white border border-[#EAEBEF] rounded-2xl p-4 space-y-3">
              <div className="flex items-center gap-2">
                <Flag className="w-4 h-4 text-[#FF5500]" />
                <h3 className="text-sm font-black uppercase">Classificação Final & Envio para HEZI</h3>
              </div>
              <p className="text-xs text-[#6B7280]">
                Defina a colocação final dos participantes com check-in e envie a etapa para homologação do Admin Master HEZI.
              </p>

              <div className="space-y-2">
                {stageRegs
                  .filter((r) => r.checked_in && r.approval_status === "confirmado")
                  .map((r) => (
                    <div
                      key={r.id}
                      className="flex items-center justify-between px-3 py-2 rounded-xl bg-[#F8F9FA] border border-[#EAEBEF] text-xs"
                    >
                      <span className="font-bold">{r.participant_name}</span>
                      <select
                        value={r.final_placement ?? ""}
                        onChange={(e) =>
                          updateRegistration(r.id, {
                            final_placement: e.target.value ? Number(e.target.value) : null,
                          })
                        }
                        className="px-2.5 py-1.5 rounded-lg border border-[#EAEBEF] bg-white text-xs font-bold"
                      >
                        <option value="">Sem colocação</option>
                        <option value="1">1º Lugar (Campeão)</option>
                        <option value="2">2º Lugar (Vice)</option>
                        <option value="3">3º Lugar (Semifinal/3º)</option>
                        <option value="4">4º Lugar (Semifinal)</option>
                        <option value="5">5º–8º (Quartas)</option>
                        <option value="9">9º–16º (Oitavas)</option>
                        <option value="17">Participação</option>
                      </select>
                    </div>
                  ))}
              </div>

              <button
                onClick={handleSendToHomologation}
                disabled={activeStage.status === "homologada"}
                className="w-full py-3.5 rounded-xl bg-[#FF5500] text-white text-xs font-black uppercase tracking-wider flex items-center justify-center gap-2 disabled:opacity-40"
              >
                <Send className="w-4 h-4" />
                {activeStage.status === "homologada"
                  ? "Etapa Já Homologada pela HEZI"
                  : "Finalizar Etapa & Enviar p/ Homologação HEZI"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
