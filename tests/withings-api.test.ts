import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authorizationUrl, fetchReadings, getTokens, hookKey, manageHook, openTokens, parseReadings, randomToken, sealTokens, sessionCode, tokenHash, validHook, withingsEnabled } from "@/lib/withings-api";
const id="10000000-0000-0000-0000-000000000001";
const tokens={user:"123",access:"test-a",refresh:"test-r",expires:1800000000000};
beforeEach(()=>{
  vi.stubEnv("WITHINGS_ENABLED","true");
  vi.stubEnv("WITHINGS_CLIENT_ID","test-client");
  vi.stubEnv("WITHINGS_CLIENT_SECRET","test-secret");
  vi.stubEnv("WITHINGS_TOKEN_KEY",Buffer.alloc(32,7).toString("base64"));
  vi.stubEnv("APP_URL","https://www.consumptiondiet.com");
});
afterEach(()=>{vi.unstubAllEnvs();vi.unstubAllGlobals();});
describe("Withings credential and webhook protection",()=>{
  it("requires valid credentials and explicit enablement",()=>{
    expect(withingsEnabled()).toBe(true);
    vi.stubEnv("WITHINGS_TOKEN_KEY","invalid");
    expect(withingsEnabled()).toBe(false);
  });
  it("encrypts tokens with random IV and binds ciphertext to the connection",()=>{
    const a=sealTokens(tokens,id),b=sealTokens(tokens,id);
    expect(a).not.toEqual(b);expect(a).not.toContain(tokens.refresh);
    expect(openTokens(a,id)).toEqual(tokens);
    expect(()=>openTokens(a,"different")).toThrow();
    expect(()=>openTokens(a.slice(0,-5)+"aaaaa",id)).toThrow();
  });
  it("binds signed notification URLs to the connection and rejects invalid signatures",()=>{
    const key=hookKey(id);
    expect(validHook(id,key)).toBe(true);
    expect(validHook(id,"a".repeat(43))).toBe(false);
    expect(validHook("invalid",key)).toBe(false);
    expect(validHook("20000000-0000-0000-0000-000000000002",key)).toBe(false);
  });
  it("generates a browser-specific code and a random hashed nonce",()=>{
    const a=randomToken(),b=randomToken();
    expect(a).not.toBe(b);expect(a).toHaveLength(43);
    expect(sessionCode(a)).toMatch(/^[0-9A-F]{12}$/);
    expect(sessionCode(a)).not.toBe(sessionCode(b));
    expect(tokenHash(a)).toMatch(/^[a-f0-9]{64}$/);
  });
  it("requests only the least available scope for weight measurements",()=>{
    const url=new URL(authorizationUrl("state-example"));
    expect(url.origin).toBe("https://account.withings.com");
    expect(url.searchParams.get("scope")).toBe("user.metrics");
    expect(url.searchParams.get("state")).toBe("state-example");
    expect(url.searchParams.get("redirect_uri")).toBe("https://www.consumptiondiet.com/api/withings/callback");
    expect(url.toString()).not.toContain("test-secret");
  });
});
describe("Withings API",()=>{
  it("exchanges a code using the documented form fields and refreshes with the same token endpoint",async()=>{
    const fetchMock=vi.fn(async()=>Response.json({status:0,body:{userid:123,access_token:"test-a",refresh_token:"test-r",expires_in:10800}}));
    vi.stubGlobal("fetch",fetchMock);
    expect(await getTokens({code:"abc"},0)).toEqual({...tokens,expires:10800000});
    expect(await getTokens({refresh:"test-r"},0)).toEqual({...tokens,expires:10800000});
    const requests=fetchMock.mock.calls as unknown as [string,RequestInit][];
    expect(requests[0][0]).toBe("https://wbsapi.withings.net/v2/oauth2");
    expect((requests[0][1].body as URLSearchParams).get("grant_type")).toBe("authorization_code");
    expect((requests[1][1].body as URLSearchParams).get("grant_type")).toBe("refresh_token");
  });
  it("rejects provider status errors and never trusts an invalid token response",async()=>{
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json({status:401})));
    await expect(getTokens({code:"bad"})).rejects.toThrow();
    vi.stubGlobal("fetch",vi.fn(async()=>Response.json({status:0,body:{userid:1}})));
    await expect(getTokens({code:"bad"})).rejects.toThrow();
  });
  const row=(overrides:Record<string,unknown>={})=>({grpid:101,attrib:0,date:200,category:1,deviceid:123,measures:[{type:1,value:92345,unit:-3},{type:6,value:19,unit:0}],...overrides});
  it("only extracts weight, deduplicates, filters time range and avoids ambiguous measurements",()=>{
    const readings=parseReadings([row(),row(),row({grpid:102,date:80}),row({grpid:103,category:2}),row({grpid:104,attrib:1}),row({grpid:105,attrib:2,deviceid:null,date:201}),row({grpid:106,measures:[{type:6,value:19,unit:0}]})],100,300);
    expect(readings).toHaveLength(2);expect(readings[0].source).toBe("other");expect(readings[1].source).toBe("device");expect(readings[1].kg).toBeCloseTo(92.345);
    expect(Object.keys(readings[1]).sort()).toEqual(["at","id","kg","source"]);
  });
  it("fetches pages with the weight-only parameter and uses bearer auth",async()=>{
    const fetchMock=vi.fn().mockResolvedValueOnce(Response.json({status:0,body:{measuregrps:[row()],more:1,offset:1}}))
      .mockResolvedValueOnce(Response.json({status:0,body:{measuregrps:[row({grpid:102,date:201})],more:0}}));
    vi.stubGlobal("fetch",fetchMock);
    expect(await fetchReadings("a",100,300)).toHaveLength(2);
    expect(fetchMock.mock.calls[0][0]).toBe("https://wbsapi.withings.net/measure");
    expect(fetchMock.mock.calls[0][1].headers.Authorization).toBe("Bearer a");
    expect(fetchMock.mock.calls[0][1].body.get("meastype")).toBe("1");
    expect(fetchMock.mock.calls[1][1].body.get("offset")).toBe("1");
  });
  it("subscribes and revokes only the bound weight notification",async()=>{
    const fetchMock=vi.fn(async (_url: string, options: RequestInit)=>{ void _url; void options; return Response.json({status:0}); });
    vi.stubGlobal("fetch",fetchMock);
    await manageHook("subscribe","a",id);await manageHook("revoke","a",id);
    expect((fetchMock.mock.calls[0][1].body as URLSearchParams).get("appli")).toBe("1");
    expect((fetchMock.mock.calls[0][1].body as URLSearchParams).get("callbackurl")).toContain("/api/withings/notify/"+id+"/");
    expect((fetchMock.mock.calls[1][1].body as URLSearchParams).get("action")).toBe("revoke");
  });
});
