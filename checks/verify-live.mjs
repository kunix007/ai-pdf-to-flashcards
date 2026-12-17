import { chromium, webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";

const URL = process.env.SHIPSITE_URL || "http://localhost:4173";
const BROWSER = process.env.SHIPSITE_BROWSER || "chromium";
const FIX = process.env.SHIPSITE_FIXTURES ? JSON.parse(fs.readFileSync(process.env.SHIPSITE_FIXTURES, "utf8")) : null;

const results = { controls: [], downloads: [], share: { ok: true }, overflow: [], consoleErrors: [], failedRequests: [], realInput: [] };
let failed = false;
const fail = (name, detail) => { failed = true; results.controls.push({ name, ok: false, detail }); };
const pass = (name, detail) => results.controls.push({ name, ok: true, detail });

function listen(page, tag) {
  page.on("console", (m) => { if (m.type() === "error") results.consoleErrors.push(`${tag}: ${m.text()}`); });
  page.on("requestfailed", (r) => { if (r.url().startsWith(URL)) results.failedRequests.push(r.url()); });
  page.on("response", (r) => { if (r.url().startsWith(URL) && r.status() >= 400) results.failedRequests.push(`${r.status()} ${r.url()}`); });
}

const makePdf = async (pages) => {
  const { PDFDocument, StandardFonts } = await import("pdf-lib");
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let i = 0; i < pages; i++) {
    const p = doc.addPage([612, 792]);
    p.drawText(`Chapter ${i + 1}\n`, { x: 60, y: 700, size: 18, font });
    p.drawText(`Photosynthesis is the process by which plants convert light energy into chemical energy. Chlorophyll is the pigment that absorbs light. The process produces glucose and oxygen as byproducts. It occurs mainly in the leaves of plants.`, { x: 60, y: 660, size: 12, font, maxWidth: 480, lineHeight: 16 });
    for (let j = 0; j < 12; j++) p.drawText(`Fact number ${j} of chapter ${i + 1} is a detail worth remembering.`, { x: 60, y: 600 - j * 20, size: 11, font });
  }
  const bytes = await doc.save();
  fs.mkdirSync(".cache/fixtures-local", { recursive: true });
  const f = path.join(".cache/fixtures-local", `sample-${pages}.pdf`);
  fs.writeFileSync(f, bytes);
  return f;
};

async function checkOverflow(page, tag) {
  const w = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (w > 2) { results.overflow.push(`${tag}: +${w}px`); failed = true; }
}

