import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { HeziUser, HeziEventItem, HeziNotification } from "../hezi/store";

export const SUPABASE_CONFIG = {
  url: process.env.SUPABASE_URL || "https://qoxlbvvyjdtpwnhngkyj.supabase.co",
  anonKey: process.env.SUPABASE_ANON_KEY || "sb_publishable_bVB_-CGjjhvhnLSj5UQ5EA_yynyZ4T3",
  serviceRoleKey: process.env.SUPABASE_SERVICE_ROLE_KEY || "",
};

let supabaseClientInstance: SupabaseClient | null = null;

function getSupabase(): SupabaseClient {
  if (!supabaseClientInstance) {
    const key = SUPABASE_CONFIG.serviceRoleKey || SUPABASE_CONFIG.anonKey;
    supabaseClientInstance = createClient(SUPABASE_CONFIG.url, key, {
      auth: { persistSession: false },
    });
  }
  return supabaseClientInstance;
}

/**
 * Salva o estado da plataforma HEZI no Supabase:
 * 1. Na tabela hezi_platform_state (snapshot instantâneo de alta performance)
 * 2. Na tabela relacional hezi_users (linhas com campos estruturados)
 * 3. Na tabela relacional hezi_events (eventos oficiais)
 */
export async function saveHeziToSupabase(
  hezi: {
    lastModified?: number;
    users?: HeziUser[];
    evs?: HeziEventItem[];
    notifications?: HeziNotification[];
    deletedUserIds?: number[];
  },
  updatedAt: number,
): Promise<boolean> {
  const sb = getSupabase();
  try {
    // 1. Merge seguro de usuários: NUNCA apagar usuários existentes a menos que deletedUserIds seja informado
    let mergedUsers: HeziUser[] = Array.isArray(hezi.users) ? [...hezi.users] : [];
    const deletedSet = new Set<number>(Array.isArray(hezi.deletedUserIds) ? hezi.deletedUserIds : []);

    try {
      const { data: existingState } = await sb
        .from("hezi_platform_state")
        .select("payload")
        .eq("id", 1)
        .maybeSingle();

      const existingUsers: HeziUser[] = Array.isArray(existingState?.payload?.users)
        ? existingState.payload.users
        : [];

      const existingMap = new Map(existingUsers.map((u) => [u.id, u]));
      const existingPartners: any[] = Array.isArray((hezi as any).partners)
        ? (hezi as any).partners
        : Array.isArray(existingState?.payload?.partners)
          ? existingState.payload.partners
          : [];
      const globalSeasonId: string =
        (hezi as any).globalPassConfig?.seasonId ||
        existingState?.payload?.globalPassConfig?.seasonId ||
        "2026-T1";

      mergedUsers = mergedUsers.map((u) => {
        const prev = existingMap.get(u.id);
        if (!prev) return u;
        const gpHistMap = new Map<string, NonNullable<HeziUser["gpHistory"]>[number]>();
        for (const item of u.gpHistory || []) {
          if (item?.id) gpHistMap.set(item.id, item);
        }
        for (const item of prev.gpHistory || []) {
          if (item?.id && !gpHistMap.has(item.id)) gpHistMap.set(item.id, item);
        }
        const mergedGpHistory = Array.from(gpHistMap.values());

        const claimedMap = new Map<string, NonNullable<HeziUser["claimedRewards"]>[number]>();
        for (const item of u.claimedRewards || []) {
          if (item?.id) claimedMap.set(item.id, item);
        }
        for (const item of prev.claimedRewards || []) {
          if (item?.id && !claimedMap.has(item.id)) claimedMap.set(item.id, item);
        }
        const mergedClaimed = Array.from(claimedMap.values());

        const mergedGpByPartner: Record<string, number> = {
          ...(prev.gpByPartner || {}),
          ...(u.gpByPartner || {}),
        };
        if (mergedGpHistory.length > 0) {
          const allPids = new Set<string>(["hezi", ...Object.keys(mergedGpByPartner)]);
          for (const h of mergedGpHistory) allPids.add(h.partnerId || "hezi");
          for (const pid of allPids) {
            const entries = mergedGpHistory.filter((h) => (h.partnerId || "hezi") === pid);
            if (entries.length > 0) {
              const prt = existingPartners.find((p) => p.id === pid);
              const sid = pid === "hezi" ? globalSeasonId : prt?.gpConfig?.seasonId || "2026-T1";
              const seasonEntries = entries.filter((h) => (h.seasonId || "2026-T1") === sid);
              let sum = Math.max(
                0,
                seasonEntries.reduce((acc, h) => acc + (Number(h.amount) || 0), 0),
              );
              if (pid === "hezi" && sid === "2026-T1") {
                const legacyGp = Number(prev.gp ?? u.gp ?? 0);
                const hasNegative = seasonEntries.some((h) => Number(h.amount) < 0);
                if (!hasNegative && legacyGp > sum) sum = legacyGp;
              }
              mergedGpByPartner[pid] = sum;
            }
          }
        } else if (mergedGpByPartner["hezi"] === undefined && (prev.gp ?? u.gp)) {
          mergedGpByPartner["hezi"] = Math.max(0, Number(prev.gp ?? u.gp ?? 0));
        }

        const allowAdminOverride = Boolean((hezi as any)._allowAdminBasePartnerOverride);
        return {
          ...u,
          senha: u.senha ?? prev.senha,
          verificationCode: u.verificationCode ?? prev.verificationCode,
          resetCode: u.resetCode ?? prev.resetCode,
          email: u.email ?? prev.email,
          wpp: u.wpp ?? prev.wpp,
          dataNascimento: u.dataNascimento ?? prev.dataNascimento,
          instagram: u.instagram ?? prev.instagram,
          nota: u.nota ?? prev.nota,
          autorizacaoImagem: u.autorizacaoImagem ?? prev.autorizacaoImagem,
          autorizacaoImagemData: u.autorizacaoImagemData ?? prev.autorizacaoImagemData,
          evalDraft: u.evalDraft ?? prev.evalDraft,
          basePartnerId: allowAdminOverride
            ? u.basePartnerId && String(u.basePartnerId).trim()
              ? String(u.basePartnerId).trim()
              : undefined
            : prev.basePartnerId,
          base_partner_id: allowAdminOverride
            ? u.base_partner_id && String(u.base_partner_id).trim()
              ? String(u.base_partner_id).trim()
              : undefined
            : prev.base_partner_id,
          managedPartnerId: allowAdminOverride
            ? u.managedPartnerId && String(u.managedPartnerId).trim()
              ? String(u.managedPartnerId).trim()
              : undefined
            : prev.managedPartnerId,
          enrollment_status: allowAdminOverride ? u.enrollment_status : prev.enrollment_status,
          gpHistory: mergedGpHistory.length > 0 ? mergedGpHistory : u.gpHistory,
          claimedRewards: mergedClaimed.length > 0 ? mergedClaimed : u.claimedRewards,
          gpByPartner: mergedGpByPartner,
          gp: mergedGpByPartner["hezi"] ?? u.gp ?? prev.gp ?? 0,
        };
      });

      if (!(hezi as any).globalPassConfig && existingState?.payload?.globalPassConfig) {
        (hezi as any).globalPassConfig = existingState.payload.globalPassConfig;
      }

      const incomingIds = new Set(mergedUsers.map((u) => u.id));
      for (const eu of existingUsers) {
        if (!incomingIds.has(eu.id) && !deletedSet.has(eu.id)) {
          mergedUsers.push(eu);
        }
      }

      const existingBillingLogs = Array.isArray(existingState?.payload?.billingLogs)
        ? existingState.payload.billingLogs
        : [];
      const incomingBillingLogs = Array.isArray((hezi as any).billingLogs)
        ? (hezi as any).billingLogs
        : [];
      const billingMap = new Map<string, any>();
      for (const b of existingBillingLogs) {
        if (b && b.id) billingMap.set(b.id, b);
      }
      for (const b of incomingBillingLogs) {
        if (b && b.id) billingMap.set(b.id, b);
      }
      (hezi as any).billingLogs = Array.from(billingMap.values());

      const existingHpLedger = Array.isArray(existingState?.payload?.hpLedger)
        ? existingState.payload.hpLedger
        : [];
      const incomingHpLedger = Array.isArray((hezi as any).hpLedger)
        ? (hezi as any).hpLedger
        : [];
      const hpLedgerMap = new Map<string, any>();
      for (const h of existingHpLedger) {
        if (h && h.id) hpLedgerMap.set(h.id, h);
      }
      for (const h of incomingHpLedger) {
        if (!h || !h.id) continue;
        const prevH = hpLedgerMap.get(h.id);
        if (prevH && prevH.status === "revoked") {
          hpLedgerMap.set(h.id, prevH);
        } else {
          hpLedgerMap.set(h.id, h);
        }
      }
      (hezi as any).hpLedger = Array.from(hpLedgerMap.values());
    } catch {
      /* segue com mergedUsers */
    }

    const { _allowAdminBasePartnerOverride: _ignoredFlag, ...cleanHezi } = hezi as any;
    const safePayload = {
      ...cleanHezi,
      users: mergedUsers,
    };

    // Snapshot na tabela hezi_platform_state
    const { error: stateErr } = await sb.from("hezi_platform_state").upsert(
      {
        id: 1,
        payload: safePayload,
        updated_at: updatedAt,
      },
      { onConflict: "id" },
    );
    if (stateErr) {
      console.warn("[Supabase] Erro ao gravar hezi_platform_state:", stateErr.message);
    }

    // 2. Salva usuários na tabela relacional hezi_users (apenas deleta os explicitamente excluídos)
    if (deletedSet.size > 0) {
      await sb.from("hezi_users").delete().in("id", Array.from(deletedSet));
    }

    if (mergedUsers.length > 0) {
      for (const u of mergedUsers) {
        const row = {
          id: u.id,
          tipo: u.tipo,
          nome: u.nome,
          username: u.username || null,
          apelido: u.apelido || null,
          email: u.email || null,
          senha: u.senha || null,
          data_nascimento: u.dataNascimento || null,
          instagram: u.instagram || null,
          pos: u.pos || "Armador",
          status_mensalidade: u.st || "ativo",
          hp: u.hp || 0,
          ofensiva: u.of || 0,
          foto: u.foto || null,
          avatar_icon: u.avatarIcon || null,
          whatsapp: u.wpp || null,
          sub_overalls: u.sub || null,
          nano_attempts: u.r || null,
          badges: u.bd || null,
          last_eval_date: u.ev?.d || null,
          last_eval_cycle: u.ev?.c || null,
          nota_tecnica: u.nota || "",
          email_verified: Boolean(u.emailVerified ?? true),
          verification_code: u.verificationCode || null,
          reset_code: u.resetCode || null,
          autorizacao_imagem: Boolean(u.autorizacaoImagem ?? true),
          autorizacao_imagem_data: u.autorizacaoImagemData || null,
        };

        const { error: uErr } = await sb.from("hezi_users").upsert(row, { onConflict: "id" });
        if (uErr) {
          console.warn("[Supabase] Erro ao gravar usuário:", u.nome, uErr.message);
        }
      }
    }

    // 3. Salva eventos na tabela hezi_events
    if (hezi.evs && Array.isArray(hezi.evs)) {
      for (const e of hezi.evs) {
        const evRow = {
          id: e.id,
          titulo: e.t,
          tipo: e.tp || "Pelada",
          quando: e.q,
          local: e.l,
          regras: e.r,
          ao_vivo_agora: Boolean(e.aoVivoAgora),
          ativo: true,
        };
        await sb.from("hezi_events").upsert(evRow, { onConflict: "id" });
      }
    }

    return true;
  } catch (err) {
    console.warn("[Supabase] saveHeziToSupabase falhou:", (err as Error).message);
    return false;
  }
}

