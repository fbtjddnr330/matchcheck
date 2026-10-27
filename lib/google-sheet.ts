export const DEFAULT_TAB_PATTERN = "{yy}년{m}월";

export function extractSpreadsheetId(url: string): string | null {
  const m = url.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  return m ? m[1] : null;
}

export function formatTabName(pattern: string, date: Date): string {
  const kstParts = new Intl.DateTimeFormat("en-US", {
    timeZone: "Asia/Seoul",
    year: "numeric",
    month: "numeric",
  }).formatToParts(date);
  const yyyy = kstParts.find((p) => p.type === "year")!.value;
  const m = Number(kstParts.find((p) => p.type === "month")!.value);
  const yy = yyyy.slice(2);
  const mm = String(m).padStart(2, "0");

  return pattern
    .replaceAll("{yyyy}", yyyy)
    .replaceAll("{yy}", yy)
    .replaceAll("{mm}", mm)
    .replaceAll("{m}", String(m));
}

export function buildGvizCsvUrl(spreadsheetId: string, tabName: string): string {
  const params = new URLSearchParams({ tqx: "out:csv", sheet: tabName });
  return `https://docs.google.com/spreadsheets/d/${spreadsheetId}/gviz/tq?${params.toString()}`;
}
