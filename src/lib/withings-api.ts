import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { appUrl } from "./config";

const API = "https://wbsapi.withings.net";
export const WITHINGS_CALLBACK = () => appUrl() + "/api/withings/callback";
export const randomToken = () => randomBytes(32).toString("base64url");
export const tokenHash = (value: string) => createHash("sha256").update(value).digest("hex");
export const sessionCode = (token: string) => tokenHash("scale-code:" + token).slice(0, 12).toUpperCase();
export const validToken = (value: string) => /^[A-Za-z0-9_-]{43}$/.test(value);
export const validUuid = (value: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(value);
function tokenKey() {
  const key = Buffer.from(process.env.WITHINGS_TOKEN_KEY ?? "", "base64");
  if (key.length !== 32) throw new Error("Withings token key is not configured.");
  return key;
}
export function withingsEnabled() {
  return process.env.WITHINGS_ENABLED === "true" && Boolean(process.env.WITHINGS_CLIENT_ID && process.env.WITHINGS_CLIENT_SECRET) &&
    Buffer.from(process.env.WITHINGS_TOKEN_KEY ?? "", "base64").length === 32;
}

export type Tokens = { access: string; refresh: string; expires: number; user: string };
export type ScaleReading = { id: string; at: string; kg: number; source: "device" | "other" };

export function sealTokens(tokens: Tokens, id: string): string {
  const iv = randomBytes(12), cipher = createCipheriv("aes-256-gcm", tokenKey(), iv);
  cipher.setAAD(Buffer.from("withings:" + id));
  const ciphertext = Buffer.concat([cipher.update(JSON.stringify(tokens), "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), ciphertext].map(v => v.toString("base64url")).join(".");
}
export function openTokens(value: string, id: string): Tokens {
  const [iv, tag, ciphertext] = value.split(".").map(v => Buffer.from(v, "base64url"));
  const decipher = createDecipheriv("aes-256-gcm", tokenKey(), iv);
  decipher.setAAD(Buffer.from("withings:" + id));
  decipher.setAuthTag(tag);
  return JSON.parse(Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8")) as Tokens;
}
export function hookKey(id: string) {
  return createHmac("sha256", tokenKey()).update("withings-notify:" + id).digest("base64url");
}
export function validHook(id: string, key: string) {
  if (!validUuid(id) || !validToken(key) || !withingsEnabled()) return false;
  return timingSafeEqual(Buffer.from(hookKey(id)), Buffer.from(key));
}
export const hookUrl = (id: string) => appUrl() + "/api/withings/notify/" + id + "/" + hookKey(id);

export function authorizationUrl(state: string) {
  const url = new URL("https://account.withings.com/oauth2_user/authorize2");
  url.search = new URLSearchParams({ response_type: "code", client_id: process.env.WITHINGS_CLIENT_ID ?? "",
    scope: "user.metrics", redirect_uri: WITHINGS_CALLBACK(), state }).toString();
  return url.toString();
}

export class WithingsError extends Error {
  constructor(public status: number) { super("Withings request failed."); }
}
async function post(path: string, fields: Record<string, string>, access?: string): Promise<Record<string, unknown>> {
  const response = await fetch(API + path, {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded", ...(access ? { Authorization: "Bearer " + access } : {}) },
    body: new URLSearchParams(fields), cache: "no-store", signal: AbortSignal.timeout(10_000),
  });
  const data = await response.json().catch(() => null) as { status?: number; body?: Record<string, unknown> } | null;
  if (!response.ok || data?.status !== 0) throw new WithingsError(Number(data?.status) || response.status);
  return data.body ?? {};
}
export async function getTokens(grant: { code: string } | { refresh: string }, now = Date.now()): Promise<Tokens> {
  const body = await post("/v2/oauth2", {
    action: "requesttoken", client_id: process.env.WITHINGS_CLIENT_ID ?? "", client_secret: process.env.WITHINGS_CLIENT_SECRET ?? "",
    ...("code" in grant ? { grant_type: "authorization_code", code: grant.code, redirect_uri: WITHINGS_CALLBACK() } :
      { grant_type: "refresh_token", refresh_token: grant.refresh }),
  });
  const user = String(body.userid ?? "");
  if (!/^\d{1,30}$/.test(user) || typeof body.access_token !== "string" || !body.access_token ||
      typeof body.refresh_token !== "string" || !body.refresh_token || typeof body.expires_in !== "number" || body.expires_in <= 0) {
    throw new Error("Invalid Withings token response.");
  }
  return { user, access: body.access_token, refresh: body.refresh_token, expires: now + body.expires_in * 1000 };
}
export function parseReadings(groups: unknown, from: number, to: number): ScaleReading[] {
  if (!Array.isArray(groups)) throw new Error("Invalid measure response.");
  const result = new Map<string, ScaleReading>();
  for (const g of groups) {
    if (!g || g.category !== 1 || !Number.isSafeInteger(g.date) || g.date < from || g.date > to ||
        !/^\d{1,30}$/.test(String(g.grpid)) || !Array.isArray(g.measures)) continue;
    const m = g.measures.find((m: { type?: number }) => m?.type === 1);
    if (!m || !Number.isFinite(m.value) || !Number.isInteger(m.unit) || m.unit < -8 || m.unit > 3) continue;
    const kg = m.value * 10 ** m.unit;
    if (!Number.isFinite(kg) || kg <= 0 || kg > 1000) continue;
    // Do not represent a device reading as proof of a specific person's identity.
    const source = g.attrib === 0 && (g.deviceid || g.hash_deviceid) ? "device" : "other";
    // Ambiguous or unassigned measurements should not be stored.
    if (g.attrib === 1 || g.attrib === 4 || g.attrib === 5) continue;
    result.set(String(g.grpid), { id: String(g.grpid), at: new Date(g.date * 1000).toISOString(), kg, source });
  }
  return [...result.values()].sort((a,b) => b.at.localeCompare(a.at));
}
export async function fetchReadings(access: string, from: number, to: number): Promise<ScaleReading[]> {
  const groups: unknown[] = [];
  let offset: number | undefined;
  // 30-day window, no historical backfill. Fail safely rather than silently truncate a provider page.
  for (let page = 0; page < 10; page++) {
    const data = await post("/measure", { action: "getmeas", meastype: "1", category: "1",
      startdate: String(from), enddate: String(to), ...(offset === undefined ? {} : { offset: String(offset) }) }, access);
    if (!Array.isArray(data.measuregrps)) throw new Error("Invalid Withings measurements.");
    groups.push(...data.measuregrps);
    if (!data.more) return parseReadings(groups, from, to).slice(0, 200);
    if (typeof data.offset !== "number" || data.offset === offset) throw new Error("Invalid Withings pagination.");
    offset = data.offset;
  }
  throw new Error("Withings pagination limit reached.");
}
export async function manageHook(action: "subscribe" | "revoke", access: string, id: string) {
  await post("/notify", { action, callbackurl: hookUrl(id), appli: "1" }, access);
}
