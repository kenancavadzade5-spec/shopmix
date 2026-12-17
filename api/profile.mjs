export function validate(data) {
  const result = {};
  if (!data || typeof data !== "object" || Array.isArray(data)) return null;
  for (const [key, value] of Object.entries(data)) {
    if (key === "notifications" && typeof value === "boolean") {
      result.notifications = value;
      continue;
    }
    if (
      !["first_name", "last_name", "phone", "address"].includes(key) ||
      typeof value !== "string" ||
      /[\x00-\x1f]/.test(value)
    )
      return null;
    let v = value.trim();
    if (key === "phone") {
      v = v.replace(/[ ()-]/g, "");
      if (v && !/^\+?\d{7,15}$/.test(v)) return null;
    } else if (
      v.length > (key === "address" ? 400 : 80) ||
      (key === "first_name" && !v)
    )
      return null;
    result[key] = v;
  }
  return Object.keys(result).length ? result : null;
}
export async function profile(req, res) {
  res.setHeader("Cache-Control", "private, no-store");
  const send = (code, data = {}) =>
    res.writeHead(code).end(JSON.stringify(data));
  const authorization = req.headers.authorization;
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization)) return send(401);
  if (!["GET", "PATCH", "DELETE"].includes(req.method)) return send(405);
  const headers = {
    apikey: process.env.SUPABASE_PUBLISHABLE_KEY,
    authorization,
    "Content-Type": "application/json",
    Prefer: "return=representation",
  };
  const call = (path, method = "GET", data) =>
    fetch(process.env.SUPABASE_URL + path, {
      headers,
      method,
      body: JSON.stringify(data),
      signal: AbortSignal.timeout(6000),
      redirect: "error",
    });
  try {
    const auth = await call("/auth/v1/user");
    if (!auth.ok) return send(auth.status >= 500 ? 503 : 401);
    const user = await auth.json();
    if (
      !user.email_confirmed_at ||
      !user.identities?.some((i) => i.provider === "google")
    )
      return send(403);
    if (req.method === "DELETE") {
      if (req.headers["x-confirm-delete"] !== "DELETE") return send(400);
      const r = await call(
        "/rest/v1/rpc/delete_own_shopmix_account",
        "POST",
        {},
      );
      return send(r.ok ? 200 : r.status >= 500 ? 503 : 403);
    }
    const path = "/rest/v1/profiles?user_id=eq." + encodeURIComponent(user.id);
    let data;
    if (req.method === "PATCH") {
      if (req.headers["content-type"] !== "application/json") return send(415);
      let raw = "";
      req.setEncoding("utf8");
      for await (const part of req) {
        raw += part;
        if (raw.length > 4096) return send(413);
      }
      try {
        data = validate(JSON.parse(raw));
      } catch {
        return send(400);
      }
      if (!data) return send(400);
    }
    let r = await call(path, req.method, data);
    if (!r.ok) return send(503);
    let [row] = await r.json();
    if (!row) {
      const [first, ...rest] = (
        user.user_metadata?.full_name || user.email.split("@")[0]
      )
        .trim()
        .split(/\s+/);
      r = await call("/rest/v1/profiles", "POST", {
        first_name: first.slice(0, 80),
        last_name: rest.join(" ").slice(0, 80),
        ...data,
      });
      if (r.status === 409) r = await call(path, req.method, data);
      if (!r.ok) return send(503);
      [row] = await r.json();
    }
    if (!row || row.user_id !== user.id) return send(503);
    send(200, { ...row, email: user.email });
  } catch {
    return send(503);
  }
}
