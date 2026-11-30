import type { HpLedgerEntry, PartnerMatch, PartnerRegistration } from "../types";

export function countTournamentsPlayed(params: {
  userId: number;
  registrations: PartnerRegistration[];
  matches: PartnerMatch[];
  hpLedger: HpLedgerEntry[];
}): number {
  const { userId, registrations, matches, hpLedger } = params;
  const subEventIds = new Set<string>();

  for (const reg of registrations) {
    if (reg.approval_status === "recusado" || reg.approval_status === "desclassificado") {
      continue;
    }
    const isIndividualMatch = reg.user_id === userId && reg.checked_in;
    const isRosterMatch = (reg.roster_checkins || []).some(
      (rc) => rc.user_id === userId && rc.checked_in,
    );
    if (!isIndividualMatch && !isRosterMatch) continue;

    // Verificar se não foi W.O. sem jogar nenhuma partida
    const regMatches = matches.filter(
      (m) =>
        m.sub_event_id === reg.sub_event_id &&
        (m.player_a_id === reg.id || m.player_b_id === reg.id) &&
        m.status === "finalizado",
    );
    const playedAny = regMatches.some((m) => m.result_type === "played");
    const lostByWo = regMatches.some(
      (m) => m.result_type === "wo" && m.winner_id !== reg.id,
    );
    if (lostByWo && !playedAny) continue;

    subEventIds.add(reg.sub_event_id);
  }

  for (const entry of hpLedger) {
    if (entry.status === "active" && entry.user_id === userId) {
      subEventIds.add(entry.sub_event_id);
    }
  }

  return subEventIds.size;
}
