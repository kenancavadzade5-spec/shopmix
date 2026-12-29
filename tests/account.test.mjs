import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { profile, validate } from "../api/profile.mjs";
import { Readable } from "node:stream";
const origin = "https://getshopmix.com";
const source = readFileSync(
  new URL("../app/auth/[action]/route.js", import.meta.url),
  "utf8",
).replace('"../../profile/read.mjs"', JSON.stringify(new URL("../app/profile/read.mjs", import.meta.url).href))
.replace('"../../admin/rpc.mjs"', JSON.stringify(new URL("../app/admin/rpc.mjs", import.meta.url).href)).replace(
  /import \{ NextResponse \} from [^;]+;/,
  `
class NextResponse extends Response {
 cookies={set:(key,value,options)=>{this.jar??={};this.jar[key]={value,...options}}}
 static redirect(url,status){return new NextResponse(null,{status,headers:{location:url.href}})}
 static json(value,{status}){return new NextResponse(JSON.stringify(value),{status})}
}`,
);
process.env.NODE_ENV = "production";
process.env.SITE_URL = origin;
const auth = await import(
  "data:text/javascript;base64," + Buffer.from(source).toString("base64")
);
function call(action, method = "GET", jar = {}, url = origin, query = "code=abc") {
  return auth[method](
    {
      method,
      headers: new Headers({ origin: url }),
      cookies: { get: (key) => jar[key] },
      nextUrl: new URL("/auth/" + action + "?" + query, origin),
    },
    { params: { action } },
  );
}
test("Google chooser, PKCE challenge and callback binding", async (t) => {
  const start = await call("google");
  const target = new URL(start.headers.get("location"));
  assert.equal(target.searchParams.get("prompt"), "select_account");
  assert.equal(
    target.searchParams.get("redirect_to"),
    origin + "/auth/callback",
  );
  const v = start.jar["__Host-sm-verifier"];
  assert.ok(v.secure && v.httpOnly && v.sameSite === "lax");
  assert.equal(
    target.searchParams.get("code_challenge"),
    createHash("sha256").update(v.value).digest("base64url"),
  );
  assert.equal(
    (await call("callback")).headers.get("location"),
    origin + "/login?error=signin",
  );
  t.mock.method(global, "fetch", async (url, opt) => {
    assert.ok(url.includes("grant_type=pkce"));
    assert.equal(JSON.parse(opt.body).code_verifier, v.value);
    return Response.json({
      access_token: "token",
      refresh_token: "refresh",
      user: { identities: [{ provider: "google" }] },
      expires_in: 3600,
    });
  });
  const end = await call("callback", "GET", start.jar);
  assert.equal(end.headers.get("location"), origin + "/profile");
  assert.ok(end.jar["__Host-sm-access"].httpOnly);
  assert.equal(end.jar["__Host-sm-verifier"].maxAge, 0);
});
test("no session, cross-origin mutation and unconfirmed deletion blocked", async () => {
  assert.equal((await call("profile")).status, 401);
  assert.equal(
    (await call("profile", "PATCH", {}, "https://example.org")).status,
    403,
  );
  assert.equal((await call("profile", "DELETE")).status, 400);
});
test("refresh rotates cookies, logout removes them", async (t) => {
  t.mock.method(global, "fetch", async (url, opts) => {
    if (url.includes("grant_type=refresh_token"))
      return Response.json({
        access_token: "new",
        refresh_token: "rotated",
        user: { identities: [{ provider: "google" }] },
        expires_in: 3600,
      });
    assert.equal(opts.headers.Authorization, "Bearer new");
    if (url.endsWith("/auth/v1/user"))
      return Response.json({id:"a", email:"alice@example.test", email_confirmed_at:"now", identities:[{provider:"google"}]});
    if (url.includes("/profiles?")) return Response.json([{user_id:"a",first_name:"Alice",last_name:""}]);
    if (url.endsWith("/shopmix_admin")) return Response.json({allowed:true});
    return Response.json({ first_name: "Alice" });
  });
  const r = await call("profile", "GET", {
    "__Host-sm-refresh": { value: "old" },
  });
  assert.equal(r.jar["__Host-sm-refresh"].value, "rotated");
  assert.equal(r.status,200);
  assert.equal((await r.json()).isAdmin,true);
  const out = await call("logout", "POST", r.jar);
  assert.equal(out.jar["__Host-sm-access"].maxAge, 0);
});
test("profile fields and ownership", () => {
  for (const data of [
    { email: "bad" },
    { user_id: "other" },
    { phone: "bad" },
    { notifications: 1 },
    { first_name: "  " },
    { address: "a".repeat(401) },
  ])
    assert.equal(validate(data), null);
  assert.deepEqual(validate({ phone: "+994 50 123-45-67" }), {
    phone: "+994501234567",
  });
});
test("Render rejects missing bearer and does not return mismatched user", async (t) => {
  const req = Readable.from([]);
  req.method = "GET";
  req.headers = {};
  const res = {
    setHeader() {},
    writeHead(code) {
      this.status = code;
      return this;
    },
    end() {},
  };
  await profile(req, res);
  assert.equal(res.status, 401);
  req.headers.authorization = "Bearer a.b.c";
  t.mock.method(global, "fetch", async (url) =>
    url.includes("auth/v1")
      ? Response.json({
          id: "a",
          identities: [{ provider: "google" }],
          email_confirmed_at: "now",
        })
      : Response.json([{ user_id: "b" }]),
  );
  await profile(req, res);
  assert.equal(res.status, 503);
});

