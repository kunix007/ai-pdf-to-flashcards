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

// Funnel events only the backend may write (plan: checkout funnel contract).
const SERVER_ONLY_EVENTS = new Set([
  "checkout_started", "checkout_completed", "purchase", "refund",
  "paid_task", "checkout_expired", "payment_failed",
]);

function payMode(env) {
  return env.SHIPSITE_ENVIRONMENT === "preview" ? "test" : "live";
}

// Waffo's X-Environment header takes test or prod.
function waffoEnv(env) {
  return payMode(env) === "test" ? "test" : "prod";
}

function payKeys(env) {
  const test = payMode(env) === "test";
  return {
    test,
    merchant: test ? env.PAYMENT_TEST_MERCHANT_ID : env.PAYMENT_MERCHANT_ID,
    keyPem: test ? env.PAYMENT_TEST_PRIVATE_KEY : env.PAYMENT_PRIVATE_KEY,
  };
}

// Waffo client (same signing scheme as the store command in owner-accounts.md:
// RSA-SHA256 over "POST\npath\ntimestamp\nsha256(body)"). Workers build, so it
// uses WebCrypto instead of node:crypto.
async function waffoSigner(env) {
  const { merchant, keyPem } = payKeys(env);
  if (!merchant || !keyPem || !env.WAFFO_STORE_ID) return null;
  try {
    const pem = keyPem.replace(/-----BEGIN (?:RSA )?PRIVATE KEY-----/, "")
      .replace(/-----END (?:RSA )?PRIVATE KEY-----/, "").replace(/\s+/g, "");
    const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
    const key = await crypto.subtle.importKey("pkcs8", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
    return { merchant, key };
  } catch {
    return null;
  }
}

async function waffo(env, path, payload, idempotencyKey, extraHeaders = {}) {
  const signer = await waffoSigner(env);
  if (!signer) throw new Error("payment_not_connected");
  const body = JSON.stringify(payload);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const digest = btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(body)))));
  const signed = new TextEncoder().encode("POST\n" + path + "\n" + timestamp + "\n" + digest);
  const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", signer.key, signed);
  const headers = {
    "content-type": "application/json",
    "x-merchant-id": signer.merchant,
    "x-timestamp": timestamp,
    "x-signature": btoa(String.fromCharCode(...new Uint8Array(signature))),
  };
  if (idempotencyKey) headers["x-idempotency-key"] = idempotencyKey;
  for (const [name, value] of Object.entries(extraHeaders)) headers[name] = value;
  let response;
  try {
    response = await fetch("https://api.waffo.ai" + path, { method: "POST", headers, body, signal: AbortSignal.timeout(10000) });
  } catch (error) {
    error.name = error.name === "AbortError" ? "TimeoutError" : error.name;
    throw error;
  }
  const answer = await response.json().catch(() => ({}));
  if (!response.ok || (Array.isArray(answer.errors) && answer.errors.length)) {
    const error = new Error("waffo_request_failed");
    error.detail = JSON.stringify(answer.errors ?? answer.error ?? response.status).slice(0, 200);
    throw error;
  }
  return answer.data ?? {};
}

async function base64urlSha256(text) {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)));
  let binary = "";
  for (const byte of digest) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "").slice(0, 80);
}

// Where a buyer who finishes (or cancels) checkout goes back to: the path they
// came from on this origin, never an /api/ route (plan: checkout query contract).
function keptPath(value, siteOrigin, referer) {
  let target = typeof value === "string" && value.startsWith("/") ? value.slice(0, 300) : null;
  if (!target && referer) {
    try {
      const parsed = new URL(referer);
      if (parsed.origin === siteOrigin) target = (parsed.pathname + parsed.search).slice(0, 300);
    } catch { /* a bad Referer just falls back to "/" */ }
  }
  if (!target || target.startsWith("/api/")) target = "/";
  return target;
}

