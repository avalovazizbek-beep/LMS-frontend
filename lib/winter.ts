import { siteApi, type WinterConfig } from "@/lib/api"

/* Qishki bezak holati (qor, archa shoxlari, qorbobo). Admin «Sozlamalar»da
   boshqaradi; sozlama sahifasi setWinter() bilan natijani shu zahoti ko'rsatadi.
   Oxirgi qiymat localStorage'da — sahifa yangilanganda qor kutib turmasdan boshlanadi. */

const KEY = "lms_winter"
/** Har bir hisob uchun alohida: "lms_winter_off:<rol>:<id>" */
const OFF_PREFIX = "lms_winter_off:"
let config: WinterConfig | null = null
let paused = false
/** Shu hisob egasi yuqori paneldagi tugma bilan qorni o'zi uchun to'xtatgan */
let userOff = false
let owner = ""

/** Kirgan hisobni tokendan aniqlaydi (bir kompyuterda bir necha kishi kirishi mumkin) */
function currentOwner(): string {
  try {
    const token = localStorage.getItem("lms_token")
    const part = token?.split(".")[1]
    if (!part) return ""
    const bin = atob(part.replace(/-/g, "+").replace(/_/g, "/"))
    const json = new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0)))
    const p = JSON.parse(json) as Record<string, unknown>
    const id = p.id ?? p.userId ?? p.hemisLogin ?? p.username
    return id != null && id !== "" ? `${String(p.role ?? "user")}:${String(id)}` : ""
  } catch { return "" }
}

/** Hisob almashganda (chiqib boshqasi kirganda) shu odamning tanlovini o'qiydi */
export function syncWinterOwner() {
  const next = currentOwner()
  let off = false
  try {
    localStorage.removeItem("lms_winter_off") // eski umumiy kalit — hamma uchun o'chirib qo'yardi
    off = !!next && localStorage.getItem(OFF_PREFIX + next) === "1"
  } catch { /* storage yopiq */ }
  owner = next
  if (off !== userOff) { userOff = off; emit() }
}
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(fn => fn())

export function subscribeWinter(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}
export const getWinter = () => config
export const getWinterPaused = () => paused
export const getWinterUserOff = () => userOff

export function setWinterUserOff(value: boolean) {
  if (!owner) syncWinterOwner()
  if (userOff === value) return
  userOff = value
  if (owner) {
    try { if (value) localStorage.setItem(OFF_PREFIX + owner, "1"); else localStorage.removeItem(OFF_PREFIX + owner) } catch { /* storage yopiq */ }
  }
  emit()
}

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
