"use client";

/**
 * The pdf-to-flashcards tool: a text-based PDF is read entirely on the visitor's own
 * device (no upload on the free path), chapter headings are detected, question-answer
 * cards are generated from the text, and the deck exports to Anki (.txt) or CSV.
 * Ported from the tool spec's prototype (its extraction logic); look from the comp.
 */

import { useCallback, useRef, useState } from "react";
import { Dropzone, PrimaryAction } from "../Layout";
import { uiStringsFor } from "../../lib/ui-strings";

type Strings = {
  chooseTitle: string;
  chooseHint: string;
  chooseFile: string;
  primaryNotReady: string;
  primaryReady: string;
  freeHint: string;
  deckLabel: string;
  deckEmpty: string;
  reading: string;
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
};

export const defaultStrings: Strings = uiStringsFor("en") as unknown as Strings;

type Chapter = { title: string; lines: { t: string; s: number }[]; cards: { q: string; a: string }[] };

/* ---------- PDF text extraction (client-side, from the prototype) ---------- */

async function inflate(u8: Uint8Array): Promise<Uint8Array | null> {
  for (const fmt of ["deflate-raw", "deflate"] as const) {
    try {
      const ds = new DecompressionStream(fmt);
      const w = ds.writable.getWriter();
      w.write(u8);
      w.close();
      return new Uint8Array(await new Response(ds.readable).arrayBuffer());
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
    const slice = u8.subarray(start, end);
    if (slice.length < 6) continue;
    const inf = await inflate(slice);
    const src = inf ? new TextDecoder("latin1").decode(inf) : s.substr(start, end - start);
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
    .filter((x) => x.length > 60 && x.split(" ").length > 8);
}

function genCards(ch: Chapter, perChapter: number): { q: string; a: string }[] {
  const txt = ch.lines.map((l) => l.t).join(" ");
  const cards: { q: string; a: string }[] = [];
  const seen: Record<string, number> = {};
  for (const sn of sentences(txt)) {
    let q: string | undefined;
    let a: string | undefined;
    const m = sn.match(/^(.{4,60}?)\s+(?:is|are|was|were|refers to|means)\s+(.{20,})$/);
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
      const blank = num && num.index > 10 ? num : term && term.index > 10 ? term : null;
      if (blank && blank[1].length > 2 && !seen[blank[1].toLowerCase()]) {
        seen[blank[1].toLowerCase()] = 1;
        q = sn.replace(blank[1], "_____");
        a = blank[1];
      }
    }
    if (q && a) cards.push({ q, a });
    if (cards.length >= perChapter) break;
  }
  return cards;
}

/* ---------- the component ---------- */

export default function FlashcardsTool({ strings = defaultStrings, toolId = "tool" }: { strings?: Partial<Strings>; toolId?: string }) {
  const s = { ...defaultStrings, ...strings };
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [state, setState] = useState<"empty" | "working" | "success" | "error">("empty");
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
  const chaptersRef = useRef<Chapter[]>([]);

  const read = useCallback(
    async (file: File) => {
      setState("working");
      setError("");
      setDownloadNote("");
      setChapters([]);
      setTotal(0);
      setFileName(file.name);
      setFileInfo(`${(file.size / 1024).toFixed(0)} KB`);
      try {
        setStage(s.reading);
        setProgress(15);
        const buf = await file.arrayBuffer();
        if (file.size < 200 || !(file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf")) {
          // still try: some PDFs arrive with odd names
        }
        const lines = await extractPdf(buf);
        setProgress(45);
        if (!lines) throw new Error(s.notPdf);
        setStage(s.extracting);
        const txt = lines.map((l) => l.t).join(" ");
        if (txt.replace(/[^A-Za-z]/g, "").length < 200) throw new Error(s.noText);
        setStage(`${s.detecting}: ${buildChapters(lines).length}`);
        setProgress(75);
        await new Promise((r) => setTimeout(r, 30));
        const cs = buildChapters(lines);
        setStage(s.writing);
        cs.forEach((c) => { c.cards = genCards(c, perChapter); });
        setProgress(100);
        chaptersRef.current = cs;
        setChapters(cs);
        const tot = cs.reduce((n, c) => n + c.cards.length, 0);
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

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void read(f);
  };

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
    for (const c of chaptersRef.current) for (const cd of c.cards) r.push([c.title, cd.q, cd.a]);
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

  const shown = grouped ? chapters.filter((c) => c.cards.length) : [{ title: "Document text", lines: [], cards: chapters.flatMap((c) => c.cards) }];

  return (
    <section className="aipdf" data-capability="pdf-to-flashcards" data-operation="pdf-to-flashcards" data-state={state} aria-label={s.chooseTitle}>
      <div className="aipdf-body">
        {/* input side */}
        <div className="aipdf-input">
          <div
            className={`aipdf-drop${over ? " aipdf-drop-over" : ""}`}
            role="button"
            tabIndex={0}
            aria-label={s.chooseTitle}
            onClick={() => inputRef.current?.click()}
            onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); inputRef.current?.click(); } }}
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
                ref={inputRef}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => { onFiles(e.target.files); e.target.value = ""; }}
                onClick={(e) => e.stopPropagation()}
              />
            </span>
            {fileName && state !== "empty" ? (
              <div className="aipdf-filechip">{fileName} · {fileInfo}</div>
            ) : null}
          </div>

          {state === "empty" ? (
            <div className="aipdf-emptystate">
              <PrimaryAction
                aria-disabled="true"
                onClick={() => inputRef.current?.click()}
                hint={s.primaryNotReady}
              >
                {s.primaryNotReady}
              </PrimaryAction>
              <p className="aipdf-hint">{s.freeHint}</p>
            </div>
          ) : null}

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
            <div className="aipdf-success-actions">
              <p className="aipdf-hint">
                <strong>{total}</strong> {s.cardsFrom} {chapters.filter((c) => c.cards.length).length} chapters — pick your export.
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
                    chaptersRef.current.forEach((c) => { c.cards = genCards(c, v); });
                    setChapters([...chaptersRef.current]);
                    setTotal(chaptersRef.current.reduce((n, c) => n + c.cards.length, 0));
                  }} />
                </label>
              </details>
            </div>
          ) : null}
        </div>

        {/* deck side */}
        <div className="aipdf-deck">
          <p className="aipdf-deck-label">{s.deckLabel}</p>
          {state === "success" && total > 0 ? (
            <>
              <div className="aipdf-cards" data-tool-output>
                {shown.map((c, ci) =>
                  c.cards.map((cd, i) => (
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
            <p className="aipdf-deck-empty">{state === "working" ? s.writing : s.deckEmpty}</p>
          )}
        </div>
      </div>
    </section>
  );
}
