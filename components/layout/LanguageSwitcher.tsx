"use client"

import { useState, useRef, useEffect, useSyncExternalStore, type ReactNode } from "react"
import { Languages, ChevronDown } from "lucide-react"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { LANGUAGES } from "@/lib/i18n/translations"
import { getNewAlphabetSite, getOldAlphabet, setOldAlphabet, subscribeNewAlphabet } from "@/lib/newAlphabet"

/**
 * `buttonClassName` berilsa, tugma o'sha klasslar bilan chiziladi (admin panel,
 * kirish sahifasi); `icon` — standart belgi o'rniga boshqa ikonka.
 */
export function LanguageSwitcher({ buttonClassName, icon }: { buttonClassName?: string; icon?: ReactNode } = {}) {
  const { lang, setLang, t } = useLanguage()
  const [open, setOpen] = useState(false)
  const newAlphabet = useSyncExternalStore(subscribeNewAlphabet, getNewAlphabetSite, () => false)
  const oldAlphabet = useSyncExternalStore(subscribeNewAlphabet, getOldAlphabet, () => false)
  const ref = useRef<HTMLDivElement>(null)
  const current = LANGUAGES.find(l => l.code === lang) ?? LANGUAGES[0]

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener("mousedown", onClickOutside)
    return () => document.removeEventListener("mousedown", onClickOutside)
  }, [])

  return (
    <div className="relative" ref={ref}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-label={t("langSwitcher.label")}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={buttonClassName ?? "flex items-center gap-1.5 px-2.5 py-1.5 rounded-[6px] text-xs font-medium transition-colors hover:bg-[#f6f9ff]"}
        style={buttonClassName ? undefined : { color: "var(--lms-primary, #012970)", fontFamily: "var(--font-poppins)", border: "1px solid rgba(1,41,112,0.15)" }}
      >
        {icon ?? <Languages className="w-3.5 h-3.5" />}
        {current.short}
        <ChevronDown className="w-3 h-3" />
      </button>

      {open && (
        // Til nomlari (Qaraqalpaqsha, English…) yangi alifboga o'girilmaydi
        <div
          data-no-translit
          className="absolute right-0 top-full mt-1 w-40 rounded-[8px] bg-white overflow-hidden z-50"
          style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 4px 16px rgba(1,41,112,0.12)" }}
        >
          {LANGUAGES.map(l => (
            <button
              key={l.code}
              type="button"
              lang={l.htmlLang}
              onClick={() => { setLang(l.code); setOpen(false) }}
              className="w-full text-left px-3 py-2 text-xs transition-colors hover:bg-[#f6f9ff]"
              style={{
                color: l.code === lang ? "#1cc2dc" : "var(--lms-primary, #012970)",
                fontWeight: l.code === lang ? 600 : 400,
                fontFamily: "var(--font-poppins)",
              }}
            >
              {l.label}
            </button>
          ))}
          {/* Sayt yangi alifboda bo'lsa — shu odam o'zi uchun eskisini yoqadi */}
          {newAlphabet && lang === "uz" && (
            <button
              type="button"
              role="switch"
              aria-checked={oldAlphabet}
              onClick={() => setOldAlphabet(!oldAlphabet)}
              className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left text-xs transition-colors hover:bg-[#f6f9ff]"
              style={{ color: "var(--lms-primary, #012970)", fontFamily: "var(--font-poppins)", borderTop: "1px solid rgba(1,41,112,0.1)" }}
            >
              <span>
                {t("langSwitcher.oldAlphabet")}
                <span className="block text-[10px] opacity-60">o&apos; g&apos; sh ch</span>
              </span>
              <span aria-hidden className="relative h-5 w-9 shrink-0 rounded-full transition-colors" style={{ backgroundColor: oldAlphabet ? "#1cc2dc" : "#b9c7da" }}>
                <span className="absolute top-0.5 h-4 w-4 rounded-full bg-[#fff] shadow transition-all" style={{ left: oldAlphabet ? 18 : 2 }} />
              </span>
            </button>
          )}
        </div>
      )}
    </div>
  )
}