test("wishlist validates writes and keeps the login after removal", async t => {
  const jar = {"__Host-sm-access": {value:"session"}}
  const guest = await call("wishlist")
  assert.deepEqual(await guest.json(), {guest:true})
  assert.equal((await call("wishlist","POST",jar,"https://invalid.example")).status,403)
  assert.equal((await call("wishlist","DELETE",jar)).status,400)
  assert.equal((await call("wishlist","POST",{},origin,"product=1")).status,401)
  const calls = []
  t.mock.method(global, "fetch", async (url, options) => {
    calls.push({url, options})
    return options.method === "GET" ? Response.json([{product_id:1}]) : new Response(null,{status:204})
  })
  for (const method of ["POST","GET","DELETE"]) {
    const res = await call("wishlist",method,jar,origin,"product=1")
    assert.equal(res.status,200)
    assert.equal(res.jar,undefined)
    assert.match(res.headers.get("cache-control"),/no-store/)
    if (method === "GET") assert.deepEqual(await res.json(),[{product_id:1}])
  }
  assert.equal(calls[0].options.headers.Authorization,"Bearer session")
  assert.deepEqual(JSON.parse(calls[0].options.body),{product_id:1})
  assert.match(calls[2].url,/wishlist_items\?product_id=eq\.1$/)
})

test("cart API isolates guests, rejects foreign writes and forwards the session", async t=>{
  assert.deepEqual(await (await call("cart")).json(),{guest:true})
  assert.equal((await call("cart","POST",{},"https://invalid.example")).status,403)
  assert.equal((await call("cart","DELETE")).status,405)
  const post=(payload,token)=>auth.POST({
    method:"POST", headers:new Headers({origin,"content-type":"application/json"}),
    nextUrl:new URL("/auth/cart",origin), cookies:{get:k=>k==="__Host-sm-access"&&token?{value:token}:undefined},
    text:async()=>JSON.stringify(payload)
  },{params:{action:"cart"}})
  assert.equal((await post({op:"other"},"test")).status,400)
  assert.equal((await post({op:"add",id:1,qty:1})).status,401)
  const payload={op:"add",id:1,qty:2}
  let sent
  t.mock.method(global,"fetch",async(url,opts)=>{
    sent={url,opts}
    return Response.json({total:32300})
  })
  for (const token of [undefined,"session"]) {
    const blocked=await post({op:"submit",quote:{currency:"USD",total:0}},token)
    assert.equal(blocked.status,403)
    assert.equal(sent,undefined)
  }
  const res=await post(payload,"session")
  assert.equal(res.status,200)
  assert.match(res.headers.get("cache-control"),/no-store/)
  assert.match(sent.url,/rpc\/shopmix_cart$/)
  assert.equal(sent.opts.headers.Authorization,"Bearer session")
  assert.deepEqual(JSON.parse(sent.opts.body),{payload})
  assert.deepEqual(await res.json(),{total:32300})
})


const googleSession = {
  access_token: "access", refresh_token: "refresh", expires_in: 3600,
  user: { identities: [{ provider: "google" }] },
};

