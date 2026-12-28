"use client"

import { useSyncExternalStore } from "react"
import { Snowflake } from "lucide-react"
import { getWinter, getWinterUserOff, setWinterUserOff, subscribeWinter } from "@/lib/winter"
import { askTilt } from "@/lib/tilt"
import { useLanguage } from "@/lib/i18n/LanguageContext"

/* Yuqori paneldagi tugma: foydalanuvchi qor yog'ishini o'zi uchun to'xtatadi yoki qayta yoqadi.
   Tanlov shu brauzerda saqlanadi. Admin qishki bezakni o'chirgan bo'lsa, tugma ko'rinmaydi. */
export function SnowToggle() {
  const { t } = useLanguage()
  const config = useSyncExternalStore(subscribeWinter, getWinter, () => null)
  const off = useSyncExternalStore(subscribeWinter, getWinterUserOff, () => false)
  if (!config?.enabled) return null

  const label = off ? t("winter.snowOn") : t("winter.snowOff")
  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={!off}
      title={label}
      onClick={() => { if (off) askTilt(); setWinterUserOff(!off) }}
      className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-[8px] border border-[var(--lms-border)] bg-[var(--lms-cell)] text-[var(--lms-primary)] transition-colors hover:bg-[var(--lms-bg)]"
    >
      <Snowflake className={`h-4.5 w-4.5 ${off ? "opacity-45" : "text-sky-500"}`} />
      {off && <span aria-hidden className="pointer-events-none absolute h-[2px] w-6 rotate-45 rounded bg-current opacity-70" />}
    </button>
  )
}
