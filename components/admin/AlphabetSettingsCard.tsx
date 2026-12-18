"use client"

import { useState } from "react"
import { ArrowRight, CheckCircle2, Info, Languages, RefreshCw } from "lucide-react"
import { adminApi } from "@/lib/api"
import { loadNewAlphabet, setNewAlphabet } from "@/lib/newAlphabet"
import { useLanguage } from "@/lib/i18n/LanguageContext"

const font = { fontFamily: "var(--font-poppins)" } as const

/** Jadval — rasmdagi kabi (eski → yangi). data-no-translit: o'zi o'girilmaydi */
const PAIRS: [string, string][] = [["O‘ o‘", "Ö ö"], ["G‘ g‘", "Ğ ğ"], ["Sh sh", "Ş ş"], ["Ch ch", "Ç ç"]]

/** Yangi o'zbek alifbosini yoqish/o'chirish. Darhol saqlanadi va shu sahifada
    ko'rinadi; boshqalarda sahifa ochilganda yoki oynaga qaytganda yangilanadi. */
export function AlphabetSettingsCard({ settings }: { settings: Record<string, string> }) {
  const { t, lang } = useLanguage()
  const [enabled, setEnabled] = useState(settings.alphabet_new_latin === "1")
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")

  async function toggle() {
    const next = !enabled
    setEnabled(next)
    setNewAlphabet(next)
    setStatus("saving")
    try {
      await adminApi.saveSettings({ alphabet_new_latin: next ? "1" : "0" })
      setStatus("saved")
    } catch {
      setEnabled(!next)
      setStatus("error")
      void loadNewAlphabet() // sahifa serverdagi holatga qaytadi
    }
  }

  return (
    <section className="bg-white rounded-[16px] p-4 sm:p-5 flex flex-col gap-4"
      style={{ border: "1px solid var(--adm-border)", boxShadow: "0 6px 22px -14px rgba(1,41,112,0.28)" }}>
      <div className="flex flex-col lg:flex-row lg:items-center gap-5 lg:gap-8">
        <div className="flex items-start gap-3.5 lg:w-[420px] shrink-0">
          <div className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 text-[#fff]"
            style={{ background: "linear-gradient(135deg, #34d399, #0f8a5f)" }}>
            <Languages className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="text-[15px] font-bold leading-snug" style={{ color: "var(--adm-text)", ...font }}>{t("adminSozlamalar.alphabet.title")}</div>
            <div className="text-xs mt-1 leading-[18px]" style={{ color: "var(--adm-muted)", ...font }}>{t("adminSozlamalar.alphabet.desc")}</div>
          </div>
        </div>

        <label className="flex items-center gap-3 shrink-0 cursor-pointer select-none">
          <button type="button" role="switch" aria-checked={enabled} aria-label={t("adminSozlamalar.alphabet.title")}
            onClick={toggle} disabled={status === "saving"}
            className="relative w-12 h-7 rounded-full shrink-0 transition-colors disabled:cursor-wait" style={{ backgroundColor: enabled ? "#0f8a5f" : "#b9c7da" }}>
            <span className="absolute top-1 w-5 h-5 rounded-full bg-[#fff] shadow transition-all" style={{ left: enabled ? 25 : 3 }} />
          </button>
          <span className="text-sm font-semibold" style={{ color: "var(--adm-text)", ...font }}>
            {enabled ? t("adminSozlamalar.alphabet.on") : t("adminSozlamalar.alphabet.off")}
          </span>
        </label>

        <div data-no-translit className="flex-1 min-w-0 grid grid-cols-2 sm:grid-cols-4 gap-2">
          {PAIRS.map(([oldL, newL]) => (
            <div key={oldL} className="flex items-center justify-center gap-2 rounded-[10px] px-3 py-2"
              style={{ background: "var(--adm-bg, #f4f7fb)", border: "1px solid var(--adm-border)" }}>
              <span className="text-sm font-semibold" style={{ color: "var(--adm-muted)", ...font }}>{oldL}</span>
              <ArrowRight className="w-3.5 h-3.5 shrink-0" style={{ color: "var(--adm-muted)" }} />
              <span className="text-[15px] font-bold" style={{ color: "#0f8a5f", ...font }}>{newL}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
        <div className="flex-1 flex items-start gap-2 text-xs leading-[18px]" style={{ color: "var(--adm-muted)", ...font }}>
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
          <span>
            {t("adminSozlamalar.alphabet.how")}
            {enabled && lang !== "uz" && <b className="block mt-1" style={{ color: "#b45309" }}>{t("adminSozlamalar.alphabet.langHint")}</b>}
          </span>
        </div>
        <div className="sm:w-[320px] shrink-0 flex flex-col gap-1">
          <input type="text" disabled={!enabled}
            placeholder={t("adminSozlamalar.alphabet.tryPlaceholder")}
            className="w-full h-10 rounded-[10px] px-3 text-sm outline-none disabled:opacity-50"
            style={{ border: "1px solid var(--adm-border)", color: "var(--adm-text)", background: "transparent", ...font }} />
          <span className="flex items-center gap-1.5 h-4 text-xs" aria-live="polite"
            style={{ color: status === "error" ? "#dc2626" : "var(--adm-muted)", ...font }}>
            {status === "saving" && <><RefreshCw className="w-3 h-3 animate-spin" />{t("common.saving")}</>}
            {status === "saved" && <><CheckCircle2 className="w-3.5 h-3.5 text-[var(--adm-up)]" />{t("adminSozlamalar.winter.saved")}</>}
            {status === "error" && t("common.saveError")}
          </span>
        </div>
      </div>
    </section>
  )
}
