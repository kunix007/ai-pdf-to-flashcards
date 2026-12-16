"use client";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { ProseSection, InlineMd } from "../site/Prose";
import type { PageContent } from "../../lib/content";
import { siteConfig } from "../../lib/site-config";

/** The legal pages' shared prose layout: h1, lede, sections, FAQ. */
export default function LegalPage({ content }: { content: PageContent; route?: unknown; config?: unknown }) {
  const dm: unknown = content.schema?.dateModified;
  const lastUpdated = typeof dm === "string" ? dm : (content as unknown as { dateModified?: string }).dateModified;
  return (
    <>
      <SiteHeader config={siteConfig} />
      <main id="main">
        <div className="aipdf-wrap aipdf-narrow">
          <article className="aipdf-article">
          <header className="aipdf-pagehead">
            <h1>{content.h1}</h1>
            <p className="aipdf-lede"><InlineMd text={content.heroText} /></p>
            {lastUpdated ? (
              <p className="aipdf-small">
                Last updated <time dateTime={String(lastUpdated).slice(0, 10)}>{String(lastUpdated).slice(0, 10)}</time>
              </p>
            ) : null}
          </header>
          <div className="aipdf-prose">
            {content.sections.map((s) => <ProseSection key={s.id ?? s.title} section={s} />)}
            {content.faq?.length ? (
              <section className="aipdf-section" id="faq">
                <h2>Questions</h2>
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
          </div>
          </article>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
