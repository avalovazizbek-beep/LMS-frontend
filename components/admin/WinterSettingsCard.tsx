"use client"

import { useEffect, useRef, useState } from "react"
import { CheckCircle2, RefreshCw, Snowflake } from "lucide-react"
import { adminApi } from "@/lib/api"
import { loadWinter, setWinter } from "@/lib/winter"
import { useLanguage } from "@/lib/i18n/LanguageContext"

const font = { fontFamily: "var(--font-poppins)" } as const

/** Qor yog'ishini yoqish/o'chirish va tezligi. O'zgarish shu sahifaning o'zida
    darhol ko'rinadi va o'zi saqlanadi ("Sozlamalarni saqlash" shart emas). */
export function WinterSettingsCard({ settings }: { settings: Record<string, string> }) {
  const { t } = useLanguage()
  const [enabled, setEnabled] = useState(settings.winter_enabled !== "0")
  const [speed, setSpeed] = useState(Number(settings.winter_speed) || 5)
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle")
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const pending = useRef<{ enabled: boolean; speed: number } | null>(null)

  async function flush() {
    const next = pending.current
    if (!next) return
    pending.current = null
    setStatus("saving")
    try {
      await adminApi.saveSettings({ winter_enabled: next.enabled ? "1" : "0", winter_speed: String(next.speed) })
      setStatus("saved")
    } catch {
      setStatus("error")
      void loadWinter() // sahifadagi qor serverdagi holatga qaytadi
    }
  }

  // Sahifadan tez chiqib ketilsa ham oxirgi o'zgarish saqlanadi
  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
    const next = pending.current
    if (next) void adminApi.saveSettings({ winter_enabled: next.enabled ? "1" : "0", winter_speed: String(next.speed) }).catch(() => {})
  }, [])

  function change(next: { enabled: boolean; speed: number }) {
    setEnabled(next.enabled)
    setSpeed(next.speed)
    setWinter(next)
    setStatus("idle")
    pending.current = next
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(flush, 500)
  }

  const level = speed <= 3 ? "slow" : speed <= 7 ? "normal" : "fast"

  return (
    <section className="bg-white rounded-[16px] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center gap-5 lg:gap-8"
      style={{ border: "1px solid var(--adm-border)", boxShadow: "0 6px 22px -14px rgba(1,41,112,0.28)" }}>
      <div className="flex items-start gap-3.5 lg:w-[420px] shrink-0">
        <div className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 text-[#fff]"
          style={{ background: "linear-gradient(135deg, #7cc4ff, #2f6bf2)" }}>
          <Snowflake className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-[15px] font-bold leading-snug" style={{ color: "var(--adm-text)", ...font }}>{t("adminSozlamalar.winter.title")}</div>
          <div className="text-xs mt-1 leading-[18px]" style={{ color: "var(--adm-muted)", ...font }}>{t("adminSozlamalar.winter.desc")}</div>
        </div>
      </div>

      <label className="flex items-center gap-3 shrink-0 cursor-pointer select-none">
        <button type="button" role="switch" aria-checked={enabled} aria-label={t("adminSozlamalar.winter.title")}
          onClick={() => change({ enabled: !enabled, speed })}
          className="relative w-12 h-7 rounded-full shrink-0 transition-colors" style={{ backgroundColor: enabled ? "#1d5fd6" : "#b9c7da" }}>
          <span className="absolute top-1 w-5 h-5 rounded-full bg-[#fff] shadow transition-all" style={{ left: enabled ? 25 : 3 }} />
        </button>
        <span className="text-sm font-semibold" style={{ color: "var(--adm-text)", ...font }}>
          {enabled ? t("adminSozlamalar.winter.on") : t("adminSozlamalar.winter.off")}
        </span>
      </label>

      <div className={`flex-1 min-w-0 flex flex-col gap-1.5 transition-opacity ${enabled ? "" : "opacity-45"}`}>
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor="winter-speed" className="text-sm font-semibold" style={{ color: "var(--adm-text)", ...font }}>{t("adminSozlamalar.winter.speed")}</label>
          <span className="text-sm font-bold tabular-nums text-[var(--adm-accent)]" style={font}>
            {t(`adminSozlamalar.winter.${level}`)} · {speed}/10
          </span>
        </div>
        <input id="winter-speed" type="range" min={1} max={10} step={1} value={speed} disabled={!enabled}
          onChange={e => change({ enabled, speed: Number(e.target.value) })}
          className="w-full h-6 cursor-pointer accent-[#2563eb] disabled:cursor-default" />
        <div className="flex items-center justify-between text-xs" style={{ color: "var(--adm-muted)", ...font }}>
          <span>{t("adminSozlamalar.winter.slow")}</span>
          <span className="flex items-center gap-1.5 h-4" aria-live="polite" style={status === "error" ? { color: "#dc2626" } : undefined}>
            {status === "saving" && <><RefreshCw className="w-3 h-3 animate-spin" />{t("common.saving")}</>}
            {status === "saved" && <><CheckCircle2 className="w-3.5 h-3.5 text-[var(--adm-up)]" />{t("adminSozlamalar.winter.saved")}</>}
            {status === "error" && t("common.saveError")}
          </span>
          <span>{t("adminSozlamalar.winter.fast")}</span>
        </div>
      </div>
    </section>
  )
}
