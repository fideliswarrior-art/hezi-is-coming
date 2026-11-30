import type { HeziUser } from "./store";

export function normalizeBrazilianPhone(raw?: string | null): string {
  if (!raw) return "";
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("55") && (digits.length === 12 || digits.length === 13)) {
    digits = digits.slice(2);
  }
  return digits;
}

/**
 * Busca exata por e-mail completo, @username exato ou WhatsApp completo (10-11 dígitos)
 * para evitar listagem parcial de usuários da base (LGPD).
 */
export function matchesExactUserQuery(user: HeziUser, rawQuery: string): boolean {
  const trimmed = rawQuery.trim();
  if (!trimmed) return false;

  const lower = trimmed.toLowerCase();
  const cleanUsername = lower.replace(/^@/, "");

  if (lower.includes("@") && !lower.startsWith("@")) {
    return (user.email || "").trim().toLowerCase() === lower;
  }

  if (trimmed.startsWith("@")) {
    return cleanUsername.length > 0 && (user.username || "").trim().toLowerCase() === cleanUsername;
  }

  const queryDigits = normalizeBrazilianPhone(trimmed);
  if (queryDigits.length >= 10 && queryDigits.length <= 11 && /^\+?[\d\s().-]+$/.test(trimmed)) {
    const userDigits = normalizeBrazilianPhone(user.wpp);
    return userDigits.length >= 10 && userDigits === queryDigits;
  }

  // Sem prefixo '@': permite @username exato (sem listar parciais)
  return cleanUsername.length >= 2 && (user.username || "").trim().toLowerCase() === cleanUsername;
}
