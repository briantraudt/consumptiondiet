import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { FakeDb } from "./fake-db";
import { sessionCode, openTokens, randomToken } from "../src/lib/withings-api";
import { approveScaleSession, beginScaleOAuth, clearScaleAccess, connectionForUser, consumeOAuthState, createScaleConnection, createScaleSession, getScaleSession, syncScale } from "../src/lib/withings-store";
const state = vi.hoisted(() => ({ db: null as unknown as FakeDb }));
vi.mock("../src/lib/db",()=>({db:()=>state.db}));
const now = Date.parse("2026-12-15T15:00:00Z");
const tokens = {access:"access-secret",refresh:"refresh-secret",expires:now+3600000,user:"1234"};
function user(id:string,eligible=true) {
  state.db.tables.users.push(state.db.newRow("users",{id,phone:id,age_confirmed_at:eligible?new Date(now).toISOString():null,sms_consent_at:new Date(now).toISOString()}));
  state.db.tables.enrollments.push(state.db.newRow("enrollments",{user_id:id,status:"active"}));
}
beforeEach(()=>{
  state.db = new FakeDb();
  vi.stubEnv("WITHINGS_ENABLED","true"); vi.stubEnv("WITHINGS_CLIENT_ID","id"); vi.stubEnv("WITHINGS_CLIENT_SECRET","secret"); vi.stubEnv("WITHINGS_TOKEN_KEY",Buffer.alloc(32,7).toString("base64"));
  user("a"); user("b"); user("minor",false);
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe("private Withings connection lifecycle",()=>{
  it("requires the enrolled adult's phone and rejects replay by a different account",async()=>{
    const token=await createScaleSession(now), code="SCALE "+sessionCode(token);
    expect((await getScaleSession(token,now))?.user_id).toBeNull();
    await approveScaleSession("minor",code,now);
    expect((await getScaleSession(token,now))?.user_id).toBeNull();
    await approveScaleSession("a",code,now);
    await approveScaleSession("b",code,now);
    expect((await getScaleSession(token,now))?.user_id).toBe("a");
    expect(await getScaleSession(token,now+31*60000)).toBeNull();
    expect(await getScaleSession(randomToken(),now)).toBeNull();
  });
  it("rejects expired codes and binds OAuth state to the verified session",async()=>{
    const expired=await createScaleSession(now);
    await approveScaleSession("a","SCALE "+sessionCode(expired),now+11*60000);
    expect(await getScaleSession(expired,now+11*60000)).toBeNull();
    const a=await createScaleSession(now),b=await createScaleSession(now);
    await approveScaleSession("a","SCALE "+sessionCode(a),now);
    await approveScaleSession("b","SCALE "+sessionCode(b),now);
    const sa=(await getScaleSession(a,now))!,sb=(await getScaleSession(b,now))!;
    const oauth=await beginScaleOAuth(sa,now);
    expect(await consumeOAuthState(sb,oauth,now)).toBe(false);
    expect(await consumeOAuthState(sa,oauth,now)).toBe(true);
    expect(await consumeOAuthState(sa,oauth,now)).toBe(false);
  });
  it("encrypts credentials, isolates users, syncs provider readings and removes them on opt-out",async()=>{
    const id=await createScaleConnection("a",tokens,now);
    const connection=(await connectionForUser("a"))!;
    expect(connection.token_ciphertext).not.toContain(tokens.access);
    expect(openTokens(connection.token_ciphertext,id)).toEqual(tokens);
    expect(await connectionForUser("b")).toBeNull();
    await expect(createScaleConnection("b",tokens,now)).rejects.toThrow();
    await expect(createScaleConnection("minor",tokens,now)).rejects.toThrow();
    const fetcher=vi.fn(async (_url:string, init:RequestInit)=>{
      const body=init.body as URLSearchParams;
      return Response.json({status:0,body:body.get("action")==="getmeas"?{measuregrps:[{grpid:1,category:1,date:now/1000+1,attrib:0,deviceid:"test",measures:[{type:1,value:80,unit:0}]}]}:{}});
    });
    vi.stubGlobal("fetch",fetcher);
    expect(await syncScale(id,"9999",now+5000)).toBe("missing");
    expect(fetcher).not.toHaveBeenCalled();
    expect(await syncScale(id,"1234",now+5000)).toBe("ok");
    expect((await connectionForUser("a"))?.readings).toEqual([{id:"1",at:new Date(now+1000).toISOString(),kg:80,source:"device"}]);
    const token=await createScaleSession(now);
    await approveScaleSession("a","SCALE "+sessionCode(token),now);
    state.db.tables.users[0].sms_opted_out_at=new Date(now).toISOString();
    expect(await getScaleSession(token,now)).toBeNull();
    await clearScaleAccess("a");
    expect(await connectionForUser("a")).toBeNull();
    expect(state.db.tables.withings_sessions).toHaveLength(0);
  });
});
