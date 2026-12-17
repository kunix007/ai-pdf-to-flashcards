// The site's own API surface (plan backend contract). The Worker answers
// /api/* before the static assets; every response carries nosniff and no-store.

const JSON_HEADERS = { "Content-Type": "application/json; charset=utf-8" };

function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), { status, headers: { ...JSON_HEADERS, ...extra } });
}

function htmlPage(title, lines, status = 200) {
  const body = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title}</title><style>body{font-family:system-ui,sans-serif;margin:0;background:#EDF1F5;color:#17222E}main{max-width:34rem;margin:12vh auto;padding:2rem;background:#fff;border-radius:14px}h1{font-size:1.4rem;margin-top:0}a{color:#B3122E}</style><main><h1>${title}</h1>${lines.map((l) => `<p>${l}</p>`).join("")}<p><a href="/">Back to AI PDF to Flashcards</a></p></main>`;
  return new Response(body, { status, headers: { "Content-Type": "text/html; charset=utf-8" } });
}

function now() {
  return new Date().toISOString();
}

function monthKey() {
  return new Date().toISOString().slice(0, 7);
}

async function sha256Hex(text) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function readCookie(request, name) {
  const header = request.headers.get("Cookie");
  if (!header) return null;
  for (const part of header.split(/;\s*/)) {
    const eq = part.indexOf("=");
    if (eq > 0 && part.slice(0, eq) === name) return part.slice(eq + 1);
  }
  return null;
}

async function sessionUser(env, request) {
  const sid = readCookie(request, "shipsite_session");
  if (!sid || !env.DB) return null;
  const row = await env.DB.prepare(
    "SELECT u.id, u.email, u.tier, s.expires_at FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ?"
  ).bind(sid).first();
  if (!row) return null;
  if (row.expires_at < now()) {
    await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
    return null;
  }
  return row;
}

async function cloudRemaining(env, user) {
  if (!user) return 0;
  const cap = user.tier === "studio" ? 500 : user.tier === "pro" ? 100 : 0;
  if (cap === 0) return 0;
  const row = await env.DB.prepare(
    "SELECT cloud_generations FROM usage_counts WHERE month = ? AND user_id = ?"
  ).bind(monthKey(), user.id).first();
  return Math.max(0, cap - (row?.cloud_generations ?? 0));
}

const TIERS = [
  { id: "pro", name: "Pro", price_usd: 6, period: "month", cloud_generations_per_month: 100, max_pdf_pages: 300, model: "cloud", yearly_price_usd: 60 },
  { id: "studio", name: "Studio", price_usd: 12, period: "month", cloud_generations_per_month: 500, max_pdf_pages: 1000, model: "cloud", yearly_price_usd: 120 },
];

async function handleContact(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const email = typeof payload.email === "string" ? payload.email.trim() : "";
  const message = typeof payload.message === "string" ? payload.message.trim() : "";
  const name = typeof payload.name === "string" ? payload.name.trim().slice(0, 200) : "";
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "email_required" }, 400);
  if (!message) return json({ error: "message_required" }, 400);
  if (message.length > 20000) return json({ error: "message_too_long" }, 400);
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  const ipHash = await sha256Hex((request.headers.get("CF-Connecting-IP") ?? "unknown") + (env.SHSITE_PROJECT_ID ?? ""));
  const recent = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM shipsite_contact_messages WHERE ip_hash = ? AND created_at > ?"
  ).bind(ipHash, new Date(Date.now() - 3600_000).toISOString()).first();
  if ((recent?.n ?? 0) >= 12) return json({ error: "rate_limited" }, 429);
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const id = "msg_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  await env.DB.prepare(
    "INSERT INTO shipsite_contact_messages (id, path, payload, ip_hash, created_at) VALUES (?, ?, ?, ?, ?)"
  ).bind(
    id,
    new URL(request.url).pathname,
    JSON.stringify({ name, email, message }),
    ipHash,
    now()
  ).run();
  return json({ received: true });
}

async function handleEvents(request, env) {
  if (request.method !== "POST") return json({ error: "method_not_allowed" }, 405);
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const name = typeof payload.name === "string" ? payload.name.slice(0, 100) : "";
  if (!name || !env.DB) return json({ received: true });
  const sid = typeof payload.sid === "string" && payload.sid ? payload.sid : null;
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, sid, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), name, String(payload.path ?? "").slice(0, 300),
    payload.props ? JSON.stringify(payload.props).slice(0, 4000) : null, sid, now()).run();
  return json({ received: true });
}

