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
          To show what a <strong>pdf to flashcards example</strong> looks like end to end, we ran a
          real <strong>flashcards from lecture pdf</strong> job: a one-page history handout on the
          causes of the First World War. Here is the passage the tool reads, quoted verbatim.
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
          writes — five cards, each one question and one short answer. This deck is what the
          same <strong>ai pdf to flashcards</strong> tool produces from your own file.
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
        <h2>Why these cards are easy to memorise: one question, one answer, no copied sentences</h2>
        <p>
          Each card above does three things. It asks <em>one</em> question, so a single fact is
          recalled at a time. It answers in a line or two, so the whole answer fits in working
          memory. And it never copies a sentence of the source, because a question you wrote
          yourself is what exam papers ask; the wording of the card is yours, only the facts are
          the lecture's. That is why the deck is short: five cards, not five paragraphs reprinted.
        </p>
        <p className="aipdf-small">
          Learning researchers call this the{" "}
          <a href="https://en.wikipedia.org/wiki/Testing_effect" target="_blank" rel="noopener noreferrer">
            testing effect</a>: practising recall beats rereading for long-term memory.
        </p>
      </section>

      <section className="aipdf-section" id="example-chapters">
        <h2>What chapter grouping looks like in the example</h2>
        <p>
          The handout has one heading — <em>The origins of the First World War</em> — and every
          card above sits under it, so the deck follows the document's own structure. A longer
          chapter with four headings comes back as four groups, in the order the headings appear:
        </p>
        <ul className="aipdf-items">
          <li><strong>Militarism and the arms race</strong><span>Cards on army and naval growth, 1900–1913.</span></li>
          <li><strong>The alliance system</strong><span>Cards on the Triple Alliance and the Triple Entente.</span></li>
          <li><strong>The July Crisis</strong><span>Cards on Sarajevo, the ultimatum and the declarations of war.</span></li>
        </ul>
      </section>

      <section className="aipdf-section" id="example-export">
        <h2>What the Anki / CSV export looks like</h2>
        <p>{exportPreview.intro}</p>
        <pre className="aipdf-code" role="region" aria-label={exportPreview.ankiHeading}><code>{exportPreview.anki}</code></pre>
        <pre className="aipdf-code" role="region" aria-label={exportPreview.csvHeading}><code>{exportPreview.csv}</code></pre>
        <p className="aipdf-small">The Anki block shows the header lines and the tab-separated question–answer pairs; the CSV keeps the chapter column so you can sort or filter in any spreadsheet.</p>
      </section>

      <section className="aipdf-section" id="example-cta">
        <h2>Convert your PDF with the tool above</h2>
        <p>
          Choose your lecture PDF right here and the tool above turns it into the same form as
          the example — question-answer cards, grouped by chapter, exportable to Anki or CSV.
          Free, in your browser, without an account.
        </p>
        <p>
          <ExampleCta chooseLabel="Choose your PDF" />
        </p>
        <p className="aipdf-small">Last updated: 16 December 2026.</p>
      </section>
    </>
  );
}
