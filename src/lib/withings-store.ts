import { randomUUID } from "node:crypto";
import { db } from "./db";
import { fetchReadings, getTokens, manageHook, openTokens, randomToken, sealTokens, sessionCode, tokenHash, validToken, withingsEnabled, type ScaleReading, type Tokens } from "./withings-api";
export const SCALE_COOKIE = "__Host-cd_scale";
const MINUTE = 60_000;
export type ScaleSession = { token_hash: string; user_id: string | null; expires_at: string; oauth_state_hash: string | null; oauth_expires_at: string | null };
export type Connection = { id: string; user_id: string; provider_user: string; token_ciphertext: string; connected_at: string; last_sync_at: string | null; webhook_ready: boolean; sync_state: string; lease_id: string | null; lease_until: string | null; readings: ScaleReading[] };

export async function eligibleScaleUser(userId: string): Promise<boolean> {
  const { data, error } = await db().from("enrollments").select("id,users!inner(id)").eq("user_id", userId)
    .in("status", ["scheduled","active","paused","completed","continuing"])
    .not("users.age_confirmed_at","is",null).not("users.sms_consent_at","is",null).is("users.sms_opted_out_at",null).limit(1);
  return !error && Boolean(data?.length);
}

export async function createScaleSession(now = Date.now()) {
  const token = randomToken();
  const supabase = db();
  await supabase.from("withings_sessions").delete().lt("expires_at", new Date(now).toISOString());
  const { count, error: countError } = await supabase.from("withings_sessions").select("token_hash",{count:"exact",head:true}).is("user_id",null);
  if (countError || (count ?? 0) >= 2000) throw new Error("Scale verification temporarily unavailable.");
  const { error } = await supabase.from("withings_sessions").insert({
    token_hash: tokenHash(token), code_hash: tokenHash(sessionCode(token)), expires_at: new Date(now + 10 * MINUTE).toISOString(),
  });
  if (error) throw new Error("Could not start scale session.");
  return token;
}
export async function getScaleSession(token: string, now = Date.now()): Promise<ScaleSession | null> {
  if (!validToken(token) || !withingsEnabled()) return null;
  const { data, error } = await db().from("withings_sessions").select("*").eq("token_hash",tokenHash(token))
    .gt("expires_at",new Date(now).toISOString()).maybeSingle();
  if (error || !data) return null;
  const session = data as ScaleSession;
  if (session.user_id && !(await eligibleScaleUser(session.user_id))) return null;
  return session;
}

