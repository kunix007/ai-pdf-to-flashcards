import { InlineMd } from "../site/Prose";
import ExampleCta from "./ExampleCta";
import { exampleCards, exampleExcerpt, exportPreview } from "../../lib/home-example";

/** The homepage's worked example: a verbatim lecture excerpt and the deck the
 *  tool writes from it. Six sections, all downstream of the tool. */
export default function HomeExample() {
  return (
    <>
      <section className="aipdf-section aipdf-example" id="example-excerpt">
        <h2>A real lecture excerpt (history, quoted as-is)</h2>
        <p>
          A real <strong>flashcards from lecture pdf</strong> job: this one-page history handout on
          the causes of the First World War is the passage the tool reads, quoted verbatim.
        </p>
        <figure className="aipdf-band aipdf-excerpt">
          <figcaption>{exampleExcerpt.source}</figcaption>
          {exampleExcerpt.paragraphs.map((p) => (
            <blockquote key={p.slice(0, 24)}><p>{p}</p></blockquote>
          ))}
          <p className="aipdf-small">{exampleExcerpt.sourceNote}</p>
        </figure>
        <p className="aipdf-small">
          Background for the dates and figures in the passage:{" "}
          <a href={exampleExcerpt.citation.href} target="_blank" rel="noopener noreferrer">
            {exampleExcerpt.citation.label}
          </a>.
        </p>
      </section>

      <section className="aipdf-section aipdf-example" id="example-cards">
        <h2>The 4–6 Q&amp;A cards it generates</h2>
        <p>
          From that one passage, these are the <strong>sample flashcards from pdf</strong> the tool
          writes — four cards, each one question and one short answer, exactly what the same{" "}
          <strong>ai pdf to flashcards</strong> tool produces from your own file.
        </p>
        <img
          src="/images/deck-illustration.png"
          alt="Illustration of the deck: question cards fanned out beside the lecture PDF they came from"
          width={1200}
          height={630}
          loading="lazy"
          className="aipdf-illu"
        />
        <div className="aipdf-example-cards">
          {exampleCards.map((card, i) => (
            <article className="aipdf-card" key={i}>
              <span className="aipdf-chap">{card.chapter}</span>
              <p className="aipdf-q">{card.question}</p>
              <p className="aipdf-a">{card.answer}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="aipdf-section" id="example-why">
        <h2>Why these cards are easy to memorise</h2>
        <p>
          Each card asks <em>one</em> question, answers in a line or two, and never copies a
          sentence of the source — so a single fact is recalled at a time and the wording is yours.
          Learning researchers call this the{" "}
          <a href="https://en.wikipedia.org/wiki/Testing_effect" target="_blank" rel="noopener noreferrer">
            testing effect</a>: practising recall beats rereading for long-term memory.
        </p>
      </section>

      <section className="aipdf-section" id="example-export">
        <h2>What the Anki / CSV export looks like</h2>
        <p>{exportPreview.intro}</p>
        <pre className="aipdf-code" role="region" aria-label={exportPreview.ankiHeading}><code>{exportPreview.anki}</code></pre>
        <p className="aipdf-small">
          {exportPreview.csvHeading} comes too, keeping the chapter column so you can sort or filter
          in any spreadsheet.
        </p>
      </section>

      <section className="aipdf-section" id="example-cta">
        <h2>Convert your PDF with the tool above</h2>
        <p>
          Choose your lecture PDF right here and the tool above turns it into the same form as
          the example — free, in your browser, without an account.
        </p>
        <p>
          <ExampleCta chooseLabel="Choose your PDF" />
        </p>
        <p className="aipdf-small">Last updated: 16 December 2026.</p>
      </section>
    </>
  );
}
