import type { ReactNode } from "react";

/** Minimal inline markdown for approved copy: [text](href), **bold**, `code`. */
export function InlineMd({ text }: { text: string }): ReactNode {
  const parts: ReactNode[] = [];
  const re = /\[([^\]]+)\]\(([^)]+)\)|\*\*([^*]+)\*\*|`([^`]+)`/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let key = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    if (m[1] !== undefined) {
      const href = m[2];
      const external = /^https?:\/\//.test(href);
      parts.push(
        <a key={key++} href={href} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {m[1]}
        </a>,
      );
    } else if (m[3] !== undefined) parts.push(<strong key={key++}>{m[3]}</strong>);
    else parts.push(<code key={key++}>{m[4]}</code>);
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push(text.slice(last));
  return <>{parts}</>;
}

export type SectionLike = {
  id?: string;
  title: string;
  body: string;
  items?: { title: string; body: string }[];
  steps?: { title: string; body: string }[];
  table?: unknown;
};

/** Renders one section of approved copy in the site's prose system. */
export function ProseSection({ section, headingLevel = "h2" }: { section: SectionLike; headingLevel?: "h2" | "h3" }): ReactNode {
  const H = headingLevel;
  return (
    <section className="aipdf-section" id={section.id}>
      <H>{section.title}</H>
      <p><InlineMd text={section.body.split(/\n\n+/)[0]} /></p>
      {section.body.split(/\n\n+/).slice(1).map((p, i) => (
        <p key={i}><InlineMd text={p} /></p>
      ))}
      {section.steps?.length ? (
        <figure className="aipdf-steps-figure">
          <ol className="aipdf-guide-steps">
            {section.steps.map((st, si) => (
              <li key={st.title}>
                <strong><span className="aipdf-step-no">{si + 1}.</span> {st.title}</strong>
                <span><InlineMd text={st.body} /></span>
              </li>
            ))}
          </ol>
        </figure>
      ) : null}
      {section.items?.length ? (
        <figure className="aipdf-items-figure">
        <ul className="aipdf-items">
          {section.items.map((it) => (
            <li key={it.title}>
              <strong>{it.title}</strong>
              <span><InlineMd text={it.body} /></span>
            </li>
          ))}
        </ul>
        </figure>
      ) : null}
    </section>
  );
}
