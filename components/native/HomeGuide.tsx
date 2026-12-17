import { InlineMd } from "../site/Prose";
import ExampleCta from "./ExampleCta";

type GuideStep = { title: string; body: string };

const steps: GuideStep[] = [
  {
    title: "Open the PDF of your notes",
    body: "Pick the lecture notes or slides your course gave you as a PDF.",
  },
  {
    title: "The tool reads the text and finds the headings",
    body: "It splits the notes into chapters, in the order they appear.",
  },
  {
    title: "It writes question-answer cards per chapter",
    body: "One recallable question per card, answered in a line or two.",
  },
  {
    title: "Review, then export to Anki or CSV",
    body: "Delete what you do not need, download the .apkg or CSV.",
  },
];

/** The homepage's guide for turning PDF notes into flashcards: four steps and
 *  a link to the full guide, then the call to action that hands the visitor to
 *  this page's one tool. */
export default function HomeGuide() {
  return (
    <>
      <section className="aipdf-section" id="notes-guide">
        <h2>Convert PDF notes to flashcards in 4 steps</h2>
        <p>
          This is how to convert pdf notes to flashcards with the tool at the top of this page:
          you choose the file, the tool turns your pdf notes into flashcards grouped by chapter,
          and you export the deck. The whole job runs in your browser, free, with no account.
        </p>
        <ol className="aipdf-guide-steps">
          {steps.map((s, i) => (
            <li key={s.title}>
              <strong>
                <span className="aipdf-step-no">{i + 1}</span> {s.title}
              </strong>
              <span><InlineMd text={s.body} /></span>
            </li>
          ))}
        </ol>
        <p>
          The depth lives on the guide page: how chapter grouping works, the two export formats
          and the habits that make a deck hard to memorise — the{" "}
          <a href="/what-is-ai-pdf-to-flashcards/">full guide to AI PDF to flashcards</a> covers
          them step by step. Scanned pages are answered in the{" "}
          <a href="#faq">questions above</a>.
        </p>
      </section>

      <section className="aipdf-section" id="notes-guide-cta">
        <h2>Convert your PDF now — free, no sign-up</h2>
        <p>
          Scroll to the <a href="#tool">tool at the top of this page</a>, or choose your PDF right
          here — the same tool above takes the file and writes your deck in your browser. No
          account, no upload to a server, and the Anki and CSV downloads are free.
        </p>
        <p>
          <ExampleCta chooseLabel="Choose your PDF" />
        </p>
      </section>
    </>
  );
}
