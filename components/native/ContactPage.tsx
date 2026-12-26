"use client";
import { useState } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { ProseSection, InlineMd } from "../site/Prose";
import { siteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";

export default function ContactPage({ content }: { content: PageContent; route?: unknown; config?: unknown }) {
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const rest = content.sections;

  async function send(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const data = new FormData(form);
    const email = String(data.get("email") ?? "").trim();
    const message = String(data.get("message") ?? "").trim();
    if (!email || !message) {
      setStatus("Please fill in both your email and the message.");
      return;
    }
    setBusy(true);
    setStatus("Sending…");
    try {
      const res = await fetch("/api/_site/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, message }),
      });
      const out = (await res.json().catch(() => ({}))) as { received?: boolean };
      if (res.ok && out.received) {
        setStatus("Thanks — your message was stored and we will reply by email.");
        form.reset();
      } else if (res.status === 429) {
        setStatus("Too many messages from this visitor just now. Please try again later.");
      } else {
        setStatus("The message could not be stored. Please try again.");
      }
    } catch {
      setStatus("The message could not be stored. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/contact/" />
      <main id="main">
        <div className="aipdf-wrap aipdf-narrow">
          <header className="aipdf-pagehead">
            <h1>{content.h1}</h1>
            <p className="aipdf-lede"><InlineMd text={content.heroText} /></p>
            {content.dateModified ? (
              <p className="aipdf-small">
                Last updated{" "}
                <time dateTime={content.dateModified}>
                  {new Date(content.dateModified).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })}
                </time>
              </p>
            ) : null}
          </header>

          <section className="aipdf-section" id={rest[0]?.id ?? "what-to-write"}>
            <h2>{rest[0]?.title ?? "Write to us"}</h2>
            <p><InlineMd text={rest[0]?.body ?? ""} /></p>
            {rest[0]?.items?.length ? (
              <ul className="aipdf-items">
                {rest[0].items.map((it) => (
                  <li key={it.title}>
                    <strong>{it.title}</strong>
                    <span><InlineMd text={it.body} /></span>
                  </li>
                ))}
              </ul>
            ) : null}
            <form className="aipdf-form" data-shipsite-contact onSubmit={send}>
              <label className="aipdf-label" htmlFor="cf-email">Your email</label>
              <input
                className="aipdf-input"
                id="cf-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="you@university.edu"
              />
              <label className="aipdf-label" htmlFor="cf-message">Message</label>
              <textarea
                className="aipdf-input aipdf-textarea"
                id="cf-message"
                name="message"
                required
                rows={6}
                placeholder="What happened, and which PDF or deck is it about?"
              />
              <button className="aipdf-btn aipdf-btn-primary" type="submit" disabled={busy} aria-busy={busy}>
                {busy ? "Sending…" : "Send message"}
              </button>
              <p className="aipdf-form-status" data-shipsite-status role="status" aria-live="polite">
                {status}
              </p>
            </form>
          </section>

          <div className="aipdf-prose">
            {rest.slice(1).map((s) => <ProseSection key={s.id ?? s.title} section={s} />)}
          </div>

          <section className="aipdf-section" id="back-to-tool">
            <h2>Back to the tool</h2>
            <p>
              Most questions are faster to answer by trying it: the <a href="/#tool">free PDF to
              flashcards tool</a> turns a lecture PDF into question-and-answer cards in your
              browser, exportable to Anki or CSV. If it gets something wrong, the form above is
              exactly where to tell us.
            </p>
          </section>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
