export function startOfTodayKstIso() {
  const now = new Date();
  const kstNow = new Date(now.getTime() + 9 * 60 * 60 * 1000);
  const kstMidnightUtc = Date.UTC(
    kstNow.getUTCFullYear(),
    kstNow.getUTCMonth(),
    kstNow.getUTCDate()
  );
  return new Date(kstMidnightUtc - 9 * 60 * 60 * 1000).toISOString();
}