/**
 * Salva o estado do totem Court Master no Supabase.
 */
export async function savePeladaToSupabase(
  pelada: Record<string, unknown>,
  updatedAt: number,
): Promise<boolean> {
  const sb = getSupabase();
  try {
    await sb.from("court_master_state").upsert(
      {
        id: 1,
        payload: pelada,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "id" },
    );
    return true;
  } catch (err) {
    console.warn("[Supabase] savePeladaToSupabase falhou:", (err as Error).message);
    return false;
  }
}

/**
 * Lê o estado completo do Supabase direto na nuvem.
 */
export async function loadFullSyncStateFromSupabase(): Promise<{
  pelada: Record<string, unknown> | null;
  peladaUpdatedAt: number;
  hezi: {
    lastModified?: number;
    users?: HeziUser[];
    evs?: HeziEventItem[];
    notifications?: HeziNotification[];
  } | null;
  heziUpdatedAt: number;
} | null> {
  const sb = getSupabase();
  try {
    // 1. Lê Court Master state
    let pelada: Record<string, unknown> | null = null;
    let peladaUpdatedAt = 0;
    const { data: cmRows } = await sb.from("court_master_state").select("*").eq("id", 1);
    if (cmRows && cmRows.length > 0) {
      pelada = cmRows[0].payload as Record<string, unknown>;
      peladaUpdatedAt = new Date(cmRows[0].updated_at).getTime() || 0;
    }

    // 2. Lê Hezi Platform state
    let hezi: {
      lastModified?: number;
      users?: HeziUser[];
      evs?: HeziEventItem[];
      notifications?: HeziNotification[];
    } | null = null;
    let heziUpdatedAt = 0;

    const { data: stateRows } = await sb.from("hezi_platform_state").select("*").eq("id", 1);
    if (stateRows && stateRows.length > 0 && stateRows[0].payload) {
      hezi = stateRows[0].payload;
      heziUpdatedAt = Number(stateRows[0].updated_at || 0);
    }

    // Se o state não continha usuários ou eventos, carrega das tabelas relacionais
    if (!hezi || !hezi.users || hezi.users.length === 0) {
      const { data: uRows } = await sb.from("hezi_users").select("*").order("id", { ascending: true });
      const { data: eRows } = await sb.from("hezi_events").select("*").eq("ativo", true).order("id", { ascending: true });
      const { data: nRows } = await sb.from("hezi_notifications").select("*").order("created_at", { ascending: false }).limit(100);

      if ((uRows && uRows.length > 0) || (eRows && eRows.length > 0)) {
        const users: HeziUser[] = (uRows || []).map((r: any) => ({
          id: Number(r.id),
          tipo: r.tipo,
          nome: r.nome,
          username: r.username || undefined,
          apelido: r.apelido || undefined,
          email: r.email || undefined,
          senha: r.senha || undefined,
          emailVerified: Boolean(r.email_verified),
          verificationCode: r.verification_code || undefined,
          resetCode: r.reset_code || undefined,
          resetCodeExpiresAt: r.reset_code_expires_at ? Number(r.reset_code_expires_at) : undefined,
          dataNascimento: r.data_nascimento || undefined,
          instagram: r.instagram || undefined,
          pos: r.pos || "Armador",
          st: r.status_mensalidade || "ativo",
          hp: Number(r.hp || 0),
          gp: Number(r.gp || 0),
          gpHistory: Array.isArray(r.gp_history) ? r.gp_history : undefined,
          hpHistory: Array.isArray(r.hp_history) ? r.hp_history : undefined,
          evalHistory: Array.isArray(r.eval_history) ? r.eval_history : undefined,
          evalDraft: r.eval_draft || undefined,
          isModerator: r.is_moderator !== undefined && r.is_moderator !== null ? Boolean(r.is_moderator) : undefined,
          dominantHand: r.dominant_hand || undefined,
          of: Number(r.ofensiva || 0),
          foto: r.foto || undefined,
          avatarIcon: r.avatar_icon || undefined,
          wpp: r.whatsapp || undefined,
          sub: r.sub_overalls || undefined,
          r: r.nano_attempts || undefined,
          bd: r.badges || undefined,
          ev: r.last_eval_date ? { d: r.last_eval_date, c: r.last_eval_cycle || "Mensal" } : null,
          nota: r.nota_tecnica || "",
          autorizacaoImagem: r.autorizacao_imagem !== null ? Boolean(r.autorizacao_imagem) : undefined,
          autorizacaoImagemData: r.autorizacao_imagem_data || undefined,
        }));

        const evs: HeziEventItem[] = (eRows || []).map((r: any) => ({
          id: Number(r.id),
          t: r.titulo,
          tp: r.tipo || "Pelada",
          q: r.quando,
          l: r.local,
          r: r.regras,
          f: [],
          rewardedUids: [],
          aoVivoAgora: Boolean(r.ao_vivo_agora),
        }));

        const notifications: HeziNotification[] = (nRows || []).map((r: any) => ({
          id: r.id,
          type: r.type,
          fromUserId: Number(r.from_user_id),
          fromUserName: r.from_user_name,
          toUserId: r.to_user_id ? Number(r.to_user_id) : undefined,
          toUserName: r.to_user_name || undefined,
          eventId: r.event_id ? Number(r.event_id) : undefined,
          eventTitle: r.event_title || undefined,
          createdAt: Number(r.created_at || Date.now()),
          timeLabel: r.time_label || "",
          status: r.status,
        }));

        const ts = Date.now();
        heziUpdatedAt = ts;
        hezi = {
          lastModified: ts,
          users,
          evs,
          notifications,
        };
      }
    }

    return {
      pelada,
      peladaUpdatedAt,
      hezi,
      heziUpdatedAt,
    };
  } catch (err) {
    console.warn("[Supabase] loadFullSyncStateFromSupabase falhou:", (err as Error).message);
    return null;
  }
}

