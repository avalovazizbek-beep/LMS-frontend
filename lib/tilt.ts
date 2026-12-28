/* Telefon qiyaligi (giroskop): qor haqiqiy "past" tomonga yog'ishi uchun.
   Ma'lumot faqat shu sahifada ishlatiladi, hech qayerga yuborilmaydi.

   Android — ruxsatsiz ishlaydi. iPhone ruxsatni faqat haqiqiy tugma bosilganda
   so'rashga imkon beradi (sudrash hisobga o'tmasligi mumkin) — TiltPrompt oynasi. */

type AskableEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> }

/** off — oyna kerak emas, ask — ruxsat so'rash kerak, blocked — ruxsat rad etilgan */
export type TiltState = "off" | "ask" | "blocked"
const DISMISS_KEY = "lms_tilt_dismissed"
let state: TiltState = "off"
const listeners = new Set<() => void>()
const emit = () => listeners.forEach(fn => fn())
const setState = (next: TiltState) => { state = next; emit() }

export const getTiltState = () => state
export function subscribeTilt(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

function request(): Promise<"granted" | "denied"> | null {
  if (typeof DeviceOrientationEvent === "undefined") return null
  return (DeviceOrientationEvent as AskableEvent).requestPermission?.() ?? null
}

/** Sahifa ochilganda: ruxsat avval berilgan bo'lsa iPhone jim tasdiqlaydi, aks holda xato qaytaradi */
export function checkTilt() {
  try { if (localStorage.getItem(DISMISS_KEY) === "1") return } catch { /* storage yopiq */ }
  request()?.then(r => setState(r === "granted" ? "off" : "blocked"), () => setState("ask"))
}

/** Faqat tugma bosilganda chaqiriladi */
export function askTilt() {
  request()?.then(r => setState(r === "granted" ? "off" : "blocked"), () => setState("ask"))
}

export function dismissTilt() {
  try { localStorage.setItem(DISMISS_KEY, "1") } catch { /* storage yopiq */ }
  setState("off")
}

/** Og'irlik kuchining ekrandagi yo'nalishi (x — o'ngga, y — pastga, uzunligi 0..1) */
export function screenGravity(beta: number, gamma: number, screenAngle: number): [number, number] {
  const b = (beta * Math.PI) / 180, c = (gamma * Math.PI) / 180, s = (screenAngle * Math.PI) / 180
  const right = Math.cos(b) * Math.sin(c), down = Math.sin(b)
  return [right * Math.cos(s) + down * Math.sin(s), down * Math.cos(s) - right * Math.sin(s)]
}

/** Qor yo'nalishi (birlik vektor). Telefon stolda yotsa — odatdagidek pastga. */
export function watchTilt(fn: (x: number, y: number) => void) {
  // Noutbukda ham datchik bo'lishi mumkin — faqat barmoqli qurilmalarda
  if (!window.matchMedia("(pointer: coarse)").matches) return () => {}
  const onTilt = (e: DeviceOrientationEvent) => {
    if (e.beta == null || e.gamma == null) return
    const angle = window.screen.orientation?.angle ?? Number((window as { orientation?: number }).orientation ?? 0)
    let [x, y] = screenGravity(e.beta, e.gamma, angle)
    // Yotqizilganda og'irlik ekranga tik: yo'nalish titramasin, asta "pastga"ga qaytadi
    y += Math.max(0, 0.45 - Math.hypot(x, y))
    const len = Math.hypot(x, y)
    if (len < 0.05) { x = 0; y = 1 } else { x /= len; y /= len }
    fn(x, y)
  }
  window.addEventListener("deviceorientation", onTilt)
  // iPhone: ruxsatdan oldin qo'shilgan tinglovchi jim qolishi mumkin — holat o'zgarsa qayta ulaymiz
  const reconnect = () => {
    window.removeEventListener("deviceorientation", onTilt)
    window.addEventListener("deviceorientation", onTilt)
  }
  const unsubscribe = subscribeTilt(reconnect)
  return () => {
    unsubscribe()
    window.removeEventListener("deviceorientation", onTilt)
  }
}
