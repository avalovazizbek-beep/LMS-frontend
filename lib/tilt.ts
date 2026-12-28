/* Telefon qiyaligi (giroskop): qor haqiqiy "past" tomonga yog'ishi uchun.
   Ma'lumot faqat shu sahifada ishlatiladi, hech qayerga yuborilmaydi.

   Android — ruxsatsiz ishlaydi. iPhone (Safari) ruxsatni faqat barmoq
   tekkanda so'rashga imkon beradi — askTilt() qor sudralganda chaqiriladi. */

type AskableEvent = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<"granted" | "denied"> }

let asked = false
/** iPhone'da ruxsat so'raydi (bir marta); boshqa qurilmalarda hech narsa qilmaydi */
export function askTilt() {
  if (asked || typeof DeviceOrientationEvent === "undefined") return
  const ask = (DeviceOrientationEvent as AskableEvent).requestPermission
  if (!ask) return
  asked = true
  // NotAllowedError — barmoq harakati hisobga o'tmagan: keyingi safar yana so'raladi
  ask.call(DeviceOrientationEvent).catch(() => { asked = false })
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
  return () => window.removeEventListener("deviceorientation", onTilt)
}
