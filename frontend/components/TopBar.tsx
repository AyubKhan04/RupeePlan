"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useI18n } from "@/lib/i18n";
import { LANGUAGES, type LangCode } from "@/lib/languages";
import { track } from "@/lib/track";
import Logo from "./Logo";

export const TEXT_SIZES = [16, 18, 20, 22, 24, 26];

interface Props {
  textSize: number;
  onTextSize: (i: number) => void;
  contrast: boolean;
  onContrast: (v: boolean) => void;
  onLang: (l: LangCode) => void;
  showHint: boolean;
  onHintSeen: () => void;
}

export default function TopBar({ textSize, onTextSize, contrast, onContrast, onLang, showHint, onHintSeen }: Props) {
  const { t, lang } = useI18n();
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btnRef.current?.focus();
      }
    };
    const onClick = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node) && !btnRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onClick);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onClick);
    };
  }, [open]);

  const current = LANGUAGES.find((l) => l.code === lang)!;
  const path = usePathname() || "/";
  const nav = [
    { href: "/", label: t("menu.plan"), active: path === "/" },
    { href: "/my-plans", label: t("menu5.saved"), active: path.startsWith("/my-plans") },
    { href: "/tools", label: t("menu.tools"), active: path.startsWith("/tools") },
    { href: "/travel", label: t("travel.menu"), active: path.startsWith("/travel") },
    { href: "/scam-check", label: t("menu5.scam"), active: path.startsWith("/scam-check") },
  ];

  return (
    <header className="topbar">
      <a className="skip-link" href="#main">{t("top.skip")}</a>
      <div className="topbar-inner">
        <Link className="brand" href="/" aria-label="RupeeRoute">
          <Logo />
          <span className="brand-name">Rupee<span>Route</span></span>
        </Link>
        <nav className="mainnav" aria-label={t("menu.main")}>
          {nav.map((n) => (
            <Link key={n.href} href={n.href} aria-current={n.active ? "page" : undefined}>
              {n.label}
            </Link>
          ))}
        </nav>

        <div className="tools">
          <div className="size-group" role="group" aria-label={`${t("top.textSmaller")} / ${t("top.textLarger")}`}>
            <button className="tool-btn" onClick={() => onTextSize(textSize - 1)} disabled={textSize <= 0} title={t("top.textSmaller")}>
              <span aria-hidden="true">A−</span>
              <span className="sr-only">{t("top.textSmaller")}</span>
            </button>
            <button className="tool-btn" onClick={() => onTextSize(textSize + 1)} disabled={textSize >= TEXT_SIZES.length - 1} title={t("top.textLarger")}>
              <span aria-hidden="true">A+</span>
              <span className="sr-only">{t("top.textLarger")}</span>
            </button>
          </div>
          <button className="tool-btn" aria-pressed={contrast} onClick={() => onContrast(!contrast)}>
            <svg className="tool-icon" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8" fill="none" stroke="currentColor" strokeWidth="2" /><path d="M10 2a8 8 0 0 1 0 16z" fill="currentColor" /></svg>
            <span className="tool-label">{t("top.contrast")}</span>
          </button>
          <button
            ref={btnRef}
            className="tool-btn lang-btn"
            aria-haspopup="dialog"
            aria-expanded={open}
            onClick={() => {
              setOpen((v) => !v);
              onHintSeen();
            }}
          >
            <span aria-hidden="true">🌐</span> {current.native}
            <span className="sr-only">, {t("top.language")}</span>
          </button>

          {showHint && !open && (
            <div className="lang-hint" role="note">
              {t("top.langHint")}
              <button onClick={onHintSeen} aria-label={t("top.close")}>×</button>
            </div>
          )}

          {open && (
            <div ref={menuRef} className="lang-menu" role="dialog" aria-label={t("top.language")}>
              <div className="lang-menu-head">
                <h2>🌐 {t("top.language")}</h2>
                <button className="icon-btn" onClick={() => setOpen(false)} aria-label={t("top.close")}>×</button>
              </div>
              <div className="lang-grid">
                {LANGUAGES.map((l) => (
                  <button
                    key={l.code}
                    className="lang-option"
                    lang={l.code}
                    dir={l.dir}
                    disabled={!l.ready}
                    aria-current={l.code === lang}
                    onClick={() => {
                      onLang(l.code as LangCode);
                      track("language_changed");
                      setOpen(false);
                      btnRef.current?.focus();
                    }}
                  >
                    <span className="native">{l.native}</span>
                    <span className="eng" lang="en" dir="ltr">
                      {l.english}
                      {!l.ready && ` · ${t("top.comingSoon")}`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
