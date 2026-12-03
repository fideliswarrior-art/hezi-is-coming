import "./lib/error-capture";

import { consumeLastCapturedError } from "./lib/error-capture";
import { renderErrorPage } from "./lib/error-page";
import {
  loadFullSyncStateFromDb,
  saveHeziStateToDb,
  savePeladaStateToDb,
  getDbStatusSummary,
  resetDbToFactorySeed,
  appendBillingLog,
  getBillingSummary,
} from "./lib/db/sqlite";
import {
  saveHeziToSupabase,
  savePeladaToSupabase,
  loadFullSyncStateFromSupabase,
  upsertSingleUserInSupabase,
  deleteSingleUserInSupabase,
  mutateEventQueueInSupabase,
  resetPeladaInSupabase,
} from "./lib/db/supabase";
import { hashPassword, isPasswordHashed, verifyPassword } from "./lib/hezi/security";
import {
  buildDefaultGpConfig,
  computeServerOvrEvaluation,
  computeServerOvrV2Evaluation,
  type OvrV2Raw,
  type OvrV2MissPattern,
  getBrazilDateKey,
  getUserHpFromLedger,
  getUserSeasonGp,
  hasConfirmedTrainingCheckinToday,
  normalizeWhatsapp11,
  parseEventDurationDays,
  PASS,
  recomputeGpByPartner,
  type HeziUser,
  type HeziEventItem,
  type HeziHpLedgerEntry,
  type HeziNotification,
  type BillingActivityLog,
} from "./lib/hezi/store";
import { HP_TABLE, downgradeTierOneStep } from "./features/partners/constants/hpTable";

interface SessionTokenPayload {
  sid: string | number;
  role: string;
  partnerId?: string;
  exp: number;
}

function getSessionFromRequest(request: Request): SessionTokenPayload | null {
  const cookieHeader = request.headers.get("cookie") || "";
  const match = cookieHeader.match(/(?:^|;\s*)hezi_session=([^;]+)/);
  if (!match || !match[1]) return null;
  try {
    const decoded = Buffer.from(match[1], "base64url").toString("utf8");
    const parsed = JSON.parse(decoded) as SessionTokenPayload;
    if (!parsed || typeof parsed.exp !== "number" || Date.now() > parsed.exp) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function sanitizeSyncPayload(payload: any, session: SessionTokenPayload | null = null) {
  if (!payload || !payload.hezi) return payload;

  const isGlobalStaff =
    session?.role === "admin" || session?.role === "professor";
  const isPartner = session?.role === "partner" && Boolean(session.partnerId);
  const evs: any[] = Array.isArray(payload.hezi.evs) ? payload.hezi.evs : [];

  const partnerEventUserIds = new Set<number>();
  const partnerEventIds = new Set<number>();
  if (isPartner && session?.partnerId) {
    for (const ev of evs) {
      if (ev && ev.partnerId === session.partnerId) {
        if (typeof ev.id === "number") partnerEventIds.add(ev.id);
        if (Array.isArray(ev.f)) {
          for (const uid of ev.f) partnerEventUserIds.add(Number(uid));
        }
      }
    }
  }

  const sanitizedUsers = Array.isArray(payload.hezi.users)
    ? payload.hezi.users.map((u: any) => {
        const {
          senha: _s,
          verificationCode: _v,
          resetCode: _r,
          resetCodeExpiresAt: _re,
          ...withoutSecrets
        } = u;

        const isSelf =
          typeof session?.sid === "number" && Number(u.id) === session.sid;
        const isPartnerAthlete =
          isPartner &&
          session?.partnerId &&
          (u.basePartnerId === session.partnerId ||
            partnerEventUserIds.has(Number(u.id)));

        if (isGlobalStaff || isSelf) {
          return withoutSecrets;
        }

        if (isPartnerAthlete && session?.partnerId) {
          const pid = session.partnerId;
          const heziGp = Number(u.gpByPartner?.["hezi"] ?? u.gp ?? 0);
          const scopedGpByPartner: Record<string, number> = { hezi: heziGp };
          if (u.gpByPartner && typeof u.gpByPartner[pid] === "number") {
            scopedGpByPartner[pid] = u.gpByPartner[pid];
          }
          const scopedHistory = Array.isArray(u.gpHistory)
            ? u.gpHistory.filter(
                (h: any) => (h.partnerId || "hezi") === pid || (h.partnerId || "hezi") === "hezi",
              )
            : undefined;
          return {
            ...withoutSecrets,
            gpByPartner: scopedGpByPartner,
            gpHistory: scopedHistory,
          };
        }

        // LGPD: strip PII, training gpHistory, and project gpByPartner for visitors/other users/other partners
        const {
          email: _em,
          wpp: _w,
          dataNascimento: _dn,
          instagram: _ig,
          nota: _nt,
          autorizacaoImagem: _ai,
          autorizacaoImagemData: _aid,
          evalDraft: _ed,
          gpHistory: _gh,
          gpByPartner: _gbp,
          ...publicSafeUser
        } = withoutSecrets;
        const publicHeziGp = Number(u.gpByPartner?.["hezi"] ?? u.gp ?? 0);
        return {
          ...publicSafeUser,
          gpByPartner: { hezi: publicHeziGp },
        };
      })
    : payload.hezi.users;

  const rawNotifs: any[] = Array.isArray(payload.hezi.notifications)
    ? payload.hezi.notifications
    : [];
  const sanitizedNotifs = isGlobalStaff
    ? rawNotifs
    : isPartner
      ? rawNotifs.filter(
          (n) =>
            !n.eventId ||
            partnerEventIds.has(Number(n.eventId)) ||
            n.toUserId === session?.sid ||
            n.fromUserId === session?.sid,
        )
      : typeof session?.sid === "number"
        ? rawNotifs.filter(
            (n) =>
              n.toUserId === session.sid || n.fromUserId === session.sid,
          )
        : [];

  const { billingLogs: _bl, ...restHezi } = payload.hezi;

  return {
    ...payload,
    hezi: {
      ...restHezi,
      users: sanitizedUsers,
      notifications: sanitizedNotifs,
    },
  };
}

type ServerEntry = {
  fetch: (
    request: Request,
    env: unknown,
    ctx: unknown,
  ) => Promise<Response> | Response;
};

let serverEntryPromise: Promise<ServerEntry> | undefined;

interface SyncPayloadBody {
  pelada?: Record<string, unknown> | null;
  peladaUpdatedAt?: number;
  hezi?: {
    lastModified?: number;
    users?: HeziUser[];
    evs?: HeziEventItem[];
    notifications?: HeziNotification[];
  } | null;
  heziUpdatedAt?: number;
}

interface AuthEmailPayload {
  action: "send_verification" | "send_password_reset";
  email: string;
  nome?: string;
  username?: string;
  code: string;
}

async function sendTransactionalEmail(payload: AuthEmailPayload): Promise<{
  ok: boolean;
  deliveredVia: "resend" | "instant_preview";
}> {
  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail =
    process.env.HEZI_EMAIL_FROM || "HEZI FAM <contato@hezi.com.br>";

  const isVerify = payload.action === "send_verification";
  const subject = isVerify
    ? `Código de ativação da sua conta HEZI FAM: ${payload.code}`
    : `Recuperação de senha HEZI FAM: código ${payload.code}`;

  const html = `
    <div style="font-family: sans-serif; max-width: 480px; margin: 0 auto; background: #111317; color: #ffffff; padding: 28px; border-radius: 16px;">
      <h2 style="color: #FF5400; margin-top: 0;">HEZI FAM — Moving the game.</h2>
      <p style="font-size: 15px; line-height: 1.5;">Olá${payload.nome ? `, <strong>${payload.nome}</strong>` : ""}!</p>
      <p style="font-size: 14px; color: #D1D5DB; line-height: 1.5;">
        ${
          isVerify
            ? "Use o código de confirmação abaixo para ativar sua conta oficial na plataforma HEZI FAM:"
            : "Recebemos uma solicitação para redefinir a senha da sua conta HEZI FAM. Use o código abaixo para criar sua nova senha:"
        }
      </p>
      <div style="background: #1F242D; border: 2px solid #FF5400; border-radius: 12px; padding: 16px; text-align: center; margin: 20px 0;">
        <span style="font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #ffffff;">${payload.code}</span>
      </div>
      <p style="font-size: 12px; color: #9CA3AF;">
        Suporte oficial WhatsApp HEZI
      </p>
    </div>
  `;

  if (apiKey) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [payload.email],
          subject,
          html,
        }),
      });
      if (res.ok) {
        return { ok: true, deliveredVia: "resend" };
      }
    } catch {
      // Fallback to instant preview if email provider fails
    }
  }

  return { ok: true, deliveredVia: "instant_preview" };
}

async function getServerEntry(): Promise<ServerEntry> {
  if (!serverEntryPromise) {
    serverEntryPromise = import("@tanstack/react-start/server-entry").then(
      (m) => (m.default ?? m) as ServerEntry,
    );
  }
  return serverEntryPromise;
}

// h3 swallows in-handler throws into a normal 500 Response with body
// {"unhandled":true,"message":"HTTPError"} — try/catch alone never fires for those.
async function normalizeCatastrophicSsrResponse(
  response: Response,
): Promise<Response> {
  if (response.status < 500) return response;
  const contentType = response.headers.get("content-type") ?? "";
  if (!contentType.includes("application/json")) return response;

  const body = await response.clone().text();
  if (!isH3SwallowedErrorBody(body)) return response;

  console.error(
    consumeLastCapturedError() ??
      new Error(`h3 swallowed SSR error: ${body}`),
  );
  return new Response(renderErrorPage(), {
    status: 500,
    headers: { "content-type": "text/html; charset=utf-8" },
  });
}

function isH3SwallowedErrorBody(body: string): boolean {
  try {
    const payload = JSON.parse(body) as {
      unhandled?: unknown;
      message?: unknown;
    };
    return payload.unhandled === true && payload.message === "HTTPError";
  } catch {
    return false;
  }
}

