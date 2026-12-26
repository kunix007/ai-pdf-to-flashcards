"use client";
import { useEffect, useState } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { ProseSection, InlineMd } from "../site/Prose";
import { siteConfig } from "../../lib/site-config";
import type { PageContent } from "../../lib/content";

type Period = "monthly" | "yearly";

export default function PricingPage({ content }: { content: PageContent; route?: unknown; config?: unknown }) {
  const [period, setPeriod] = useState<Period>("monthly");
  const [busy, setBusy] = useState<string | null>(null);
  // Free-first launch: checkout is only offered once the backend reports
  // payments are actually connected. Until then the tiers stay "Coming soon".
  const [salesReady, setSalesReady] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/pay/plan")
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { public_sales_allowed?: boolean } | null) => {
        if (live && data?.public_sales_allowed) setSalesReady(true);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const plans = content.sections.find((s) => s.id === "plans");
  const table = content.sections.find((s) => s.id === "comparison")?.table as
    | { columns?: string[]; rows?: string[][] }
    | undefined;
  const trust = content.sections.find((s) => s.id === "trust-line");
  const rest = content.sections.filter((s) => !["plans", "comparison", "trust-line"].includes(s.id ?? ""));
  const graph = content.schema?.["@graph"] as { dateModified?: unknown }[] | undefined;
  const dm = graph?.find((n) => typeof n?.dateModified === "string")?.dateModified;
  const lastUpdated = typeof dm === "string" ? dm : (content as unknown as { dateModified?: string }).dateModified;

  // Cards: Free, Pro, Studio. The yearly copy of each paid tier ships in the
  // page's HTML and is shown by the billing toggle.
  const items = plans?.items ?? [];
  const byTitle = (title: string) => items.find((i) => i.title === title);

  return (
    <>
      <SiteHeader config={siteConfig} currentPath="/pricing/" />
      <main id="main">
        <div className="aipdf-wrap">
          <header className="aipdf-pagehead">
            <h1 className="aipdf-pagehead-title">{content.h1}</h1>
            <p className="aipdf-lede"><InlineMd text={content.heroText} /></p>
            {lastUpdated ? (
              <p className="aipdf-small">
                Last updated <time dateTime={String(lastUpdated).slice(0, 10)}>{String(lastUpdated).slice(0, 10)}</time>
              </p>
            ) : null}
          </header>

          {plans ? (
            <section className="aipdf-section" id="plans" aria-labelledby="plans-h">
              <div className="aipdf-period" role="group" aria-label="Billing period">
                <button
                  type="button"
                  className={"aipdf-period-btn" + (period === "monthly" ? " is-on" : "")}
                  aria-pressed={period === "monthly"}
                  onClick={() => setPeriod("monthly")}
                >
                  Monthly, billed each month
                </button>
                <button
                  type="button"
                  className={"aipdf-period-btn" + (period === "yearly" ? " is-on" : "")}
                  aria-pressed={period === "yearly"}
                  onClick={() => setPeriod("yearly")}
                >
                  Yearly, save 2 months
                </button>
              </div>

              <div className="aipdf-plans">
                <article className="aipdf-plan">
                  <h3 id="plans-h" className="aipdf-plan-name">Free</h3>
                  <p className="aipdf-plan-price">$0</p>
                  <p className="aipdf-plan-body"><InlineMd text={byTitle("Free")?.body ?? ""} /></p>
                  <a className="aipdf-btn aipdf-btn-secondary" href="/">Use the free tool</a>
                </article>

                {(["Pro", "Studio"] as const).map((name) => {
                  const monthly = byTitle(name);
                  const yearly = byTitle(`${name} yearly`);
                  const tier = name.toLowerCase();
                  return (
                    <article className={"aipdf-plan" + (name === "Pro" ? " aipdf-plan-featured" : "")} key={name}>
                      <h3 className="aipdf-plan-name">
                        {name}
                        {name === "Pro" ? <span className="aipdf-plan-tag">Best value</span> : null}
                      </h3>
                      <p className={"aipdf-plan-body aipdf-plan-copy" + (period === "monthly" ? "" : " aipdf-hidden")}>
                        <InlineMd text={monthly?.body ?? ""} />
                      </p>
                      <p className={"aipdf-plan-body aipdf-plan-copy" + (period === "yearly" ? "" : " aipdf-hidden")}>
                        <InlineMd text={yearly?.body ?? ""} />
                      </p>
                      {/* Both billing periods' copy is in the page's HTML;
                          the toggle only switches which set is shown. */}
                      {salesReady ? (
                        <a
                          href={`/api/pay/checkout?plan=${tier}`}
                          className="aipdf-btn aipdf-btn-primary"
                          rel="nofollow"
                          data-shipsite-cta
                          data-product={tier}
                          aria-busy={busy === tier || undefined}
                          onClick={() => {
                            setBusy(tier);
                            window.setTimeout(() => setBusy(null), 3000);
                          }}
                        >{tier === "pro" ? "Get Pro — $6/month" : "Get Studio — $12/month"}</a>
                      ) : (
                        <span
                          className="aipdf-btn aipdf-btn-primary aipdf-plan-coming-soon"
                          aria-disabled="true"
                          data-product={tier}
                        >
                          {name === "Pro"
                            ? "Coming soon — not for sale yet"
                            : "Coming soon — billing opens with Pro; questions go through the contact form"}
                        </span>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}

          {table ? (
            <section className="aipdf-section" id="comparison">
              <h2>What each tier includes</h2>
              <div className="ss-scroll">
                <table className="aipdf-table">
                  <thead>
                    <tr>
                      <th scope="col"><span className="aipdf-visually-hidden">Feature</span></th>
                      {(table.columns ?? []).map((c) => (
                        <th scope="col" key={c}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {(table.rows ?? []).map((row: unknown, ri: number) => {
                      const cells = (row as { cells?: string[] }).cells ?? (row as unknown as string[]);
                      return (
                      <tr key={cells[0] ?? ri}>
                        {cells.map((cell, i) =>
                          i === 0 ? (
                            <th scope="row" key={i}>{cell}</th>
                          ) : (
                            <td key={i}>{cell}</td>
                          ),
                        )}
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </section>
          ) : null}

          {trust ? (
            <section className="aipdf-section" id="trust-line">
              <h2>{trust.title}</h2>
              <p><InlineMd text={trust.body} /></p>
            </section>
          ) : null}

          <div className="aipdf-prose">
            {rest.map((s) => <ProseSection key={s.id ?? s.title} section={s} />)}
            {content.faq?.length ? (
              <section className="aipdf-section" id="faq">
                <h2>Pricing questions</h2>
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
            <p className="aipdf-related">
              New to these tools? Read <a href="/what-is-ai-pdf-to-flashcards/">What is an AI PDF to flashcards tool?</a> — what they do, real cards made from a real lecture PDF, and when they are worth using.
            </p>
          </div>
        </div>
      </main>
      <SiteFooter config={siteConfig} />
    </>
  );
}
