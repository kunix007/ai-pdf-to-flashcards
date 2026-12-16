// The selling funnel's one delegate (platform-owned; this is a minimal conforming
// implementation kept only until the build regenerates it). It reports paywall_shown
// and cta_click from the data-shipsite-paywall / data-shipsite-cta marks; the first
// install on a page wins.
export const eventAliases = {
  paywall_shown: "paywall_shown",
  cta_click: "cta_click",
};

export function installShipsiteFunnel(track, mayReport) {
  if (typeof window === "undefined") return null;
  if (window.__shipsiteFunnel) return window.__shipsiteFunnel;
  const report = (name, props) => {
    if (mayReport && !mayReport()) return;
    try { track(name, props); } catch { /* never break the page */ }
  };
  const markProps = (el) => {
    const get = (a) => el.getAttribute(a) || "";
    return {
      where: get("data-shipsite-moment") || get("data-shipsite-where") || "",
      reason: get("data-shipsite-reason") || get("data-shipsite-moment") || "",
      offer: get("data-shipsite-offer") || "",
      product: get("data-product") || "",
      variant: get("data-shipsite-variant") || "",
    };
  };
  const seen = new WeakSet();
  const check = (root) => {
    if (!root || !root.querySelectorAll) return;
    for (const el of root.querySelectorAll("[data-shipsite-paywall]")) {
      if (seen.has(el)) continue;
      seen.add(el);
      report("paywall_shown", markProps(el));
    }
  };
  const onClick = (event) => {
    const el = event.target && event.target.closest ? event.target.closest("[data-shipsite-cta]") : null;
    if (el) report("cta_click", markProps(el));
  };
  document.addEventListener("click", onClick, true);
  const observer = new MutationObserver(() => check(document));
  observer.observe(document.documentElement, { childList: true, subtree: true });
  check(document);
  return (window.__shipsiteFunnel = { disconnect: () => { observer.disconnect(); document.removeEventListener("click", onClick, true); } });
}
