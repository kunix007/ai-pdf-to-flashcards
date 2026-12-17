"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { SiteConfig } from "@/lib/site-config";
import { uiStringsFor } from "@/lib/ui-strings";
import { SiteEvents } from "../SiteEvents";
import "./site-chrome.css";

export function SiteHeader({ config, currentPath }: { config: SiteConfig; currentPath?: string }) {
  const pathname = usePathname();
  const u = uiStringsFor("en");
  const current = currentPath ?? pathname;
  return (
    <header className="ss-header">
      <SiteEvents />
      <a className="ss-skip" href="#main">{u.skipToContent}</a>
      <div className="ss-inner ss-header-inner">
        <Link href="/" prefetch={false} className="ss-brand" aria-label={config.brandName}>
          {config.brandLogo ? (
            <img className="brand-logo" src={config.brandLogo} alt="" width={28} height={28} />
          ) : (
            <span className="brand-logo brand-logo-fallback" aria-hidden="true">Aa</span>
          )}
          <span className="ss-brand-name">{config.brandName}</span>
        </Link>
        <nav className="ss-nav" aria-label="Main">
          {config.nav.map((item) => (
            <Link
              prefetch={false}
              key={item.href}
              href={item.href}
              className="ss-nav-link"
              aria-current={current === item.href ? "page" : undefined}
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter({ config }: { config: SiteConfig }) {
  return (
    <footer className="ss-footer">
      <div className="ss-inner ss-footer-inner">
        <div className="ss-footer-brand">
          <span className="ss-brand-name">{config.brandName}</span>
          <p className="ss-footer-note">{config.footerNote}</p>
        </div>
        <div className="ss-footer-groups">
          {(config.footerGroups ?? []).map((group) => (
            <div className="ss-footer-group" key={group.title}>
              <h3 className="ss-footer-title">{group.title}</h3>
              <ul className="ss-footer-list">
                {group.links.map((link) => (
                  <li key={link.href}>
                    <Link prefetch={false} className="ss-footer-link" href={link.href}>{link.label}</Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
      <div className="ss-inner ss-footer-small">© {new Date().getFullYear()} {config.brandName}</div>
    </footer>
  );
}
