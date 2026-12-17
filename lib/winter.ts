import { siteApi, type WinterConfig } from "@/lib/api"

/* Qishki bezak holati (qor, archa shoxlari, qorbobo). Admin «Sozlamalar»da
   boshqaradi; sozlama sahifasi setWinter() bilan natijani shu zahoti ko'rsatadi.
   Oxirgi qiymat localStorage'da — sahifa yangilanganda qor kutib turmasdan boshlanadi. */

const KEY = "lms_winter"
let config: WinterConfig | null = null
let paused = false
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(fn => fn())

export function subscribeWinter(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export const getWinter = () => config
export const getWinterPaused = () => paused

export function setWinter(next: WinterConfig) {
  if (config && config.enabled === next.enabled && config.speed === next.speed) return
  config = next
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { /* storage yopiq */ }
  emit()
}

/** Video qo'ng'iroq paytida bezak to'xtaydi (protsessor darsga kerak) */
export function setWinterPaused(value: boolean) {
  if (paused === value) return
  paused = value
  emit()
}

export function restoreWinter() {
  if (config) return
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as WinterConfig | null
    if (saved && typeof saved.enabled === "boolean" && Number.isFinite(saved.speed)) setWinter({ enabled: saved.enabled, speed: saved.speed })
  } catch { /* buzilgan yozuv — serverdan olinadi */ }
}

export async function loadWinter() {
  try {
    const res = await siteApi.effects()
    if (res?.data?.winter) setWinter(res.data.winter)
  } catch { /* bezak ikkinchi darajali — xato ko'rsatilmaydi */ }
}