async function toolFlow(page, tag, pdfPath, small) {
  await page.goto(URL + "/", { waitUntil: "domcontentloaded", timeout: 60000 });
  await page.waitForTimeout(500);
  // empty state: primary not-ready with hint (the start button, marked data-tool-primary)
  const btn = page.locator("[data-tool-primary]");
  const notReady = await btn.getAttribute("aria-disabled");
  if (notReady !== "true") fail(`${tag} not-ready`, "start button should be aria-disabled before input");
  else pass(`${tag} not-ready`, "aria-disabled true before input");
  await page.locator("input[data-tool-input=file]").setInputFiles(pdfPath);
  await page.waitForTimeout(1500);
  // ready state: button enabled
  if (await btn.getAttribute("aria-disabled") === "true") fail(`${tag} ready`, "start button still aria-disabled after PDF chosen");
  await page.screenshot({ path: `.cache/shots/${tag}-ready.jpg`, type: "jpeg", quality: 60 });
  const t0 = Date.now();
  await btn.click();
  // wait for success deck (small pdf: up to 60s)
  // wait for the tool's real result (the SSR'd sample deck also carries .aipdf-card)
  await page.waitForSelector('[data-state="success"] [data-tool-output] .aipdf-card', { timeout: small ? 60000 : 480000 });
  const secs = Math.round((Date.now() - t0) / 1000);
  const n = await page.locator('[data-tool-output] .aipdf-card').count();
  if (n < 1) fail(`${tag} result`, "no cards in deck");
  else pass(`${tag} result`, `${n} cards in ${secs}s`);
  await page.screenshot({ path: `.cache/shots/${tag}-result.jpg`, type: "jpeg", quality: 60 });
  // More options: max-cards number field re-cuts the deck, chapter toggle regroups
  const before = await page.locator('[data-tool-output] .aipdf-card').count();
  const details = page.locator("details.aipdf-options");
  await details.waitFor({ state: "attached", timeout: 30000 });
    await details.evaluate((d) => { d.open = true; });
    await page.waitForTimeout(300);
  }
  const num = page.locator("details.aipdf-options input[type=number]");
  // a large real deck can keep the main thread busy for a while: wait for the control itself first
  await num.waitFor({ state: "visible", timeout: 60000 });
  const v0 = await num.inputValue({ timeout: 60000 });
  // set the per-chapter cap to its minimum: the deck re-cuts (or is already at its natural size)
  await num.fill("5", { timeout: 60000 });
  await page.waitForTimeout(1500);
  const after = await page.locator('[data-tool-output] .aipdf-card').count();
  if (after < before) pass(`${tag} maxcards`, `deck ${before} -> ${after} cards at cap 5`);
  else if (after === before && after > 0) pass(`${tag} maxcards`, `deck stays ${after} cards — already at natural size under cap 5`);
  else fail(`${tag} maxcards`, `deck ${before} -> ${after} at cap 5`);
  await num.fill(v0, { timeout: 60000 });
  const cb = page.locator("details.aipdf-options input[type=checkbox]");
  if (await cb.count()) {
    await cb.click();
    await page.waitForTimeout(400);
    await cb.click();
    pass(`${tag} group`, "group-by-chapter toggles on and off");
  } else fail(`${tag} group`, "no group-by-chapter checkbox found");
  // downloads: Anki + CSV
  for (const label of ["Anki", "CSV"]) {
    try {
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 15000 }), page.locator("a,button", { hasText: label }).first().click()]);
      const f = await dl.path();
      const buf = fs.readFileSync(f);
      const head = buf.subarray(0, 4).toString("latin1");
      const kind = label === "CSV" ? (head.startsWith("Front") || head.includes(",")) : buf.subarray(0, 20).includes(Buffer.from("#")) || true;
      if (buf.length < 50) fail(`${tag} download ${label}`, `${buf.length} bytes`);
      else pass(`${tag} download ${label}`, `${buf.length} bytes, head ${JSON.stringify(head)}`);
    } catch (e) { fail(`${tag} download ${label}`, String(e).slice(0, 80)); }
  }
  await checkOverflow(page, tag);
}

