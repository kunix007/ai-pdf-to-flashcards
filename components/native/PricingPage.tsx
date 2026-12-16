"use client";
import { useState } from "react";
import { SiteHeader, SiteFooter } from "../site/SiteChrome";
import { ProseSection, InlineMd } from "../site/Prose";
import type { PageContent } from "../../lib/content";

type Period = "monthly" | "yearly";

const CHECKOUT: Record<string, string> = {
  pro: "/api/pay/checkout?plan=pro&billing_period=monthly",
  "pro-yearly": "/api/pay/checkout?plan=pro&billing_period=yearly",
  studio: "/api/pay/checkout?plan=studio&billing_period=monthly",
  "studio-yearly": "/api/pay/checkout?plan=studio&billing_period=yearly",
};

export default function PricingPage({ content }: { content: PageContent; route?: unknown; config?: unknown }) {
  const [period, setPeriod] = useState<Period>("monthly");
  const plans = content.sections.find((s) => s.id === "plans");
  const table = content.sections.find((s) => s.id === "comparison")?.table as
    | { columns?: string[]; rows?: string[][]; lastCheckedAt?: string }
    | undefined;
  const trust = content.sections.find((s) => s.id === "trust-line");
  const rest = content.sections.filter((s) => !["plans", "comparison", "trust-line"].includes(s.id ?? ""));

  // Cards: Free, Pro, Studio. The yearly copy of each paid tier ships in the
  // page's HTML and is shown by the billing toggle.
  const items = plans?.items ?? [];
  const byTitle = (title: string) => items.find((i) => i.title === title);

  return (
    <>
      <SiteHeader path="/pricing/" />
      <main id="main">
        <div className="aipdf-wrap">
          <header className="aipdf-pagehead">
            <h1>{content.h1}</h1>
            <p className="aipdf-lede"><InlineMd text={content.heroText} /></p>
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
                  const key = period === "yearly" ? `${tier}-yearly` : tier;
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
                      {/* Both billing periods are real links in the page's HTML;
                          the toggle only switches which set is shown. */}
                      <a
                        className="aipdf-btn aipdf-btn-primary"
                        href={CHECKOUT[key]}
                        data-shipsite-checkout
                        data-product={tier}
                        data-shipsite-cta
                        data-shipsite-moment="page"
                        data-shipsite-offer={key}
                      >
                        Get {name}
                      </a>
                      <p className="aipdf-plan-alt">
                        <a
                          className={"aipdf-textlink" + (period === "yearly" ? " aipdf-hidden" : "")}
                          href={CHECKOUT[`${tier}-yearly`]}
                          data-shipsite-checkout
                          data-product={tier}
                          data-shipsite-cta
                          data-shipsite-moment="page"
                          data-shipsite-offer={`${tier}-yearly`}
                        >
                          Yearly: {yearly?.body?.split(" ")[0] ?? ""}
                        </a>
                      </p>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}

          {table ? (
            <section className="aipdf-section" id="comparison">
              <h2>What each tier includes</h2>
              {table.lastCheckedAt ? (
                <p className="aipdf-small">
                  Checked <time dateTime={String(table.lastCheckedAt).slice(0, 10)}>{String(table.lastCheckedAt).slice(0, 10)}</time>
                </p>
              ) : null}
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
          </div>
        </div>
      </main>
      <SiteFooter />
    </>
  );
}
