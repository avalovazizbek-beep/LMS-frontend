"use client"

import { useEffect, useSyncExternalStore } from "react"
import { Smartphone, X } from "lucide-react"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { askTilt, checkTilt, dismissTilt, getTiltState, subscribeTilt } from "@/lib/tilt"
import styles from "./winter.module.css"

/* iPhone: qiyalik datchigi faqat tugma bosilib, ruxsat berilgandan keyin ishlaydi.
   Android va kompyuterda bu oyna umuman chiqmaydi. */
export function TiltPrompt() {
  const { t } = useLanguage()
  const state = useSyncExternalStore(subscribeTilt, getTiltState, () => "off" as const)
  useEffect(() => { checkTilt() }, [])
  if (state === "off") return null

  return (
    <div role="status" className={styles.tilt}>
      <Smartphone aria-hidden className="h-5 w-5 shrink-0 -rotate-12 text-sky-500" />
      <span className="min-w-0 flex-1 text-[12px] leading-4">{t(state === "ask" ? "winter.tiltAsk" : "winter.tiltBlocked")}</span>
      {state === "ask" && (
        <button type="button" onClick={askTilt} className="h-9 shrink-0 rounded-[8px] bg-[#0e58a8] px-3 text-[12px] font-semibold text-white">
          {t("winter.tiltOn")}
        </button>
      )}
      <button type="button" onClick={dismissTilt} aria-label={t("winter.tiltClose")} className="flex h-9 w-7 shrink-0 items-center justify-center opacity-60">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
