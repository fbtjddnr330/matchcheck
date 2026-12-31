import { createSign } from "crypto";

function base64url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

async function getAccessToken(): Promise<string> {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const rawKey = process.env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY;
  if (!email || !rawKey) {
    throw new Error("google_service_account_not_configured");
  }
  const privateKey = rawKey.replace(/\\n/g, "\n");

  const now = Math.floor(Date.now() / 1000);
  const header = base64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claim = base64url(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  );
  const signer = createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const signature = base64url(signer.sign(privateKey));
  const jwt = `${header}.${claim}.${signature}`;

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }),
  });
  if (!res.ok) throw new Error("google_auth_failed");
  const data = await res.json();
  return data.access_token as string;
}

export class SheetAccessError extends Error {
  constructor(public code: "no_access" | "tab_not_found" | "fetch_failed") {
    super(code);
  }
}

export async function fetchSheetValues(
  spreadsheetId: string,
  tabName: string
): Promise<{ headers: string[]; rows: string[][] }> {
  const token = await getAccessToken();
  const range = encodeURIComponent(`'${tabName}'`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueRenderOption=UNFORMATTED_VALUE`,
    { headers: { Authorization: `Bearer ${token}` } }
  );

  if (res.status === 403 || res.status === 404) {
    throw new SheetAccessError("no_access");
  }
  if (res.status === 400) {
    throw new SheetAccessError("tab_not_found");
  }
  if (!res.ok) {
    throw new SheetAccessError("fetch_failed");
  }

  const data = await res.json();
  const values: unknown[][] = data.values ?? [];
  if (values.length < 2) {
    throw new SheetAccessError("tab_not_found");
  }
  const headers = values[0].map((h, i) => (h?.toString().trim() || `컬럼 ${i + 1}`));
  const rows = values
    .slice(1)
    .map((r) => r.map((c) => c?.toString() ?? ""))
    .filter((r) => r.some((c) => c.trim()));
  return { headers, rows };
}

// 되돌려쓰기용: 필터 없이 원본 행 그대로(시트 행번호 계산 위해). values[0]=1행(헤더).
export async function fetchSheetRaw(
  spreadsheetId: string,
  tabName: string
): Promise<string[][]> {
  const token = await getAccessToken();
  const range = encodeURIComponent(`'${tabName}'`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueRenderOption=UNFORMATTED_VALUE`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (res.status === 403 || res.status === 404) throw new SheetAccessError("no_access");
  if (res.status === 400) throw new SheetAccessError("tab_not_found");
  if (!res.ok) throw new SheetAccessError("fetch_failed");
  const data = await res.json();
  const values: unknown[][] = data.values ?? [];
  return values.map((r) => r.map((c) => (c == null ? "" : c.toString())));
}

// 맨 아래에 새 행 추가(append). 기존 행을 건드리지 않아 안전하다. rowValues[0]=A열부터.
export async function appendSheetRow(
  spreadsheetId: string,
  tabName: string,
  rowValues: (string | number)[]
): Promise<void> {
  const token = await getAccessToken();
  const range = encodeURIComponent(`'${tabName}'!A1`);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ values: [rowValues] }),
    }
  );
  if (res.status === 403 || res.status === 404) throw new SheetAccessError("no_access");
  if (!res.ok) throw new SheetAccessError("fetch_failed");
}

// 셀 하나 쓰기. a1Range 예: "'26년12월'!G5"
export async function updateSheetCell(
  spreadsheetId: string,
  a1Range: string,
  value: string
): Promise<void> {
  const token = await getAccessToken();
  const range = encodeURIComponent(a1Range);
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${range}?valueInputOption=USER_ENTERED`,
    {
      method: "PUT",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ values: [[value]] }),
    }
  );
  if (res.status === 403 || res.status === 404) throw new SheetAccessError("no_access");
  if (!res.ok) throw new SheetAccessError("fetch_failed");
}