async function handleWebhook(request, env) {
  const secret = env.SHSITE_ENVIRONMENT === "preview"
    ? (env.PAYMENT_TEST_PRIVATE_KEY ?? null)
    : (env.PAYMENT_PRIVATE_KEY ?? null);
  if (!secret) return json({ error: "webhook_not_configured" }, 503);
  const raw = await request.text();
  const signature = request.headers.get("X-Waffo-Signature") ?? "";
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(raw));
  const expected = [...new Uint8Array(mac)].map((b) => b.toString(16).padStart(2, "0")).join("");
  if (signature !== expected) return json({ error: "bad_signature" }, 403);
  let event;
  try {
    event = JSON.parse(raw);
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const eventId = String(event.id ?? event.event_id ?? (await sha256Hex(raw)));
  const inserted = await env.DB.prepare(
    "INSERT OR IGNORE INTO provider_events (id, payload, received_at) VALUES (?, ?, ?)"
  ).bind(eventId, raw, now()).run();
  if (!inserted.meta.changes) return json({ received: true });
  if (event.type === "purchase.completed" || event.type === "order.paid") {
    const tierId = String(event.tier_id ?? event.metadata?.shipsite_tier_id ?? "");
    const amount = Number(event.amount_usd ?? event.amount ?? 0);
    const email = String(event.email ?? event.customer_email ?? "");
    const orderId = String(event.order_id ?? eventId);
    if (tierId && email) {
      await env.DB.prepare(
        `INSERT INTO orders (id, provider, provider_event_id, email, tier_id, amount_usd, status, created_at, updated_at, meta)
         VALUES (?, 'waffo', ?, ?, ?, ?, 'paid', ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET status = 'paid', updated_at = excluded.updated_at`
      ).bind(orderId, eventId, email, tierId, amount, now(), now(), raw.slice(0, 4000)).run();
      await env.DB.prepare(
        `INSERT INTO users (id, email, tier, created_at) VALUES (?, ?, ?, ?)
         ON CONFLICT(email) DO UPDATE SET tier = excluded.tier`
      ).bind(crypto.randomUUID(), email, tierId, now()).run();
    }
  } else if (event.type === "refund.completed" || event.type === "subscription.cancelled") {
    const orderId = String(event.order_id ?? "");
    if (orderId) {
      await env.DB.prepare("UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ?").bind(now(), orderId).run();
    }
  }
  return json({ received: true });
}

async function handleApi(request, env, ctx) {
  const url = new URL(request.url);
  const path = url.pathname;
  const method = request.method;
  if (path === "/api/auth/config" && method === "GET") {
    return json({ sign_in_ready: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), provider: "google" });
  }
  if (path === "/api/auth/google/start" && method === "GET") {
    if (!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)) {
      return json({ error: "google_auth_not_configured" }, 409);
    }
    return json({ error: "not_available" }, 501);
  }
  if (path === "/api/auth/google/callback") {
    return json({ error: "google_auth_not_configured" }, env.GOOGLE_CLIENT_ID ? 400 : 409);
  }
  if (path === "/api/auth/me" && method === "GET") {
    const user = await sessionUser(env, request);
    if (!user) return json({ user: null });
    return json({ user: { email: user.email, tier: user.tier, cloud_generations_remaining: await cloudRemaining(env, user) } });
  }
  if (path === "/api/auth/logout" && method === "POST") {
    const sid = readCookie(request, "shipsite_session");
    if (sid && env.DB) await env.DB.prepare("DELETE FROM sessions WHERE id = ?").bind(sid).run();
    return json({ signed_out: true }, 200, { "Set-Cookie": "shipsite_session=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax" });
  }
  if (path === "/api/generate" && method === "POST") {
    const user = await sessionUser(env, request);
    if (!user) return json({ error: "not_signed_in" }, 401);
    if (user.tier === "free") return json({ error: "upgrade_required" }, 402);
    if (!env.GEMINI_API_KEY) return json({ error: "gemini_not_connected" }, 503);
    return json({ error: "not_available" }, 501);
  }
  if (path === "/api/pay/plan" && method === "GET") {
    const user = await sessionUser(env, request);
    return json({
      visitor: { tier: user?.tier ?? "free", cloud_generations_remaining: await cloudRemaining(env, user) },
      tiers: TIERS,
      public_sales_allowed: Boolean(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET),
    });
  }
  if (path === "/api/pay/checkout") {
    const user = await sessionUser(env, request);
    if (!user) return json({ error: "not_signed_in" }, 401);
    if (!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET)) return json({ error: "payment_not_connected" }, 503);
    return json({ error: "payment_not_connected" }, 503);
  }
  if (path === "/api/pay/portal") {
    return json({ error: "payment_not_connected" }, 503);
  }
  if (path === "/api/pay/return" && method === "GET") {
    return htmlPage("Order received", ["Your order is being confirmed. This usually takes a few seconds; your plan activates as soon as the payment provider confirms it."], 200);
  }
  if (path === "/api/pay/webhook" && method === "POST") {
    return env.DB ? handleWebhook(request, env) : json({ error: "storage_unavailable" }, 503);
  }
  if (path === "/api/_site/contact" && method === "POST") {
    return handleContact(request, env);
  }
  if (path === "/api/_site/events" && method === "POST") {
    return handleEvents(request, env);
  }
  return htmlPage("Not found", ["There is no page at this address."], 404);
}

export { handleApi, json };
