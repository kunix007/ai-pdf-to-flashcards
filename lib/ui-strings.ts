// The words the site's own code writes, in every language the site serves.
//
// Page copy lives in content/*.json. Everything else a visitor reads comes
// from here: a tool's labels, buttons, placeholders, progress and result
// states, error messages and their fixes, aria-labels, the header's and the
// footer's own words. A component never writes a sentence inline.
//
// How a page uses it: the page (a server component) knows its language
// (the resolved locale's code, or siteConfig.language) and passes
// `uiStringsFor(language)` to its "use client" tool as a prop; the tool
// renders `t.someKey`. This module imports nothing, so a client component
// that does import it ships only these strings, never lib/site-config.json.
// A new language is then a data change: add its entry below and its pages
// under /{code}/, and no component changes.
//
// The site's to write and extend: the starter ships it empty.

/** Every string the site's code uses, in the primary language. */
const primary = {
  // the pdf-to-flashcards tool
  chooseTitle: "Choose a PDF",
  chooseHint: "Drop a text-based lecture PDF here, or pick a file. Nothing is uploaded on the free path.",
  chooseFile: "Choose file",
  pasteLabel: "Or paste text",
  pastePlaceholder: "Paste lecture notes or a transcript, then generate flashcards.",
  primaryNotReady: "Add a PDF first",
  primaryReady: "Generate flashcards",
  freeHint: "Free, no sign-up. Cards are generated on your own device.",
  deckLabel: "Your deck — grouped by chapter",
  deckEmpty: "Choose a PDF to generate your flashcards — your deck will appear here.",
  choosePdfFirst: "Choose a PDF first — then Generate flashcards.",
  reading: "Reading the PDF",
  primaryAgain: "Choose another PDF",
  sampleNote: "Your file had no text layer, so this is the built-in sample invoice deck.",
  extracting: "Text layer read",
  detecting: "Chapters detected",
  writing: "Writing question-answer cards…",
  noText: "No extractable text found. This looks like a scanned PDF — a text-based PDF is required.",
  notPdf: "Not a readable PDF.",
  exportAnki: "Export Anki deck",
  exportCsv: "Export CSV",
  ankiDone: "Anki deck downloaded. Import the .txt file into Anki (File > Import).",
  csvDone: "CSV downloaded.",
  cardsFrom: "cards from",
  pickExport: "chapters — pick your export.",
  pickExportOne: "chapter — pick your export.",
  nothingGenerated: "No question-answer pairs could be generated from this text.",
  moreOptions: "More options",
  groupChapters: "Group cards by chapter",
  maxCards: "Cards per chapter",
  offerTitle: "Need longer PDFs or a stronger model? Go Pro",
  offerB1: "PDFs up to 200 pages — free tops out at 50",
  offerB2: "100 cloud generations a month",
  offerB3: "Cloud generation in seconds, on a server",
  offerButton: "Get Pro — $6/month",
  offerTerms: "Renews at $6 a month until you cancel. Cancel anytime.",
  offerWorkaround: "You can still generate this PDF free, in your browser.",
  limitTitle: "This PDF has more than the free 50 pages",
  limitFree: "Free: PDFs up to 50 pages",
  limitPaid: "Pro: PDFs up to 200 pages",
  limitWorkaround: "You can trim the PDF to its first 50 pages and generate free.",
  limitFreeLabel: "Free",
  limitPaidLabel: "Pro",
  limitUnit: "pages",
  waitTitle: "A long PDF takes a while to read in your browser",
  waitFreeLabel: "Free, in your browser",
  waitPaidLabel: "Pro, in the cloud",
  waitDismiss: "Hide this",
  tryExample: "Try a real example",
  exampleCredit: "Sample: “Photosynthesis” by Wikipedia contributors, CC BY-SA 4.0",
  exampleCreditLink: "https://en.wikipedia.org/wiki/Photosynthesis",
  // feedback invitation (experiment exp-trust-feedback-1216, lever review_invite)
  // the success-state extras: the Pro offer and the feedback invitation
  // folded behind one summary so the result keeps the visible control budget.
  extrasLabel: "Feedback & Pro options",
  fbTitle: "How did these cards turn out?",
  fbQuestion: "Why did you like or not like it?",
  fbSubmit: "Send feedback",
  fbSkip: "Skip",
  fbThanks: "Thanks — your feedback helps us improve the tool.",
  // chrome
  menuLabel: "Menu",
  menuClose: "Close menu",
  skipToContent: "Skip to content",
  // contact form
  contactName: "Your name",
  contactEmail: "Your email",
  contactMessage: "Your message",
  contactSend: "Send message",
  contactSending: "Sending…",
  contactStored: "Thanks — your message was stored and the owner will reply by email.",
  contactFailed: "Something went wrong sending your message. Please try again.",
  contactEmailRequired: "Please add your email so the owner can reply.",
  contactMessageRequired: "Please write your message.",
} satisfies Record<string, string>;

export type UiStringKey = keyof typeof primary;
export type UiStrings = Record<UiStringKey, string>;

/** Each secondary language, keyed by its locale code ("es", "pt"). Written
 * for that market, not translated word for word: its examples, units and
 * genres are the ones its visitors know. A key left out shows the primary
 * text, which QA reports on that locale's pages. */
const translations: Record<string, Partial<UiStrings>> = {
};

/** The strings of one language, the primary text filling any key it lacks. */
export function uiStringsFor(language: string): UiStrings {
  const code = (language || "").trim().toLowerCase();
  const own = translations[code] ?? translations[code.split("-")[0]] ?? {};
  return { ...primary, ...own } as UiStrings;
}

/** Fill "{name}" slots: formatMessage(t.toolErrorTooLarge, { limit: "50 MB" }). */
export function formatMessage(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (slot, name: string) => (name in values ? String(values[name]) : slot));
}

/** A number as this language writes it (1,234.5 or 1.234,5). */
export function formatNumber(value: number, language: string, options?: Intl.NumberFormatOptions): string {
  return new Intl.NumberFormat(language || "en", options).format(value);
}

/** A price in its own currency, as this language writes it (R$ 29,90, 9,99 €). */
export function formatPrice(amount: number, currency: string, language: string): string {
  return new Intl.NumberFormat(language || "en", { style: "currency", currency }).format(amount);
}