export async function upsertSingleUserInSupabase(
  user: HeziUser,
  allowAdminBasePartnerOverride = false,
): Promise<boolean> {
  const state = await loadFullSyncStateFromSupabase();
  const existingUsers: HeziUser[] = Array.isArray(state?.hezi?.users)
    ? state.hezi.users
    : [];
  const prev = existingUsers.find((u) => u.id === user.id);
  const cleanOpt = (v: unknown) =>
    typeof v === "string" && v.trim().length > 0 ? v.trim() : undefined;
  const normalizedUser: HeziUser =
    !prev || allowAdminBasePartnerOverride
      ? {
          ...user,
          basePartnerId: cleanOpt(user.basePartnerId),
          base_partner_id: cleanOpt(user.base_partner_id),
          managedPartnerId: cleanOpt(user.managedPartnerId),
        }
      : user;
  const nextUsers = prev
    ? existingUsers.map((u) => (u.id === normalizedUser.id ? normalizedUser : u))
    : [...existingUsers, normalizedUser];
  const ts = Date.now();
  return saveHeziToSupabase(
    {
      ...(state?.hezi || {}),
      lastModified: ts,
      users: nextUsers,
      _allowAdminBasePartnerOverride: allowAdminBasePartnerOverride,
    } as any,
    ts,
  );
}

