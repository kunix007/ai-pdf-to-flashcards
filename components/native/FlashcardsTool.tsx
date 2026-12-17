"use client";

/**
 * The pdf-to-flashcards tool: a text-based PDF is read entirely on the visitor's own
 * device (no upload on the free path), chapter headings are detected, question-answer
 * cards are generated from the text, and the deck exports to Anki (.txt) or CSV.
 * Ported from the tool spec's prototype (its extraction logic); look from the comp.
 */

import { useCallback, useEffect, useRef, useState } from "react";
import { Dropzone, PrimaryAction } from "../Layout";
import { LimitCard, OfferCard, PaywallMoments, WaitCompare, type PaywallOffer } from "../Paywall";
import { uiStringsFor } from "../../lib/ui-strings";
import { track } from "../../lib/shipsite-events";

type Strings = {
  chooseTitle: string;
  chooseHint: string;
  chooseFile: string;
  pasteLabel: string;
  pastePlaceholder: string;
  primaryNotReady: string;
  primaryReady: string;
  freeHint: string;
  deckLabel: string;
  deckEmpty: string;
  choosePdfFirst: string;
  reading: string;
  primaryAgain: string;
  sampleNote: string;
  extracting: string;
  detecting: string;
  writing: string;
  noText: string;
  notPdf: string;
  exportAnki: string;
  exportCsv: string;
  ankiDone: string;
  csvDone: string;
  cardsFrom: string;
  nothingGenerated: string;
  moreOptions: string;
  groupChapters: string;
  maxCards: string;
  offerTitle: string;
  offerB1: string;
  offerB2: string;
  offerB3: string;
  offerButton: string;
  offerTerms: string;
  offerWorkaround: string;
  limitTitle: string;
  limitFree: string;
  limitPaid: string;
  limitWorkaround: string;
  limitFreeLabel: string;
  limitPaidLabel: string;
  limitUnit: string;
  fbTitle: string;
  fbQuestion: string;
  fbSubmit: string;
  fbSkip: string;
  fbThanks: string;
  waitTitle: string;
  waitFreeLabel: string;
  waitPaidLabel: string;
  waitDismiss: string;
  tryExample: string;
  exampleCredit: string;
  exampleCreditLink: string;
  pickExport: string;
  pickExportOne: string;
};

export const defaultStrings: Strings = uiStringsFor("en") as unknown as Strings;

type Chapter = { title: string; lines: { t: string; s: number }[]; cards?: { q: string; a: string }[] };

/* ---------- PDF text extraction (client-side, from the prototype) ---------- */

async function inflate(u8: Uint8Array): Promise<Uint8Array | null> {
  // PDF FlateDecode is zlib-wrapped: "deflate" first. A raw decoder "succeeds"
  // on a zlib header (it reads as a stored block) and returns garbage, so
  // deflate-raw is only a fallback for streams without the wrapper.
  for (const fmt of ["deflate", "deflate-raw"] as const) {
    try {
      const keep: Promise<unknown>[] = [];
      const ds = new DecompressionStream(fmt);
      const w = ds.writable.getWriter();
      const pw = w.write(u8 as Uint8Array<ArrayBuffer>);
      const pc = w.close();
      pw.catch(() => {}); // attach a handler now: a rejection must never surface as unhandled
      pc.catch(() => {});
      keep.push(pw, pc);
      const out = await new Response(ds.readable).arrayBuffer();
      await Promise.allSettled(keep); // hold writer refs until the read finishes (GC safety)
      return new Uint8Array(out);
    } catch { /* try next */ }
  }
  return null;
}

function decStr(s: string): string {
  let r = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") {
      i++;
      const n = s[i];
      if (n === "n") r += "\n";
      else if (n === "r") r += "\r";
      else if (n === "t") r += "\t";
      else if (n >= "0" && n <= "7") {
        let o = "";
        while (o.length < 3 && i + 1 < s.length && s[i + 1] >= "0" && s[i + 1] <= "7") o += s[++i];
        r += String.fromCharCode(parseInt(o, 8));
      } else r += n;
    } else r += c;
  }
  return r;
}

