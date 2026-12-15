// Engagement signals only. Never infer health, addiction severity or crisis risk.
export function encouragementFlag(day: number, checkIns: { day_number: number | null; won: boolean }[]): string | null {
  if (day < 2) return null;
  const latest = checkIns.filter(c => c.day_number !== null && c.day_number! < day).sort((a,b) => b.day_number! - a.day_number!)[0];
  if (latest?.day_number === day - 1 && latest.won === false) return "Recent off-plan day";
  if (day >= 3 && (!latest || latest.day_number! <= day - 3)) return "Two or more missed check-ins";
  return null;
}