export async function deleteSingleUserInSupabase(userId: number): Promise<boolean> {
  const state = await loadFullSyncStateFromSupabase();
  const existingUsers: HeziUser[] = Array.isArray(state?.hezi?.users)
    ? state.hezi.users
    : [];
  const nextUsers = existingUsers.filter((u) => u.id !== userId);
  const ts = Date.now();
  return saveHeziToSupabase(
    {
      ...(state?.hezi || {}),
      lastModified: ts,
      users: nextUsers,
      deletedUserIds: [userId],
    },
    ts,
  );
}

export async function mutateEventQueueInSupabase(
  eventId: number,
  userId: number,
  action: "join" | "leave",
): Promise<HeziEventItem | null> {
  const state = await loadFullSyncStateFromSupabase();
  const evs: HeziEventItem[] = Array.isArray(state?.hezi?.evs)
    ? state.hezi.evs
    : [];
  let updatedEvent: HeziEventItem | null = null;
  const nextEvs = evs.map((ev) => {
    if (ev.id !== eventId) return ev;
    const queue = Array.isArray(ev.f) ? [...ev.f] : [];
    const nextQueue =
      action === "join"
        ? queue.includes(userId)
          ? queue
          : [...queue, userId]
        : queue.filter((id) => id !== userId);
    updatedEvent = { ...ev, f: nextQueue };
    return updatedEvent;
  });
  if (!updatedEvent) return null;
  const ts = Date.now();
  await saveHeziToSupabase(
    {
      ...(state?.hezi || {}),
      lastModified: ts,
      evs: nextEvs,
    },
    ts,
  );
  return updatedEvent;
}

export async function resetPeladaInSupabase(): Promise<boolean> {
  const ts = Date.now();
  return savePeladaToSupabase(
    {
      players: {},
      teams: {},
      queue: [],
      waitingChampion: null,
      court: {
        teamAId: null,
        teamBId: null,
        scoreA: 0,
        scoreB: 0,
        runningSince: null,
        elapsedBeforePauseMs: 0,
        inSuddenDeath: false,
        suddenDeathUsed: false,
      },
      teamStats: {},
      actionLog: [],
      lastModified: ts,
    },
    ts,
  );
}
