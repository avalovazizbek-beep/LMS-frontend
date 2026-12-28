"use client"

import { useEffect, useRef } from "react"
import { watchTilt } from "@/lib/tilt"

/* Yog'ayotgan qor. Parcha va nuqtalar oldindan kichik rasmga (sprite) chiziladi,
   har kadrda faqat joyi o'zgaradi. Kunduzgi rejimda sahifa oq — shuning uchun oq
   parcha atrofida havorang hoshiya bor; tunda o'zi nur sochadi.
   Telefonda giroskop bor: telefon qayoqqa qiyshaysa, qor o'sha tomonga yog'adi. */

const CRYSTALS = 5
const SPRITE = 112

type Ctx = CanvasRenderingContext2D

function makeCanvas(size: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement("canvas")
  c.width = c.height = size
  return [c, c.getContext("2d")!]
}

/** Olti nurli kristall chizig'i; har turi boshqacha shoxlanadi */
function crystalPath(g: Ctx, r: number, type: number) {
  const twigs = [
    [[0.5, 0.3], [0.76, 0.2]],
    [[0.34, 0.2], [0.56, 0.3], [0.78, 0.2]],
    [[0.62, 0.36]],
    [[0.42, 0.36], [0.72, 0.24]],
    [[0.3, 0.16], [0.5, 0.24], [0.7, 0.28], [0.86, 0.14]],
  ][type]
  g.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (Math.PI / 3) * i
    const c = Math.cos(a), s = Math.sin(a)
    g.moveTo(0, 0)
    g.lineTo(c * r, s * r)
    for (const [at, len] of twigs) {
      for (const side of [-1, 1]) {
        g.moveTo(c * r * at, s * r * at)
        g.lineTo(c * r * at + Math.cos(a + side * 0.9) * r * len, s * r * at + Math.sin(a + side * 0.9) * r * len)
      }
    }
  }
  if (type === 2 || type === 4) {
    for (let i = 0; i <= 6; i++) {
      const a = (Math.PI / 3) * i
      const k = r * (type === 2 ? 0.34 : 0.2)
      if (i === 0) g.moveTo(Math.cos(a) * k, Math.sin(a) * k)
      else g.lineTo(Math.cos(a) * k, Math.sin(a) * k)
    }
  }
}

function makeSprites(dark: boolean) {
  const half = SPRITE / 2
  const crystals = Array.from({ length: CRYSTALS }, (_, type) => {
    const [canvas, g] = makeCanvas(SPRITE)
    g.translate(half, half)
    g.lineCap = "round"
    g.lineJoin = "round"
    const r = half * 0.76
    g.shadowColor = dark ? "rgba(150,205,255,0.95)" : "rgba(52,112,205,0.6)"
    g.shadowBlur = dark ? 13 : 8
    g.strokeStyle = dark ? "rgba(205,230,255,0.9)" : "rgba(84,142,220,0.95)"
    g.lineWidth = dark ? 7 : 11
    crystalPath(g, r, type)
    g.stroke()
    g.shadowBlur = 0
    g.strokeStyle = "#ffffff"
    g.lineWidth = dark ? 6 : 6.4
    crystalPath(g, r, type)
    g.stroke()
    return canvas
  })

  const [dot, d] = makeCanvas(SPRITE)
  const grad = d.createRadialGradient(half, half, 0, half, half, half)
  if (dark) {
    grad.addColorStop(0, "rgba(255,255,255,1)")
    grad.addColorStop(0.42, "rgba(255,255,255,0.96)")
    grad.addColorStop(0.6, "rgba(190,222,255,0.45)")
    grad.addColorStop(1, "rgba(150,200,255,0)")
  } else {
    grad.addColorStop(0, "rgba(255,255,255,1)")
    grad.addColorStop(0.46, "rgba(250,253,255,1)")
    grad.addColorStop(0.64, "rgba(110,162,230,0.78)")
    grad.addColorStop(1, "rgba(96,150,225,0)")
  }
  d.fillStyle = grad
  d.fillRect(0, 0, SPRITE, SPRITE)

  // Yaltirash: to'rt uchli uchqun
  const [glint, s] = makeCanvas(SPRITE)
  s.translate(half, half)
  s.shadowColor = dark ? "rgba(190,225,255,1)" : "rgba(40,110,225,0.9)"
  s.shadowBlur = 12
  s.fillStyle = "#ffffff"
  s.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (Math.PI / 4) * i
    const k = i % 2 ? half * 0.1 : half * 0.8
    if (i === 0) s.moveTo(Math.cos(a) * k, Math.sin(a) * k)
    else s.lineTo(Math.cos(a) * k, Math.sin(a) * k)
  }
  s.closePath()
  s.fill()
  s.shadowBlur = 0
  s.fill()
  return { crystals, dot, glint }
}

interface Flake {
  x: number; y: number; size: number; crystal: number
  fall: number; sway: number; swayRate: number; phase: number
  angle: number; spin: number; twinkle: number; glintRate: number; glintPhase: number
}

const rnd = (a: number, b: number) => a + Math.random() * (b - a)

