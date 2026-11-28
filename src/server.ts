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
  getBrazilDateKey,
  hasConfirmedTrainingCheckinToday,
  recomputeGpByPartner,
  type HeziUser,
  type HeziEventItem,
  type HeziNotification,
  type BillingActivityLog,
} from "./lib/hezi/store";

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
            saveHeziStateToDb(body.hezi, body.heziUpdatedAt);
            await saveHeziToSupabase(body.hezi, body.heziUpdatedAt);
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
        const { user } = (await request.json()) as { user: any };
        const ok = user?.id ? await upsertSingleUserInSupabase(user) : false;
        return new Response(JSON.stringify({ ok }), {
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
        if (!partner || !partner.active || !partner.modules?.training) {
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
        if (!partner || !partner.active || !partner.modules?.training) {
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
        };
        const nextUsers = usersList.map((u) => (u.id === targetUser.id ? updatedUser : u));
        const nextHezi = { ...current.hezi, users: nextUsers, lastModified: nowTs };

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
        const isPartnerOwner = session.role === "partner" && session.partnerId === walletId;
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

        const seasonId = body.seasonId || "2026-T1";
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
          title: body.title || `Nível ${body.level}`,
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

        if (body.action === "create" || body.action === "update" || body.action === "delete") {
          if (!isGlobalStaff && !(isPartner && partnerObj?.active && partnerObj?.modules?.events)) {
            return new Response(JSON.stringify({ ok: false, error: "forbidden" }), {
              status: 403,
              headers: { "content-type": "application/json", "cache-control": "no-store" },
            });
          }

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
            };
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
          JSON.stringify({ ok: true, evs: nextEvs, updatedAt: nowTs }),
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

        const summary = getBillingSummary(monthKey, scopedPartnerId);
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
