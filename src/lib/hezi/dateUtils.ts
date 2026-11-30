export function getSaoPauloParts(date = new Date()): {
  year: number;
  month: number;
  day: number;
  dateKey: string;
  monthKey: string;
} {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const dateKey = fmt.format(date); // YYYY-MM-DD
  const [y, m, d] = dateKey.split("-").map(Number);
  return {
    year: y,
    month: m,
    day: d,
    dateKey,
    monthKey: dateKey.slice(0, 7),
  };
}

export function getIsoWeekKey(date = new Date()): string {
  const { year, month, day } = getSaoPauloParts(date);
  const utc = new Date(Date.UTC(year, month - 1, day));
  const dayNum = utc.getUTCDay() || 7;
  utc.setUTCDate(utc.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(utc.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((utc.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${utc.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

export function isPreviousIsoWeek(prevWeekKey: string | undefined, currentWeekKey: string): boolean {
  if (!prevWeekKey) return false;
  const [py, pw] = prevWeekKey.split("-W").map(Number);
  const [cy, cw] = currentWeekKey.split("-W").map(Number);
  if (!py || !pw || !cy || !cw) return false;
  if (cy === py) return cw - pw === 1;
  if (cy === py + 1 && cw === 1) return pw >= 52;
  return false;
}
