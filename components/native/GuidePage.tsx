"use client";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { InlineMd } from "../site/Prose";
import type { PageContent } from "../../lib/content";
import { siteConfig } from "../../lib/site-config";

/** Split an approved body on blank lines into paragraphs (the copy uses
    them for the question/answer cards of the worked example). */
function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text.split(/\n\n+/).map((p, i) => (
        <p key={i}><InlineMd text={p} /></p>
      ))}
    </>
  );
}

/** The /what-is-ai-pdf-to-flashcards/ guide: the definitional page in the
    same family as /pricing/ — same chrome, wrap, pagehead, prose, FAQ. */
export default function GuidePage({ content }: { content: PageContent; route?: unknown; config?: unknown }) {
  const cta = content.ctas?.[0];
  const article = (content.schema?.["@graph"] as { "@type": string; dateModified?: string }[] | undefined)?.find(
    (n) => n["@type"] === "Article",
  );
  const updated = article?.dateModified
    ? new Date(article.dateModified).toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric" })
    : null;
  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/what-is-ai-pdf-to-flashcards/" />
      <main id="main">
        <div className="aipdf-wrap">
          <article className="aipdf-article">
            <header className="aipdf-pagehead">
              <h1 className="aipdf-pagehead-title">{content.h1}</h1>
              <p className="aipdf-lede"><InlineMd text={content.heroText} /></p>
              {updated ? <p className="aipdf-updated">Last updated: {updated}</p> : null}
              {cta ? (
                <p className="aipdf-pagehead-actions">
                  <a className={"aipdf-btn" + (cta.primary ? " aipdf-btn-primary" : " aipdf-btn-secondary")} href={cta.href}>
                    {cta.label}
                  </a>
                </p>
              ) : null}
            </header>

            <div className="aipdf-prose">
              {content.sections.map((s) => (
                <section className="aipdf-section" id={s.id} key={s.id ?? s.title}>
                  <h2>{s.title}</h2>
                  <Paragraphs text={s.body} />
                  {s.id === "definition" ? (
                    <figure className="aipdf-faq-figure">
                      <img src="/images/deck-stack.png" width={900} height={620} alt="Three stacks of drawn index cards with crimson header bands, grouped like chapter decks" />
                      <figcaption className="aipdf-small">Cards grouped into chapter stacks: the shape the tool&apos;s export takes.</figcaption>
                    </figure>
                  ) : null}
                  {s.card ? (
                    <figure className="aipdf-plan aipdf-card-example">
                      <div className="aipdf-plan-body">
                        <p className="aipdf-card-front"><strong>Front:</strong> {s.card.front}</p>
                        <p className="aipdf-card-back"><strong>Back:</strong> {s.card.back}</p>
                        <figcaption className="aipdf-card-source">{s.card.source}</figcaption>
                      </div>
                    </figure>
                  ) : null}
                  {s.steps?.length ? (
                    <ol className="aipdf-steps">
                      {s.steps.map((st, i) => (
                        <li key={st.title}>
                          <h3><span className="aipdf-step-no">{i + 1}.</span> {st.title}</h3>
                          <p><InlineMd text={st.body} /></p>
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {s.items?.length ? (
                    <div className="aipdf-plans">
                      {s.items.map((it) => (
                        <article className="aipdf-plan" key={it.title}>
                          <h3 className="aipdf-plan-name">{it.title}</h3>
                          <div className="aipdf-plan-body"><Paragraphs text={it.body} /></div>
                        </article>
                      ))}
                    </div>
                  ) : null}
                </section>
              ))}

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