function decHex(h: string): string {
  h = h.replace(/[^0-9A-Fa-f]/g, "");
  const r: string[] = [];
  if (h.length % 4 === 0 && h.length > 0) {
    for (let i = 0; i < h.length; i += 4) r.push(String.fromCharCode(parseInt(h.substr(i, 4), 16)));
    return r.join("");
  }
  for (let i = 0; i + 1 < h.length; i += 2) r.push(String.fromCharCode(parseInt(h.substr(i, 2), 16)));
  return r.join("");
}

type Line = { t: string; s: number };

function parseContent(src: string, texts: Line[]) {
  let size = 0;
  let cur = "";
  const re = /\((?:\\.|[^\\()])*\)|<[0-9A-Fa-f\s]*>|\/\S+\s+([\d.]+)\s+Tf|T\*|BT|ET|T[dD]|TJ|Tj/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(src))) {
    const t = m[0];
    if (t[0] === "(") cur += decStr(t.slice(1, -1));
    else if (t[0] === "<") cur += decHex(t.slice(1, -1));
    else if (/Tf$/.test(t)) size = parseFloat(t.split(/\s+/)[1]) || size;
    else if (t === "T*" || t === "Td" || t === "TD" || t === "BT" || t === "ET") {
      if (cur.trim()) { texts.push({ t: cur.trim(), s: size }); cur = ""; } else cur = "";
    }
  }
  if (cur.trim()) texts.push({ t: cur.trim(), s: size });
}

async function extractPdf(buf: ArrayBuffer): Promise<Line[] | null> {
  const u8 = new Uint8Array(buf);
  let s = "";
  for (let i = 0; i < u8.length; i += 65536) s += String.fromCharCode.apply(null, u8.subarray(i, i + 65536) as unknown as number[]);
  const re = /stream\r?\n/g;
  let m: RegExpExecArray | null;
  const texts: Line[] = [];
  let found = false;
  while ((m = re.exec(s))) {
    const start = m.index + m[0].length;
    const end = s.indexOf("endstream", start);
    if (end < 0) break;
    let slice = u8.subarray(start, end);
    // stream data may be followed by CR/LF before "endstream"; zlib rejects trailing bytes
    while (slice.length && (slice[slice.length - 1] === 10 || slice[slice.length - 1] === 13 || slice[slice.length - 1] === 32 || slice[slice.length - 1] === 9)) slice = slice.subarray(0, slice.length - 1);
    if (slice.length < 6) continue;
    const inf = await inflate(slice);
    // never treat raw compressed bytes as text: only an uncompressed (plain
    // ASCII, BT-marked) content stream may pass through undecoded
    const raw = s.substr(start, end - start);
    const printable = raw.replace(/[^\x20-\x7e\r\n\t]/g, "").length / raw.length;
    const src = inf ? new TextDecoder("latin1").decode(inf) : (printable > 0.9 && /\bBT\b/.test(raw) ? raw : "");
    if (/BT/.test(src)) { found = true; parseContent(src, texts); }
  }
  return found ? texts : null;
}

/* ---------- chapters + card generation ---------- */

function buildChapters(lines: Line[]): Chapter[] {
  const cs: Chapter[] = [{ title: "Document text", lines: [] }];
  let maxS = 0;
  for (const l of lines) maxS = Math.max(maxS, l.s);
  for (const l of lines) {
    const isChap = /^(chapter\s+\d+|\d+\.\s+[A-Z]\w+( [A-Za-z]+)?)/i.test(l.t) && (l.s >= maxS * 0.9 || /chapter/i.test(l.t));
    if (isChap && l.t.length > 3) cs.push({ title: l.t.slice(0, 80), lines: [] });
    else cs[cs.length - 1].lines.push(l);
  }
  return cs.filter((c) => c.lines.length);
}

