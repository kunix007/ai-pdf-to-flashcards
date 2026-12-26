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
        <p className="aipdf-chap">Chapter: {exampleCards[0].chapter}</p>
        <div className="aipdf-example-cards">
          {exampleCards.map((card, i) => (
            <article className="aipdf-card" key={i}>
              <p className="aipdf-q">{card.question}</p>
              <p className="aipdf-a">{card.answer}</p>
            </article>
          ))}
        </div>
        <figure className="aipdf-faq-figure">
          <table className="aipdf-table">
            <thead>
              <tr><th>Long-term cause</th><th>What the passage says</th></tr>
            </thead>
            <tbody>
              <tr>
                <th>Militarism</th>
                <td>Between 1900 and 1913 the great powers expanded their armies and navies sharply; Germany&rsquo;s army grew from about 545,000 to 760,000 men, and Britain and Germany raced to build dreadnoughts.</td>
              </tr>
              <tr>
                <th>Alliances</th>
                <td>The Triple Alliance of Germany, Austria-Hungary and Italy faced the Triple Entente of France, Russia and Britain — a quarrel between two powers could drag in all six.</td>
              </tr>
              <tr>
                <th>Imperialism and nationalism</th>
                <td>The remaining two long-term causes historians conventionally give.</td>
              </tr>
              <tr>
                <th>The immediate trigger</th>
                <td>Sarajevo, 28 June 1914: Gavrilo Princip assassinated Archduke Franz Ferdinand; the ultimatum and the alliance system turned a regional quarrel into a general war.</td>
              </tr>
            </tbody>
          </table>
          <figcaption className="aipdf-small">The passage at a glance — the four causes the deck above tests, plus its trigger.</figcaption>
        </figure>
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