/** dx, dy — qor yo'nalishi: yangi parcha shamol keladigan chetdan kiradi */
function makeFlake(w: number, h: number, anywhere: boolean, dx = 0, dy = 1): Flake {
  const depth = Math.random()
  const crystal = Math.random() < 0.56 ? Math.floor(Math.random() * CRYSTALS) : -1
  const size = (crystal >= 0 ? rnd(13, 18) + depth * 15 : rnd(5, 8) + depth * 7) * (w < 640 ? 0.68 : 0.78)
  let x = rnd(-20, w + 20), y = anywhere ? rnd(-40, h) : rnd(-60, -30)
  if (!anywhere) {
    const side = Math.abs(dx) * h
    if (Math.random() * (side + Math.abs(dy) * w) < side) {
      x = dx > 0 ? -rnd(30, 60) : w + rnd(30, 60)
      y = rnd(-20, h + 20)
    } else if (dy < 0) y = h + rnd(30, 60)
  }
  return {
    x, y, size, crystal,
    fall: 34 + depth * 46 + rnd(-6, 6),
    sway: rnd(10, 34), swayRate: rnd(0.5, 1.25), phase: rnd(0, 6.28),
    angle: rnd(0, 6.28), spin: rnd(-0.9, 0.9), twinkle: rnd(1.4, 3.2),
    glintRate: rnd(0.7, 1.5), glintPhase: rnd(0, 6.28),
  }
}

/** Admin tezligi 1..10 → 0.35x .. 2.8x (5 — tinch, tabiiy yog'ish) */
export const speedFactor = (speed: number) => 0.35 * Math.pow(8, (Math.min(10, Math.max(1, speed)) - 1) / 9)

export function SnowCanvas({ speed, dark, className }: { speed: number; dark: boolean; className: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  // Tezlik o'zgarganda parchalar boshidan boshlanmasin
  const speedRef = useRef(speed)
  useEffect(() => { speedRef.current = speed }, [speed])

  useEffect(() => {
    const canvas = ref.current
    const g = canvas?.getContext("2d")
    if (!canvas || !g) return
    const sprites = makeSprites(dark)
    let w = 0, h = 0, scale = 1, limit = Infinity
    let flakes: Flake[] = []

    const resize = () => {
      w = window.innerWidth
      h = window.innerHeight
      // Katta ekranda (4K) ham videokartani qiynamaslik uchun jami piksel cheklangan
      scale = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(5_000_000 / (w * h)))
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
      const count = Math.min(limit, Math.max(18, Math.min(90, Math.round((w * h) / 26_000))))
      while (flakes.length < count) flakes.push(makeFlake(w, h, true))
      flakes = flakes.slice(0, count)
    }
    resize()
    window.addEventListener("resize", resize)

    // Qor yo'nalishi: maqsad (giroskopdan) va unga silliq yaqinlashadigan hozirgi qiymat
    let goalX = 0, goalY = 1, dirX = 0, dirY = 1
    const stopTilt = watchTilt((x, y) => { goalX = x; goalY = y })

    let raf = 0, last = performance.now(), slow = 0, frames = 0, time = 0
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const raw = now - last
      last = now
      const dt = Math.min(0.05, raw / 1000)
      // Sekin kompyuter: kadrlar cho'zilsa parchalar soni kamayadi
      if (raw < 500) {
        frames++
        if (raw > 30) slow++
        if (frames >= 120) {
          if (slow > 60 && flakes.length > 28) {
            limit = Math.max(28, Math.round(flakes.length * 0.7))
            flakes.length = limit
          }
          frames = slow = 0
        }
      }
      const k = speedFactor(speedRef.current)
      time += dt * (0.55 + 0.45 * k)
      const ease = 1 - Math.exp(-dt * 3.5)
      dirX += (goalX - dirX) * ease
      dirY += (goalY - dirY) * ease
      g.setTransform(scale, 0, 0, scale, 0, 0)
      g.clearRect(0, 0, w, h)
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i]
        f.x += f.fall * k * dt * dirX
        f.y += f.fall * k * dt * dirY
        f.angle += f.spin * dt * (0.5 + 0.5 * k)
        if ((f.y > h + 30 && dirY > 0) || (f.y < -62 && dirY < 0) || (f.x > w + 62 && dirX > 0) || (f.x < -62 && dirX < 0)) {
          flakes[i] = makeFlake(w, h, false, dirX, dirY)
          continue
        }
        // O'ynab tushish: ikki xil tebranish qo'shilib, yo'li hech qachon takrorlanmaydi
        // (tebranish har doim yog'ish yo'nalishiga ko'ndalang)
        const sway = Math.sin(time * f.swayRate + f.phase) * f.sway + Math.sin(time * f.swayRate * 2.3 + f.phase * 1.7) * f.sway * 0.28
        const x = f.x + sway * dirY, y = f.y - sway * dirX
        g.globalAlpha = 0.84 + 0.16 * Math.sin(time * f.twinkle + f.phase)
        const half = f.size / 2
        if (f.crystal < 0) {
          g.drawImage(sprites.dot, x - half, y - half, f.size, f.size)
        } else {
          g.setTransform(scale * Math.cos(f.angle), scale * Math.sin(f.angle), -scale * Math.sin(f.angle), scale * Math.cos(f.angle), x * scale, y * scale)
          g.drawImage(sprites.crystals[f.crystal], -half, -half, f.size, f.size)
          g.setTransform(scale, 0, 0, scale, 0, 0)
        }
        const shine = (Math.sin(time * f.glintRate + f.glintPhase) - 0.9) / 0.1
        if (shine > 0) {
          const s = f.size * (f.crystal < 0 ? 2.2 : 1.35) * (0.4 + 0.6 * shine)
          g.globalAlpha = shine
          g.drawImage(sprites.glint, x - s / 2, y - s / 2, s, s)
        }
      }
      g.globalAlpha = 1
    }
    raf = requestAnimationFrame(frame)
    return () => {
      cancelAnimationFrame(raf)
      stopTilt()
      window.removeEventListener("resize", resize)
    }
  }, [dark])

  return <canvas ref={ref} aria-hidden className={className} />
}