// One product per tier and period, named and tagged with this site's project id
// (plan: products). The idempotency key makes the create repeatable, so the
// same product is reused instead of duplicated.
const PRODUCT_CACHE = new Map();
async function ensureProduct(env, tier, period, origin) {
  const cacheKey = payMode(env) + ":" + env.WAFFO_STORE_ID + ":" + tier.id + ":" + period;
  const cached = PRODUCT_CACHE.get(cacheKey);
  if (cached) return cached;
  const product = await waffo(env, "/v1/actions/subscription-product/create-product", {
    storeId: env.WAFFO_STORE_ID,
    name: `${env.SHIPSITE_PROJECT_ID} ${tier.name} ${period === "year" ? "annual" : "monthly"}`.slice(0, 64),
    billingPeriod: period === "year" ? "yearly" : "monthly",
    prices: {
      USD: { amount: (period === "year" ? tier.yearly_price_usd : tier.price_usd).toFixed(2), taxIncluded: false, taxCategory: "saas" },
    },
    metadata: {
      shipsite_project_id: env.SHIPSITE_PROJECT_ID,
      shipsite_tier_id: tier.id,
      shipsite_period: period,
    },
    successUrl: origin.replace(/\/$/, "") + "/api/pay/return",
  }, `product-${env.SHIPSITE_PROJECT_ID}-${tier.id}-${period}`, { "X-Environment": waffoEnv(env) });
  const id = String(product?.id ?? product?.product?.id ?? "");
  if (!id) throw new Error("bad_product");
  PRODUCT_CACHE.set(cacheKey, id);
  return id;
}

// Funnel events the backend emits itself (checkout_started, checkout_completed,
// checkout_error). Written server-side only; /api/_site/events refuses them.
async function emitEvent(env, name, pathName, props) {
  if (!env.DB) return;
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  const id = "evs_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  try {
    await env.DB.prepare(
      "INSERT INTO shipsite_events (id, name, path, props, sid, created_at) VALUES (?, ?, ?, ?, NULL, ?)"
    ).bind(id, name, pathName, JSON.stringify(props).slice(0, 4000), now()).run();
  } catch { /* funnel bookkeeping never breaks the buyer's path */ }
}

// The one atomic, idempotent grant, shared by the webhook and the return:
// record the order paid and upgrade the buyer's tier by email.
async function grantOrder(env, orderId, email, tierId, amount, eventId, meta) {
  await env.DB.prepare(
    `INSERT INTO orders (id, provider, provider_event_id, email, tier_id, amount_usd, status, created_at, updated_at, meta)
     VALUES (?, 'waffo', ?, ?, ?, ?, 'paid', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET status = 'paid', updated_at = excluded.updated_at`
  ).bind(orderId, eventId ?? null, email, tierId, amount, now(), now(), meta ?? null).run();
  if (email) await env.DB.prepare(
    `INSERT INTO users (id, email, tier, created_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(email) DO UPDATE SET tier = excluded.tier`
  ).bind(crypto.randomUUID(), email, tierId, now()).run();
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
  const ipHash = await sha256Hex((request.headers.get("CF-Connecting-IP") ?? "unknown") + (env.SHIPSITE_PROJECT_ID ?? ""));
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
  // Funnel events the backend itself emits are server-only: a page can never
  // forge a checkout_started or checkout_completed by POSTing it here.
  if (SERVER_ONLY_EVENTS.has(name)) return json({ error: "server_only_event" }, 400);
  if (!name || !env.DB) return json({ received: true });
  const sid = typeof payload.sid === "string" && payload.sid ? payload.sid : null;
  await env.DB.prepare(
    "INSERT INTO shipsite_events (id, name, path, props, sid, created_at) VALUES (?, ?, ?, ?, ?, ?)"
  ).bind(crypto.randomUUID(), name, String(payload.path ?? "").slice(0, 300),
    payload.props ? JSON.stringify(payload.props).slice(0, 4000) : null, sid, now()).run();
  return json({ received: true });
}

// Waffo signs each webhook with its own per-environment RSA public key
// (owner-accounts.md): "X-Waffo-Signature: t=<unix seconds>,v1=<hex>" over
// "<t>.<raw body>"; a verify over the raw body alone is kept as a fallback.
function hexToBytes(hex) {
  const clean = hex.length % 2 ? "0" + hex : hex;
  return Uint8Array.from(clean.match(/../g), (h) => parseInt(h, 16));
}