test("OAuth returns to the requested purchase step and consumes the cookies", async t => {
  t.mock.method(global, "fetch", async () => Response.json(googleSession));
  for (const step of ["checkout", "payment", "cart"]) {
    const start = await call("google", "GET", {}, origin, "next=" + step);
    assert.ok(start.jar["__Host-sm-return-cart"].httpOnly);
    const end = await call("callback", "GET", start.jar);
    assert.equal(end.headers.get("location"), origin + "/" + step + "?resume=1");
    assert.equal(end.jar["__Host-sm-return-cart"].maxAge, 0);
    assert.equal(end.jar["__Host-sm-verifier"].maxAge, 0);
    assert.equal(end.jar["__Host-sm-access"].value, "access");
    const cancelled = await call("callback", "GET", start.jar, origin, "error=denied");
    assert.equal(cancelled.headers.get("location"), origin + "/login?error=signin&next=" + step);
  }
});

test("purchase redirects reject arbitrary destinations and require a PKCE verifier", async t => {
  t.mock.method(global, "fetch", async () => Response.json(googleSession));
  const start = await call("google", "GET", {}, origin, "next=//other.example");
  start.jar["__Host-sm-return-cart"].value = "https://other.example";
  const end = await call("callback", "GET", start.jar);
  assert.equal(end.headers.get("location"), origin + "/profile");
  const missing = await call("callback", "GET", {"__Host-sm-return-cart":{value:"payment"}});
  assert.equal(missing.headers.get("location"), origin + "/login?error=signin&next=payment");
  assert.equal(missing.jar["__Host-sm-access"], undefined);
});

test("existing Google session and rotated refresh token skip the chooser", async t => {
  t.mock.method(global, "fetch", async (url, options) => {
    if (url.endsWith("/user")) {
      if (options.headers.Authorization === "Bearer valid") return Response.json(googleSession.user);
      return new Response(null,{status:401});
    }
    assert.match(url, /grant_type=refresh_token/);
    return Response.json(googleSession);
  });
  for (const value of ["valid","expired"]) {
    const res = await call("google", "GET", {
      "__Host-sm-access":{value}, "__Host-sm-refresh":{value:"old"},
    }, origin, "next=payment");
    assert.equal(res.headers.get("location"), origin + "/payment?resume=1");
    if (value==="expired") assert.equal(res.jar["__Host-sm-refresh"].value, "refresh");
  }
});

test("OAuth uses the configured app origin and rejects mismatched start hosts", async () => {
  const app = "https://shop.example";
  process.env.SITE_URL = app;
  try {
    const configured = await import("data:text/javascript;base64," + Buffer.from(source+"\n// configured").toString("base64"));
    const start = host => configured.GET({
      method:"GET", headers:new Headers(), nextUrl:new URL("/auth/google",host),
      cookies:{get:()=>undefined},
    }, {params:{action:"google"}});
    assert.equal((await start(origin)).status,400);
    const url = new URL((await start(app)).headers.get("location"));
    assert.equal(url.searchParams.get("redirect_to"),app+"/auth/callback");
  } finally {
    process.env.SITE_URL = origin;
  }
});

test("localhost OAuth ignores production SITE_URL and resumes checkout with a session", async t => {
  const local = "http://localhost:3000";
  const oldPort = process.env.PORT;
  process.env.NODE_ENV = "development";
  process.env.PORT = "3000";
  try {
    const dev = await import("data:text/javascript;base64," + Buffer.from(source+"\n// local").toString("base64"));
    const get = (action,query,jar={}) => dev.GET({
      method:"GET", headers:new Headers(),
      nextUrl:new URL("/auth/"+action+"?"+query,local),
      cookies:{get:key=>jar[key]},
    }, {params:{action}});
    const start = await get("google","next=checkout");
    const url = new URL(start.headers.get("location"));
    assert.equal(url.searchParams.get("redirect_to"),local+"/auth/callback");
    assert.equal(start.jar["sm-return-cart"].value,"checkout");
    t.mock.method(global,"fetch",async (endpoint,init)=>{
      assert.match(endpoint,/token\?grant_type=pkce$/);
      assert.deepEqual(JSON.parse(init.body),{
        auth_code:"local-code",code_verifier:start.jar["sm-verifier"].value,
      });
      return Response.json(googleSession);
    });
    const result = await get("callback","code=local-code",start.jar);
    assert.equal(result.headers.get("location"),local+"/checkout?resume=1");
    assert.ok(result.jar["sm-access"].httpOnly);
    assert.ok(result.jar["sm-refresh"].httpOnly);
    assert.equal((await (await get("session","",result.jar)).json()).signedIn,true);
  } finally {
    process.env.NODE_ENV = "production";
    if (oldPort === undefined) delete process.env.PORT;
    else process.env.PORT = oldPort;
  }
});


