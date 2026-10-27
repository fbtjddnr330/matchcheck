import * as XLSX from "xlsx";
import * as cptable from "xlsx/dist/cpexcel.full.mjs";

XLSX.set_cptable(cptable);

function decodeCsv(buf: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder("euc-kr").decode(buf);
  }
}

export function parseRosterBuffer(
  buf: ArrayBuffer,
  isCsv: boolean
): { headers: string[]; rows: string[][] } {
  // CSV는 텍스트 인코딩이 파일마다 다를 수 있어(한국 엑셀 기본값은 UTF-8이
  // 아닌 EUC-KR인 경우가 많음) 직접 디코딩해서 깨짐을 방지한다.
  const workbook = isCsv
    ? XLSX.read(decodeCsv(buf), { type: "string" })
    : XLSX.read(buf, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json<string[]>(sheet, {
    header: 1,
    raw: false,
  });
  if (data.length < 2) {
    throw new Error("파일에서 데이터를 찾을 수 없어요");
  }

  return {
    headers: data[0].map((h, i) => h?.toString().trim() || `컬럼 ${i + 1}`),
    rows: data.slice(1).filter((r) => r.some((c) => c?.toString().trim())),
  };
}

export async function parseRosterFile(
  file: File
): Promise<{ headers: string[]; rows: string[][] }> {
  const buf = await file.arrayBuffer();
  const isCsv = file.name.toLowerCase().endsWith(".csv");
  return parseRosterBuffer(buf, isCsv);
}
