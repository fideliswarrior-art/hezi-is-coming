import type { HpLedgerEntry, PartnerMatch, PartnerRegistration } from "../types";

export function isRegistrationCheckedInForUser(
  reg: PartnerRegistration,
  userId?: number | null,
): boolean {
  if (reg.approval_status === "recusado" || reg.approval_status === "desclassificado") {
    return false;
  }
  if (userId != null) {
    const individual = reg.user_id === userId && reg.checked_in;
    const roster = (reg.roster_checkins || []).some(
      (rc) => rc.user_id === userId && rc.checked_in,
    );
    return individual || roster;
  }
  return reg.checked_in || (reg.roster_checkins || []).some((rc) => rc.checked_in);
}

export function hasPlayedWithoutWoOnly(
  reg: PartnerRegistration,
  matches: PartnerMatch[],
): boolean {
  const regMatches = matches.filter(
    (m) =>
      m.sub_event_id === reg.sub_event_id &&
      (m.player_a_id === reg.id || m.player_b_id === reg.id) &&
      m.status === "finalizado",
  );
  const playedAny = regMatches.some((m) => m.result_type === "played");
  const lostByWo = regMatches.some((m) => m.result_type === "wo" && m.winner_id !== reg.id);
  return !(lostByWo && !playedAny);
}

export function hasValidTournamentParticipation(params: {
  reg: PartnerRegistration;
  userId?: number | null;
  matches: PartnerMatch[];
}): boolean {
  const { reg, userId, matches } = params;
  if (!isRegistrationCheckedInForUser(reg, userId)) return false;
  return hasPlayedWithoutWoOnly(reg, matches);
}

export function countTournamentsPlayed(params: {
  userId: number;
  registrations: PartnerRegistration[];
  matches: PartnerMatch[];
  hpLedger: HpLedgerEntry[];
}): number {
  const { userId, registrations, matches, hpLedger } = params;
  const subEventIds = new Set<string>();

  for (const reg of registrations) {
    if (!hasValidTournamentParticipation({ reg, userId, matches })) continue;
    subEventIds.add(reg.sub_event_id);
  }

  for (const entry of hpLedger) {
    if (entry.status === "active" && entry.user_id === userId) {
      subEventIds.add(entry.sub_event_id);
    }
  }

  return subEventIds.size;
}