/** Only call from the signed incoming SMS handler. Codes are single-use. */
export async function approveScaleSession(userId: string, body: string, now = Date.now()): Promise<boolean> {
  const match = body.trim().match(/^SCALE ([A-F0-9]{12})$/i);
  if (!match) return false;
  if (!withingsEnabled() || !(await eligibleScaleUser(userId))) return true;
  await db().from("withings_sessions").update({ user_id: userId, expires_at: new Date(now + 30 * MINUTE).toISOString() })
    .eq("code_hash", tokenHash(match[1].toUpperCase())).is("user_id", null).gt("expires_at", new Date(now).toISOString());
  return true;
}
export async function closeScaleSession(token: string) {
  if (validToken(token)) await db().from("withings_sessions").delete().eq("token_hash", tokenHash(token));
}
export async function beginScaleOAuth(session: ScaleSession, now = Date.now()) {
  if (!session.user_id) throw new Error("Phone verification required.");
  const state = randomToken();
  const { data, error } = await db().from("withings_sessions")
    .update({ oauth_state_hash: tokenHash(state), oauth_expires_at: new Date(now + 10 * MINUTE).toISOString() })
    .eq("token_hash", session.token_hash).eq("user_id", session.user_id).gt("expires_at",new Date(now).toISOString()).select("token_hash").maybeSingle();
  if (error || !data) throw new Error("Scale session expired.");
  return state;
}
export async function consumeOAuthState(session: ScaleSession, state: string, now = Date.now()): Promise<boolean> {
  if (!session.user_id || !validToken(state)) return false;
  const { data, error } = await db().from("withings_sessions").update({ oauth_state_hash: null, oauth_expires_at: null })
    .eq("token_hash",session.token_hash).eq("user_id",session.user_id).eq("oauth_state_hash",tokenHash(state))
    .gt("oauth_expires_at",new Date(now).toISOString()).gt("expires_at",new Date(now).toISOString()).select("token_hash").maybeSingle();
  return !error && Boolean(data);
}
export async function connectionForUser(userId: string): Promise<Connection | null> {
  const { data, error } = await db().from("withings_connections").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Could not read scale connection.");
  return data as Connection | null;
}
export async function createScaleConnection(userId: string, tokens: Tokens, now = Date.now()) {
  if (!(await eligibleScaleUser(userId))) throw new Error("Phone verification required.");
  const id = randomUUID();
  // Uniqueness prevents attaching one Withings account to multiple Consumption Diet users.
  const { error } = await db().from("withings_connections").insert({
    id, user_id: userId, provider_user: tokens.user, connected_at: new Date(now).toISOString(),
    token_ciphertext: sealTokens(tokens, id),
  });
  if (error) throw new Error("Could not connect scale. Disconnect an existing connection first.");
  return id;
}
export async function syncScale(id: string, providerUser?: string, now = Date.now()): Promise<"ok"|"busy"|"error"|"missing"> {
  if (!withingsEnabled()) return "missing";
  const supabase = db(), lease = randomUUID();
  let query = supabase.from("withings_connections").update({ lease_id: lease, lease_until: new Date(now + 5 * MINUTE).toISOString() })
    .eq("id", id).or("lease_until.is.null,lease_until.lt." + new Date(now).toISOString());
  if (providerUser) query = query.eq("provider_user", providerUser);
  const { data, error } = await query.select("*").maybeSingle();
  if (error) return "error";
  if (!data) {
    let existing = supabase.from("withings_connections").select("id").eq("id",id);
    if (providerUser) existing = existing.eq("provider_user",providerUser);
    const result = await existing.maybeSingle();
    return result.error ? "error" : result.data ? "busy" : "missing";
  }
  const c = data as Connection;
  async function update(values: Record<string, unknown>) {
    const { data, error } = await supabase.from("withings_connections").update(values).eq("id", id).eq("lease_id",lease).select("id").maybeSingle();
    if (error || !data) throw new Error("Scale connection changed.");
  }
  try {
    if (!(await eligibleScaleUser(c.user_id))) {
      await supabase.from("withings_connections").delete().eq("id",id).eq("lease_id",lease);
      return "missing";
    }
    let tokens = openTokens(c.token_ciphertext,id);
    if (tokens.expires <= now + MINUTE) {
      tokens = await getTokens({ refresh: tokens.refresh },now);
      if (tokens.user !== c.provider_user) throw new Error("Withings account mismatch.");
      await update({ token_ciphertext: sealTokens(tokens,id) });
    }
    let subscribed = c.webhook_ready;
    if (!subscribed) {
      try { await manageHook("subscribe",tokens.access,id); subscribed = true; }
      catch { /* readings still sync; a manual refresh can retry the subscription */ }
    }
    const from = Math.floor(Math.max(Date.parse(c.connected_at),now - 30 * 86400000)/1000);
    const readings = await fetchReadings(tokens.access,from,Math.floor(now/1000));
    if (!(await eligibleScaleUser(c.user_id))) throw new Error("Scale connection no longer eligible.");
    await update({ readings, last_sync_at: new Date(now).toISOString(), webhook_ready: subscribed, sync_state: "ok", lease_id: null, lease_until: null });
    return "ok";
  } catch {
    // Never log tokens, provider payloads, or readings.
    await supabase.from("withings_connections").update({ sync_state:"error",readings:c.readings.filter(r=>Date.parse(r.at)>=now-30*86400000),lease_id:null,lease_until:null }).eq("id",id).eq("lease_id",lease);
    return "error";
  }
}
export async function disconnectScale(userId: string) {
  const supabase = db();
  const c = await connectionForUser(userId);
  if (!c) return;
  // Delete locally first; an in-flight sync cannot recreate this row.
  const { error } = await supabase.from("withings_connections").delete().eq("id",c.id).eq("user_id",userId);
  if (error) throw new Error("Could not disconnect scale.");
  // Best effort provider notification removal. Local access and stored readings are already gone.
  try {
    const tokens = openTokens(c.token_ciphertext,c.id);
    if (tokens.expires > Date.now()) await manageHook("revoke",tokens.access,c.id);
  } catch { /* Participant can also revoke authorization in Withings. */ }
}
export async function clearScaleAccess(userId: string) {
  await disconnectScale(userId);
  await db().from("withings_sessions").delete().eq("user_id",userId);
}
