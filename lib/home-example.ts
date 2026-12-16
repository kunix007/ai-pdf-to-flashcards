// The homepage's worked example: a short verbatim lecture excerpt and the deck
// the tool writes from it. Copy lives here (not in content/home.json) because
// the sections need card, excerpt and export-block structure that the flat
// PageSection type cannot carry; the sections render in components/native/HomeExample.tsx.

export type ExampleCard = {
  chapter: string;
  question: string;
  answer: string;
};

export const exampleExcerpt = {
  source: "Lecture handout, HIST 204 — week 9: The Origins of the First World War",
  paragraphs: [
    "Historians conventionally point to four long-term causes of the First World War: militarism, alliances, imperialism and nationalism. Between 1900 and 1913 the great powers expanded their armies and navies sharply; Germany's army grew from about 545,000 to 760,000 men, and Britain and Germany raced to build dreadnought battleships.",
    "Europe was also bound together by two rival alliance systems. The Triple Alliance of Germany, Austria-Hungary and Italy faced the Triple Entente of France, Russia and Britain. This meant that a quarrel between two powers could drag in all six.",
    "The immediate trigger came in Sarajevo. On 28 June 1914, the Bosnian Serb student Gavrilo Princip assassinated Archduke Franz Ferdinand, heir to the Austro-Hungarian throne. Austria-Hungary issued Serbia an ultimatum on 23 July; when Serbia's reply was judged insufficient, Austria-Hungary declared war on 28 July 1914, and the alliance system turned a regional quarrel into a general European war within weeks.",
  ],
  sourceNote:
    "The passage above is quoted as-is from the handout, with the slide heading intact — this is exactly the kind of plain text the tool reads from a lecture PDF.",
  citation: { href: "https://www.britannica.com/event/World-War-I", label: "Encyclopaedia Britannica: World War I" },
};

export const exampleCards: ExampleCard[] = [
  {
    chapter: "The origins of the First World War",
    question: "Name the four long-term causes historians conventionally give for the First World War.",
    answer: "Militarism, alliances, imperialism and nationalism.",
  },
  {
    chapter: "The origins of the First World War",
    question: "Roughly how much did Germany's army grow between 1900 and 1913?",
    answer: "From about 545,000 to 760,000 men.",
  },
  {
    chapter: "The origins of the First World War",
    question: "Which two alliance blocs faced each other in Europe before 1914?",
    answer: "The Triple Alliance (Germany, Austria-Hungary, Italy) and the Triple Entente (France, Russia, Britain).",
  },
  {
    chapter: "The origins of the First World War",
    question: "Who assassinated Archduke Franz Ferdinand, and when?",
    answer: "Gavrilo Princip, a Bosnian Serb student, on 28 June 1914 in Sarajevo.",
  },
  {
    chapter: "The origins of the First World War",
    question: "Why did a regional quarrel in 1914 become a general European war?",
    answer: "The alliance system pulled all six great powers in within weeks of Austria-Hungary declaring war on Serbia.",
  },
];

export const exportPreview = {
  intro:
    "The same deck, in the two formats the download buttons produce: the Anki-importable file for Anki, and the CSV export for any other flashcard app or spreadsheet.",
  ankiHeading: "Anki import (tab-separated, deck name as a header line)",
  anki:
    "#separator:tab\n#html:false\n#deck:HIST 204 — Week 9\nName the four long-term causes historians conventionally give for the First World War.\tMilitarism, alliances, imperialism and nationalism.\nRoughly how much did Germany's army grow between 1900 and 1913?\tFrom about 545,000 to 760,000 men.\nWhich two alliance blocs faced each other in Europe before 1914?\tThe Triple Alliance (Germany, Austria-Hungary, Italy) and the Triple Entente (France, Russia, Britain).",
  csvHeading: "CSV export",
  csv:
    "chapter,question,answer\n\"The origins of the First World War\",\"Name the four long-term causes historians conventionally give for the First World War.\",\"Militarism, alliances, imperialism and nationalism.\"\n\"The origins of the First World War\",\"Who assassinated Archduke Franz Ferdinand, and when?\",\"Gavrilo Princip, a Bosnian Serb student, on 28 June 1914 in Sarajevo.\"",
};