export default {
  async fetch(request: Request, env: unknown, ctx: unknown) {
    try {
      const url = new URL(request.url);

      // 1. Real-time Sync Endpoint backed by Supabase Cloud (Primary) & SQLite Cache
      if (url.pathname === "/api/hezi-sync") {
        if (request.method === "GET") {
          let current: any = null;
          try {
            current = await loadFullSyncStateFromSupabase();
          } catch {
            /* fallback to sqlite */
          }

          if (!current || !current.hezi) {
            current = loadFullSyncStateFromDb();
          } else {
            // Mantem o SQLite/memoria aquecido com o estado oficial do Supabase
            if (current.hezi && current.heziUpdatedAt > 0) {
              saveHeziStateToDb(current.hezi, current.heziUpdatedAt);
            }
            if (current.pelada && current.peladaUpdatedAt > 0) {
              savePeladaStateToDb(current.pelada, current.peladaUpdatedAt);
            }
          }

          const session = getSessionFromRequest(request);
          return new Response(JSON.stringify(sanitizeSyncPayload(current, session)), {
            status: 200,
            headers: {
              "content-type": "application/json",
              "cache-control": "no-store",
            },
          });
        }

        if (request.method === "POST") {
          const session = getSessionFromRequest(request);
          const body = (await request.json()) as SyncPayloadBody;

          if (body.pelada && typeof body.peladaUpdatedAt === "number") {
            savePeladaStateToDb(body.pelada, body.peladaUpdatedAt);
            await savePeladaToSupabase(body.pelada, body.peladaUpdatedAt);
          }

          if (body.hezi && typeof body.heziUpdatedAt === "number") {
            let filteredHezi = body.hezi;
            if (Array.isArray(body.hezi.users)) {
              let existingState: any = null;
              try {
                existingState = await loadFullSyncStateFromSupabase();
              } catch {
                /* fallback */
              }
              if (!existingState?.hezi) existingState = loadFullSyncStateFromDb();
              const existingUsers: HeziUser[] = Array.isArray(existingState?.hezi?.users)
                ? existingState.hezi.users
                : [];
              const existingIds = new Set(existingUsers.map((u) => u.id));
              const emailOwner = new Map<string, number>();
              for (const eu of existingUsers) {
                const em = (eu.email || "").trim().toLowerCase();
                if (em) emailOwner.set(em, eu.id);
              }
              const dedupUsers = (body.hezi.users as HeziUser[]).filter((u) => {
                if (existingIds.has(u.id)) return true;
                const em = (u.email || "").trim().toLowerCase();
                if (em && emailOwner.has(em) && emailOwner.get(em) !== u.id) {
                  return false;
                }
                if (em) emailOwner.set(em, u.id);
                return true;
              });
              filteredHezi = { ...body.hezi, users: dedupUsers };
            }
            const heziPayload: any = {
              ...filteredHezi,
              _allowAdminBasePartnerOverride: session?.role === "admin",
            };
            saveHeziStateToDb(heziPayload, body.heziUpdatedAt);
            await saveHeziToSupabase(heziPayload, body.heziUpdatedAt);
          }

          let updated: any = null;
          try {
            updated = await loadFullSyncStateFromSupabase();
          } catch {
            /* fallback */
          }
          if (!updated || !updated.hezi) {
            updated = loadFullSyncStateFromDb();
          }

          // Auto-reivindicação de HP pendentes por WhatsApp (11 dígitos)
          if (
            updated?.hezi &&
            Array.isArray(updated.hezi.hpLedger) &&
            Array.isArray(updated.hezi.users)
          ) {
            const ledger: HeziHpLedgerEntry[] = updated.hezi.hpLedger;
            const pendingEntries = ledger.filter(
              (e) => e.status === "active" && !e.userId && e.pendingWhatsapp,
            );
            if (pendingEntries.length > 0) {
              const wppMap = new Map<string, HeziUser>();
              for (const u of updated.hezi.users as HeziUser[]) {
                const nw = normalizeWhatsapp11(u.wpp);
                if (nw.length >= 8) wppMap.set(nw, u);
              }
              let claimedAny = false;
              const nextLedger = ledger.map((e) => {
                if (e.status === "active" && !e.userId && e.pendingWhatsapp) {
                  const nw = normalizeWhatsapp11(e.pendingWhatsapp);
                  const matched = nw ? wppMap.get(nw) : undefined;
                  if (matched) {
                    claimedAny = true;
                    return { ...e, userId: matched.id, pendingWhatsapp: undefined };
                  }
                }
                return e;
              });
              if (claimedAny) {
                const nowTs = Date.now();
                const nextUsers = (updated.hezi.users as HeziUser[]).map((u) => ({
                  ...u,
                  hp: getUserHpFromLedger(u, nextLedger),
                }));
                const patchedHezi = {
                  ...updated.hezi,
                  users: nextUsers,
                  hpLedger: nextLedger,
                  lastModified: nowTs,
                };
                saveHeziStateToDb(patchedHezi, nowTs);
                await saveHeziToSupabase(patchedHezi, nowTs);
                updated = { ...updated, hezi: patchedHezi, heziUpdatedAt: nowTs };
              }
            }
          }

          return new Response(JSON.stringify(sanitizeSyncPayload(updated, session)), {
            status: 200,
            headers: {
              "content-type": "application/json",
              "cache-control": "no-store",
            },
          });
        }
      }

      // 2. Database Inspector & Admin Management Endpoint (/api/hezi-db)
      if (url.pathname === "/api/hezi-db") {
        if (request.method === "GET") {
          const summary: any = getDbStatusSummary();
          try {
            const remote = await loadFullSyncStateFromSupabase();
            if (remote?.hezi) {
              const u = Array.isArray(remote.hezi.users) ? remote.hezi.users : [];
              const evs = Array.isArray(remote.hezi.evs) ? remote.hezi.evs : [];
              const totalQueue = evs.reduce((acc: number, e: any) => acc + (Array.isArray(e.f) ? e.f.length : 0), 0);
              summary.usersCount = u.length;
              summary.alunosCount = u.filter((x: any) => x.tipo === "aluno").length;
              summary.jogadoresCount = u.filter((x: any) => x.tipo !== "aluno").length;
              summary.eventsCount = evs.length;
              summary.queueCount = totalQueue;
            }
          } catch {
            /* fallback para summary local */
          }
          return new Response(JSON.stringify(summary), {
            status: 200,
            headers: {
              "content-type": "application/json",
              "cache-control": "no-store",
            },
          });
        }

        if (request.method === "POST") {
          return new Response(
            JSON.stringify({ error: "Ação desativada por segurança em produção." }),
            { status: 403, headers: { "content-type": "application/json" } },
          );
        }
      }

      // 3. Transactional Email Endpoint for Account Activation & Password Reset (/api/hezi-auth)
      if (url.pathname === "/api/hezi-auth" && request.method === "POST") {
        const body = (await request.json()) as AuthEmailPayload;
        const result = await sendTransactionalEmail(body);
        return new Response(JSON.stringify(result), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
          },
        });
      }

      const readSessionCookie = (req: Request): { sid: string | number; role: string; exp: number } | null => {
        try {
          const cookieHeader = req.headers.get("cookie") || "";
          const match = cookieHeader.match(/(?:^|;\s*)hezi_session=([^;]+)/);
          if (!match) return null;
          const parsed = JSON.parse(Buffer.from(match[1], "base64url").toString("utf8"));
          if (!parsed || typeof parsed.exp !== "number" || parsed.exp < Date.now()) return null;
          return parsed;
        } catch {
          return null;
        }
      };

      // 4. Granular Entity Endpoints (/api/hezi/*)
      if (url.pathname === "/api/hezi/users/upsert" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        const { user } = (await request.json()) as { user: any };
        if (!user?.id) {
          return new Response(JSON.stringify({ ok: false, error: "missing_user" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();
        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const existingUser = usersList.find((x) => x.id === user.id);

        const isAdmin = session?.role === "admin";
        const isGlobalStaff = isAdmin || session?.role === "professor";
        const isSelf = typeof session?.sid === "number" && session.sid === user.id;

        if (existingUser && !isGlobalStaff && !isSelf) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const rawIncomingSenha =
          typeof user.senha === "string" && user.senha.trim().length > 0
            ? user.senha.trim()
            : undefined;
        const resolvedSenha = rawIncomingSenha
          ? isPasswordHashed(rawIncomingSenha)
            ? rawIncomingSenha
            : await hashPassword(rawIncomingSenha)
          : existingUser?.senha;

        // Append-only merge de claimedRewards, gpHistory e gpByPartner mesmo para Admin
        const mergedClaimedRewards = (() => {
          const map = new Map<string, any>();
          for (const item of Array.isArray(user.claimedRewards) ? user.claimedRewards : []) {
            if (item?.id) map.set(item.id, item);
          }
          for (const item of existingUser?.claimedRewards || []) {
            if (item?.id && !map.has(item.id)) map.set(item.id, item);
          }
          return Array.from(map.values());
        })();
        const mergedGpHistory = (() => {
          const map = new Map<string, any>();
          for (const item of Array.isArray(user.gpHistory) ? user.gpHistory : []) {
            if (item?.id) map.set(item.id, item);
          }
          for (const item of existingUser?.gpHistory || []) {
            if (item?.id && !map.has(item.id)) map.set(item.id, item);
          }
          return Array.from(map.values());
        })();
        const mergedGpByPartner = (() => {
          const out: Record<string, number> = {
            ...(existingUser?.gpByPartner || {}),
          };
          if (user.gpByPartner && typeof user.gpByPartner === "object") {
            for (const [k, val] of Object.entries(user.gpByPartner as Record<string, number>)) {
              out[k] = Math.max(out[k] ?? 0, typeof val === "number" ? val : 0);
            }
          }
          return out;
        })();

        const safeUserPayload = !isAdmin
          ? existingUser
            ? {
                ...user,
                senha: resolvedSenha,
                isModerator: existingUser.isModerator,
                managedPartnerId: existingUser.managedPartnerId,
                basePartnerId: existingUser.basePartnerId,
                base_partner_id: existingUser.base_partner_id,
                enrollment_status: existingUser.enrollment_status,
                st: existingUser.st,
                hp: existingUser.hp,
                ovr: (existingUser as any).ovr,
                sub: existingUser.sub,
                bd: existingUser.bd,
                r: existingUser.r,
                ev: existingUser.ev,
                evalHistory: existingUser.evalHistory,
                evalDraft: existingUser.evalDraft,
                gp: existingUser.gp,
                gpByPartner: existingUser.gpByPartner,
                gpHistory: existingUser.gpHistory,
                claimedRewards: existingUser.claimedRewards,
              }
            : {
                ...user,
                senha: resolvedSenha,
                isModerator: false,
                managedPartnerId: undefined,
                basePartnerId: undefined,
                base_partner_id: undefined,
                enrollment_status: "none",
                st: user.tipo === "aluno" ? "pendente" : user.st,
                hp: 0,
              }
          : existingUser
            ? {
                ...user,
                senha: resolvedSenha,
                claimedRewards:
                  mergedClaimedRewards.length > 0 ? mergedClaimedRewards : user.claimedRewards,
                gpHistory: mergedGpHistory.length > 0 ? mergedGpHistory : user.gpHistory,
                gpByPartner:
                  Object.keys(mergedGpByPartner).length > 0
                    ? mergedGpByPartner
                    : user.gpByPartner,
              }
            : {
                ...user,
                senha: resolvedSenha,
              };

        const normWpp = normalizeWhatsapp11(safeUserPayload.wpp);
        if (normWpp.length >= 10) {
          const conflict = usersList.find(
            (other) => other.id !== safeUserPayload.id && normalizeWhatsapp11(other.wpp) === normWpp,
          );
          if (conflict && !isAdmin) {
            return new Response(
              JSON.stringify({ ok: false, error: "duplicate_whatsapp" }),
              {
                status: 409,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              },
            );
          }

          if (!conflict) {
            const ledger: HeziHpLedgerEntry[] = Array.isArray(current?.hezi?.hpLedger)
              ? current.hezi.hpLedger
              : [];
            const hasPending = ledger.some(
              (e) =>
                e.status === "active" &&
                !e.userId &&
                normalizeWhatsapp11(e.pendingWhatsapp) === normWpp,
            );
            if (hasPending) {
              const nowTs = Date.now();
              const nextLedger = ledger.map((e) =>
                e.status === "active" &&
                !e.userId &&
                normalizeWhatsapp11(e.pendingWhatsapp) === normWpp
                  ? { ...e, userId: safeUserPayload.id, pendingWhatsapp: undefined }
                  : e,
              );
              const mergedUser = {
                ...safeUserPayload,
                hp: getUserHpFromLedger(safeUserPayload, nextLedger),
              };
              const nextUsers = existingUser
                ? usersList.map((x) => (x.id === safeUserPayload.id ? mergedUser : x))
                : [...usersList, mergedUser];
              const nextHezi: any = {
                ...current.hezi,
                users: nextUsers,
                hpLedger: nextLedger,
                lastModified: nowTs,
                _allowAdminBasePartnerOverride: isAdmin,
              };
              saveHeziStateToDb(nextHezi, nowTs);
              await saveHeziToSupabase(nextHezi, nowTs);
              await upsertSingleUserInSupabase(mergedUser, isAdmin);
              const { senha: _omit, ...publicMergedUser } = mergedUser as any;
              return new Response(JSON.stringify({ ok: true, user: publicMergedUser }), {
                status: 200,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              });
            }
          }
        }

        const nowTs = Date.now();
        const nextUsers = existingUser
          ? usersList.map((x) => (x.id === safeUserPayload.id ? safeUserPayload : x))
          : [...usersList, safeUserPayload];
        if (current?.hezi) {
          saveHeziStateToDb(
            {
              ...current.hezi,
              users: nextUsers,
              lastModified: nowTs,
              _allowAdminBasePartnerOverride: isAdmin,
            } as any,
            nowTs,
          );
        }
        const ok = await upsertSingleUserInSupabase(safeUserPayload, isAdmin);
        const { senha: _omit, ...publicUser } = safeUserPayload as any;
        return new Response(JSON.stringify({ ok, user: publicUser }), {
          status: ok ? 200 : 400,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      if (url.pathname === "/api/hezi/users/delete" && request.method === "POST") {
        const session = readSessionCookie(request);
        if (!session || (session.role !== "admin" && session.role !== "professor")) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const { userId } = (await request.json()) as { userId: number };
        const ok = typeof userId === "number" ? await deleteSingleUserInSupabase(userId) : false;
        return new Response(JSON.stringify({ ok }), {
          status: ok ? 200 : 400,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      if (url.pathname === "/api/hezi/events/queue" && request.method === "POST") {
        const { eventId, userId, action } = (await request.json()) as {
          eventId: number;
          userId: number;
          action: "join" | "leave";
        };
        const event =
          typeof eventId === "number" && typeof userId === "number"
            ? await mutateEventQueueInSupabase(eventId, userId, action)
            : null;
        return new Response(JSON.stringify({ ok: Boolean(event), event }), {
          status: event ? 200 : 404,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      if (url.pathname === "/api/hezi/pelada/reset" && request.method === "POST") {
        const session = readSessionCookie(request);
        if (!session || (session.role !== "admin" && session.role !== "professor")) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const ok = await resetPeladaInSupabase();
        return new Response(JSON.stringify({ ok }), {
          status: ok ? 200 : 500,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      // 5. Server-side Session Cookie & Credential Verification (/api/hezi/auth/login & logout)
      if (url.pathname === "/api/hezi/auth/login" && request.method === "POST") {
        const body = (await request.json()) as {
          sid?: string | number;
          role?: string;
          partnerId?: string;
          identifier?: string;
          senha?: string;
        };

        let resolvedSid = body.sid;
        let resolvedRole = body.role || "user";
        let resolvedPartnerId = body.partnerId;

        if (body.identifier && body.senha) {
          const clean = body.identifier.trim().toLowerCase().replace(/^@+/, "");
          const remote = await loadFullSyncStateFromSupabase();
          const usersList: any[] = Array.isArray(remote?.hezi?.users) ? remote.hezi.users : [];
          const found = usersList.find((u) => {
            const em = (u.email || "").trim().toLowerCase();
            const un = (u.username || "").trim().toLowerCase().replace(/^@+/, "");
            const ap = (u.apelido || "").trim().toLowerCase();
            return (em && em === clean) || (un && un === clean) || (ap && ap === clean);
          });
          if (!found || !(await verifyPassword(body.senha, found.senha ?? "Hezi@2026"))) {
            return new Response(JSON.stringify({ ok: false }), {
              status: 401,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }
          if (!isPasswordHashed(found.senha)) {
            const hashed = await hashPassword(body.senha);
            await upsertSingleUserInSupabase({ ...found, senha: hashed });
          }
          resolvedSid = found.id;
          resolvedPartnerId = found.managedPartnerId || undefined;
          resolvedRole = found.isModerator
            ? "admin"
            : found.managedPartnerId
              ? "partner"
              : found.tipo;
        }

        const exp = Date.now() + 7 * 24 * 60 * 60 * 1000;
        const payload = Buffer.from(
          JSON.stringify({
            sid: resolvedSid,
            role: resolvedRole,
            partnerId: resolvedPartnerId,
            exp,
          }),
        ).toString("base64url");
        return new Response(
          JSON.stringify({
            ok: true,
            userId: resolvedSid,
            role: resolvedRole,
            partnerId: resolvedPartnerId,
          }),
          {
            status: 200,
            headers: {
              "content-type": "application/json",
              "cache-control": "no-store",
              "set-cookie": `hezi_session=${payload}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${7 * 24 * 60 * 60}`,
            },
          },
        );
      }

      if (url.pathname === "/api/hezi/auth/logout" && request.method === "POST") {
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: {
            "content-type": "application/json",
            "cache-control": "no-store",
            "set-cookie": "hezi_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
          },
        });
      }

      if (url.pathname === "/api/hezi/partner/check" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          partnerId?: string;
          module?: "events" | "training" | "heziPass" | "ovr";
        };

        if (session.role === "admin") {
          return new Response(JSON.stringify({ ok: true, role: "admin" }), {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        if (session.role !== "partner" || !session.partnerId) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        if (body.partnerId && body.partnerId !== session.partnerId) {
          return new Response(JSON.stringify({ ok: false, error: "partner_mismatch" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) {
          current = loadFullSyncStateFromDb();
        }
        const partnersList: any[] = Array.isArray(current?.hezi?.partners)
          ? current.hezi.partners
          : [];
        const partner = partnersList.find((p) => p.id === session.partnerId);

        if (!partner || !partner.active) {
          return new Response(JSON.stringify({ ok: false, error: "partner_inactive" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        if (body.module && !partner.modules?.[body.module]) {
          return new Response(JSON.stringify({ ok: false, error: "module_disabled" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        return new Response(
          JSON.stringify({
            ok: true,
            role: "partner",
            partnerId: partner.id,
            modules: partner.modules,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5b. Granular Training Check-in Endpoint (/api/hezi/training/checkin)
      if (url.pathname === "/api/hezi/training/checkin" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          userId?: number;
          partnerId?: string;
          points?: number;
          reason?: string;
          sessionKey?: string;
        };
        if (typeof body.userId !== "number") {
          return new Response(JSON.stringify({ ok: false, error: "missing_userId" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const partnersList: any[] = Array.isArray(current?.hezi?.partners) ? current.hezi.partners : [];
        const targetUser = usersList.find((u) => u.id === body.userId);
        if (!targetUser) {
          return new Response(JSON.stringify({ ok: false, error: "user_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const resolvedPartnerId =
          body.partnerId ||
          (session.role === "partner" ? session.partnerId : targetUser.basePartnerId) ||
          "";
        if (!resolvedPartnerId) {
          return new Response(JSON.stringify({ ok: false, error: "missing_partnerId" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const partner = partnersList.find((p) => p.id === resolvedPartnerId);
        if (partner && (!partner.active || !partner.modules?.training)) {
          return new Response(JSON.stringify({ ok: false, error: "partner_or_training_disabled" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const isPartnerOwner =
          session.role === "partner" && session.partnerId === resolvedPartnerId;

        if (!isGlobalStaff && !isPartnerOwner) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        if (targetUser.basePartnerId !== resolvedPartnerId) {
          return new Response(JSON.stringify({ ok: false, error: "student_not_linked" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = Date.now();
        const dateKey = getBrazilDateKey(nowTs);
        const sessionKey = (body.sessionKey || "default").trim() || "default";
        const existingBillingLogs: BillingActivityLog[] = Array.isArray(current?.hezi?.billingLogs)
          ? current.hezi.billingLogs
          : [];

        if (
          hasConfirmedTrainingCheckinToday(
            targetUser,
            resolvedPartnerId,
            existingBillingLogs,
            dateKey,
            sessionKey,
          )
        ) {
          return new Response(
            JSON.stringify({ ok: false, error: "already_checked_in_today" }),
            {
              status: 409,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            },
          );
        }

        const hasPassModule = Boolean(partner.modules?.heziPass);
        const configuredCheckinGp = Math.max(
          1,
          Math.round(Number(partner.gpConfig?.checkinGp) || 10),
        );
        const pts = hasPassModule
          ? Math.max(1, Math.round(Number(body.points ?? configuredCheckinGp) || configuredCheckinGp))
          : 0;
        const seasonId = partner.gpConfig?.seasonId || "2026-T1";
        const globalSeasonId = current?.hezi?.globalPassConfig?.seasonId || "2026-T1";

        const gpEntry =
          pts > 0
            ? {
                id: `gp-tr-${nowTs}-${targetUser.id}`,
                amount: pts,
                baseAmount: pts,
                reason: body.reason || `Check-in de Treino · ${partner.name}`,
                date: new Date(nowTs).toLocaleDateString("pt-BR", {
                  timeZone: "America/Sao_Paulo",
                }),
                dateKey,
                sessionKey,
                partnerId: resolvedPartnerId,
                seasonId,
                doubled: false,
              }
            : null;

        const nextHistory = gpEntry
          ? [gpEntry, ...(targetUser.gpHistory || [])]
          : targetUser.gpHistory || [];
        const tempUser: HeziUser = {
          ...targetUser,
          of: (targetUser.of ?? 0) + 1,
          gpHistory: nextHistory,
        };
        const nextGpByPartner = recomputeGpByPartner(tempUser, partnersList, globalSeasonId);
        const updatedUser: HeziUser = {
          ...tempUser,
          gpByPartner: nextGpByPartner,
          gp: nextGpByPartner["hezi"] ?? targetUser.gp ?? 0,
        };

        const nextUsers = usersList.map((u) => (u.id === targetUser.id ? updatedUser : u));
        const nextHezi = { ...current.hezi, users: nextUsers, lastModified: nowTs };

        const [yr, mo] = dateKey.split("-");
        const monthKey = `${yr}-${mo}`;
        const billingLog: BillingActivityLog = {
          id: `bill-tr-${dateKey}-${sessionKey}-${targetUser.id}-${resolvedPartnerId}`,
          partnerId: resolvedPartnerId,
          userId: targetUser.id,
          userName: targetUser.nome,
          monthKey,
          dateKey,
          sessionKey,
          source: "training",
          activityType: "training_checkin",
          createdAt: nowTs,
        };
        appendBillingLog(billingLog);
        (nextHezi as any).billingLogs = existingBillingLogs.some((b) => b.id === billingLog.id)
          ? existingBillingLogs
          : [...existingBillingLogs, billingLog];

        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        return new Response(
          JSON.stringify({
            ok: true,
            gpAwarded: pts,
            dateKey,
            sessionKey,
            user: updatedUser,
            billingLog,
            updatedAt: nowTs,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5b2. Link student to partner via exact identifier (/api/hezi/partner/link-student)
      if (url.pathname === "/api/hezi/partner/link-student" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          partnerId?: string;
          identifier?: string;
        };
        const identifier = (body.identifier || "").trim();
        if (!identifier) {
          return new Response(JSON.stringify({ ok: false, error: "missing_identifier" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const partnersList: any[] = Array.isArray(current?.hezi?.partners) ? current.hezi.partners : [];
        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const resolvedPartnerId =
          body.partnerId || (session.role === "partner" ? session.partnerId : "") || "";

        const partner = partnersList.find((p) => p.id === resolvedPartnerId);
        if (partner && (!partner.active || !partner.modules?.training)) {
          return new Response(JSON.stringify({ ok: false, error: "partner_or_training_disabled" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const isPartnerOwner =
          session.role === "partner" &&
          (!session.partnerId || session.partnerId === resolvedPartnerId);
        if (!isGlobalStaff && !isPartnerOwner) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const clean = identifier.toLowerCase().replace(/^@+/, "");
        const digits = identifier.replace(/\D/g, "");
        const targetUser = usersList.find((u) => {
          const em = (u.email || "").trim().toLowerCase();
          const un = (u.username || "").trim().toLowerCase().replace(/^@+/, "");
          const wppDigits = (u.wpp || "").replace(/\D/g, "");
          return (
            (em && em === clean) ||
            (un && un === clean) ||
            (digits.length >= 8 && wppDigits && wppDigits.endsWith(digits.slice(-8)))
          );
        });

        if (!targetUser) {
          return new Response(JSON.stringify({ ok: false, error: "student_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        if (
          targetUser.basePartnerId &&
          targetUser.basePartnerId !== resolvedPartnerId &&
          !isGlobalStaff
        ) {
          const otherActive = partnersList.some(
            (p) => p.id === targetUser.basePartnerId && p.active,
          );
          if (otherActive) {
            return new Response(
              JSON.stringify({ ok: false, error: "already_linked_to_other_partner" }),
              {
                status: 409,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              },
            );
          }
        }

        const nowTs = Date.now();
        const updatedUser: HeziUser = {
          ...targetUser,
          basePartnerId: resolvedPartnerId,
          base_partner_id: resolvedPartnerId,
          enrollment_status: "regular",
        };
        const nextUsers = usersList.map((u) => (u.id === targetUser.id ? updatedUser : u));
        const nextHezi = {
          ...current.hezi,
          users: nextUsers,
          lastModified: nowTs,
          _allowAdminBasePartnerOverride: true,
        };

        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        const {
          senha: _s,
          verificationCode: _v,
          resetCode: _r,
          resetCodeExpiresAt: _re,
          ...safeUser
        } = updatedUser;

        return new Response(JSON.stringify({ ok: true, user: safeUser, updatedAt: nowTs }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      // 5b2b. Unlink student from partner (/api/hezi/partner/unlink-student)
      if (url.pathname === "/api/hezi/partner/unlink-student" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          userId?: number;
          partnerId?: string;
        };
        if (typeof body.userId !== "number") {
          return new Response(JSON.stringify({ ok: false, error: "missing_userId" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const targetUser = usersList.find((u) => u.id === body.userId);
        if (!targetUser) {
          return new Response(JSON.stringify({ ok: false, error: "user_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const isPartnerOwner =
          session.role === "partner" &&
          Boolean(session.partnerId) &&
          (targetUser.basePartnerId === session.partnerId ||
            targetUser.base_partner_id === session.partnerId);
        const isSelf = typeof session.sid === "number" && session.sid === targetUser.id;

        if (!isGlobalStaff && !isPartnerOwner && !isSelf) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = Date.now();
        const updatedUser: HeziUser = {
          ...targetUser,
          basePartnerId: undefined,
          base_partner_id: undefined,
          enrollment_status: "none",
        };
        const nextUsers = usersList.map((u) => (u.id === targetUser.id ? updatedUser : u));
        const nextHezi = {
          ...current.hezi,
          users: nextUsers,
          lastModified: nowTs,
          _allowAdminBasePartnerOverride: true,
        };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        const {
          senha: _s,
          verificationCode: _v,
          resetCode: _r,
          resetCodeExpiresAt: _re,
          ...safeUser
        } = updatedUser;
        return new Response(JSON.stringify({ ok: true, user: safeUser, updatedAt: nowTs }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      // 5b2c. Toggle partner student enrollment status (/api/hezi/partner/enrollment)
      if (url.pathname === "/api/hezi/partner/enrollment" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const body = (await request.json().catch(() => ({}))) as {
          userId?: number;
          partnerId?: string;
          enrollmentStatus?: "regular" | "pendente";
        };
        if (
          typeof body.userId !== "number" ||
          (body.enrollmentStatus !== "regular" && body.enrollmentStatus !== "pendente")
        ) {
          return new Response(JSON.stringify({ ok: false, error: "invalid_payload" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();
        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const targetUser = usersList.find((u) => u.id === body.userId);
        if (!targetUser) {
          return new Response(JSON.stringify({ ok: false, error: "user_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const isPartnerOwner =
          session.role === "partner" &&
          Boolean(session.partnerId) &&
          (targetUser.basePartnerId === session.partnerId ||
            targetUser.base_partner_id === session.partnerId);
        if (!isGlobalStaff && !isPartnerOwner) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = Date.now();
        const updatedUser: HeziUser = {
          ...targetUser,
          enrollment_status: body.enrollmentStatus,
        };
        const nextUsers = usersList.map((u) => (u.id === targetUser.id ? updatedUser : u));
        const nextHezi = {
          ...current.hezi,
          users: nextUsers,
          lastModified: nowTs,
          _allowAdminBasePartnerOverride: true,
        };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        const {
          senha: _s,
          verificationCode: _v,
          resetCode: _r,
          resetCodeExpiresAt: _re,
          ...safeUser
        } = updatedUser;
        return new Response(JSON.stringify({ ok: true, user: safeUser, updatedAt: nowTs }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      // 5b3. Mark Hezi Pass reward as claimed/delivered (/api/hezi/pass/claim-reward)
      if (url.pathname === "/api/hezi/pass/claim-reward" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          userId?: number;
          partnerId?: string;
          seasonId?: string;
          level?: number;
          title?: string;
        };
        if (typeof body.userId !== "number" || typeof body.level !== "number") {
          return new Response(JSON.stringify({ ok: false, error: "invalid_payload" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const walletId = body.partnerId || "hezi";
        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const isPartnerOwner =
          walletId !== "hezi" && session.role === "partner" && session.partnerId === walletId;
        if (!isGlobalStaff && !isPartnerOwner) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const partnersList: any[] = Array.isArray(current?.hezi?.partners) ? current.hezi.partners : [];
        const targetUser = usersList.find((u) => u.id === body.userId);
        if (!targetUser) {
          return new Response(JSON.stringify({ ok: false, error: "user_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        if (walletId !== "hezi" && !isGlobalStaff && targetUser.basePartnerId !== walletId) {
          return new Response(JSON.stringify({ ok: false, error: "student_not_linked" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const partnerObj =
          walletId !== "hezi" ? partnersList.find((p) => p.id === walletId) : null;
        const passCfg =
          walletId === "hezi"
            ? current?.hezi?.globalPassConfig
            : partnerObj?.gpConfig || buildDefaultGpConfig();
        const seasonId = body.seasonId || passCfg?.seasonId || "2026-T1";

        let targetGp = 0;
        let resolvedTitle = body.title || `Nível ${body.level}`;
        if (passCfg && Array.isArray(passCfg.rewards)) {
          const rw = passCfg.rewards.find((x: any) => Number(x.level) === body.level);
          if (!rw) {
            return new Response(JSON.stringify({ ok: false, error: "reward_level_not_found" }), {
              status: 400,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }
          targetGp = Number(rw.targetGp) || 0;
          resolvedTitle = rw.title || resolvedTitle;
        } else if (walletId === "hezi") {
          const legacyRw = PASS[body.level - 1];
          if (!legacyRw) {
            return new Response(JSON.stringify({ ok: false, error: "reward_level_not_found" }), {
              status: 400,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }
          targetGp = legacyRw[0];
          resolvedTitle = legacyRw[1];
        }

        const currentSeasonGp = getUserSeasonGp(targetUser, walletId, seasonId);
        if (currentSeasonGp < targetGp) {
          return new Response(
            JSON.stringify({
              ok: false,
              error: "insufficient_gp",
              currentGp: currentSeasonGp,
              requiredGp: targetGp,
            }),
            {
              status: 400,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            },
          );
        }

        const claimId = `claim-${walletId}-${seasonId}-L${body.level}-${targetUser.id}`;
        const existingClaims = Array.isArray(targetUser.claimedRewards)
          ? targetUser.claimedRewards
          : [];
        if (existingClaims.some((c) => c.id === claimId)) {
          return new Response(JSON.stringify({ ok: true, user: targetUser }), {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = Date.now();
        const claim = {
          id: claimId,
          partnerId: walletId,
          seasonId,
          level: body.level,
          title: resolvedTitle,
          claimedAt: nowTs,
          confirmedBy: String(session.sid || session.role),
        };
        const updatedUser: HeziUser = {
          ...targetUser,
          claimedRewards: [claim, ...existingClaims],
        };
        const nextUsers = usersList.map((u) => (u.id === targetUser.id ? updatedUser : u));
        const nextHezi = { ...current.hezi, users: nextUsers, lastModified: nowTs };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        return new Response(JSON.stringify({ ok: true, claim, user: updatedUser }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      // 5c. Granular Partner Events CRUD & Queue Endpoint (/api/hezi/partner/events)
      if (url.pathname === "/api/hezi/partner/events" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          action: "create" | "update" | "delete" | "queue_join" | "queue_leave";
          event?: Partial<HeziEventItem> & { id?: number };
          userId?: number;
        };

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const evsList: HeziEventItem[] = Array.isArray(current?.hezi?.evs) ? current.hezi.evs : [];
        const partnersList: any[] = Array.isArray(current?.hezi?.partners) ? current.hezi.partners : [];
        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const isPartner = session.role === "partner" && Boolean(session.partnerId);
        const partnerObj = isPartner
          ? partnersList.find((p) => p.id === session.partnerId)
          : null;

        const nowTs = Date.now();
        let nextEvs = [...evsList];
        let affectedEvent: HeziEventItem | undefined;

        if (body.action === "create" || body.action === "update" || body.action === "delete") {
          if (!isGlobalStaff && !(isPartner && partnerObj?.active && partnerObj?.modules?.events)) {
            return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
              status: 403,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }

          if (Array.isArray(body.event?.participants)) {
            const seenUids = new Set<number>();
            for (const p of body.event.participants) {
              const uids = Array.isArray(p.rosterUserIds) && p.rosterUserIds.length > 0
                ? p.rosterUserIds
                : typeof p.userId === "number"
                  ? [p.userId]
                  : [];
              for (const uid of uids) {
                if (seenUids.has(uid)) {
                  return new Response(
                    JSON.stringify({ ok: false, error: "duplicate_user_in_teams", userId: uid }),
                    {
                      status: 400,
                      headers: { "content-type": "application/json", "cache-control": "no-store" },
                    },
                  );
                }
                seenUids.add(uid);
              }
            }
          }

          const capPartnerTier = (
            raw?: HeziEventItem["sanctionTier"],
          ): HeziEventItem["sanctionTier"] => {
            if (!isPartner) return raw || "HEZI_100";
            return raw === "HEZI_50" ? "HEZI_50" : "HEZI_100";
          };

          if (body.action === "create" && body.event) {
            const newEv: HeziEventItem = {
              id: body.event.id ?? nowTs,
              t: body.event.t || "Novo Evento",
              tp: body.event.tp || "Pelada",
              q: body.event.q || "",
              l: body.event.l || "",
              r: body.event.r || "",
              f: [],
              rewardedUids: [],
              partnerId: isPartner ? session.partnerId : body.event.partnerId,
              city: body.event.city,
              courtMasterEnabled: Boolean(body.event.courtMasterEnabled),
              modality: body.event.modality,
              category: body.event.category,
              sanctionTier: capPartnerTier(body.event.sanctionTier),
              participants: Array.isArray(body.event.participants)
                ? body.event.participants
                : undefined,
            };
            affectedEvent = newEv;
            nextEvs.push(newEv);
          } else if (body.action === "update" && body.event?.id) {
            const existing = evsList.find((e) => e.id === body.event!.id);
            if (!existing) {
              return new Response(JSON.stringify({ ok: false, error: "not_found" }), {
                status: 404,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              });
            }
            if (isPartner && existing.partnerId !== session.partnerId) {
              return new Response(JSON.stringify({ ok: false, error: "partner_mismatch" }), {
                status: 403,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              });
            }
            nextEvs = evsList.map((e) =>
              e.id === body.event!.id
                ? {
                    ...e,
                    ...body.event,
                    partnerId: isPartner ? e.partnerId : body.event!.partnerId ?? e.partnerId,
                    sanctionTier: isPartner
                      ? e.sanctionTier === "HEZI_250" ||
                        e.sanctionTier === "HEZI_500" ||
                        e.sanctionTier === "HEZI_1000"
                        ? e.sanctionTier
                        : capPartnerTier(body.event!.sanctionTier ?? e.sanctionTier)
                      : body.event!.sanctionTier ?? e.sanctionTier,
                  }
                : e,
            );
          } else if (body.action === "delete" && body.event?.id) {
            const existing = evsList.find((e) => e.id === body.event!.id);
            if (existing && isPartner && existing.partnerId !== session.partnerId) {
              return new Response(JSON.stringify({ ok: false, error: "partner_mismatch" }), {
                status: 403,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              });
            }
            nextEvs = evsList.filter((e) => e.id !== body.event!.id);
          }
        } else if (
          (body.action === "queue_join" || body.action === "queue_leave") &&
          body.event?.id &&
          typeof body.userId === "number"
        ) {
          const targetEv = evsList.find((e) => e.id === body.event!.id);
          if (!targetEv) {
            return new Response(JSON.stringify({ ok: false, error: "not_found" }), {
              status: 404,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }
          const isSelf = typeof session.sid === "number" && session.sid === body.userId;
          const isOwningPartner = isPartner && partnerObj?.active && targetEv.partnerId === session.partnerId;
          if (!isGlobalStaff && !isSelf && !isOwningPartner) {
            return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
              status: 403,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }

          nextEvs = evsList.map((e) => {
            if (e.id !== targetEv.id) return e;
            if (body.action === "queue_join") {
              return e.f.includes(body.userId!) ? e : { ...e, f: [...e.f, body.userId!] };
            }
            return { ...e, f: e.f.filter((uid) => uid !== body.userId!) };
          });

          if (body.action === "queue_join" && targetEv.partnerId) {
            const usr = usersList.find((u) => u.id === body.userId);
            const d = new Date(nowTs);
            const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
            appendBillingLog({
              id: `bill-ev-${nowTs}-${body.userId}-${targetEv.partnerId}`,
              partnerId: targetEv.partnerId,
              userId: body.userId,
              userName: usr?.nome || `Atleta #${body.userId}`,
              monthKey,
              activityType: "event_checkin",
              createdAt: nowTs,
            });
          }
        }

        const nextHezi = { ...current.hezi, evs: nextEvs, lastModified: nowTs };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        return new Response(
          JSON.stringify({ ok: true, event: affectedEvent, evs: nextEvs, updatedAt: nowTs }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5c2. Event Homologation & >=80% Internal Audit (/api/hezi/events/homologate)
      if (url.pathname === "/api/hezi/events/homologate" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          eventId?: number;
          participants?: HeziEventItem["participants"];
          modality?: "1x1" | "3x3" | "5x5";
          category?: string;
        };
        if (typeof body.eventId !== "number") {
          return new Response(JSON.stringify({ ok: false, error: "missing_eventId" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const evsList: HeziEventItem[] = Array.isArray(current?.hezi?.evs) ? current.hezi.evs : [];
        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const partnersList: any[] = Array.isArray(current?.hezi?.partners) ? current.hezi.partners : [];
        const existingLedger: HeziHpLedgerEntry[] = Array.isArray(current?.hezi?.hpLedger)
          ? current.hezi.hpLedger
          : [];
        const existingNotifs: HeziNotification[] = Array.isArray(current?.hezi?.notifications)
          ? current.hezi.notifications
          : [];

        const ev = evsList.find((e) => e.id === body.eventId);
        if (!ev) {
          return new Response(JSON.stringify({ ok: false, error: "event_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const partnerObj = ev.partnerId
          ? partnersList.find((p) => p.id === ev.partnerId)
          : null;
        if (ev.partnerId && !isGlobalStaff && partnerObj && (!partnerObj.active || !partnerObj.modules?.events)) {
          return new Response(JSON.stringify({ ok: false, error: "partner_or_events_disabled" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const isPartnerOwner =
          session.role === "partner" &&
          (!session.partnerId || ev.partnerId === session.partnerId);
        if (!isGlobalStaff && !isPartnerOwner) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        if (ev.homologatedAt || ev.auditStatus) {
          return new Response(JSON.stringify({ ok: false, error: "already_homologated" }), {
            status: 409,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const participants = Array.isArray(body.participants)
          ? body.participants
          : Array.isArray(ev.participants)
            ? ev.participants
            : [];
        const played = participants.filter((p) => p.status !== "wo");
        if (played.length < 4) {
          return new Response(
            JSON.stringify({
              ok: false,
              error: "min_4_participants_required",
              playedCount: played.length,
            }),
            {
              status: 400,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            },
          );
        }

        const modality = body.modality || ev.modality || "1x1";
        const category = body.category || ev.category || "open_masc";
        const seenPlayedUids = new Set<number>();
        for (const p of played) {
          const uids =
            (modality === "3x3" || modality === "5x5") &&
            Array.isArray(p.rosterUserIds) &&
            p.rosterUserIds.length > 0
              ? p.rosterUserIds
              : typeof p.userId === "number"
                ? [p.userId]
                : [];
          for (const uid of uids) {
            if (seenPlayedUids.has(uid)) {
              return new Response(
                JSON.stringify({ ok: false, error: "duplicate_user_in_teams", userId: uid }),
                {
                  status: 400,
                  headers: { "content-type": "application/json", "cache-control": "no-store" },
                },
              );
            }
            seenPlayedUids.add(uid);
          }
        }

        const requestedTier = ev.sanctionTier || "HEZI_100";
        const durationDays = parseEventDurationDays(ev);
        const effectiveTier =
          durationDays > 7
            ? "HEZI_50"
            : played.length < 8
              ? downgradeTierOneStep(requestedTier)
              : requestedTier;

        // Auditoria >= 80% apenas sobre atletas com conta cadastrada que jogaram (walk-ins não diluem denominador)
        let auditStatus: "approved" | "pending_audit" = "approved";
        let auditReason = "";
        if (ev.partnerId) {
          const inspectedUids = new Set<number>();
          for (const p of played) {
            if ((modality === "3x3" || modality === "5x5") && Array.isArray(p.rosterUserIds) && p.rosterUserIds.length > 0) {
              for (const uid of p.rosterUserIds) inspectedUids.add(uid);
            } else if (typeof p.userId === "number") {
              inspectedUids.add(p.userId);
            }
          }
          let internos = 0;
          let externos = 0;
          for (const uid of inspectedUids) {
            const u = usersList.find((x) => x.id === uid);
            if (!u) continue;
            if (u.basePartnerId === ev.partnerId) internos += 1;
            else externos += 1;
          }
          const totalCheckedAccounts = internos + externos;
          const concentration = totalCheckedAccounts === 0 ? 1 : internos / totalCheckedAccounts;
          if (concentration >= 0.8 || externos < 2) {
            auditStatus = "pending_audit";
            auditReason = `Concentração interna ${Math.round(concentration * 100)}% (${internos} internos / ${externos} externos com conta)`;
          }
        }

        const nowTs = Date.now();
        const seasonYear = new Date(nowTs).getFullYear();
        const bracketForPlacement = (pl?: number) => {
          if (!pl || pl <= 0) return "zero" as const;
          if (pl === 1) return "1" as const;
          if (pl === 2) return "2" as const;
          if (pl === 3) return "3_match" as const;
          if (pl === 4) return "4_match" as const;
          if (pl <= 8) return "5_8" as const;
          if (pl <= 16) return "9_16" as const;
          return "17_plus" as const;
        };

        const buildEntries = (): HeziHpLedgerEntry[] => {
          const out: HeziHpLedgerEntry[] = [];
          for (const p of played) {
            const placementHp = HP_TABLE[bracketForPlacement(p.finalPlacement)][effectiveTier] || 0;
            const winBonusHp = Math.min(5, Math.max(0, Number(p.winsCount || 0))) * 2;
            const totalHp = placementHp + winBonusHp;
            if (totalHp <= 0) continue;

            if ((modality === "3x3" || modality === "5x5") && Array.isArray(p.rosterUserIds) && p.rosterUserIds.length > 0) {
              for (const uid of p.rosterUserIds) {
                const u = usersList.find((x) => x.id === uid);
                out.push({
                  id: `hp-${ev.id}-${p.id}-${uid}`,
                  eventId: ev.id,
                  eventTitle: ev.t,
                  partnerId: ev.partnerId || "hezi",
                  userId: uid,
                  teamId: p.id,
                  participantName: u?.nome || p.name,
                  modality,
                  category,
                  seasonYear,
                  placementHp,
                  winBonusHp,
                  totalHp,
                  status: "active",
                  createdAt: nowTs,
                });
              }
            } else {
              const normWpp = normalizeWhatsapp11(p.whatsapp);
              const matchedByWpp =
                !p.userId && normWpp.length >= 8
                  ? usersList.find((u) => normalizeWhatsapp11(u.wpp) === normWpp)
                  : undefined;
              const resolvedUid = p.userId ?? matchedByWpp?.id ?? null;
              out.push({
                id: `hp-${ev.id}-${p.id}`,
                eventId: ev.id,
                eventTitle: ev.t,
                partnerId: ev.partnerId || "hezi",
                userId: resolvedUid,
                pendingWhatsapp: !resolvedUid && normWpp ? normWpp : undefined,
                participantName: p.name,
                modality,
                category,
                seasonYear,
                placementHp,
                winBonusHp,
                totalHp,
                status: "active",
                createdAt: nowTs,
              });
            }
          }
          return out;
        };

        const updatedEvent: HeziEventItem = {
          ...ev,
          modality,
          category,
          sanctionTier: effectiveTier,
          participants,
          auditStatus,
          auditReason: auditReason || undefined,
          homologatedAt: nowTs,
        };
        const nextEvs = evsList.map((e) => (e.id === ev.id ? updatedEvent : e));

        let nextLedger = [...existingLedger];
        let nextUsers = [...usersList];
        let nextNotifs = [...existingNotifs];

        if (auditStatus === "approved") {
          const newEntries = buildEntries();
          nextLedger = [...newEntries, ...existingLedger];
          nextUsers = usersList.map((u) => {
            const hasNew = newEntries.some((ne) => ne.userId === u.id);
            if (!hasNew) return u;
            const prevHadLedger = existingLedger.some((el) => el.userId === u.id && el.status === "active");
            const legacyHpBase =
              (u as any).legacyHpBase !== undefined
                ? Number((u as any).legacyHpBase)
                : !prevHadLedger
                  ? Number(u.hp ?? 0)
                  : 0;
            const uWithBase = { ...u, legacyHpBase };
            return { ...uWithBase, hp: getUserHpFromLedger(uWithBase, nextLedger) };
          });
        } else {
          const prt = partnersList.find((p) => p.id === ev.partnerId);
          nextNotifs = [
            {
              id: `notif-audit-${ev.id}-${nowTs}`,
              type: "system" as const,
              fromUserId: typeof session.sid === "number" ? session.sid : 0,
              fromUserName: prt?.name || "Auditoria HEZI",
              eventId: ev.id,
              eventTitle: ev.t,
              createdAt: nowTs,
              timeLabel: new Date(nowTs).toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
                timeZone: "America/Sao_Paulo",
              }),
              status: "pending" as const,
              message: `Auditoria pendente: ${auditReason}`,
            },
            ...existingNotifs,
          ].slice(0, 150);
        }

        const nextHezi = {
          ...current.hezi,
          evs: nextEvs,
          users: nextUsers,
          hpLedger: nextLedger,
          notifications: nextNotifs,
          lastModified: nowTs,
        };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        return new Response(
          JSON.stringify({
            ok: true,
            auditStatus,
            auditReason,
            effectiveTier,
            event: updatedEvent,
            hpLedger: nextLedger,
            users: nextUsers,
            updatedAt: nowTs,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5c2b. Admin HP Homologation Rollback (/api/hezi/events/revert-homologation)
      if (url.pathname === "/api/hezi/events/revert-homologation" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session || session.role !== "admin") {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const body = (await request.json().catch(() => ({}))) as { eventId?: number };
        if (typeof body.eventId !== "number") {
          return new Response(JSON.stringify({ ok: false, error: "invalid_event_id" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const evsList: any[] = Array.isArray(current?.hezi?.evs) ? current.hezi.evs : [];
        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const existingLedger: HeziHpLedgerEntry[] = Array.isArray(current?.hezi?.hpLedger)
          ? current.hezi.hpLedger
          : [];

        const ev = evsList.find((e) => e.id === body.eventId);
        if (!ev) {
          return new Response(JSON.stringify({ ok: false, error: "event_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = Date.now();
        const nextLedger = existingLedger.map((entry) =>
          entry.eventId === body.eventId && entry.status === "active"
            ? { ...entry, status: "revoked" as const }
            : entry,
        );
        const nextEvs = evsList.map((e) =>
          e.id === body.eventId
            ? { ...e, homologatedAt: undefined, auditStatus: undefined, auditReason: undefined }
            : e,
        );
        const nextUsers = usersList.map((u) => ({
          ...u,
          hp: getUserHpFromLedger(u, nextLedger),
        }));

        const nextHezi = {
          ...current.hezi,
          evs: nextEvs,
          hpLedger: nextLedger,
          users: nextUsers,
          lastModified: nowTs,
        };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        return new Response(
          JSON.stringify({
            ok: true,
            hpLedger: nextLedger,
            users: nextUsers,
            evs: nextEvs,
            updatedAt: nowTs,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5c3. Admin Audit Resolution (/api/hezi/events/audit-resolve)
      if (url.pathname === "/api/hezi/events/audit-resolve" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session || session.role !== "admin") {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          eventId?: number;
          decision?: "approve_hp" | "gp_only" | "revoke";
        };
        if (typeof body.eventId !== "number" || !body.decision) {
          return new Response(JSON.stringify({ ok: false, error: "invalid_payload" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const evsList: HeziEventItem[] = Array.isArray(current?.hezi?.evs) ? current.hezi.evs : [];
        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const partnersList: any[] = Array.isArray(current?.hezi?.partners) ? current.hezi.partners : [];
        const existingLedger: HeziHpLedgerEntry[] = Array.isArray(current?.hezi?.hpLedger)
          ? current.hezi.hpLedger
          : [];

        const ev = evsList.find((e) => e.id === body.eventId);
        if (!ev) {
          return new Response(JSON.stringify({ ok: false, error: "event_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = Date.now();
        const seasonYear = new Date(nowTs).getFullYear();
        let nextLedger = [...existingLedger];
        let nextUsers = [...usersList];
        let nextEv = { ...ev };

        if (body.decision === "approve_hp") {
          if (ev.auditStatus === "approved") {
            return new Response(
              JSON.stringify({ ok: true, event: ev, hpLedger: existingLedger, users: usersList }),
              {
                status: 200,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              },
            );
          }
          const played = (ev.participants || []).filter((p) => p.status !== "wo");
          const modality = ev.modality || "1x1";
          const category = ev.category || "open_masc";
          const tier = ev.sanctionTier || "HEZI_100";
          const bracketForPlacement = (pl?: number) => {
            if (!pl || pl <= 0) return "zero" as const;
            if (pl === 1) return "1" as const;
            if (pl === 2) return "2" as const;
            if (pl === 3) return "3_match" as const;
            if (pl === 4) return "4_match" as const;
            if (pl <= 8) return "5_8" as const;
            if (pl <= 16) return "9_16" as const;
            return "17_plus" as const;
          };
          const newEntries: HeziHpLedgerEntry[] = [];
          for (const p of played) {
            const placementHp = HP_TABLE[bracketForPlacement(p.finalPlacement)][tier] || 0;
            const winBonusHp = Math.min(5, Math.max(0, Number(p.winsCount || 0))) * 2;
            const totalHp = placementHp + winBonusHp;
            if (totalHp <= 0) continue;
            if ((modality === "3x3" || modality === "5x5") && Array.isArray(p.rosterUserIds) && p.rosterUserIds.length > 0) {
              for (const uid of p.rosterUserIds) {
                const u = usersList.find((x) => x.id === uid);
                newEntries.push({
                  id: `hp-${ev.id}-${p.id}-${uid}`,
                  eventId: ev.id,
                  eventTitle: ev.t,
                  partnerId: ev.partnerId || "hezi",
                  userId: uid,
                  teamId: p.id,
                  participantName: u?.nome || p.name,
                  modality,
                  category,
                  seasonYear,
                  placementHp,
                  winBonusHp,
                  totalHp,
                  status: "active",
                  createdAt: nowTs,
                });
              }
            } else {
              const normWpp = normalizeWhatsapp11(p.whatsapp);
              const matchedByWpp =
                !p.userId && normWpp.length >= 8
                  ? usersList.find((u) => normalizeWhatsapp11(u.wpp) === normWpp)
                  : undefined;
              const resolvedUid = p.userId ?? matchedByWpp?.id ?? null;
              newEntries.push({
                id: `hp-${ev.id}-${p.id}`,
                eventId: ev.id,
                eventTitle: ev.t,
                partnerId: ev.partnerId || "hezi",
                userId: resolvedUid,
                pendingWhatsapp: !resolvedUid && normWpp ? normWpp : undefined,
                participantName: p.name,
                modality,
                category,
                seasonYear,
                placementHp,
                winBonusHp,
                totalHp,
                status: "active",
                createdAt: nowTs,
              });
            }
          }
          const existingIds = new Set(existingLedger.map((x) => x.id));
          nextLedger = [
            ...newEntries.filter((ne) => !existingIds.has(ne.id)),
            ...existingLedger,
          ];
          nextUsers = usersList.map((u) => {
            const hasNew = newEntries.some((ne) => ne.userId === u.id);
            if (!hasNew) return u;
            const prevHadLedger = existingLedger.some((el) => el.userId === u.id && el.status === "active");
            const legacyHpBase =
              (u as any).legacyHpBase !== undefined
                ? Number((u as any).legacyHpBase)
                : !prevHadLedger
                  ? Number(u.hp ?? 0)
                  : 0;
            const uWithBase = { ...u, legacyHpBase };
            return { ...uWithBase, hp: getUserHpFromLedger(uWithBase, nextLedger) };
          });
          nextEv = { ...ev, auditStatus: "approved", auditReason: undefined };
        } else if (body.decision === "gp_only") {
          if (ev.auditStatus === "gp_only") {
            return new Response(
              JSON.stringify({ ok: true, event: ev, hpLedger: existingLedger, users: usersList }),
              {
                status: 200,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              },
            );
          }
          nextLedger = existingLedger.map((e) =>
            e.eventId === ev.id ? { ...e, status: "revoked" as const } : e,
          );
          const prt = ev.partnerId ? partnersList.find((p) => p.id === ev.partnerId) : null;
          const usePartnerWallet = Boolean(prt && prt.modules?.heziPass);
          const walletId = usePartnerWallet ? prt.id : "hezi";
          const gpSeasonId = usePartnerWallet
            ? prt.gpConfig?.seasonId || "2026-T1"
            : current?.hezi?.globalPassConfig?.seasonId || "2026-T1";
          const gpPts = usePartnerWallet
            ? Math.max(1, Number(prt.gpConfig?.pickupGp ?? 5))
            : 5;
          const dateKey = getBrazilDateKey(nowTs);
          const playedUids = new Set<number>();
          for (const p of (ev.participants || []).filter((x) => x.status !== "wo")) {
            if (typeof p.userId === "number") playedUids.add(p.userId);
            if (Array.isArray(p.rosterUserIds)) p.rosterUserIds.forEach((id) => playedUids.add(id));
          }
          nextUsers = usersList.map((u) => {
            const hadLedger = existingLedger.some((e) => e.eventId === ev.id && e.userId === u.id);
            const nextHp = hadLedger ? getUserHpFromLedger(u, nextLedger) : u.hp;
            if (!playedUids.has(u.id)) {
              return hadLedger ? { ...u, hp: nextHp } : u;
            }
            const deterministicId = `gp-audit-${ev.id}-${u.id}`;
            if ((u.gpHistory || []).some((h) => h.id === deterministicId)) {
              return hadLedger ? { ...u, hp: nextHp } : u;
            }
            const entry = {
              id: deterministicId,
              amount: gpPts,
              baseAmount: gpPts,
              reason: `Participação: ${ev.t}`,
              date: new Date(nowTs).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" }),
              dateKey,
              partnerId: walletId,
              seasonId: gpSeasonId,
              doubled: false,
            };
            const nextHistory = [entry, ...(u.gpHistory || [])];
            const nextGpByPartner = recomputeGpByPartner(
              { ...u, gpHistory: nextHistory },
              partnersList,
              current?.hezi?.globalPassConfig?.seasonId || "2026-T1",
            );
            return {
              ...u,
              hp: nextHp,
              gpHistory: nextHistory,
              gpByPartner: nextGpByPartner,
              gp: nextGpByPartner["hezi"] ?? u.gp ?? 0,
            };
          });
          nextEv = { ...ev, auditStatus: "gp_only" };
        } else if (body.decision === "revoke") {
          nextLedger = existingLedger.map((e) =>
            e.eventId === ev.id ? { ...e, status: "revoked" as const } : e,
          );
          nextUsers = usersList.map((u) => {
            const affected = existingLedger.some((e) => e.eventId === ev.id && e.userId === u.id);
            return affected ? { ...u, hp: getUserHpFromLedger(u, nextLedger) } : u;
          });
          nextEv = {
            ...ev,
            auditStatus: undefined,
            auditReason: undefined,
            homologatedAt: undefined,
          };
        }

        const nextEvs = evsList.map((e) => (e.id === ev.id ? nextEv : e));
        const nextHezi = {
          ...current.hezi,
          evs: nextEvs,
          users: nextUsers,
          hpLedger: nextLedger,
          lastModified: nowTs,
        };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        return new Response(
          JSON.stringify({ ok: true, event: nextEv, hpLedger: nextLedger, users: nextUsers }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5c4. Server-validated OVR Evaluation v1 & v2 (/api/hezi/ovr/evaluate)
      if (url.pathname === "/api/hezi/ovr/evaluate" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          userId?: number;
          partnerId?: string;
          version?: 1 | 2;
          r?: Record<string, number | null | undefined>;
          rawV2?: Partial<OvrV2Raw>;
          missPattern?: OvrV2MissPattern;
          dominantHand?: "destro" | "canhoto";
          nota?: string;
          cycle?: string;
        };
        const isV2 = body.version === 2 || Boolean(body.rawV2);
        if (typeof body.userId !== "number" || (!isV2 && !body.r) || (isV2 && !body.rawV2)) {
          return new Response(JSON.stringify({ ok: false, error: "invalid_payload" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const usersList: HeziUser[] = Array.isArray(current?.hezi?.users) ? current.hezi.users : [];
        const partnersList: any[] = Array.isArray(current?.hezi?.partners) ? current.hezi.partners : [];
        const targetUser = usersList.find((u) => u.id === body.userId);
        if (!targetUser) {
          return new Response(JSON.stringify({ ok: false, error: "user_not_found" }), {
            status: 404,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const sessionUser = usersList.find((u) => u.id === Number(session.sid));
        const isGlobalStaff =
          session.role === "admin" ||
          session.role === "professor" ||
          sessionUser?.tipo === "professor" ||
          Boolean(sessionUser?.isModerator);
        const effectivePartnerId =
          session.partnerId || sessionUser?.managedPartnerId || body.partnerId;
        const isPartnerOwner =
          Boolean(effectivePartnerId) &&
          (session.role === "partner" ||
            sessionUser?.tipo === "partner" ||
            Boolean(sessionUser?.managedPartnerId)) &&
          (() => {
            const prt = partnersList.find(
              (p) => p.id === effectivePartnerId || p.slug === effectivePartnerId,
            );
            if (!prt) return true;
            return prt.active !== false && prt.modules?.ovr !== false;
          })();

        if (!isGlobalStaff && !isPartnerOwner) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = Date.now();
        const existingHistory = Array.isArray(targetUser.evalHistory) ? targetUser.evalHistory : [];
        const latestEval = existingHistory[0];
        const latestPartnerId = latestEval?.partnerId || (session.role === "partner" ? session.partnerId : "hezi");
        const currentPartnerId = body.partnerId || (session.role === "partner" ? session.partnerId : "hezi");
        const latestMs =
          typeof latestEval?.timestamp === "number" ? latestEval.timestamp : 0;
        const isWithin24hSamePartner = Boolean(
          latestEval &&
            latestMs > 0 &&
            nowTs - latestMs <= 24 * 60 * 60 * 1000 &&
            latestPartnerId === currentPartnerId,
        );

        let updatedUser: HeziUser;
        let prevOvr: number;
        let nextOvr: number;

        if (isV2 && body.rawV2) {
          const raw = body.rawV2;
          const numericValues = [
            raw.t1_verticalJumpCm,
            raw.t2_sprint34Sec,
            raw.t3_laneAgilitySec,
            raw.t4_slalomSec,
            raw.t5_finishRight,
            raw.t5_finishLeft,
            raw.t6_passRight,
            raw.t6_passLeft,
            raw.t7_readReact,
            raw.t8_midRange,
            raw.t9_threePt,
            raw.t10_freeThrow,
          ].filter((v) => typeof v === "number" && Number.isFinite(v));

          if (numericValues.length === 0) {
            return new Response(
              JSON.stringify({ ok: false, error: "empty_v2_evaluation" }),
              {
                status: 400,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              },
            );
          }

          const outOfRange =
            (typeof raw.t1_verticalJumpCm === "number" && (raw.t1_verticalJumpCm < 10 || raw.t1_verticalJumpCm > 150)) ||
            (typeof raw.t2_sprint34Sec === "number" && (raw.t2_sprint34Sec <= 0 || raw.t2_sprint34Sec > 120)) ||
            (typeof raw.t3_laneAgilitySec === "number" && (raw.t3_laneAgilitySec <= 0 || raw.t3_laneAgilitySec > 120)) ||
            (typeof raw.t4_slalomSec === "number" && (raw.t4_slalomSec <= 0 || raw.t4_slalomSec > 120)) ||
            (typeof raw.t5_finishRight === "number" && (raw.t5_finishRight < 0 || raw.t5_finishRight > 10)) ||
            (typeof raw.t5_finishLeft === "number" && (raw.t5_finishLeft < 0 || raw.t5_finishLeft > 10)) ||
            (typeof raw.t6_passRight === "number" && (raw.t6_passRight < 0 || raw.t6_passRight > 5)) ||
            (typeof raw.t6_passLeft === "number" && (raw.t6_passLeft < 0 || raw.t6_passLeft > 5)) ||
            (typeof raw.t7_readReact === "number" && (raw.t7_readReact < 0 || raw.t7_readReact > 10)) ||
            (typeof raw.t8_midRange === "number" && (raw.t8_midRange < 0 || raw.t8_midRange > 10)) ||
            (typeof raw.t9_threePt === "number" && (raw.t9_threePt < 0 || raw.t9_threePt > 10)) ||
            (typeof raw.t10_freeThrow === "number" && (raw.t10_freeThrow < 0 || raw.t10_freeThrow > 10));

          if (outOfRange) {
            return new Response(
              JSON.stringify({ ok: false, error: "v2_value_out_of_range" }),
              {
                status: 400,
                headers: { "content-type": "application/json", "cache-control": "no-store" },
              },
            );
          }

          const isFirstEval =
            existingHistory.length === 0 ||
            (isWithin24hSamePartner && existingHistory.length === 1);
          const baseSubOverride =
            isWithin24hSamePartner && latestEval?.previousSub
              ? latestEval.previousSub
              : undefined;

          const result = computeServerOvrV2Evaluation(targetUser, raw, {
            missPattern: body.missPattern,
            dominantHand: body.dominantHand || targetUser.dominantHand || "destro",
            nota: body.nota || "",
            cycle: body.cycle || "Combine v2",
            isFirstEvaluation: isFirstEval,
            baseSubOverride,
          });

          const prtObj = partnersList.find((p) => p.id === currentPartnerId);
          const entryWithMeta = {
            ...result.evalEntry,
            id: isWithin24hSamePartner && latestEval ? latestEval.id : result.evalEntry.id,
            partnerId: currentPartnerId,
            partnerName: prtObj?.name || (currentPartnerId === "hezi" ? "HEZI FAM" : undefined),
            timestamp:
              isWithin24hSamePartner && latestEval?.timestamp
                ? latestEval.timestamp
                : nowTs,
          };

          prevOvr = result.prevOvr;
          nextOvr = result.nextOvr;
          updatedUser = {
            ...targetUser,
            dominantHand: body.dominantHand || targetUser.dominantHand || "destro",
            sub: result.nextSub,
            bd: result.nextBd,
            ev: { d: result.evalDate, c: body.cycle || "Combine v2" },
            nota: (body.nota || "").trim(),
            evalDraft: undefined,
            evalHistory:
              isWithin24hSamePartner && latestEval
                ? [entryWithMeta, ...existingHistory.slice(1)]
                : [entryWithMeta, ...existingHistory],
          };
        } else {
          const result = computeServerOvrEvaluation(
            targetUser,
            body.r!,
            body.nota || "",
            body.cycle || "Mensal",
          );
          prevOvr = result.prevOvr;
          nextOvr = result.nextOvr;
          updatedUser = {
            ...targetUser,
            sub: result.nextSub,
            r: result.sanitizedR,
            bd: result.nextBd,
            ev: { d: result.evalDate, c: body.cycle || "Mensal" },
            nota: (body.nota || "").trim(),
            evalDraft: undefined,
            evalHistory: [result.evalEntry, ...existingHistory],
          };
        }

        const nextUsers = usersList.map((u) => (u.id === targetUser.id ? updatedUser : u));
        const nextHezi = { ...current.hezi, users: nextUsers, lastModified: nowTs };
        saveHeziStateToDb(nextHezi, nowTs);
        await saveHeziToSupabase(nextHezi, nowTs);

        return new Response(
          JSON.stringify({
            ok: true,
            prevOvr,
            nextOvr,
            user: updatedUser,
            updatedAt: nowTs,
          }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5d. Granular Per-Event Court Master Mutation (/api/hezi/pelada/mutate)
      if (url.pathname === "/api/hezi/pelada/mutate" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as {
          eventId?: number;
          peladaInstance?: Record<string, unknown>;
          updatedAt?: number;
        };
        if (typeof body.eventId !== "number" || !body.peladaInstance) {
          return new Response(JSON.stringify({ ok: false, error: "invalid_payload" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        let current: any = null;
        try {
          current = await loadFullSyncStateFromSupabase();
        } catch {
          /* fallback */
        }
        if (!current || !current.hezi) current = loadFullSyncStateFromDb();

        const evsList: HeziEventItem[] = Array.isArray(current?.hezi?.evs) ? current.hezi.evs : [];
        const targetEv = evsList.find((e) => e.id === body.eventId);
        const isGlobalStaff = session.role === "admin" || session.role === "professor";
        const isOwningPartner =
          session.role === "partner" &&
          Boolean(session.partnerId) &&
          targetEv?.partnerId === session.partnerId;

        if (!isGlobalStaff && !isOwningPartner) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const nowTs = body.updatedAt || Date.now();
        const prevPelada = (current?.pelada as Record<string, unknown>) || {};
        const prevMap =
          (prevPelada.peladasByEvent as Record<string, unknown>) || {};
        const nextPelada = {
          ...prevPelada,
          lastModified: nowTs,
          peladasByEvent: {
            ...prevMap,
            [String(body.eventId)]: body.peladaInstance,
          },
        };

        savePeladaStateToDb(nextPelada, nowTs);
        await savePeladaToSupabase(nextPelada, nowTs);

        return new Response(
          JSON.stringify({ ok: true, updatedAt: nowTs }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 5e. Immutable Billing Activity Log & Summary (/api/hezi/billing/log & /summary)
      if (url.pathname === "/api/hezi/billing/log" && request.method === "POST") {
        const session = getSessionFromRequest(request);
        if (!session) {
          return new Response(JSON.stringify({ ok: false, error: "unauthorized" }), {
            status: 401,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }

        const body = (await request.json().catch(() => ({}))) as Partial<BillingActivityLog>;
        if (!body.partnerId || typeof body.userId !== "number") {
          return new Response(JSON.stringify({ ok: false, error: "invalid_payload" }), {
            status: 400,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const nowTs = Date.now();
        const dateKey = body.dateKey || getBrazilDateKey(nowTs);
        const [yr, mo] = dateKey.split("-");
        const monthKey = body.monthKey || `${yr}-${mo}`;
        const activityType = body.activityType || "event_checkin";
        const source =
          body.source ||
          (activityType === "training_checkin" ? "training" : "event");

        const entry: BillingActivityLog = {
          id: body.id || `bill-${nowTs}-${body.userId}-${body.partnerId}`,
          partnerId: body.partnerId,
          userId: body.userId,
          userName: body.userName || `Atleta #${body.userId}`,
          monthKey,
          dateKey,
          sessionKey: body.sessionKey || "default",
          source,
          activityType,
          createdAt: nowTs,
        };
        appendBillingLog(entry);

        try {
          const current: any =
            (await loadFullSyncStateFromSupabase()) || loadFullSyncStateFromDb();
          if (current?.hezi) {
            const existingLogs: BillingActivityLog[] = Array.isArray(current.hezi.billingLogs)
              ? current.hezi.billingLogs
              : [];
            const nextHezi = {
              ...current.hezi,
              lastModified: nowTs,
              billingLogs: existingLogs.some((b) => b.id === entry.id)
                ? existingLogs
                : [...existingLogs, entry],
            };
            await saveHeziToSupabase(nextHezi, nowTs);
          }
        } catch {
          /* segue com SQLite */
        }

        return new Response(JSON.stringify({ ok: true, entry }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      if (url.pathname === "/api/hezi/billing/summary" && request.method === "GET") {
        const session = getSessionFromRequest(request);
        if (!session || (session.role !== "admin" && session.role !== "partner")) {
          return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
            status: 403,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          });
        }
        const d = new Date();
        const defaultMonth = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        const monthKey = url.searchParams.get("month") || defaultMonth;
        const requestedPartnerId = url.searchParams.get("partnerId") || undefined;
        const scopedPartnerId =
          session.role === "partner" ? session.partnerId : requestedPartnerId;

        type BillingRow = {
          partnerId: string;
          userId: number;
          dateKey: string;
          isTraining: boolean;
        };
        const dedupRows = new Map<string, BillingRow>();

        try {
          const current: any =
            (await loadFullSyncStateFromSupabase()) || loadFullSyncStateFromDb();
          const persistedLogs: BillingActivityLog[] = Array.isArray(current?.hezi?.billingLogs)
            ? current.hezi.billingLogs
            : [];
          for (const log of persistedLogs) {
            if (!log || log.monthKey !== monthKey) continue;
            if (scopedPartnerId && log.partnerId !== scopedPartnerId) continue;
            const isTraining =
              log.source === "training" || log.activityType === "training_checkin";
            const resolvedDateKey = log.dateKey || monthKey;
            const key = `${log.partnerId}:${log.userId}:${resolvedDateKey}:${isTraining ? "tr" : "ev"}`;
            if (!dedupRows.has(key)) {
              dedupRows.set(key, {
                partnerId: log.partnerId,
                userId: log.userId,
                dateKey: resolvedDateKey,
                isTraining,
              });
            }
          }

          const persistedUsers: any[] = Array.isArray(current?.hezi?.users)
            ? current.hezi.users
            : [];
          for (const usr of persistedUsers) {
            if (!Array.isArray(usr?.gpHistory)) continue;
            for (const entry of usr.gpHistory) {
              const pid = entry?.partnerId || usr.basePartnerId || usr.base_partner_id;
              if (!pid || pid === "hezi") continue;
              if (scopedPartnerId && pid !== scopedPartnerId) continue;
              let entryMonth = "";
              let entryDateKey = typeof entry?.dateKey === "string" ? entry.dateKey : "";
              if (entryDateKey.length >= 7) {
                entryMonth = entryDateKey.slice(0, 7);
              } else if (typeof entry?.date === "string") {
                const br = entry.date.match(/^(\d{2})\/(\d{2})\/(\d{4})/);
                if (br) {
                  entryDateKey = `${br[3]}-${br[2]}-${br[1]}`;
                  entryMonth = `${br[3]}-${br[2]}`;
                } else if (/^\d{4}-\d{2}/.test(entry.date)) {
                  entryDateKey = entry.date.slice(0, 10);
                  entryMonth = entry.date.slice(0, 7);
                }
              }
              if (entryMonth !== monthKey) continue;
              const reasonLower = String(entry?.reason || "").toLowerCase();
              const isTraining =
                !reasonLower.includes("pelada") &&
                !reasonLower.includes("torneio") &&
                !reasonLower.includes("evento");
              const key = `${pid}:${usr.id}:${entryDateKey || entry.id}:${isTraining ? "tr" : "ev"}`;
              if (!dedupRows.has(key)) {
                dedupRows.set(key, {
                  partnerId: pid,
                  userId: usr.id,
                  dateKey: entryDateKey || monthKey,
                  isTraining,
                });
              }
            }
          }
        } catch {
          /* fallback para SQLite local abaixo */
        }

        const localSummary = getBillingSummary(monthKey, scopedPartnerId);
        let summary = localSummary;

        if (dedupRows.size > 0) {
          const byPartner = new Map<
            string,
            {
              allUsers: Set<number>;
              trainingUsers: Set<number>;
              eventUsers: Set<number>;
              totalCheckins: number;
              trainingCheckins: number;
              eventCheckins: number;
            }
          >();
          for (const row of dedupRows.values()) {
            let bucket = byPartner.get(row.partnerId);
            if (!bucket) {
              bucket = {
                allUsers: new Set<number>(),
                trainingUsers: new Set<number>(),
                eventUsers: new Set<number>(),
                totalCheckins: 0,
                trainingCheckins: 0,
                eventCheckins: 0,
              };
              byPartner.set(row.partnerId, bucket);
            }
            bucket.allUsers.add(row.userId);
            bucket.totalCheckins += 1;
            if (row.isTraining) {
              bucket.trainingUsers.add(row.userId);
              bucket.trainingCheckins += 1;
            } else {
              bucket.eventUsers.add(row.userId);
              bucket.eventCheckins += 1;
            }
          }
          summary = Array.from(byPartner.entries()).map(([partnerId, b]) => ({
            partnerId,
            monthKey,
            activeStudentsCount: b.allUsers.size,
            totalCheckins: b.totalCheckins,
            trainingActiveStudentsCount: b.trainingUsers.size,
            trainingCheckins: b.trainingCheckins,
            eventActiveStudentsCount: b.eventUsers.size,
            eventCheckins: b.eventCheckins,
            studentIds: Array.from(b.allUsers),
          }));
        }

        return new Response(
          JSON.stringify({ ok: true, monthKey, summary }),
          {
            status: 200,
            headers: { "content-type": "application/json", "cache-control": "no-store" },
          },
        );
      }

      // 6. Production Error Telemetry Endpoint (/api/hezi/telemetry/error)
      if (url.pathname === "/api/hezi/telemetry/error" && request.method === "POST") {
        try {
          const errBody = await request.json();
          console.error("[HEZI_CLIENT_ERROR]", JSON.stringify(errBody));
        } catch {
          /* ignore malformed telemetry */
        }
        return new Response(JSON.stringify({ ok: true }), {
          status: 200,
          headers: { "content-type": "application/json", "cache-control": "no-store" },
        });
      }

      const handler = await getServerEntry();
      const response = await handler.fetch(request, env, ctx);
      return await normalizeCatastrophicSsrResponse(response);
    } catch (error) {
      console.error(error);
      return new Response(renderErrorPage(), {
        status: 500,
        headers: { "content-type": "text/html; charset=utf-8" },
      });
    }
  },
};
