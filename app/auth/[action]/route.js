import { adminRPC, supabaseRequest } from "../../admin/rpc.mjs";
import { readProfile } from "../../profile/read.mjs";
import { NextResponse } from "next/server";
import { randomBytes, createHash } from "node:crypto";
// Never derive OAuth redirects or allowed mutation origins from forwarded headers.
const development = process.env.NODE_ENV === "development";
const deployment = process.env.VERCEL_ENV === "preview"
  ? process.env.VERCEL_URL
  : process.env.VERCEL_PROJECT_PRODUCTION_URL || process.env.VERCEL_URL;
const site = new URL(development ? "http://localhost:" + (process.env.PORT || "3000") :
  process.env.SITE_URL || process.env.RENDER_EXTERNAL_URL ||
  (deployment ? "https://" + deployment : "https://getshopmix.com")).origin;
if (!development && !site.startsWith("https://")) throw Error("SITE_URL must use HTTPS");

function destination(value) {
  return ["checkout", "payment", "cart", "admin", "feedback", "fulfillment"].includes(value) ? value : "profile";
}
function resume(step) {
  if (["feedback","fulfillment"].includes(step)) return "/admin?section="+step;
  if (step === "admin") return "/admin";
  return step === "profile" ? "/profile" : "/" + step + "?resume=1";
}
function failure(step) {
  return "/login?error=signin" + (step === "profile" ? "" : "&next=" + step);
}
const auth = "https://vcgtmonpbeleckvpszjd.supabase.co/auth/v1/";
const apikey = "sb_publishable_nzqvQAv8PkV-Risk834AKA_jrzgylAC";
const prefix = site.startsWith("https") ? "__Host-sm-" : "sm-";
const options = {
  httpOnly: true,
  secure: site.startsWith("https"),
  sameSite: "lax",
  path: "/",
};
const get = (req, key) => req.cookies.get(prefix + key)?.value;
const set = (res, key, value, maxAge) =>
  res.cookies.set(prefix + key, value, { ...options, maxAge });
