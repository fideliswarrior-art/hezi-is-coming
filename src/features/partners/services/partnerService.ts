import { create } from "zustand";
import type { EnrollmentRequest, OvrEvaluation, PartnerApplication, PartnerTier, PartnerTrainingSlot, TrainingCheckin } from "../types";
import { persist } from "zustand/middleware";
import { isActiveSubscriber, useHeziPlatform } from "@/lib/hezi/store";
import { getIsoWeekKey, getSaoPauloParts, isPreviousIsoWeek } from "@/lib/hezi/dateUtils";
import { computeHomologationPreview } from "../utils/hpCalculator";
import type {
  CategoryCode,
  HpLedgerEntry,
  Partner,
  PartnerBadge,
  PartnerCircuit,
  PartnerMatch,
  PartnerModality,
  PartnerPlayerStat,
  PartnerRegistration,
  PartnerSubEvent,
  RosterCheckinItem,
  SanctionTier,
} from "../types";

function slugify(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

// ============================================================================
// SEED DE DEMONSTRAÇÃO INICIAL ("Rei do Asfalto 1x1")
// ============================================================================
const SEED_PARTNER_ID = "partner-rei-do-asfalto";
const SEED_CIRCUIT_ID = "circuit-rei-asfalto-2026";
const SEED_STAGE_1_ID = "stage-rei-asfalto-01";
const SEED_STAGE_2_ID = "stage-rei-asfalto-02";

const SEED_PARTNERS: Partner[] = [];

const SEED_CIRCUITS: PartnerCircuit[] = [];

const SEED_SUB_EVENTS: PartnerSubEvent[] = [];

const SEED_REGISTRATIONS: PartnerRegistration[] = [];

const SEED_MATCHES: PartnerMatch[] = [];

const SEED_STATS: PartnerPlayerStat[] = [];

function buildSeedLedger(): HpLedgerEntry[] {
  return [];
}

interface PartnerStoreState {
  partners: Partner[];
  circuits: PartnerCircuit[];
  subEvents: PartnerSubEvent[];
  registrations: PartnerRegistration[];
  matches: PartnerMatch[];
  playerStats: PartnerPlayerStat[];
  hpLedger: HpLedgerEntry[];
  badges: PartnerBadge[];
  trainingSlots: PartnerTrainingSlot[];
  trainingCheckins: TrainingCheckin[];
  ovrEvaluations: OvrEvaluation[];
  partnerApplications: PartnerApplication[];
  enrollmentRequests: EnrollmentRequest[];

  // Partner Identity & Management
  createOrPromotePartner: (input: {
    user_id: number;
    name: string;
    bio?: string;
    instagram?: string;
    partner_tier?: PartnerTier;
    coach_user_id?: number | null;
    coach_display_name?: string;
  }) => { ok: boolean; partner?: Partner; error?: string };
  updatePartner: (id: string, patch: Partial<Partner>) => void;

  // Circuits
  createCircuit: (input: {
    partner_id: string;
    title: string;
    modality: PartnerModality;
    description?: string;
    rules_summary?: string;
    pin_on_home?: boolean;
    isImplicitSingle?: boolean;
  }) => { ok: boolean; circuit?: PartnerCircuit; error?: string };
  updateCircuit: (
    circuitId: string,
    patch: Partial<Pick<PartnerCircuit, "title" | "modality" | "description" | "rules_summary">>,
  ) => void;
  updateCircuitAdmin: (
    circuitId: string,
    patch: Partial<
      Pick<PartnerCircuit, "sanction_tier" | "status" | "pin_on_home" | "gp_participation_bonus">
    >,
  ) => void;

  // Sub-Events (Stages)
  createSubEvent: (input: {
    circuit_id: string;
    partner_id: string;
    title: string;
    category: CategoryCode;
    start_date: string;
    end_date: string;
    location: string;
    max_participants: number;
    has_third_place_match: boolean;
  }) => { ok: boolean; subEvent?: PartnerSubEvent; error?: string };
  updateSubEvent: (id: string, patch: Partial<PartnerSubEvent>) => void;

  // Registrations & Check-in
  registerParticipant: (input: {
    sub_event_id: string;
    circuit_id: string;
    user_id: number | null;
    team_id: string | null;
    participant_name: string;
    roster_checkins?: RosterCheckinItem[];
    contact_whatsapp?: string;
    instagram?: string;
    autoConfirm?: boolean;
  }) => { ok: boolean; error?: string };
  updateRegistration: (id: string, patch: Partial<PartnerRegistration>) => void;

  // Matches & Stats
  createMatch: (input: Omit<PartnerMatch, "id">) => PartnerMatch;
  updateMatch: (id: string, patch: Partial<PartnerMatch>) => void;
  upsertPlayerStat: (input: Omit<PartnerPlayerStat, "id">) => void;

  // Homologation & Revocation (Admin Master HEZI only)
  homologateSubEvent: (
    subEventId: string,
    adminUserId: number,
  ) => { ok: boolean; message: string };
  revokeLedgerEntry: (ledgerId: string, reason: string) => void;

  // Qualified Partner: Training Slots, Daily Check-ins & OVR Evaluations
  addTrainingSlot: (input: {
    partner_id: string;
    title: string;
    weekday: number;
    start_time: string;
    end_time: string;
    max_capacity?: number;
  }) => PartnerTrainingSlot;
  toggleTrainingSlot: (slotId: string) => void;
  updateTrainingSlot: (
    slotId: string,
    patch: Partial<Pick<PartnerTrainingSlot, "title" | "weekday" | "start_time" | "end_time" | "max_capacity" | "is_active">>,
  ) => void;
  deleteTrainingSlot: (slotId: string) => void;
  deleteSubEvent: (subEventId: string) => void;
  requestTrainingCheckin: (input: {
    partner_id: string;
    slot_id: string | null;
    user_id: number;
    session_date?: string;
  }) => { ok: boolean; checkin?: TrainingCheckin; error?: string };
  confirmTrainingCheckin: (input: {
    partner_id: string;
    user_id: number;
    confirmed_by: number;
    slot_id?: string | null;
    session_date?: string;
  }) => { ok: boolean; gpAwarded: number; cappedReason?: string };
  recordOvrEvaluation: (input: Omit<OvrEvaluation, "id" | "created_at">) => OvrEvaluation;

  // Public Partner Applications & Class Enrollment Links
  submitPartnerApplication: (
    input: Omit<PartnerApplication, "id" | "status" | "created_at">,
  ) => PartnerApplication;
  updatePartnerApplicationStatus: (
    id: string,
    status: PartnerApplication["status"],
  ) => void;
  requestClassEnrollment: (input: {
    partner_id: string;
    slot_id: string;
    slot_title: string;
    user_id: number;
    student_name: string;
    student_wpp: string;
  }) => { ok: boolean; error?: string };
  approveClassEnrollment: (requestId: string) => { ok: boolean; error?: string };
  rejectClassEnrollment: (requestId: string) => void;
  inviteStudentToPartner: (partnerId: string, userId: number) => { ok: boolean; error?: string };
  acceptPartnerInvite: (userId: number) => { ok: boolean; error?: string };
  rejectPartnerInvite: (userId: number) => void;
  leavePartnerProject: (userId: number) => void;
}

export const usePartnerStore = create<PartnerStoreState>()(
  persist(
    (set, get) => ({
      partners: SEED_PARTNERS,
      circuits: SEED_CIRCUITS,
      subEvents: SEED_SUB_EVENTS,
      registrations: SEED_REGISTRATIONS,
      matches: SEED_MATCHES,
      playerStats: SEED_STATS,
      hpLedger: buildSeedLedger(),
      badges: [],
      trainingSlots: [],
      trainingCheckins: [],
      ovrEvaluations: [],
      partnerApplications: [],
      enrollmentRequests: [],

      createOrPromotePartner: ({
        user_id,
        name,
        bio,
        instagram,
        partner_tier = "event_only",
        coach_user_id = null,
        coach_display_name = "",
      }) => {
        const cleanName = name.trim();
        if (!cleanName) {
          return { ok: false, error: "Informe o nome do projeto parceiro." };
        }
        const existing = get().partners.find((p) => p.user_id === user_id);
        if (existing) {
          set((s) => ({
            partners: s.partners.map((p) =>
              p.id === existing.id
                ? {
                    ...p,
                    is_active: true,
                    name: cleanName,
                    bio: bio ?? p.bio,
                    instagram: instagram ?? p.instagram,
                  }
                : p,
            ),
          }));
          return { ok: true, partner: existing };
        }
        const slug = `${slugify(cleanName)}-${Date.now().toString().slice(-4)}`;
        const partner: Partner = {
          id: `partner-${Date.now()}`,
          user_id,
          name: cleanName,
          slug,
          bio: bio || "",
          instagram: instagram || "",
          logo_url: "",
          banner_url: "",
          is_active: true,
          created_at: new Date().toISOString(),
        };
        set((s) => ({ partners: [partner, ...s.partners] }));
        return { ok: true, partner };
      },

      updatePartner: (id, patch) =>
        set((s) => ({
          partners: s.partners.map((p) => (p.id === id ? { ...p, ...patch } : p)),
        })),

      createCircuit: ({ partner_id, title, modality, description, rules_summary, pin_on_home, isImplicitSingle }) => {
        const cleanTitle = title.trim();
        if (!cleanTitle) {
          return { ok: false, error: "Informe o título do circuito." };
        }
        const circuit: PartnerCircuit = {
          id: `circuit-${Date.now()}`,
          partner_id,
          title: cleanTitle,
          slug: `${slugify(cleanTitle)}-${Date.now().toString().slice(-4)}`,
          modality,
          sanction_tier: "HEZI_50", // Tier padrão até chancela do Admin HEZI
          description: description || "",
          rules_summary: rules_summary || "",
          status: "em_breve",
          pin_on_home: pin_on_home ?? false,
          gp_participation_bonus: 15,
          isImplicitSingle,
          created_at: new Date().toISOString(),
        };
        set((s) => ({ circuits: [circuit, ...s.circuits] }));
        return { ok: true, circuit };
      },

      updateCircuitAdmin: (circuitId, patch) =>
        set((s) => ({
          circuits: s.circuits.map((c) =>
            c.id === circuitId ? { ...c, ...patch } : c,
          ),
        })),

      updateCircuit: (circuitId, patch) =>
        set((s) => ({
          circuits: s.circuits.map((c) =>
            c.id === circuitId ? { ...c, ...patch } : c,
          ),
        })),

      createSubEvent: (input) => {
        const cleanTitle = input.title.trim();
        if (!cleanTitle) {
          return { ok: false, error: "Informe o nome da etapa." };
        }
        const startMs = new Date(input.start_date).getTime();
        const endMs = new Date(input.end_date).getTime();
        if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
          return { ok: false, error: "Datas inválidas." };
        }
        if (endMs < startMs) {
          return {
            ok: false,
            error: "A data de término não pode ser anterior ao início.",
          };
        }

        const nextOrder =
          get().subEvents.filter((se) => se.circuit_id === input.circuit_id)
            .length + 1;

        const subEvent: PartnerSubEvent = {
          id: `stage-${Date.now()}`,
          circuit_id: input.circuit_id,
          partner_id: input.partner_id,
          title: cleanTitle,
          stage_order: nextOrder,
          category: input.category,
          sanction_tier_override: null,
          has_third_place_match: input.has_third_place_match,
          start_date: input.start_date,
          end_date: input.end_date,
          location: input.location.trim(),
          max_participants: Math.max(4, input.max_participants || 16),
          status: "aguardando_aprovacao",
          homologated_at: null,
          homologated_by: null,
          created_at: new Date().toISOString(),
        };
        set((s) => ({ subEvents: [...s.subEvents, subEvent] }));
        return { ok: true, subEvent };
      },

      updateSubEvent: (id, patch) =>
        set((s) => ({
          subEvents: s.subEvents.map((se) =>
            se.id === id ? { ...se, ...patch } : se,
          ),
        })),

      registerParticipant: (input) => {
        const cleanName = input.participant_name.trim();
        if (!cleanName) {
          return { ok: false, error: "Informe o nome do participante ou time." };
        }
        const existingRegs = get().registrations.filter(
          (r) =>
            r.sub_event_id === input.sub_event_id &&
            r.approval_status !== "recusado",
        );

        // Regra: mesmo user_id não pode estar inscrito em dois times/inscrições na mesma etapa
        if (input.user_id) {
          const dupUser = existingRegs.some(
            (r) =>
              r.user_id === input.user_id ||
              r.roster_checkins.some((m) => m.user_id === input.user_id),
          );
          if (dupUser) {
            return {
              ok: false,
              error: "Este atleta já está inscrito nesta etapa.",
            };
          }
        }
        if (input.roster_checkins && input.roster_checkins.length > 0) {
          const memberIds = new Set(input.roster_checkins.map((m) => m.user_id));
          const conflict = existingRegs.some((r) =>
            r.roster_checkins.some((m) => memberIds.has(m.user_id)),
          );
          if (conflict) {
            return {
              ok: false,
              error:
                "Um dos atletas do elenco já está inscrito em outro time nesta etapa.",
            };
          }
        }

        const reg: PartnerRegistration = {
          id: `reg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          sub_event_id: input.sub_event_id,
          circuit_id: input.circuit_id,
          user_id: input.user_id,
          team_id: input.team_id,
          participant_name: cleanName,
          roster_checkins: input.roster_checkins || [],
          checked_in: Boolean(input.autoConfirm),
          contact_whatsapp: input.contact_whatsapp || "",
          instagram: input.instagram || "",
          approval_status: input.autoConfirm ? "confirmado" : "pendente",
          final_placement: null,
        };
        set((s) => ({ registrations: [...s.registrations, reg] }));
        return { ok: true };
      },

      updateRegistration: (id, patch) =>
        set((s) => ({
          registrations: s.registrations.map((r) =>
            r.id === id ? { ...r, ...patch } : r,
          ),
        })),

      createMatch: (input) => {
        const match: PartnerMatch = {
          ...input,
          id: `match-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        };
        set((s) => ({ matches: [...s.matches, match] }));
        return match;
      },

      updateMatch: (id, patch) =>
        set((s) => ({
          matches: s.matches.map((m) => (m.id === id ? { ...m, ...patch } : m)),
        })),

      upsertPlayerStat: (input) =>
        set((s) => {
          const existing = s.playerStats.find(
            (st) =>
              st.match_id === input.match_id &&
              st.registration_id === input.registration_id &&
              st.player_name === input.player_name,
          );
          if (existing) {
            return {
              playerStats: s.playerStats.map((st) =>
                st.id === existing.id ? { ...st, ...input } : st,
              ),
            };
          }
          const created: PartnerPlayerStat = {
            ...input,
            id: `stat-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          };
          return { playerStats: [...s.playerStats, created] };
        }),

      homologateSubEvent: (subEventId, adminUserId) => {
        const state = get();
        const subEvent = state.subEvents.find((se) => se.id === subEventId);
        if (!subEvent) return { ok: false, message: "Etapa não encontrada." };
        if (subEvent.status === "homologada") {
          return { ok: false, message: "Esta etapa já foi homologada." };
        }
        const circuit = state.circuits.find((c) => c.id === subEvent.circuit_id);
        if (!circuit) return { ok: false, message: "Circuito não encontrado." };

        const regs = state.registrations.filter(
          (r) => r.sub_event_id === subEventId,
        );
        const matches = state.matches.filter(
          (m) => m.sub_event_id === subEventId,
        );
        const heziStore = useHeziPlatform.getState();

        const preview = computeHomologationPreview({
          circuit,
          subEvent,
          registrations: regs,
          matches,
          isUserSubscriber: (uid) => {
            const u = heziStore.users.find((x) => x.id === uid);
            return u ? isActiveSubscriber(u) : false;
          },
        });

        const nowIso = new Date().toISOString();
        const seasonYear = new Date(subEvent.end_date).getFullYear() || 2026;
        const newLedgerEntries: HpLedgerEntry[] = [];
        const newBadges: PartnerBadge[] = [];

        const isChallenge =
          circuit.modality === "dunk" ||
          circuit.modality === "3pt" ||
          circuit.modality === "skills";
        const isTeamModality =
          circuit.modality === "3x3" || circuit.modality === "5x5";

        for (const row of preview.rows) {
          if (!row.checked_in) continue;

          // Creditar GP no Hezi Pass para todo atleta com check-in
          if (!isTeamModality && row.user_id) {
            const u = heziStore.users.find((x) => x.id === row.user_id);
            if (u) {
              const doubled = isActiveSubscriber(u);
              heziStore.updUser(u.id, {
                gp: (u.gp ?? 0) + row.gp_to_credit,
                gpHistory: [
                  {
                    id: `gp-partner-${subEventId}-${u.id}`,
                    amount: row.gp_to_credit,
                    baseAmount: circuit.gp_participation_bonus || 15,
                    reason: `${circuit.title} · ${subEvent.title}`,
                    date: new Date().toLocaleDateString("pt-BR"),
                    doubled,
                  },
                  ...(u.gpHistory || []),
                ],
              });
            }
          } else if (isTeamModality) {
            for (const m of row.roster_checked_in_users) {
              const u = heziStore.users.find((x) => x.id === m.user_id);
              if (u) {
                const doubled = isActiveSubscriber(u);
                const gpAmt = doubled
                  ? (circuit.gp_participation_bonus || 15) * 2
                  : circuit.gp_participation_bonus || 15;
                heziStore.updUser(u.id, {
                  gp: (u.gp ?? 0) + gpAmt,
                  gpHistory: [
                    {
                      id: `gp-partner-${subEventId}-${u.id}`,
                      amount: gpAmt,
                      baseAmount: circuit.gp_participation_bonus || 15,
                      reason: `${circuit.title} · ${subEvent.title}`,
                      date: new Date().toLocaleDateString("pt-BR"),
                      doubled,
                    },
                    ...(u.gpHistory || []),
                  ],
                });
              }
            }
          }

          if (isChallenge) {
            if (
              row.final_placement &&
              row.final_placement <= 3 &&
              row.user_id
            ) {
              newBadges.push({
                id: `badge-${subEventId}-${row.registration_id}`,
                user_id: row.user_id,
                sub_event_id: subEventId,
                badge_title: `${row.final_placement}º Lugar (${circuit.modality.toUpperCase()}) — ${subEvent.title}`,
                badge_type: circuit.modality,
                created_at: nowIso,
              });
            }
            continue;
          }

          if (
            preview.can_homologate_hp &&
            preview.effective_tier &&
            row.total_hp > 0 &&
            (circuit.modality === "1x1" ||
              circuit.modality === "3x3" ||
              circuit.modality === "5x5")
          ) {
            if (isTeamModality && row.team_id) {
              // 1) Lançamento coletivo do Time
              newLedgerEntries.push({
                id: `ledger-team-${subEventId}-${row.team_id}`,
                user_id: null,
                team_id: row.team_id,
                entry_scope: "team",
                circuit_id: circuit.id,
                sub_event_id: subEvent.id,
                modality: circuit.modality,
                category: subEvent.category,
                season_year: seasonYear,
                effective_tier: preview.effective_tier,
                final_placement: row.final_placement || 1,
                real_wins_count: row.real_wins_main,
                real_losses_count: row.real_losses_main,
                point_diff_sum: row.point_diff_sum,
                placement_hp: row.placement_hp,
                win_bonus_hp: row.win_bonus_hp,
                total_hp: row.total_hp,
                status: "active",
                revoke_reason: null,
                created_at: nowIso,
                participant_name: row.participant_name,
                circuit_title: circuit.title,
                sub_event_title: subEvent.title,
              });

              // 2) Lançamento individual para cada atleta presente no check-in do elenco
              for (const member of row.roster_checked_in_users) {
                newLedgerEntries.push({
                  id: `ledger-ind-${subEventId}-${member.user_id}`,
                  user_id: member.user_id,
                  team_id: row.team_id,
                  entry_scope: "individual",
                  circuit_id: circuit.id,
                  sub_event_id: subEvent.id,
                  modality: circuit.modality,
                  category: subEvent.category,
                  season_year: seasonYear,
                  effective_tier: preview.effective_tier,
                  final_placement: row.final_placement || 1,
                  real_wins_count: row.real_wins_main,
                  real_losses_count: row.real_losses_main,
                  point_diff_sum: row.point_diff_sum,
                  placement_hp: row.placement_hp,
                  win_bonus_hp: row.win_bonus_hp,
                  total_hp: row.total_hp,
                  status: "active",
                  revoke_reason: null,
                  created_at: nowIso,
                  participant_name: member.name,
                  circuit_title: circuit.title,
                  sub_event_title: subEvent.title,
                });
              }
            } else if (!isTeamModality && row.user_id) {
              newLedgerEntries.push({
                id: `ledger-ind-${subEventId}-${row.user_id}`,
                user_id: row.user_id,
                team_id: null,
                entry_scope: "individual",
                circuit_id: circuit.id,
                sub_event_id: subEvent.id,
                modality: circuit.modality,
                category: subEvent.category,
                season_year: seasonYear,
                effective_tier: preview.effective_tier,
                final_placement: row.final_placement || 1,
                real_wins_count: row.real_wins_main,
                real_losses_count: row.real_losses_main,
                point_diff_sum: row.point_diff_sum,
                placement_hp: row.placement_hp,
                win_bonus_hp: row.win_bonus_hp,
                total_hp: row.total_hp,
                status: "active",
                revoke_reason: null,
                created_at: nowIso,
                participant_name: row.participant_name,
                circuit_title: circuit.title,
                sub_event_title: subEvent.title,
              });
            }
          }
        }

        set((s) => ({
          subEvents: s.subEvents.map((se) =>
            se.id === subEventId
              ? {
                  ...se,
                  status: "homologada",
                  homologated_at: nowIso,
                  homologated_by: adminUserId,
                }
              : se,
          ),
          hpLedger: [...newLedgerEntries, ...s.hpLedger],
          badges: [...newBadges, ...s.badges],
        }));

        return {
          ok: true,
          message: `Etapa "${subEvent.title}" homologada! ${newLedgerEntries.length} lançamentos gravados no extrato oficial de HP.`,
        };
      },

      revokeLedgerEntry: (ledgerId, reason) =>
        set((s) => ({
          hpLedger: s.hpLedger.map((entry) =>
            entry.id === ledgerId
              ? {
                  ...entry,
                  status: "revoked",
                  revoke_reason: reason.trim() || "Desclassificação administrativa",
                }
              : entry,
          ),
        })),

      addTrainingSlot: ({ partner_id, title, weekday, start_time, end_time, max_capacity = 20 }) => {
        const slot: PartnerTrainingSlot = {
          id: `slot-${Date.now()}`,
          partner_id,
          title: title.trim() || "Treino Oficial",
          weekday,
          start_time,
          end_time,
          max_capacity,
          is_active: true,
          created_at: new Date().toISOString(),
        };
        set((s) => ({ trainingSlots: [slot, ...(s.trainingSlots || [])] }));
        return slot;
      },

      toggleTrainingSlot: (slotId) =>
        set((s) => ({
          trainingSlots: (s.trainingSlots || []).map((sl) =>
            sl.id === slotId ? { ...sl, is_active: !sl.is_active } : sl,
          ),
        })),

      updateTrainingSlot: (slotId, patch) => {
        const current = (get().trainingSlots || []).find((sl) => sl.id === slotId);
        if (!current) return;
        const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
        const oldLabel = `${weekdays[current.weekday]} ${current.start_time.slice(0, 5)} · ${current.title}`;
        const updated: PartnerTrainingSlot = {
          ...current,
          ...patch,
          title: patch.title !== undefined ? patch.title.trim() || current.title : current.title,
        };
        const newLabel = `${weekdays[updated.weekday]} ${updated.start_time.slice(0, 5)} · ${updated.title}`;

        set((s) => ({
          trainingSlots: (s.trainingSlots || []).map((sl) => (sl.id === slotId ? updated : sl)),
          enrollmentRequests: (s.enrollmentRequests || []).map((r) =>
            r.slot_id === slotId ? { ...r, slot_title: newLabel } : r,
          ),
        }));

        if (oldLabel !== newLabel) {
          const platform = useHeziPlatform.getState();
          for (const u of platform.users) {
            if (u.base_partner_id === current.partner_id && u.class_label === oldLabel) {
              platform.updUser(u.id, { class_label: newLabel });
            }
          }
        }
      },

      deleteTrainingSlot: (slotId) => {
        const current = (get().trainingSlots || []).find((sl) => sl.id === slotId);
        set((s) => ({
          trainingSlots: (s.trainingSlots || []).filter((sl) => sl.id !== slotId),
          enrollmentRequests: (s.enrollmentRequests || []).filter(
            (r) => !(r.slot_id === slotId && r.status === "pendente"),
          ),
        }));
        if (!current) return;
        const weekdays = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
        const oldLabel = `${weekdays[current.weekday]} ${current.start_time.slice(0, 5)} · ${current.title}`;
        const platform = useHeziPlatform.getState();
        for (const u of platform.users) {
          if (u.base_partner_id === current.partner_id && u.class_label === oldLabel) {
            platform.updUser(u.id, { class_label: "" });
          }
        }
      },

      deleteSubEvent: (subEventId) =>
        set((s) => {
          const target = s.subEvents.find((se) => se.id === subEventId);
          const remainingSubEvents = s.subEvents.filter((se) => se.id !== subEventId);
          const targetCircuit = target
            ? s.circuits.find((c) => c.id === target.circuit_id)
            : undefined;
          const remainingCircuits =
            targetCircuit?.isImplicitSingle &&
            !remainingSubEvents.some((se) => se.circuit_id === targetCircuit.id)
              ? s.circuits.filter((c) => c.id !== targetCircuit.id)
              : s.circuits;
          return {
            subEvents: remainingSubEvents,
            circuits: remainingCircuits,
            registrations: s.registrations.filter((r) => r.sub_event_id !== subEventId),
            matches: s.matches.filter((m) => m.sub_event_id !== subEventId),
          };
        }),

      requestTrainingCheckin: ({ partner_id, slot_id, user_id, session_date }) => {
        const today = session_date || new Date().toISOString().slice(0, 10);
        const existing = (get().trainingCheckins || []).find(
          (c) => c.partner_id === partner_id && c.user_id === user_id && c.session_date === today,
        );
        if (existing) {
          return { ok: false, error: "Check-in de hoje já registrado." };
        }
        const checkin: TrainingCheckin = {
          id: `tchk-${Date.now()}`,
          partner_id,
          slot_id,
          user_id,
          session_date: today,
          status: "pending",
          gp_awarded: 0,
          confirmed_by: null,
          confirmed_at: null,
          created_at: new Date().toISOString(),
        };
        set((s) => ({ trainingCheckins: [checkin, ...(s.trainingCheckins || [])] }));
        return { ok: true, checkin };
      },

      confirmTrainingCheckin: ({ partner_id, user_id, confirmed_by, slot_id = null, session_date }) => {
        const { dateKey: todayKey } = getSaoPauloParts();
        const today = session_date || todayKey;
        const currentWeek = getIsoWeekKey();
        const platform = useHeziPlatform.getState();
        const student = platform.users.find((u) => u.id === user_id);
        const partner = get().partners.find((p) => p.id === partner_id);
        const isRegular = student?.enrollment_status === "regular" || isActiveSubscriber(student);
        const nowIso = new Date().toISOString();

        const allCheckins = get().trainingCheckins || [];
        const existing = allCheckins.find(
          (c) => c.partner_id === partner_id && c.user_id === user_id && c.session_date === today,
        );

        if (existing && existing.status === "confirmed") {
          return { ok: true, gpAwarded: existing.gp_awarded };
        }

        // Trava diária apenas (sem teto semanal e 100% 1x puro)
        const confirmedTodayAnyPartner = allCheckins.some(
          (c) => c.user_id === user_id && c.session_date === today && c.status === "confirmed" && c.gp_awarded > 0,
        );

        const targetHeziPartner = (platform.partners || []).find((p) => p.id === partner_id);
        const configuredCheckinGp = Math.max(
          1,
          Math.round(Number(targetHeziPartner?.gpConfig?.checkinGp) || 10),
        );
        let gpAwarded = targetHeziPartner?.modules?.heziPass === false ? 0 : configuredCheckinGp;
        let cappedReason: string | undefined;
        if (confirmedTodayAnyPartner) {
          gpAwarded = 0;
          cappedReason = "Limite diário de GP de treino já atingido hoje (ofensiva mantida).";
        }

        // Ofensiva Global Semanal (ISO week em America/Sao_Paulo): máx +1/semana, reseta se pular > 1 semana
        let nextOf = student?.of ?? 0;
        if (student?.lastStreakWeek === currentWeek) {
          if (!cappedReason) cappedReason = "Ofensiva da semana já garantida!";
        } else if (isPreviousIsoWeek(student?.lastStreakWeek, currentWeek)) {
          nextOf = (student?.of ?? 0) + 1;
        } else {
          nextOf = 1;
        }

        if (existing) {
          set((s) => ({
            trainingCheckins: (s.trainingCheckins || []).map((c) =>
              c.id === existing.id
                ? {
                    ...c,
                    status: "confirmed",
                    gp_awarded: gpAwarded,
                    confirmed_by,
                    confirmed_at: nowIso,
                  }
                : c,
            ),
          }));
        } else {
          const checkin: TrainingCheckin = {
            id: `tchk-${Date.now()}`,
            partner_id,
            slot_id,
            user_id,
            session_date: today,
            status: "confirmed",
            gp_awarded: gpAwarded,
            confirmed_by,
            confirmed_at: nowIso,
            created_at: nowIso,
          };
          set((s) => ({ trainingCheckins: [checkin, ...(s.trainingCheckins || [])] }));
        }

        if (student) {
          const seasonId = targetHeziPartner?.gpConfig?.seasonId || "2026-T1";
          const nextHistory =
            gpAwarded > 0
              ? [
                  {
                    id: `gp-tr-${Date.now()}-${student.id}`,
                    amount: gpAwarded,
                    baseAmount: gpAwarded,
                    reason: "Presença confirmada no treino",
                    date: new Date().toLocaleDateString("pt-BR"),
                    dateKey: today,
                    partnerId: partner_id,
                    partnerName: partner?.name || targetHeziPartner?.name || "Projeto",
                    seasonId,
                    doubled: false,
                  },
                  ...(student.gpHistory || []),
                ]
              : student.gpHistory;
          const seasonTotal = (nextHistory || [])
            .filter((h) => (h.partnerId || "hezi") === partner_id && (h.seasonId || "2026-T1") === seasonId)
            .reduce((acc, h) => acc + (Number(h.amount) || 0), 0);
          platform.updUser(student.id, {
            of: nextOf,
            lastStreakWeek: currentWeek,
            gpHistory: nextHistory,
            gpByPartner: {
              ...(student.gpByPartner || {}),
              [partner_id]: Math.max(0, seasonTotal),
            },
          });
        }

        return { ok: true, gpAwarded, cappedReason };
      },

      recordOvrEvaluation: (input) => {
        const ev: OvrEvaluation = {
          ...input,
          id: `ovr-ev-${Date.now()}`,
          created_at: new Date().toISOString(),
        };
        set((s) => ({ ovrEvaluations: [ev, ...(s.ovrEvaluations || [])] }));
        return ev;
      },

      submitPartnerApplication: (input) => {
        const app: PartnerApplication = {
          ...input,
          id: `papp-${Date.now()}`,
          status: "pendente",
          created_at: new Date().toISOString(),
        };
        set((s) => ({
          partnerApplications: [app, ...(s.partnerApplications || [])],
        }));
        return app;
      },

      updatePartnerApplicationStatus: (id, status) =>
        set((s) => ({
          partnerApplications: (s.partnerApplications || []).map((a) =>
            a.id === id ? { ...a, status } : a,
          ),
        })),

      requestClassEnrollment: ({ partner_id, slot_id, slot_title, user_id, student_name, student_wpp }) => {
        const existing = (get().enrollmentRequests || []).find(
          (r) => r.partner_id === partner_id && r.user_id === user_id && r.status === "pendente",
        );
        if (existing) {
          return { ok: false, error: "Você já enviou uma solicitação para este projeto. Aguarde o professor." };
        }
        const req: EnrollmentRequest = {
          id: `enr-${Date.now()}`,
          partner_id,
          slot_id,
          slot_title,
          user_id,
          student_name,
          student_wpp,
          status: "pendente",
          created_at: new Date().toISOString(),
        };
        set((s) => ({
          enrollmentRequests: [req, ...(s.enrollmentRequests || [])],
        }));
        const platform = useHeziPlatform.getState();
        const student = platform.users.find((u) => u.id === user_id);
        if (student && !student.base_partner_id) {
          platform.updUser(student.id, { enrollment_status: "pending_approval" });
        }
        return { ok: true };
      },

      approveClassEnrollment: (requestId) => {
        const req = (get().enrollmentRequests || []).find((r) => r.id === requestId);
        if (!req) return { ok: false, error: "Solicitação não encontrada." };
        const platform = useHeziPlatform.getState();
        const student = platform.users.find((u) => u.id === req.user_id);
        if (!student) return { ok: false, error: "Conta do aluno não encontrada." };

        platform.updUser(student.id, {
          tipo: "aluno",
          st: "ativo",
          base_partner_id: req.partner_id,
          enrollment_status: "regular",
          class_label: req.slot_title,
        });

        set((s) => ({
          enrollmentRequests: (s.enrollmentRequests || []).map((r) =>
            r.id === requestId ? { ...r, status: "aprovado" } : r,
          ),
        }));
        return { ok: true };
      },

      rejectClassEnrollment: (requestId) =>
        set((s) => ({
          enrollmentRequests: (s.enrollmentRequests || []).map((r) =>
            r.id === requestId ? { ...r, status: "recusado" } : r,
          ),
        })),

      inviteStudentToPartner: (partnerId, userId) => {
        const partner = get().partners.find((p) => p.id === partnerId);
        if (!partner) return { ok: false, error: "Projeto parceiro não encontrado." };
        const platform = useHeziPlatform.getState();
        const student = platform.users.find((u) => u.id === userId);
        if (!student) return { ok: false, error: "Usuário não encontrado." };
        if (student.base_partner_id === partnerId && student.enrollment_status === "regular") {
          return { ok: false, error: "Este atleta já faz parte do seu projeto." };
        }
        platform.updUser(student.id, {
          pendingPartnerInvite: {
            partnerId: partner.id,
            partnerName: partner.name,
            invitedAt: new Date().toISOString(),
          },
        });
        return { ok: true };
      },

      acceptPartnerInvite: (userId) => {
        const platform = useHeziPlatform.getState();
        const student = platform.users.find((u) => u.id === userId);
        if (!student?.pendingPartnerInvite) {
          return { ok: false, error: "Nenhum convite pendente." };
        }
        const inv = student.pendingPartnerInvite;
        platform.updUser(student.id, {
          tipo: "aluno",
          st: "ativo",
          base_partner_id: inv.partnerId,
          enrollment_status: "regular",
          pendingPartnerInvite: null,
        });
        return { ok: true };
      },

      rejectPartnerInvite: (userId) => {
        useHeziPlatform.getState().updUser(userId, { pendingPartnerInvite: null });
      },

      leavePartnerProject: (userId) => {
        useHeziPlatform.getState().updUser(userId, {
          base_partner_id: null,
          enrollment_status: "none",
          class_label: "",
        });
      },
    }),
    {
      name: "hezi-partners-v1",
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const LEGACY_PARTNER_IDS = new Set([SEED_PARTNER_ID, "rei-do-asfalto-1x1"]);
        const LEGACY_CIRCUIT_IDS = new Set([SEED_CIRCUIT_ID]);
        const LEGACY_STAGE_IDS = new Set([SEED_STAGE_1_ID, SEED_STAGE_2_ID]);
        state.partners = (state.partners || []).filter(
          (p) => !LEGACY_PARTNER_IDS.has(p.id) && p.slug !== "rei-do-asfalto-1x1",
        );
        state.circuits = (state.circuits || []).filter(
          (c) => !LEGACY_CIRCUIT_IDS.has(c.id) && !LEGACY_PARTNER_IDS.has(c.partner_id),
        );
        state.subEvents = (state.subEvents || []).filter(
          (se) =>
            !LEGACY_STAGE_IDS.has(se.id) &&
            !LEGACY_CIRCUIT_IDS.has(se.circuit_id) &&
            !LEGACY_PARTNER_IDS.has(se.partner_id),
        );
        state.registrations = (state.registrations || []).filter(
          (r) => !String(r.id).startsWith("reg-s1-") && !LEGACY_STAGE_IDS.has(r.sub_event_id),
        );
        state.matches = (state.matches || []).filter(
          (m) => !String(m.id).startsWith("m-s1-") && !LEGACY_STAGE_IDS.has(m.sub_event_id),
        );
        state.hpLedger = (state.hpLedger || []).filter(
          (l) => !String(l.id).startsWith("ledger-seed-") && !LEGACY_CIRCUIT_IDS.has(l.circuit_id),
        );
      },
    },
  ),
);