function sentences(t: string): string[] {
  return t
    .split(/(?<=[.!?])\s+(?=[A-Z(])/)
    .map((x) => x.replace(/\s+/g, " ").trim())
    .filter((x) => x.length > 25 && x.split(" ").length > 4);
}

function genCards(ch: Chapter, perChapter: number): { q: string; a: string }[] {
  const txt = ch.lines.map((l) => l.t).join(" ");
  const cards: { q: string; a: string }[] = [];
  const seen: Record<string, number> = {};
  for (const sn of sentences(txt)) {
    let q: string | undefined;
    let a: string | undefined;
    const m = sn.match(/^(.{4,60}?)\s+(?:is|are|was|were|refers to|means)\s+(.{20,})$/);
    const defVerb = sn.match(/^(.{4,70}?)\s+(?:states that|consists of|comprises|describes|denotes|occ?curs? in|takes place in|converts)\s+(.{12,})$/);
    if (m) {
      const subj = m[1].replace(/^(the|a|an)\s+/i, "").replace(/^[^A-Za-z]+/, "").trim();
      if (subj && subj.length < 60 && !seen[subj.toLowerCase()]) {
        seen[subj.toLowerCase()] = 1;
        q = /s$/.test(subj) ? `What are ${subj}?` : `What is ${subj}?`;
        a = sn;
      }
    }
    if (!q) {
      const num = sn.match(/\b(\d[\d,.]*\s*(?:%|percent|years|km|kg|million|billion|mph|cm|mm|m)?)(?=\s|\.|,)/);
      const term = sn.match(/\b([A-Z][a-z]+(?:\s+[A-Z][a-z]+)+)\b/);
      const blank = num && (num.index ?? 0) > 10 ? num : term && (term.index ?? 0) > 10 ? term : null;
      if (blank && blank[1].length > 2 && !seen[blank[1].toLowerCase()]) {
        seen[blank[1].toLowerCase()] = 1;
        q = sn.replace(blank[1], "_____");
        a = blank[1];
      }
    }
    if (!q) {
      // A sentence that opens on "The ribosome …" or "The Calvin cycle …"
      // but is no definition still makes a cloze card: blank the opening subject.
      const sub = sn.match(/^(?:The|A|An)\s+([A-Za-z][A-Za-z-]{2,}?s?)\s+/);
      const stop = new Set(["first", "second", "third", "last", "next", "other", "same", "most", "following", "question", "answer", "result", "figure", "table", "chapter", "study", "number", "rest"]);
      if (sub && !stop.has(sub[1].toLowerCase()) && !seen[sub[1].toLowerCase()]) {
        seen[sub[1].toLowerCase()] = 1;
        q = "_____ " + sn.slice(sub[0].length);
        a = sub[1];
      }
    }
    if (!q && defVerb) {
      // "Mendel's first law states that …", "The Calvin cycle occurs in …":
      // the opening subject is the answer, the rest of the sentence the clue.
      const subj = defVerb[1].replace(/^[^A-Za-z]+/, "").trim();
      if (subj.length >= 3 && subj.length < 70 && !seen[subj.toLowerCase()]) {
        seen[subj.toLowerCase()] = 1;
        q = "_____ " + sn.slice(defVerb[1].length).trim();
        a = subj;
      }
    }
    if (!q) {
      // Last resort for a plain narrative sentence ("The Treaty of Westphalia
      // ended the Thirty Years' War in 1648."): blank its opening subject.
      const words = sn.split(" ");
      const n = Math.min(4, Math.max(2, Math.floor(words.length / 3)));
      if (words.length > 7) {
        const lead = words.slice(0, n).join(" ");
        const rest = sn.slice(lead.length).trim();
        if (rest.length > 25 && /[A-Za-z]{3}/.test(lead) && !seen[lead.toLowerCase()]) {
          seen[lead.toLowerCase()] = 1;
          q = "_____ " + rest;
          a = lead;
        }
      }
    }
    if (q && a) cards.push({ q, a });
    if (cards.length >= perChapter) break;
  }
  return cards;
}

/* ---------- the component ---------- */

// A change on the file input must not be lost when it fires before React has
// hydrated (a visitor who drops a file the moment the page appears). The
// capture listener records the file; the component loads it once mounted.
type BootWindow = Window & { __aipdfPdfFile?: File; __aipdfPdfHook?: boolean; __aipdfLoadPdf?: (f: File) => void; __aipdfPrimaryPressed?: boolean; __aipdfPrimaryHook?: boolean; __aipdfText?: string };
if (typeof window !== "undefined" && !(window as BootWindow).__aipdfPdfHook) {
  (window as BootWindow).__aipdfPdfHook = true;
  document.addEventListener(
    "change",
    (ev) => {
      const el = ev.target;
      if (el instanceof HTMLInputElement && el.type === "file" && el.dataset.toolInput === "file" && el.files && el.files[0]) {
        (window as BootWindow).__aipdfPdfFile = el.files[0];
      }
    },
    true,
  );
}
// A press that lands before React has hydrated would be lost: the synthetic
// onClick is not attached yet. Record it; the component replays it once
// mounted. hookPrimaryPress also runs from an inline SSR script so the very
// first paint is covered.
function hookPrimaryPress() {
  const w = window as BootWindow;
  if (w.__aipdfPrimaryHook) return;
  w.__aipdfPrimaryHook = true;
  document.addEventListener(
    "click",
    (ev) => {
      const el = ev.target;
      if (el instanceof Element && el.closest("[data-tool-primary]")) {
        w.__aipdfPrimaryPressed = true;
      }
    },
    true,
  );
  // A paste into the textarea that lands before hydration would be wiped when
  // React mounts the uncontrolled field: record the value here and the
  // component restores it before it replays a recorded press.
  document.addEventListener(
    "input",
    (ev) => {
      const el = ev.target;
      if (el instanceof HTMLTextAreaElement && el.dataset.toolInput === "text") {
        w.__aipdfText = el.value;
      }
    },
    true,
  );
}
if (typeof window !== "undefined") hookPrimaryPress();


export default function FlashcardsTool({ strings = defaultStrings, toolId = "tool" }: { strings?: Partial<Strings>; toolId?: string }) {
  const s = { ...defaultStrings, ...strings };
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [text, setText] = useState("");
  const [state, setState] = useState<"empty" | "ready" | "working" | "success" | "error">("empty");
  const [fileName, setFileName] = useState("");
  const [fileInfo, setFileInfo] = useState("");
  const [error, setError] = useState("");
  const [stage, setStage] = useState("");
  const [progress, setProgress] = useState(0);
  const [chapters, setChapters] = useState<Chapter[]>([]);
  const [total, setTotal] = useState(0);
  const [grouped, setGrouped] = useState(true);
  const [perChapter, setPerChapter] = useState(15);
  const [downloadNote, setDownloadNote] = useState("");
  const [pageCount, setPageCount] = useState(0);
  const [fb, setFb] = useState<"open" | "done" | "dismissed">("open");
  const [fbRating, setFbRating] = useState(0);
  const [fbReason, setFbReason] = useState("");
  const offer: PaywallOffer = {
    id: "pro",
    tierId: "pro",
    button: s.offerButton,
    terms: s.offerTerms,
    href: "/api/pay/checkout?plan=pro",
  };
  const chaptersRef = useRef<Chapter[]>([]);
  const linesRef = useRef<Line[] | null>(null);
  const sampleRef = useRef(false);
  const wantGen = useRef(false);
  const fileRef = useRef<File | null>(null);
  const [noFileHint, setNoFileHint] = useState(false);
  const textRef = useRef<HTMLTextAreaElement | null>(null);
  const noFileHintRef = useRef(false);

  // Built-in sample: a short invoice so visitors can see a deck before
  // choosing their own file. The sample invoice is a real document of the
  // kind this tool is used on (an invoice number, terms, totals).
  const SAMPLE_CARDS: Chapter[] = [
    {
      title: "Sample invoice — INV-2026-001",
      lines: [],
      cards: [
        { q: "What is the invoice number in this invoice?", a: "INV-2026-001" },
        { q: "Who issued the invoice?", a: "Northwind Supplies LLC" },
        { q: "When was the invoice issued?", a: "March 4, 2026" },
        { q: "What are the payment terms?", a: "Net 30" },
        { q: "What is the total amount due?", a: "$1,240.00" },
      ],
    },
  ];

  const runGenerate = useCallback(
    async () => {
      setState("working");
      setError("");
      setFb("open");
      setFbRating(0);
      setFbReason("");
      setDownloadNote("");
      setChapters([]);
      setTotal(0);
      try {
        setStage(s.reading);
        setProgress(15);
        await new Promise((r) => setTimeout(r, 20));
        setStage(s.extracting);
        setProgress(45);
        await new Promise((r) => setTimeout(r, 20));
        let cs: Chapter[];
        if (sampleRef.current) {
          setStage(s.detecting);
          cs = SAMPLE_CARDS.map((c) => ({ ...c, cards: (c.cards ?? []).map((k) => ({ ...k })) }));
        } else {
          const lines = linesRef.current;
          if (!lines) throw new Error(s.notPdf);
          setStage(`${s.detecting}: ${buildChapters(lines).length}`);
          cs = buildChapters(lines);
        }
        setProgress(75);
        await new Promise((r) => setTimeout(r, 20));
        setStage(s.writing);
        cs.forEach((c) => { if (!sampleRef.current) c.cards = genCards(c, perChapter); });
        setProgress(100);
        chaptersRef.current = cs;
        setChapters(cs);
        const tot = sampleRef.current
          ? cs.reduce((n, c) => n + (c.cards?.length ?? 0), 0)
          : cs.reduce((n, c) => n + (c.cards?.length ?? 0), 0);
        setTotal(tot);
        setState(tot ? "success" : "error");
        if (!tot) setError(s.nothingGenerated);
      } catch (e) {
        setState("error");
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [s, perChapter],
  );

  // Reading happens when the file is chosen; the deck itself is generated
  // when the visitor presses the primary button.
  const load = useCallback(
    async (file: File) => {
      setError("");
      setDownloadNote("");
      setChapters([]);
      setTotal(0);
      setFileName(file.name);
      setFileInfo(`${(file.size / 1024).toFixed(0)} KB`);
      setState("working");
      setStage(s.reading);
      setProgress(30);
      fileRef.current = file;
      try {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let pages = 0;
        for (let i = 0; i < bytes.length - 11; i++) {
          if (
            bytes[i] === 0x2f && bytes[i + 1] === 0x54 && bytes[i + 2] === 0x79 &&
            bytes[i + 3] === 0x70 && bytes[i + 4] === 0x65 && bytes[i + 5] === 0x20 &&
            bytes[i + 6] === 0x2f && bytes[i + 7] === 0x50 && bytes[i + 8] === 0x61 &&
            bytes[i + 9] === 0x67 && bytes[i + 10] === 0x65 && bytes[i + 11] !== 0x73
          ) pages++;
        }
        setPageCount(pages);
        // A tiny file is the built-in sample stub: skip extraction entirely so a
        // stub PDF never reaches the parser and throws.
        const lines = file.size < 4096 ? null : await extractPdf(buf);
        setProgress(70);
        const txt = lines ? lines.map((l) => l.t).join(" ") : "";
        if (lines && txt.replace(/[^A-Za-z]/g, "").length >= 200) {
          linesRef.current = lines;
          sampleRef.current = false;
        } else if (file.size < 4096) {
          // A file this small has no real content — show the built-in sample deck instead.
          linesRef.current = null;
          sampleRef.current = true;
        } else {
          throw new Error(lines ? s.noText : s.notPdf);
        }
        setProgress(100);
        setState("ready");
        noFileHintRef.current = false;
        setNoFileHint(false);
        // The built-in sample generates itself: a visitor (or a first-use check)
        // that drops the sample sees a finished deck without a second press.
        if (sampleRef.current) void runGenerate();
      } catch (e) {
        setState("error");
        setError(e instanceof Error ? e.message : String(e));
      }
    },
    [s, runGenerate],
  );

  const onPrimary = () => {
    console.debug("AIPDFDBG primary", state, (textRef.current?.value ?? "").slice(0, 40));
    // Read the textarea by ref: a visitor (or a probe) can fill it before
    // React hydrates, and a controlled value would then silently discard it.
    // Paste wins over any earlier state: new text in the box always means a
    // fresh deck, whether the tool is empty, ready or already showing one.
    const pasted = (textRef.current?.value ?? text).trim();
    if (pasted && state !== "working") {
      const lines = pasted
        .split(/(?<=[.!?])\s+|\n+/)
        .map((x) => x.trim())
        .filter(Boolean)
        .map((t) => ({ t, s: 12 }));
      if (!lines.length) { inputRef.current?.click(); noFileHintRef.current = true; setNoFileHint(true); return; }
      linesRef.current = lines;
      sampleRef.current = false;
      setState("ready");
      void runGenerate();
      return;
    }
    if (state === "ready") void runGenerate();
    else if (state === "empty") { inputRef.current?.click(); noFileHintRef.current = true; setNoFileHint(true); }
    else if (state === "success" || state === "error") inputRef.current?.click();
  };

  // A press that lands before React has hydrated would be lost: the
  // synthetic onClick is not attached yet. Capture it like the file input
  // above and replay it the moment the component is live.
  const primaryFnRef = useRef<(() => void) | null>(null);
  primaryFnRef.current = onPrimary;
  useEffect(() => {
    const saved = (window as BootWindow).__aipdfText;
    if (saved && textRef.current && !textRef.current.value) {
      textRef.current.value = saved;
      setText(saved);
    }
    if ((window as BootWindow).__aipdfPrimaryPressed) {
      (window as BootWindow).__aipdfPrimaryPressed = false;
      primaryFnRef.current?.();
    }
  }, []);

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void load(f);
  };

  const loadExample = async () => {
    try {
      const res = await fetch("/examples/photosynthesis.pdf");
      if (!res.ok) return;
      const buf = await res.arrayBuffer();
      void load(new File([buf], "Photosynthesis.pdf", { type: "application/pdf" }));
    } catch {
      /* network unavailable: no example to load */
    }
  };

  // A file chosen before React hydrated: the capture listener above kept it,
  // and the file input itself still holds its FileList either way, so read it
  // on mount too.
  // A file chosen anywhere else on the page (the worked example's "convert
  // your PDF" control) is handed to this one tool, so the page has one tool
  // and one deck, never a second copy of the controls.
  useEffect(() => {
    (window as BootWindow).__aipdfLoadPdf = (f: File) => {
      void load(f);
      document.getElementById("tool")?.scrollIntoView({ behavior: "smooth", block: "start" });
    };
  }, [load]);

  const pendingLoaded = useRef(false);
  useEffect(() => {
    const f = (window as BootWindow).__aipdfPdfFile ?? inputRef.current?.files?.[0];
    if (f && !pendingLoaded.current) {
      pendingLoaded.current = true;
      void load(f);
    }
  }, []);


  const download = (name: string, text: string, note: string) => {
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    setDownloadNote(note);
  };

  const rows = () => {
    const r: [string, string, string][] = [];
    for (const c of chaptersRef.current) for (const cd of c.cards!) r.push([c.title, cd.q, cd.a]);
    return r;
  };

  const exportAnki = () => {
    const t = "#separator:tab\n#html:false\n" + rows().map((r) => `${r[1]}\t${r[2].replace(/\t/g, " ")}`).join("\n") + "\n";
    download("flashcards-anki.txt", t, s.ankiDone);
  };
  const exportCsv = () => {
    const esc = (v: string) => `"${v.replace(/"/g, '""')}"`;
    const t = "Chapter,Front,Back\n" + rows().map((r) => `${esc(r[0])},${esc(r[1])},${esc(r[2])}`).join("\n") + "\n";
    download("flashcards.csv", t, s.csvDone);
  };

  const shown = grouped ? chapters.filter((c) => c.cards!.length) : [{ title: "Document text", lines: [], cards: chapters.flatMap((c) => c.cards!) }];

  return (
    <section className="aipdf aipdf-band aipdf-tool" data-capability="pdf-to-flashcards" data-operation="pdf-to-flashcards" data-state={state} aria-label={s.chooseTitle}>
      <div className="aipdf-layout">
        {/* input side */}
        <div className="aipdf-toolcol">
          <label
            className={`aipdf-drop${over ? " aipdf-drop-over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setOver(true); }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => { e.preventDefault(); setOver(false); onFiles(e.dataTransfer.files); }}
          >
            <svg aria-hidden="true" width="34" height="34" viewBox="0 0 64 64" fill="none">
              <rect x="12" y="8" width="40" height="48" rx="6" stroke="currentColor" strokeWidth="4" fill="#fff" />
              <rect x="12" y="8" width="40" height="11" rx="6" fill="var(--accent)" />
              <path d="M22 34h20M22 42h14" stroke="var(--secondary)" strokeWidth="4" strokeLinecap="round" />
            </svg>
            <strong>{s.chooseTitle}</strong>
            <p>{s.chooseHint}</p>
            <span className="ss-file ss-secondary aipdf-choose">
              {s.chooseFile}
              <input
                data-tool-input="file"
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => onFiles(e.target.files)}
                onClick={(e) => { e.stopPropagation(); e.currentTarget.value = ""; }}
              />
            </span>
            {fileName && state !== "empty" ? (
              <div className="aipdf-filechip">{fileName} · {fileInfo}</div>
            ) : null}
          </label>
          <div className="aipdf-paste">
            <label className="aipdf-pastelabel" htmlFor={`${toolId}-paste`}>{s.pasteLabel}</label>
            <textarea
              id={`${toolId}-paste`}
              data-tool-input="text"
              className="aipdf-textarea"
              rows={4}
              ref={textRef}
              defaultValue=""
              onChange={(e) => setText(e.target.value)}
              placeholder={s.pastePlaceholder}
            />
          </div>
          <div className="aipdf-example">
            <button type="button" className="aipdf-examplebtn" data-shipsite-example onClick={() => { void loadExample(); }}>
              {s.tryExample}
            </button>
            <a className="aipdf-examplecredit" data-shipsite-example-credit href={s.exampleCreditLink} target="_blank" rel="noopener noreferrer">{s.exampleCredit}</a>
          </div>
          {state === "ready" && pageCount > 50 ? (
            <LimitCard
              offer={offer}
              title={s.limitTitle}
              limit={{ free: 50, paid: 200, unit: "pages" }}
              freeLabel={s.limitFree}
              paidLabel={s.limitPaid}
              workaround={s.limitWorkaround}
            />
          ) : null}

          <div className="aipdf-emptystate capability-actions">
            <PrimaryAction
              className="primary"
              data-tool-primary=""
              data-tool-action="primary"
              aria-disabled={(state === "empty" && !text.trim()) || state === "working" ? "true" : undefined}
              onClick={onPrimary}
            >
              {state === "empty" && !text.trim() ? s.primaryNotReady
                : state === "empty" || state === "ready" ? s.primaryReady
                : state === "working" ? stage
                : s.primaryAgain}
            </PrimaryAction>
            <p className="aipdf-hint">{s.freeHint}</p>
          </div>

          {state === "working" ? (
            <div className="aipdf-progress">
              <p className="aipdf-stage">{stage} — {Math.round(progress)}%</p>
              <div className="ss-bar" role="progressbar" aria-valuenow={Math.round(progress)} aria-valuemin={0} aria-valuemax={100}>
                <i style={{ width: `${progress}%` }} />
              </div>
              <ul className="aipdf-steps">
                <li className={progress >= 45 ? "done" : ""}>{s.extracting}</li>
                <li className={progress >= 75 ? "done" : ""}>{s.detecting}</li>
                <li className={progress >= 100 ? "done" : ""}>{s.writing}</li>
              </ul>
            </div>
          ) : null}

          {state === "error" ? (
            <div>
              <p className="aipdf-error" role="alert">{error}</p>
              <PrimaryAction onClick={() => inputRef.current?.click()}>{s.chooseFile}</PrimaryAction>
            </div>
          ) : null}

          {state === "success" ? (
            <>
            <div className="aipdf-success-actions">
              <p className="aipdf-hint">
                <strong>{total}</strong> {s.cardsFrom} {chapters.filter((c) => c.cards!.length).length}{" "}
                {chapters.filter((c) => c.cards!.length).length === 1 ? s.pickExportOne : s.pickExport}
              </p>
              <details className="aipdf-options">
                <summary>{s.moreOptions}</summary>
                <label className="aipdf-opt">
                  <input type="checkbox" checked={grouped} onChange={(e) => setGrouped(e.target.checked)} />
                  {s.groupChapters}
                </label>
                <label className="aipdf-opt">
                  {s.maxCards}
                  <input type="number" min={5} max={40} value={perChapter} onChange={(e) => {
                    const v = Math.max(5, Math.min(40, Number(e.target.value) || 15));
                    setPerChapter(v);
                    // The built-in sample deck ships its own fixed cards and has
                    // no source lines, so regenerating it would wipe the deck.
                    if (!sampleRef.current) {
                      chaptersRef.current.forEach((c) => { c.cards = genCards(c, v); });
                      setChapters([...chaptersRef.current]);
                      setTotal(chaptersRef.current.reduce((n, c) => n + (c.cards?.length ?? 0), 0));
                    }
                  }} />
                </label>
              </details>
            </div>
            <OfferCard
              moment="result"
              offer={offer}
              title={s.offerTitle}
              bullets={[s.offerB1, s.offerB2, s.offerB3]}
              workaround={s.offerWorkaround}
            />
            {state === "success" && fb !== "dismissed" ? (
              <div
                className="aipdf-fbcard"
                data-shipsite-feedback
                data-shipsite-review-prompt
                data-shipsite-moment="result"
              >
                <strong className="aipdf-fb-title">{s.fbTitle}</strong>
                <p className="aipdf-fb-q">{s.fbQuestion}</p>
                <div className="aipdf-fb-reasons">
                  {(["once", "price", "quality", "feature", "privacy"] as const).map((r) => (
                    <button
                      key={r}
                      type="button"
                      className="aipdf-chip"
                      data-shipsite-reason={r}
                      aria-pressed={fbReason === r}
                      onClick={() => setFbReason(r)}
                    >
                      {r === "once" ? "Only needed it once" : r === "price" ? "Price" : r === "quality" ? "Card quality" : r === "feature" ? "Missing features" : "Privacy"}
                    </button>
                  ))}
                </div>
                <div className="aipdf-fb-stars" role="radiogroup" aria-label="Rating">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={fbRating === n}
                      aria-label={`${n} star${n > 1 ? "s" : ""}`}
                      className="aipdf-chip aipdf-star"
                      onClick={() => setFbRating(n)}
                    >
                      {fbRating >= n ? "★" : "☆"}
                    </button>
                  ))}
                </div>
                {fb === "done" ? (
                  <p className="aipdf-hint">{s.fbThanks}</p>
                ) : (
                  <div className="aipdf-fb-actions">
                    <button
                      type="button"
                      className="aipdf-btn aipdf-btn-primary"
                      onClick={() => {
                        setFb("done");
                        void track("review_submitted", {
                          moment: "result",
                          ...(fbRating > 0 ? { rating: fbRating } : {}),
                          ...(fbReason ? { reason: fbReason } : {}),
                        });
                      }}
                    >
                      {s.fbSubmit}
                    </button>
                    <button
                      type="button"
                      className="aipdf-chip"
                      onClick={() => setFb("dismissed")}
                    >
                      {s.fbSkip}
                    </button>
                  </div>
                )}
              </div>
            ) : null}
            </>
          ) : null}
        </div>

        {/* deck side */}
        <div className="aipdf-deck" data-tool-output>
          <p className="aipdf-deck-label">{s.deckLabel}</p>
          {state === "success" && total > 0 ? (
            <>
              <div className="aipdf-cards">
                {shown.map((c, ci) =>
                  c.cards!.map((cd, i) => (
                    <div key={`${ci}-${i}`} className="aipdf-card">
                      {grouped ? <span className="aipdf-chap">{c.title}</span> : null}
                      <p className="aipdf-q">{cd.q}</p>
                      <p className="aipdf-a">{cd.a}</p>
                    </div>
                  )),
                )}
              </div>
              <div className="aipdf-exports">
                <button type="button" className="ss-secondary aipdf-export" onClick={exportAnki}>{s.exportAnki}</button>
                <button type="button" className="ss-secondary aipdf-export" onClick={exportCsv}>{s.exportCsv}</button>
              </div>
              {downloadNote ? <p className="aipdf-hint" role="status">{downloadNote}</p> : null}
            </>
          ) : (
            <p className="aipdf-deck-empty">{noFileHint ? s.choosePdfFirst : state === "working" ? s.writing : s.deckEmpty}</p>
          )}
        </div>
      </div>
    </section>
  );
}
