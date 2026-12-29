"use client";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { ProseSection, InlineMd } from "../site/Prose";
import FlashcardsTool from "./FlashcardsTool";
import { uiStringsFor } from "../../lib/ui-strings";
import type { PageContent } from "../../lib/content";
import { siteConfig } from "../../lib/site-config";

/** /ai-flashcard-generator/: the tool page for the exam-prep keyword.
    Same first screen as the home page — the tool itself — with this page's
    approved copy below it. */
export default function GeneratorPage({ content }: { content: PageContent; route?: unknown; config?: unknown }) {
  const strings = uiStringsFor("en") as unknown as Record<string, string>;
  const explanation = content.sections.find((s) => s.id === "tool-explanation");
  const rest = content.sections.filter((s) => s.id !== "tool-explanation");
  const closing = rest.filter((s) => s.id === "closing");
  const middle = rest.filter((s) => s.id !== "closing");
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/ai-flashcard-generator/" />
      <main id="main">
        <div className="aipdf-wrap">
          <div className="aipdf-head">
            <h1>{content.h1}</h1>
            {(() => {
              const updated = (content.schema as { dateModified?: string } | undefined)?.["@graph"]?.[0]?.dateModified;
              return updated ? (
                <p className="aipdf-updated">Last updated <time dateTime={updated}>{updated}</time></p>
              ) : null;
            })()}
          </div>
          <div id="tool">
            <FlashcardsTool strings={strings} toolId="tool" />
          </div>

          <div className="aipdf-prose">
            <p className="aipdf-lede"><InlineMd text={content.heroText} /></p>
            {explanation ? <ProseSection section={explanation} /> : null}
            {middle.map((s) => <ProseSection key={s.id ?? s.title} section={s} />)}
            {content.faq?.length ? (
              <section className="aipdf-section" id="faq">
                <h2>Frequently asked questions</h2>
                <dl className="aipdf-faq">
                  {content.faq.map((f) => (
                    <div key={f.question}>
                      <dt>{f.question}</dt>
                      <dd><InlineMd text={f.answer} /></dd>
                    </div>
                  ))}
                </dl>
              </section>
            ) : null}
            {closing.map((s) => (
              <section className="aipdf-section aipdf-closing" key={s.id ?? s.title} id={s.id}>
                <h2>{s.title}</h2>
                <p><InlineMd text={s.body} /></p>
                <p><a className="aipdf-textlink" href="#tool">Generate flashcards from my PDF</a></p>
              </section>
            ))}
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
