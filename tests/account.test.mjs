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
).replace(
  /import \{ NextResponse \} from [^;]+;/,
  `
class NextResponse extends Response {
 cookies={set:(key,value,options)=>{this.jar??={};this.jar[key]={value,...options}}}
 static redirect(url,status){return new NextResponse(null,{status,headers:{location:url.href}})}
 static json(value,{status}){return new NextResponse(JSON.stringify(value),{status})}
}`,
);
process.env.NODE_ENV = "production";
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
    return Response.json({ first_name: "Alice" });
  });
  const r = await call("profile", "GET", {
    "__Host-sm-refresh": { value: "old" },
  });
  assert.equal(r.jar["__Host-sm-refresh"].value, "rotated");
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
  const res=await post(payload,"session")
  assert.equal(res.status,200)
  assert.match(res.headers.get("cache-control"),/no-store/)
  assert.match(sent.url,/rpc\/shopmix_cart$/)
  assert.equal(sent.opts.headers.Authorization,"Bearer session")
  assert.deepEqual(JSON.parse(sent.opts.body),{payload})
  assert.deepEqual(await res.json(),{total:32300})
})
