// The site's shared chrome: the skip link, the header and the footer.
// Look from the design direction: quiet chrome, one 4px red band as the
// signature, spaced links, a details-based phone menu (no client script).
import Link from "next/link";
import { siteConfig } from "../../lib/site-config";
import { uiStringsFor } from "../../lib/ui-strings";

const t = uiStringsFor(siteConfig.language ?? "en");
const footerGroups = siteConfig.footerGroups ?? [];

const navLinks = siteConfig.routes
  .filter((route) => route.navLabel && route.routeArchetype !== "legal" && route.path !== "/")
  .map((route) => ({ label: route.navLabel as string, href: route.path }));

export function SkipLink() {
  return (
    <a className="ss-skip" href="#main">
      {t.skipToContent}
    </a>
  );
}

export function SiteHeader({ path }: { path?: string }) {
  return (
    <header className="ss-header">
      <div className="ss-header-inner">
        <Link href="/" className="ss-brand" aria-label={siteConfig.brandName}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={siteConfig.brandLogo ?? undefined} alt="" width={28} height={28} />
          <span>{siteConfig.brandName}</span>
        </Link>
        <nav className="ss-nav" aria-label="Main">
          {navLinks.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              aria-current={path === link.href ? "page" : undefined}
            >
              {link.label}
            </Link>
          ))}
        </nav>
        <details className="ss-menu">
          <summary aria-label={t.menuLabel}>{t.menuLabel}</summary>
          <div className="ss-menu-panel">
            {navLinks.map((link) => (
              <Link key={link.href} href={link.href} aria-current={path === link.href ? "page" : undefined}>
                {link.label}
              </Link>
            ))}
            {footerGroups.flatMap((group) =>
              group.links
                .filter((link) => !navLinks.some((nav) => nav.href === link.href))
                .map((link) => (
                  <Link key={link.href} href={link.href}>
                    {link.label}
                  </Link>
                )),
            )}
          </div>
        </details>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="ss-footer">
      <div className="ss-footer-inner">
        <div className="ss-footer-brand">
          <Link href="/" className="ss-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={siteConfig.brandLogo ?? undefined} alt="" width={24} height={24} />
            <span>{siteConfig.brandName}</span>
          </Link>
          <p className="ss-footer-note">{siteConfig.footerNote}</p>
        </div>
        {footerGroups.map((group) => (
          <div className="ss-footer-group" key={group.title}>
            <h2>{group.title}</h2>
            <ul>
              {group.links.map((link) => (
                <li key={link.href}>
                  <Link href={link.href}>{link.label}</Link>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="ss-footer-inner ss-footer-small">
        <p>© {new Date().getFullYear()} {siteConfig.brandName}</p>
      </div>
    </footer>
  );
}
