// AI PDF to Flashcards boot recorder.
// A press or a paste that lands before React hydrates would be lost (the
// synthetic onClick is not attached yet). This script runs from the document
// head at first paint, records both, and the tool component replays them once
// mounted.
(function () {
  if (window.__aipdfBoot) return;
  window.__aipdfBoot = true;
  document.addEventListener(
    "click",
    function (ev) {
      var el = ev.target;
      if (el instanceof Element && el.closest("[data-tool-primary]")) {
        window.__aipdfPrimaryPressed = true;
      }
    },
    true
  );
  document.addEventListener(
    "input",
    function (ev) {
      var el = ev.target;
      if (el instanceof HTMLTextAreaElement && el.dataset.toolInput === "text") {
        window.__aipdfText = el.value;
      }
    },
    true
  );
})();
