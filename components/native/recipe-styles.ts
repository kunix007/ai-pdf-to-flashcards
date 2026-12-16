// The site's own visual recipe, written by the design stage and owned by the
// site's engineer from then on. PageRenderer links it in every page's <head>.
// The page's geometry is the platform's layout kit (app/frame.css); the site's
// look is this recipe and the styles its engineer writes. Rules that fetch,
// execute or cover the page are not allowed in it.
export const recipeStyles: string = ":root{--background:#EDF1F5;--surface:#FFFFFF;--text:#17222E;--accent:#B3122E;--on-accent:#FFFFFF;--secondary:#1D4F8F;--line:#C9D3DD;--radius:12px;--rule:3px solid var(--accent);} .ss-tool,.sheet-card{background:var(--surface);border-radius:var(--radius);position:relative;} .ss-tool::before,.index-rule::before{content:\"\";position:absolute;inset:0 0 auto 0;height:3px;background:var(--accent);border-radius:var(--radius) var(--radius) 0 0;} a:focus-visible,button:focus-visible,input:focus-visible,textarea:focus-visible,select:focus-visible{outline:3px solid var(--secondary);outline-offset:2px;} @media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important;}}";