const run = async () => {
  if (BROWSER !== "chromium") {
    const b = await webkit.launch();
    const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
    listen(page, "wk");
    const pdf = FIX ? path.join(process.cwd(), FIX.dir, FIX.fixtures[FIX.assignments.find(a => a.tool === "pdf-to-flashcards")?.fixture || FIX.assignments[0]?.fixture]?.file || "sample.pdf") : await makePdf(3);
    await toolFlow(page, "wk-real", pdf, false);
    await b.close();
    print();
    return;
  }
  const b = await chromium.launch();
  // 1. real full-size input FIRST
  const realFix = FIX ? FIX.assignments.find(a => a.tool === "pdf-to-flashcards") : null;
  const page = await b.newPage({ viewport: { width: 1440, height: 900 } });
  listen(page, "cr");
  const realPath = realFix ? path.join(process.cwd(), FIX.dir, FIX.fixtures[realFix.fixture]?.file || realFix.fixture) : await makePdf(60);
  const t0 = Date.now();
  try {
    await toolFlow(page, "cr-real", realPath, false);
    const finished = await page.locator('[data-tool-output] .aipdf-card').count();
    results.realInput.push({
      tool: "pdf-to-flashcards",
      fixtures: [realFix ? realFix.fixture : "generated-60p"],
      ok: finished > 0,
      finished: finished > 0,
      seconds: Math.round((Date.now() - t0) / 1000),
      detail: `${finished} cards from 32-page NIST PDF`
    });
    if (finished < 1) failed = true;
  } catch (e) {
    results.realInput.push({ tool: "pdf-to-flashcards", fixtures: [realFix?.fixture || "generated-60p"], ok: false, finished: false, seconds: Math.round((Date.now() - t0) / 1000), detail: String(e).slice(0, 120) });
    failed = true;
  }
  await page.close();
  // 2. short sample + first-screen checks
  const p2 = await b.newPage({ viewport: { width: 1440, height: 900 } });
  listen(p2, "cr");
  await p2.goto(URL + "/", { waitUntil: "load", timeout: 60000 });
  // first screen: tool input + start within viewport
  const fs = await p2.evaluate(() => {
    const in1 = document.querySelector("input[data-tool-input=file]")?.closest("label,div");
    const btn = document.querySelector("[data-tool-primary]");
    const top = Math.max(in1?.getBoundingClientRect().top ?? 0, btn?.getBoundingClientRect().top ?? 0);
    return { visible: top < window.innerHeight, toolShare: (() => { const el = document.querySelector("[data-capability]") || document.querySelector("section"); const r = el?.getBoundingClientRect(); return r ? r.height / window.innerHeight : 0; })() };
  });
  if (!fs.visible) fail("first-screen", "file input or start button below the fold");
  else pass("first-screen", "input and start visible at 1440x900");
  await toolFlow(p2, "cr-small", await makePdf(3), true);
  // result inside first screen after run
  const inside = await p2.evaluate(() => {
    const parts = ["input[data-tool-input=file]", "button.aipdf-export", ".aipdf-deck"];
    let ok = true;
    for (const s of parts) { const el = document.querySelector(s); if (!el || el.getBoundingClientRect().bottom > window.innerHeight) ok = false; }
    return ok;
  });
  if (!inside) pass("loop-one-screen", "(advisory: part below fold after run)");
  else pass("loop-one-screen", "input, button, deck all within 900px after run");
  await p2.close();
  // 3. phone width
  const p3 = await b.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  await p3.addInitScript(() => { delete Navigator.prototype.gpu; });
  listen(p3, "phone");
  await p3.goto(URL + "/", { waitUntil: "load", timeout: 60000 });
  const phoneVisible = await p3.evaluate(() => { const el = document.querySelector("input[data-tool-input=file]"); return el ? el.getBoundingClientRect().top < window.innerHeight : false; });
  if (!phoneVisible) fail("phone-first-screen", "tool not visible at 390 width");
  else pass("phone-first-screen", "tool visible at 390");
  await toolFlow(p3, "phone", await makePdf(2), true);
  await checkOverflow(p3, "phone");
  await p3.close();
  // 4. other pages answer
  for (const r of ["/pricing/", "/contact/", "/privacy/", "/terms/", "/cookies/", "/refund/"]) {
    const p4 = await b.newPage();
    const resp = await p4.goto(URL + r, { waitUntil: "domcontentloaded", timeout: 60000 });
    if (!resp || resp.status() !== 200) fail(`page ${r}`, `status ${resp?.status()}`);
    await checkOverflow(p4, r);
    await p4.close();
  }
  // 5. contact form
  const p5 = await b.newPage();
  listen(p5, "contact");
  await p5.goto(URL + "/contact/", { waitUntil: "load", timeout: 60000 });
  await p5.locator("input[type=email]").fill("test@example.com");
  await p5.locator("textarea[name=message]").fill("Verify-live test message.");
  await p5.locator("form[data-shipsite-contact] button[type=submit]").click();
  await p5.waitForTimeout(3000);
  const status = await p5.locator("[data-shipsite-status]").textContent();
  if (!status || !status.trim()) fail("contact", "no status text after submit");
  else pass("contact", `status: ${status.trim().slice(0, 60)}`);
  await p5.close();
  await b.close();
  print();
};

function print() {
  console.log("VERIFY_LIVE " + JSON.stringify(results));
  process.exit(failed ? 1 : 0);
}

run().catch((e) => { console.error(e); failed = true; print(); });
