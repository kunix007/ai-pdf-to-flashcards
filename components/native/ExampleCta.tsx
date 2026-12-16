"use client";

import { useRef } from "react";

/** The worked example's closing call to action: the visitor picks their own PDF
 *  right here and the page's one tool above takes the file — no scrolling back
 *  to find the upload, and no second copy of the tool. */
export default function ExampleCta({ chooseLabel }: { chooseLabel: string }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <span className="ss-file ss-secondary aipdf-choose">
      {chooseLabel}
      <input
        ref={ref}
        data-tool-input="pdf"
        type="file"
        accept="application/pdf,.pdf"
        onChange={(e) => {
          const f = e.target.files?.[0];
          const load = (window as Window & { __aipdfLoadPdf?: (f: File) => void }).__aipdfLoadPdf;
          if (f && load) load(f);
          else if (f) (window as Window & { __aipdfPdfFile?: File }).__aipdfPdfFile = f;
        }}
        onClick={(e) => e.stopPropagation()}
      />
    </span>
  );
}
