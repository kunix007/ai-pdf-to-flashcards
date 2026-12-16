import { InlineMd } from "../site/Prose";
import ExampleCta from "./ExampleCta";

type GuideStep = { title: string; body: string };

const steps: GuideStep[] = [
  {
    title: "Open the PDF of your notes",
    body: "Pick the lecture notes or slides your course gave you as a PDF. The file stays on your device — the tool reads it in your browser and nothing is uploaded to a server.",
  },
  {
    title: "The tool reads the text and finds the headings",
    body: "It extracts the text layer page by page and uses the document's own headings to split the notes into chapters, in the order they appear.",
  },
  {
    title: "It writes question-answer cards per chapter",
    body: "For each chapter it writes cards that ask one recallable question and answer it in a line or two — the form shown in the worked example below.",
  },
  {
    title: "Review, then export to Anki or CSV",
    body: "Read through the deck, delete any card you do not need, and download it as an Anki-importable file or a CSV you can edit in a spreadsheet.",
  },
];

/** The homepage's guide for turning PDF notes into flashcards: four steps, the
 *  worked example on this same page, limits, mistakes, and the call to action
 *  that hands the visitor to this page's one tool. */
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
      </section>

      <section className="aipdf-section" id="notes-guide-example">
        <h2>A real lecture page, and the cards it makes</h2>
        <p>
          The worked example on this page shows a turn pdf notes into flashcards job end to end:
          a verbatim history lecture excerpt, then the five question-answer cards the tool writes
          from it, with nothing added and no sentences copied. Read the{" "}
          <a href="#example-excerpt">excerpt and its cards</a> before you run your own file — it
          is exactly what your notes come back as.
        </p>
      </section>

      <section className="aipdf-section" id="notes-guide-export">
        <h2>Chapter grouping and Anki / CSV export</h2>
        <p>
          A deck follows the document's own structure: one heading in the notes becomes one group
          of cards. When you take pdf notes to Anki, the download keeps the group as the deck name,
          so Anki files the cards under the right chapter automatically. The{" "}
          <a href="#example-export">export preview in the example</a> shows both formats — the
          Anki import file and the CSV, which keeps a chapter column you can sort on. That is the
          whole pdf to anki flashcards path: file in, grouped deck out, import done in Anki's File
          menu.
        </p>
      </section>

      <section className="aipdf-section" id="notes-guide-ocr">
        <h2>Scanned pages need OCR first (when it won't work)</h2>
        <p>
          The tool reads text, not pictures. Lecture notes and slides exported to PDF carry a text
          layer and convert as they are. A photocopy or phone photo saved as PDF is one image per
          page, and on those files the tool finds no text to card. Run the file through OCR first
          — Acrobat's "Recognize Text", or a free OCR tool — and the text-layer PDF it produces
          converts like any other.
        </p>
      </section>

      <section className="aipdf-section" id="notes-guide-mistakes">
        <h2>Common mistakes: one card per question, not a copied paragraph</h2>
        <p>
          Three habits make a deck from pdf notes to flashcards hard to memorise. A card that asks
          three things tests nothing — split it into one card per question. A card that pastes a
          sentence of the source reads back as recognition, not recall — keep the wording yours and
          the facts the lecture's. And a deck that keeps every sentence makes rereading feel like
          studying; the example deck above is five cards from a full page, and that ratio is the
          point.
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