test("order history only forwards the session and ignores user-supplied account IDs", async t => {
  const query = "history=1&user_id=other&op=submit"
  assert.deepEqual(await (await call("cart","GET",{},origin,query)).json(),{guest:true})
  t.mock.method(global,"fetch",async (url,opts)=>{
    assert.match(url,/rpc\/shopmix_cart$/)
    assert.equal(opts.headers.Authorization,"Bearer owner")
    assert.deepEqual(JSON.parse(opts.body),{payload:{op:"history"}})
    assert.equal(opts.cache,"no-store")
    return Response.json([])
  })
  const response = await call("cart","GET",{"__Host-sm-access":{value:"owner"}},origin,query)
  assert.match(response.headers.get("cache-control"),/private, no-store/)
  assert.deepEqual(await response.json(),[])
})


test("admin API rejects guests, cross-origin writes and unsupported operations", async t=>{
  const post = (payload,site=origin,jar={})=>auth.POST({
    method:"POST",nextUrl:new URL("/auth/admin",origin),
    headers:new Headers({origin:site,"content-type":"application/json"}),
    cookies:{get:key=>jar[key]},text:async()=>JSON.stringify(payload),
  },{params:{action:"admin"}})
  assert.equal((await call("admin")).status,401)
  assert.equal((await post({op:"delete"})).status,401)
  assert.equal((await post({op:"create"},"https://other.example")).status,403)
  assert.equal((await post({op:"grant"})).status,400)
  assert.equal((await call("admin","GET",{},origin,"section=delete")).status,400)
  assert.equal((await call("admin","DELETE")).status,405)
  const jar={"__Host-sm-access":{value:"member"}}
  t.mock.method(global,"fetch",async(url,opts)=>{
    assert.match(url,/rpc\/shopmix_admin$/)
    assert.equal(opts.headers.Authorization,"Bearer member")
    assert.equal(opts.cache,"no-store")
    return Response.json({code:"42501",message:"private detail"},{status:403})
  })
  for (const response of [await call("admin","GET",jar),await post({op:"delete",id:2},origin,jar)]) {
    assert.equal(response.status,403)
    assert.deepEqual(await response.json(),{})
  }
})

test("admin forwards only the requested page with the authenticated token",async t=>{
  const jar={"__Host-sm-access":{value:"admin"}}
  t.mock.method(global,"fetch",async(url,opts)=>{
    assert.equal(opts.headers.Authorization,"Bearer admin")
    assert.deepEqual(JSON.parse(opts.body),{payload:{op:"customers",page:2}})
    return Response.json([])
  })
  const res=await call("admin","GET",jar,origin,"section=customers&page=2&user_id=other")
  assert.equal(res.status,200)
  assert.match(res.headers.get("cache-control"),/private, no-store/)
  assert.deepEqual(await res.json(),[])
})

test("admin login resumes the panel and requires a separate permission check",async t=>{
  let status=403
  t.mock.method(global,"fetch",async url=>url.includes("grant_type=pkce")
    ? Response.json(googleSession) : Response.json({allowed:status===200},{status}))
  const start=await call("google","GET",{},origin,"next=admin")
  const end=await call("callback","GET",start.jar)
  assert.equal(end.headers.get("location"),origin+"/admin")
  const check=()=>call("admin","GET",end.jar,origin,"enter=1")
  assert.equal((await check()).status,403)
  status=404
  assert.equal((await check()).status,503)
  status=200
  assert.equal((await check()).headers.get("location"),origin+"/admin")
  const feedback=await call("google","GET",{},origin,"next=feedback")
  const returned=await call("callback","GET",feedback.jar)
  assert.equal(returned.headers.get("location"),origin+"/admin?section=feedback")
  const refreshed=await call("admin","GET",returned.jar,origin,"enter=1&next=feedback")
  assert.equal(refreshed.headers.get("location"),origin+"/admin?section=feedback")
  const fulfillment=await call("google","GET",{},origin,"next=fulfillment")
  const landing=await call("callback","GET",fulfillment.jar)
  assert.equal(landing.headers.get("location"),origin+"/admin?section=fulfillment")
})