function persist(res, session) {
  set(
    res,
    "access",
    session.access_token,
    Math.max(1, session.expires_in - 60),
  );
  set(res, "refresh", session.refresh_token, 2592000);
}
function clear(res) {
  for (const k of ["access", "refresh", "verifier", "return-cart"]) set(res, k, "", 0);
  return res;
}
function redirect(path) {
  return NextResponse.redirect(new URL(path, site), 303);
}
const reply = (status, data = {}) => NextResponse.json(data, { status });
async function token(grant, data) {
  const r = await fetch(auth + "token?grant_type=" + grant, {
    method: "POST",
    headers: { apikey, "Content-Type": "application/json" },
    redirect: "error",
    body: JSON.stringify(data),
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (r.status >= 500 || r.status === 429) throw Error("Auth unavailable");
  if (!r.ok) return null;
  const session = await r.json();
  return session.access_token &&
    session.refresh_token &&
    session.user?.identities?.some((i) => i.provider === "google")
    ? session
    : null;
}
async function handle(req, { params }) {
  const { action } = await params;
  const method = req.method;
  if (method !== "GET" && req.headers.get("origin") !== site) return reply(403);
  if (action === "google" && method === "GET") {
    if (req.nextUrl.origin !== site) return reply(400, { error: "Check the configured sign-in origin." });
    const step = destination(req.nextUrl.searchParams.get("next"));
    // A different tab may have signed in since checkout was opened.
    if (step !== "profile") {
      const access = get(req, "access");
      const refresh = get(req, "refresh");
      if (access) {
        const user = await fetch(auth + "user", {
          headers: { apikey, Authorization: "Bearer " + access },
          cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
        });
        if (user.ok && (await user.json()).identities?.some(i => i.provider === "google"))
          return redirect(resume(step));
        if (!user.ok && ![401,403].includes(user.status)) return reply(503);
      }
      if (refresh) {
        const session = await token("refresh_token", { refresh_token: refresh });
        if (session) {
          const res = redirect(resume(step));
          persist(res, session);
          return res;
        }
      }
    }
    const verifier = randomBytes(48).toString("base64url");
    const url = new URL(auth + "authorize");
    url.search = new URLSearchParams({
      provider: "google",
      prompt: "select_account",
      redirect_to: site + "/auth/callback",
      code_challenge: createHash("sha256").update(verifier).digest("base64url"),
      code_challenge_method: "s256",
    }).toString();
    const res = NextResponse.redirect(url, 303);
    set(res, "verifier", verifier, 600);
    set(res, "return-cart", step, 600);
    return res;
  }
  if (action === "callback" && method === "GET") {
    const saved = get(req, "return-cart");
    const step = saved === "1" ? "cart" : destination(saved);
    const code = req.nextUrl.searchParams.get("code");
    const verifier = get(req, "verifier");
    const session =
      code && verifier
        ? await token("pkce", { auth_code: code, code_verifier: verifier })
        : null;
    const res = redirect(session ? resume(step) : failure(step));
    set(res, "verifier", "", 0);
    set(res, "return-cart", "", 0);
    if (session) persist(res, session);
    return res;
  }
  let access = get(req, "access"),
    refresh = get(req, "refresh"),
    session;
  if (action === "logout" && method === "POST") {
    try {
      if (!access && refresh)
        access = (await token("refresh_token", { refresh_token: refresh }))
          ?.access_token;
      if (access)
        await fetch(auth + "logout?scope=local", {
          method: "POST",
          headers: { apikey, Authorization: "Bearer " + access },
          signal: AbortSignal.timeout(6000),
        });
    } finally {
      return clear(redirect("/login"));
    }
  }
  if (action === "session" && method === "GET")
    return reply(200, { signedIn: Boolean(access || refresh) });
  const wishlist = action === "wishlist";
  const id = req.nextUrl.searchParams.get("product");
  const cart = action === "cart";
  const community = action === "community";
  const admin = action === "admin";
  const enter = admin && method === "GET" && req.nextUrl.searchParams.has("enter");
  const next = req.nextUrl.searchParams.get("next");
  const adminStep = ["feedback","fulfillment"].includes(next) ? next : "admin";
  let payload;
  if (community) {
    if (method === "GET") {
      const kind = req.nextUrl.searchParams.get("kind");
      const page = req.nextUrl.searchParams.get("page") || "0";
      if (!["review","question"].includes(kind) || !/^\d{1,6}$/.test(page) || !/^\d{1,9}$/.test(id)) return reply(400);
      const response = await fetch("https://vcgtmonpbeleckvpszjd.supabase.co/rest/v1/rpc/shopmix_community", {
        method:"POST",headers:{apikey,"Content-Type":"application/json"},cache:"no-store",
        body:JSON.stringify({payload:{op:"read",product:Number(id),kind,page:Number(page)}}),signal:AbortSignal.timeout(8000)
      });
      return response.ok ? reply(200, await response.json()) : reply(503);
    }
    if (method !== "POST" || req.headers.get("content-type") !== "application/json") return reply(400);
    if (Number(req.headers.get("content-length")) > 130000) return reply(413);
    const raw = await req.text();
    if (raw.length > 130000) return reply(413);
    try { payload = JSON.parse(raw); } catch { return reply(400); }
    if (!["mine","submit"].includes(payload?.op)) return reply(400);
  } else if (admin) {
    if (method === "GET") {
      const op = req.nextUrl.searchParams.get("section") || "dashboard";
      const page = req.nextUrl.searchParams.get("page") || "0";
      if (!["dashboard","products","orders","customers","cj","discounts","feedback","specs","fulfillment"].includes(op) || !/^\d{1,6}$/.test(page))
        return reply(400);
      payload = enter ? {op:"check"} : {op, page:Number(page)};
    } else if (method === "POST") {
      if (req.headers.get("content-type") !== "application/json") return reply(415);
      if (Number(req.headers.get("content-length")) > 4096) return reply(413);
      const raw = await req.text();
      if (raw.length > 4096) return reply(413);
      try { payload = JSON.parse(raw); } catch { return reply(400); }
      if (!["cjTest","cjWallet","cjApprove","cjReconcile","cjStrategy","moderate","saveSpecs","create","update","delete","status","cjLookup","cjQuote","cjRates","cjImport","cjSync","cjUnpublish","saveDiscount","deleteDiscount"].includes(payload?.op)) return reply(400);
    } else return reply(405);
  } else if (cart) {
    if (method === "GET") {
      if (!access && !refresh) return reply(200, { guest: true });
      payload = { op: req.nextUrl.searchParams.has("history") ? "history" : "read" };
    } else if (method === "POST") {
      if (req.headers.get("content-type") !== "application/json") return reply(400);
      if (Number(req.headers.get("content-length")) > 65536) return reply(413);
      const raw = await req.text();
      if (raw.length > 65536) return reply(413);
      try { payload = JSON.parse(raw); } catch { return reply(400); }
      if (!["add","set","merge","quote","submit"].includes(payload?.op)) return reply(400);
      if (payload.op === "submit") return reply(403, {error:"Checkout is paused."});
    } else return reply(405);
  } else if (wishlist) {
    if (!["GET", "POST", "DELETE"].includes(method)) return reply(405);
    if (method !== "GET" && (!/^[1-9]\d{0,9}$/.test(id) || Number(id) > 2147483647))
      return reply(400);
    if (!access && !refresh && method === "GET") return reply(200, { guest: true });
  } else if (action !== "profile" || !["GET", "PATCH", "DELETE"].includes(method))
    return reply(404);
  if (!wishlist && method === "DELETE" && req.headers.get("x-confirm-delete") !== "DELETE")
    return reply(400);
  let body;
  if (method === "PATCH") {
    if (
      req.headers.get("content-type") !== "application/json" ||
      Number(req.headers.get("content-length")) > 4096
    )
      return reply(400);
    body = await req.text();
    if (body.length > 4096) return reply(413);
  }
  async function renew() {
    session = refresh
      ? await token("refresh_token", { refresh_token: refresh })
      : null;
    access = session?.access_token;
  }
  if (!access) await renew();
  if (!access) return clear(enter ? redirect("/login?next="+adminStep) : reply(401));
  function wishlistRequest() {
    const query = method === "GET" ? "?select=product_id&order=created_at.desc,product_id.desc"
      : method === "DELETE" ? "?product_id=eq." + id : "";
    return fetch("https://vcgtmonpbeleckvpszjd.supabase.co/rest/v1/wishlist_items" + query, {
      method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: {
        apikey, Authorization: "Bearer " + access,
        "Content-Type": "application/json",
        Prefer: method === "POST" ? "resolution=ignore-duplicates,return=minimal" : "return=minimal",
      },
      body: method === "POST" ? JSON.stringify({ product_id: Number(id) }) : undefined,
    });
  }
  const request = () => community ? supabaseRequest(access,"rest/v1/rpc/shopmix_community",{payload}) :
    admin ? adminRPC(access, payload) : cart ? fetch("https://vcgtmonpbeleckvpszjd.supabase.co/rest/v1/rpc/shopmix_cart", {
    method: "POST", cache: "no-store", redirect: "error",
    headers: { apikey, Authorization: "Bearer " + access, "Content-Type": "application/json" },
    body: JSON.stringify({ payload }), signal: AbortSignal.timeout(12000),
  }) : wishlist ? wishlistRequest() : method === "GET" ? readProfile(access, {initialize:true}) :
    fetch("https://shopmix-api.onrender.com/profile", {
      method,
      headers: {
        Authorization: "Bearer " + access,
        "Content-Type": "application/json",
        ...(method === "DELETE" ? { "x-confirm-delete": "DELETE" } : {}),
      },
      body,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(25000),
    });
  let remote = await request();
  if (remote.status === 401 && !session && refresh) {
    await renew();
    if (access) remote = await request();
  }
  if (remote.status === 401) return clear(enter ? redirect("/login?next="+adminStep) : reply(401));
  if (admin) {
    let result;
    if (enter && !remote.ok && remote.status !== 403) result = reply(503);
    else if (remote.ok) {
      const data = await remote.json();
      result = enter ? (data?.allowed === true ? redirect(resume(adminStep)) : reply(403)) : reply(200, data);
    } else {
      const {code,error} = await remote.json().catch(()=>({}));
      result = reply(remote.status, {error: remote.status===422 && payload.op.startsWith("cj") ? error : undefined, code: ["23503","23505","23514","PT409"].includes(code) ? code : undefined});
    }
    if (session) persist(result, session);
    return result;
  }
  const res = remote.ok
    ? reply(200, wishlist && method !== "GET" ? { ok: true } : await remote.json())
    : reply(remote.status);
  if (!wishlist && remote.ok && method === "DELETE") return clear(res);
  if (session) persist(res, session);
  return res;
}
async function route(req, ctx) {
  let res;
  try {
    res = await handle(req, ctx);
  } catch {
    res =
      req.nextUrl.pathname === "/auth/callback"
        ? redirect(failure(destination(get(req, "return-cart"))))
        : reply(503);
  }
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "private, no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  res.headers.set("X-Content-Type-Options", "nosniff");
  return res;
}
export { route as GET, route as PATCH, route as POST, route as DELETE };