async function verifyWaffoWebhook(env, request, raw) {
  const header = request.headers.get("X-Waffo-Signature") ?? "";
  const parts = {};
  for (const piece of header.split(",")) {
    const eq = piece.indexOf("=");
    if (eq > 0) parts[piece.slice(0, eq).trim()] = piece.slice(eq + 1).trim();
  }
  const t = parts.t;
  const v1 = parts.v1;
  if (!t || !v1) return false;
  if (Math.abs(Date.now() / 1000 - Number(t)) > 600) return false;
  const pem = payMode(env) === "test" ? env.WAFFO_WEBHOOK_TEST_PUBLIC_KEY : env.WAFFO_WEBHOOK_PROD_PUBLIC_KEY;
  if (!pem) return false;
  let key;
  try {
    const body = pem
      .replace(/-----BEGIN (?:RSA )?PUBLIC KEY-----/, "")
      .replace(/-----END (?:RSA )?PUBLIC KEY-----/, "")
      .replace(/\s+/g, "");
    key = await crypto.subtle.importKey("spki", Uint8Array.from(atob(body), (c) => c.charCodeAt(0)), { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  } catch {
    return false;
  }
  for (const signed of [t + "." + raw, raw]) {
    try {
      if (await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, hexToBytes(v1), new TextEncoder().encode(signed))) return true;
    } catch { /* try the next signed string */ }
  }
  return false;
}

const WAFFO_PAID_EVENTS = new Set([
  "order.completed",
  "checkout.completed",
  "subscription.activated",
  "subscription.payment_succeeded",
  "subscription.renewed",
  "subscription.recovered",
]);
const WAFFO_REFUND_EVENTS = new Set(["refund.succeeded", "subscription.canceled", "subscription.canceling"]);

async function handleWebhook(request, env) {
  if (!env.DB) return json({ error: "storage_unavailable" }, 503);
  const raw = await request.text();
  if (!(await verifyWaffoWebhook(env, request, raw))) return json({ error: "bad_signature" }, 403);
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
  const type = String(event.eventType ?? event.event?.eventType ?? event.type ?? "");
  const data = event.data ?? event;
  const orderId = String(data.orderId ?? data.order_id ?? eventId);
  const email = String(data.buyerEmail ?? data.customer_email ?? data.email ?? "");
  const tierId = String(
    data.orderMetadata?.shipsite_tier_id ?? data.productMetadata?.shipsite_tier_id ??
    data.order_metadata?.shipsite_tier_id ?? data.product_metadata?.shipsite_tier_id ?? ""
  );
  const amount = Number(data.chargedAmount ?? data.amount_usd ?? data.amount ?? 0);
  if (WAFFO_PAID_EVENTS.has(type)) {
    if (orderId && email && tierId) {
      await grantOrder(env, orderId, email, tierId, amount, eventId, {
        mode: String(event.mode ?? payMode(env)),
        store_id: String(event.storeId ?? env.WAFFO_STORE_ID),
        raw: raw.slice(0, 3800),
      });
      // Funnel: one checkout_completed per verified purchase.
      await emitEvent(env, "checkout_completed", "/", {
        tier: tierId,
        email_domain: email.split("@")[1] ?? "",
        amount_usd: amount,
        mode: payMode(env),
      });
    }
  } else if (WAFFO_REFUND_EVENTS.has(type) && orderId) {
    await env.DB.prepare("UPDATE orders SET status = 'refunded', updated_at = ? WHERE id = ?").bind(now(), orderId).run();
    if (email) {
      await env.DB.prepare("UPDATE users SET tier = 'free' WHERE email = ?").bind(email).run();
    }
  }
  return json({ received: true });
}

// Guest checkout: the buyer pays by email collected at the Waffo checkout; no
// site sign-in is required (experiment exp-checkout-signedout-1218).
async function handleCheckout(request, env) {
  if (!(await waffoSigner(env))) return json({ error: "payment_not_connected" }, 503);
  let payload;
  try {
    payload = await request.json();
  } catch {
    return json({ error: "invalid_body" }, 400);
  }
  const tier = TIERS.find((t) => t.id === payload?.tier);
  if (!tier) return json({ error: "unknown_plan" }, 400);
  const period = payload.period === "month" || payload.period === "year" ? payload.period : null;
  if (!period) return json({ error: "wrong_interval" }, 400);
  // The price always comes from the catalog, never from the client.
  const amount = period === "year" ? tier.yearly_price_usd : tier.price_usd;
  if (!amount) return json({ error: "missing_price" }, 400);
  const email = typeof payload.email === "string" ? payload.email.trim().slice(0, 200) : "";
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return json({ error: "invalid_email" }, 400);
  const url = new URL(request.url);
  const backTo = keptPath(payload.path, url.origin, request.headers.get("Referer"));
  let productId;
  try {
    productId = await ensureProduct(env, tier, period, new URL(request.url).origin);
  } catch (error) {
    return json({ error: error.message === "payment_not_connected" ? "payment_not_connected" : "checkout_failed" }, 503);
  }
  let session;
  try {
    session = await waffo(env, "/v1/actions/checkout/create-session", {
      productId,
      currency: "USD",
      successUrl: url.origin + "/api/pay/return?tier=" + tier.id + "&period=" + period + "&back=" + encodeURIComponent(backTo),
      buyerEmail: email || undefined,
      metadata: {
        shipsite_project_id: env.SHIPSITE_PROJECT_ID,
        shipsite_tier_id: tier.id,
        shipsite_period: period,
      },
    }, null, { "X-Environment": waffoEnv(env) });
  } catch {
    return json({ error: "checkout_failed" }, 502);
  }
  const checkoutUrl = String(session?.checkoutUrl ?? session?.checkout_url ?? session?.url ?? "");
  const sessionId = String(session?.sessionId ?? session?.session_id ?? session?.id ?? "");
  if (!checkoutUrl) return json({ error: "checkout_failed" }, 502);
  // Persist the opaque order bound to the buyer before redirecting.
  if (env.DB) {
    const bytes = new Uint8Array(8);
    crypto.getRandomValues(bytes);
    const orderId = "ord_" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
    try {
      await env.DB.prepare(
        `INSERT INTO orders (id, provider, provider_event_id, email, tier_id, amount_usd, status, created_at, updated_at, meta)
         VALUES (?, 'waffo', ?, ?, ?, ?, 'pending', ?, ?, ?)`
      ).bind(orderId, sessionId || null, email, tier.id, amount, now(), now(), JSON.stringify({ backTo, period, mode: payMode(env) })).run();
    } catch { /* order bookkeeping never blocks the redirect */ }
  }
  // Funnel: the checkout session exists.
  await emitEvent(env, "checkout_started", backTo, { tier: tier.id, period, amount_usd: amount, mode: payMode(env) });
  if ((request.headers.get("Accept") ?? "").includes("text/html")) {
    return new Response(null, { status: 303, headers: { Location: checkoutUrl } });
  }
  return json({ checkoutUrl, sessionId });
}

// The buyer is back from Waffo. Never trust the query alone: retrieve the
// original checkout server-side and grant only the exact settled, matching
// order persisted before the redirect.
async function handleReturn(request, env) {
  const url = new URL(request.url);
  const backTo = keptPath(url.searchParams.get("back"), url.origin, request.headers.get("Referer"));
  const sessionId = (url.searchParams.get("session") ?? url.searchParams.get("sessionId") ?? "").slice(0, 200);
  let settled = false;
  if (sessionId && (await waffoSigner(env))) {
    try {
      const session = await waffo(env, "/v1/actions/checkout/get-session", { session_id: sessionId, store_id: env.WAFFO_STORE_ID }, null, { "X-Environment": waffoEnv(env) });
      const status = String(session?.status ?? session?.state ?? "").toLowerCase();
      settled = ["paid", "complete", "completed", "succeeded"].includes(status);
      if (settled && env.DB) {
        const row = await env.DB.prepare(
          "SELECT id, email, tier_id, amount_usd, status FROM orders WHERE provider = 'waffo' AND provider_event_id = ? ORDER BY created_at DESC LIMIT 1"
        ).bind(sessionId).first();
        const sessionAmount = Number(session?.chargedAmount ?? session?.amount ?? 0);
        if (row && row.status === "pending" && url.searchParams.get("tier") === row.tier_id
            && (!sessionAmount || sessionAmount === Number(row.amount_usd))) {
          await grantOrder(env, row.id, row.email, row.tier_id, Number(row.amount_usd), null, { via: "return", session_id: sessionId });
          await emitEvent(env, "checkout_completed", backTo, {
            tier: row.tier_id,
            amount_usd: Number(row.amount_usd),
            mode: payMode(env),
            via: "return",
          });
        }
      }
    } catch { /* an unreachable provider leaves the order pending */ }
  }
  const target = url.origin + backTo + (backTo.includes("?") ? "&" : "?") + "checkout=" + (settled ? "success" : "pending");
  return new Response(null, { status: 303, headers: { Location: target } });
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
      // True once a real Waffo checkout session can be created (keys + store
      // bound) — not tied to sign-in: checkout is guest checkout by email.
      public_sales_allowed: Boolean(await waffoSigner(env)),
    });
  }
  if (path === "/api/pay/checkout") {
    if (method !== "POST") return json({ error: "method_not_allowed" }, 405);
    return handleCheckout(request, env);
  }
  if (path === "/api/pay/portal") {
    return json({ error: "payment_not_connected" }, 503);
  }
  if (path === "/api/pay/return" && method === "GET") {
    return handleReturn(request, env);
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
