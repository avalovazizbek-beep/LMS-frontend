"use client"

import { useEffect, useRef, useState } from "react"
import { SnowmanParts } from "./SnowmanParts"
import styles from "./winter.module.css"

/* Qor o'yini: pastdagi qor uyumida sichqoncha yoki barmoq bilan sudralsa dumaloq paydo bo'lib,
   dumalagan sari kattalashadi. Ikki tayyor dumaloq bir-biriga tegsa — biri
   ikkinchisining ustiga chiqib, qorboboga aylanadi.

   Qor otish: qorni ushlab yuqoriga siltab qo'yib yuborilsa — uchib borib ekranga
   yopishadi, keyin erib oqib tushadi. Sekin qo'yib yuborilsa shunchaki yerga tushadi.

   Hech narsa bosishni to'smaydi: tinglovchi window'da turadi, sudrash 6px dan
   keyin boshlanadi, oddiy bosish esa ostidagi tugma yoki kartaga o'tadi. Telefonda yon tomonga
   sudrash dumaloq yasaydi, tik surish esa sahifani odatdagidek aylantiradi.
   Telefonda otish uchun qorni bir lahza bosib turib (HOLD_MS) ushlab olinadi. */

const DRAG_START = 6
const MAX_BALLS = 5
const MAX_MEN = 3
/** Tegilmagan dumaloq shuncha vaqtdan keyin erib ketadi */
const IDLE_MS = 90_000
const TRAIL_MS = 3500
const MERGE_S = 0.6
/** Telefonda qorni qo'lga olish uchun bosib turish vaqti */
const HOLD_MS = 170
/** Shundan sekin siltansa otilmaydi (px/s) */
const THROW_SPEED = 450
const MAX_SPLATS = 14
/** Yopishib turish va erib tushish (s) */
const STICK_S = 2.4
const MELT_S = 1.8

/* snowman-body.svg dagi tana doirasi: radiusi, markazi va tagi (rasm o'lchamiga nisbatan) */
const BODY_R = 0.303
const BODY_X = 0.523
const BODY_BOTTOM = 0.976
const MAN_RATIO = 680 / 640

interface Ball {
  x: number; y: number; r: number; vx: number; vy: number
  angle: number; seed: number; touched: number; melting: boolean
}
interface Merge { base: Ball; top: Ball; t: number; fromX: number; fromY: number; baseX: number; goalX: number }
interface Puff { x: number; y: number; vx: number; vy: number; r: number; life: number; max: number }
interface Trail { x1: number; x2: number; w: number; at: number }
interface Flight { x: number; y: number; fromX: number; fromY: number; toX: number; toY: number; t: number; time: number; r: number; angle: number; seed: number; spin: number }
interface Splat { x: number; y: number; r: number; age: number; edge: number[]; drops: { x: number; y: number; r: number }[]; drips: { x: number; w: number; len: number }[] }
interface Man { id: number; left: number; bottom: number; width: number }

const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

/** Bu joyda sudrash sahifaning o'ziga kerak (maydon, oyna, qor ustidagi panel) */
function belongsToPage(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return true
  if (target.closest("input,textarea,select,video,audio,iframe,[contenteditable='true'],[draggable='true'],[role='dialog'],[role='slider'],[data-winter-lift]")) return true
  for (let el: Element | null = target; el && el !== document.body; el = el.parentElement) {
    const s = getComputedStyle(el)
    if (s.position !== "static" && Number(s.zIndex) >= 33) return true
  }
  return false
}

function drawBall(g: CanvasRenderingContext2D, b: Pick<Ball, "x" | "y" | "r" | "angle" | "seed">) {
  const { x, y, r } = b
  g.save()
  g.translate(x, y)
  g.save()
  g.rotate(b.angle)
  // Biroz notekis aylana — qo'lda yumalatilgan qordek
  g.beginPath()
  const n = 48
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * Math.PI * 2
    const k = r * (1 + 0.016 * Math.sin(a * 3 + b.seed) + 0.011 * Math.sin(a * 7 + b.seed * 2))
    if (i === 0) g.moveTo(Math.cos(a) * k, Math.sin(a) * k)
    else g.lineTo(Math.cos(a) * k, Math.sin(a) * k)
  }
  g.closePath()
  g.rotate(-b.angle)
  // Yorug'lik doim chap yuqoridan — dumaloq aylansa ham soya joyida qoladi
  const light = g.createRadialGradient(-r * 0.3, -r * 0.4, r * 0.05, -r * 0.1, -r * 0.1, r * 1.15)
  light.addColorStop(0, "#ffffff")
  light.addColorStop(0.55, "#f3f8fe")
  light.addColorStop(0.82, "#d0e2f6")
  light.addColorStop(1, "#a5c3e5")
  g.fillStyle = light
  g.fill()
  g.strokeStyle = "#56709a"
  g.lineWidth = Math.max(1, r * 0.028)
  g.stroke()
  g.clip()
  // Qor qatlamlari: aylanish shulardan ko'rinadi
  g.rotate(b.angle)
  g.lineCap = "round"
  g.strokeStyle = "rgba(122,160,208,0.5)"
  g.lineWidth = Math.max(1, r * 0.045)
  g.beginPath()
  for (let i = 0; i <= 60; i++) {
    const a = b.seed + (i / 60) * Math.PI * 3.4
    const k = r * (0.12 + 0.68 * (i / 60))
    if (i === 0) g.moveTo(Math.cos(a) * k, Math.sin(a) * k)
    else g.lineTo(Math.cos(a) * k, Math.sin(a) * k)
  }
  g.stroke()
  for (let i = 0; i < 9; i++) {
    const a = b.seed * 3 + i * 2.4
    const k = r * (0.25 + 0.6 * ((i * 0.37) % 1))
    g.fillStyle = i % 2 ? "rgba(255,255,255,0.95)" : "rgba(140,175,218,0.38)"
    g.beginPath()
    g.ellipse(Math.cos(a) * k, Math.sin(a) * k, r * 0.085, r * 0.05, a, 0, 6.3)
    g.fill()
  }
  g.restore()
  g.restore()
}

function makeSplat(x: number, y: number, r: number): Splat {
  return {
    x, y, r, age: 0,
    edge: Array.from({ length: 13 }, () => rnd(0.78, 1.22)),
    drops: Array.from({ length: 9 }, () => {
      const a = rnd(0, 6.28), d = rnd(1.2, 1.8)
      return { x: Math.cos(a) * d, y: Math.sin(a) * d, r: rnd(0.06, 0.19) }
    }),
    drips: Array.from({ length: 3 }, (_, i) => ({ x: (i - 1) * 0.45 + rnd(-0.12, 0.12), w: rnd(0.1, 0.17), len: rnd(0.9, 2) })),
  }
}

function drawSplat(g: CanvasRenderingContext2D, s: Splat) {
  const { r } = s
  const hit = Math.min(1, s.age / 0.09)
  const melt = clamp((s.age - STICK_S) / MELT_S, 0, 1)
  g.save()
  g.translate(s.x, s.y + melt * melt * r * 1.6)
  g.globalAlpha = 1 - melt * melt
  g.fillStyle = "#f8fbff"
  g.strokeStyle = "rgba(104,146,204,0.8)"
  g.lineWidth = Math.max(1, r * 0.045)
  g.lineJoin = "round"
  // Oqib tushayotgan tomchilar
  const flow = clamp((s.age - 0.5) / (STICK_S + MELT_S - 0.5), 0, 1)
  for (const d of s.drips) {
    const len = r * (0.7 + d.len * flow)
    g.beginPath()
    g.roundRect((d.x - d.w) * r, 0, d.w * 2 * r, len, d.w * r)
    g.fill()
    g.stroke()
  }
  // Notekis dog': qo'shni nuqtalar o'rtasidan o'tadigan silliq chiziq
  const n = s.edge.length
  const at = (i: number) => {
    const a = ((i % n) / n) * Math.PI * 2
    const k = r * s.edge[i % n] * (0.45 + 0.55 * hit) * (1 - melt * 0.35)
    return [Math.cos(a) * k, Math.sin(a) * k] as const
  }
  g.beginPath()
  for (let i = 0; i <= n; i++) {
    const [ax, ay] = at(i), [bx, by] = at(i + 1)
    if (i === 0) g.moveTo((ax + bx) / 2, (ay + by) / 2)
    else g.quadraticCurveTo(ax, ay, (ax + bx) / 2, (ay + by) / 2)
  }
  g.closePath()
  g.fill()
  g.stroke()
  for (const d of s.drops) {
    g.beginPath()
    g.arc(d.x * r * hit, d.y * r * hit, d.r * r * (1 - melt), 0, 6.3)
    g.fill()
    g.stroke()
  }
  // Ichki soya — qor qalinligi bilinsin
  g.fillStyle = "rgba(150,186,230,0.35)"
  g.beginPath()
  g.ellipse(r * 0.16, r * 0.24, r * 0.52 * hit, r * 0.36 * hit, 0.4, 0, 6.3)
  g.fill()
  g.fillStyle = "#ffffff"
  g.beginPath()
  g.ellipse(-r * 0.08, -r * 0.06, r * 0.5 * hit, r * 0.38 * hit, 0.4, 0, 6.3)
  g.fill()
  g.restore()
}

export function SnowRoller() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const probeRef = useRef<HTMLDivElement>(null)
  const [men, setMen] = useState<Man[]>([])

  useEffect(() => {
    const canvas = canvasRef.current
    const probe = probeRef.current
    const g = canvas?.getContext("2d")
    if (!canvas || !probe || !g) return
    const root = document.documentElement

    let w = 0, h = 0, scale = 1
    let ground = 0, manW = 0, manRight = 0
    let baseY = 0, minR = 0, readyR = 0, maxR = 0, throwR = 0

    let balls: Ball[] = []
    let merges: Merge[] = []
    let puffs: Puff[] = []
    let trails: Trail[] = []
    let flights: Flight[] = []
    let splats: Splat[] = []
    let raf = 0, last = 0, idle = 0, nextId = 1

    let armed: { x: number; y: number; ball: Ball | null } | null = null
    let held: { ball: Ball; dx: number; dy: number } | null = null
    let px = 0, py = 0
    let downX = 0, downY = 0, holdTimer = 0
    /** Kursorning oxirgi harakati — otish tezligi shundan olinadi */
    let path: { x: number; y: number; at: number }[] = []

    const measure = () => {
      const oldW = w, oldBase = baseY
      w = root.clientWidth
      const box = probe.getBoundingClientRect()
      ground = box.height
      manW = box.width
      manRight = w - box.right
      h = window.innerHeight
      scale = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(w * scale)
      canvas.height = Math.round(h * scale)
      canvas.style.width = `${w}px`
      canvas.style.height = `${h}px`
      baseY = h - ground * 0.26
      maxR = manW * 0.26
      readyR = maxR * 0.42
      minR = maxR * 0.14
      throwR = Math.max(11, maxR * 0.32)
      for (const b of balls) {
        if (oldW) b.x *= w / oldW
        b.y += baseY - oldBase
        b.r = Math.min(b.r, maxR)
      }
      kick()
    }

    const puff = (x: number, y: number, count: number, power: number) => {
      for (let i = 0; i < count && puffs.length < 160; i++) {
        const a = rnd(Math.PI, Math.PI * 2)
        const max = rnd(0.35, 0.9)
        puffs.push({ x, y, vx: Math.cos(a) * rnd(0.2, 1) * power, vy: Math.sin(a) * rnd(0.3, 1) * power, r: rnd(1.5, 4.5), life: max, max })
      }
    }

    const finishMerge = (m: Merge) => {
      const width = clamp(m.base.r / BODY_R, manW * 0.42, manW * 0.86)
      const height = width * MAN_RATIO
      puff(m.base.x, m.base.y - m.base.r, 46, manW * 1.5)
      const man: Man = {
        id: nextId++,
        left: ((m.base.x - width * BODY_X) / w) * 100,
        bottom: h - baseY - height * (1 - BODY_BOTTOM),
        width,
      }
      setMen(list => [...list, man].slice(-MAX_MEN))
    }

    const roll = (b: Ball, dx: number, now: number) => {
      if (!dx) return
      b.x += dx
      b.angle += dx / b.r
      const grown = Math.min(maxR, Math.sqrt(b.r * b.r + Math.abs(dx) * maxR * 0.055))
      b.r = grown
      b.y = baseY - b.r
      // Mayda siljishlar bitta bo'lakka qo'shiladi — ustma-ust tushib quyuq dog' bo'lmasin
      const end = trails.at(-1)
      if (end && now - end.at < 200 && Math.abs(end.x2 - (b.x - dx)) < 0.01 && Math.abs(end.x2 - end.x1) < 8 && (end.x2 - end.x1) * dx > 0) end.x2 = b.x
      else trails.push({ x1: b.x - dx, x2: b.x, w: b.r, at: now })
      if (trails.length > 240) trails.shift()
      if (Math.random() < Math.min(0.6, Math.abs(dx) / 14)) puff(b.x - Math.sign(dx) * b.r * 0.4, baseY, 1, 70)
    }

    const step = (dt: number, now: number) => {
      for (const b of balls) {
        const floor = baseY - b.r
        if (held?.ball === b) {
          // Og'irroq dumaloq kursorga sekinroq yetib oladi
          const follow = 1 - Math.exp(-dt * (22 - 11 * (b.r / maxR)))
          const dx = (clamp(px + held.dx, b.r, w - b.r) - b.x) * follow
          // Kursor qordan ancha yuqori ko'tarilsa, dumaloq ham ko'tariladi
          const lift = Math.max(0, floor - b.r - 26 - (py + held.dy))
          const goalY = Math.max(b.r + 4, floor - lift)
          if (lift > 0 || b.y < floor - 2) {
            b.x += dx
            b.y += (goalY - b.y) * follow
            // Qo'lga olingan qor bir hovuch bo'ladi (lekin qorboboga yetadigan emas)
            b.r = Math.max(b.r, b.r + (Math.min(throwR, readyR * 0.95) - b.r) * follow)
          } else roll(b, dx, now)
          b.vx = dt > 0 ? dx / dt : 0
          b.vy = 0
          b.touched = now
          continue
        }
        if (b.melting) { b.r -= maxR * dt * 0.9; b.y = baseY - Math.max(0, b.r); continue }
        if (b.y < floor - 0.5) {
          b.vy += 2600 * dt
          b.y += b.vy * dt
          b.x += b.vx * dt
          if (b.y >= floor) {
            b.y = floor
            if (b.vy > 260) puff(b.x, baseY, 10, 150)
            b.vy = b.vy > 420 ? -b.vy * 0.22 : 0
          }
        } else {
          b.y = floor
          b.vy = 0
          b.vx *= Math.exp(-dt * 3.4)
          if (Math.abs(b.vx) < 6) b.vx = 0
          else roll(b, b.vx * dt, now)
        }
        if (b.x < b.r || b.x > w - b.r) { b.x = clamp(b.x, b.r, Math.max(b.r, w - b.r)); b.vx *= -0.35 }
        // Kichkina qolgan yoki uzoq tegilmagan dumaloq qorga singib ketadi
        if (!b.vx && b.y >= floor - 0.5 && (b.r < readyR || now - b.touched > IDLE_MS)) b.melting = true
      }
      balls = balls.filter(b => b.r > 1)

      for (let i = 0; i < balls.length; i++) {
        for (let j = i + 1; j < balls.length; j++) {
          const a = balls[i], b = balls[j]
          if (a.melting || b.melting || a.r < readyR || b.r < readyR) continue
          if (Math.hypot(a.x - b.x, a.y - b.y) > (a.r + b.r) * 0.96) continue
          const [base, up] = a.r >= b.r ? [a, b] : [b, a]
          if (held && (held.ball === a || held.ball === b)) release()
          balls = balls.filter(k => k !== a && k !== b)
          // Yangi qorbobo o'ngdagi kattasining ustiga chiqib qolmasin
          const half = base.r / BODY_R / 2
          const goalX = clamp(base.x, half, Math.max(half, w - manRight - manW - half * 0.8))
          merges.push({ base, top: up, t: 0, fromX: up.x, fromY: up.y, baseX: base.x, goalX })
          i = balls.length
          break
        }
      }

      for (const m of merges) {
        m.t += dt / MERGE_S
        const t = Math.min(1, m.t)
        const e = t * t * (3 - 2 * t)
        const x = m.baseX + (m.goalX - m.baseX) * e
        m.base.angle += (x - m.base.x) / m.base.r
        m.base.x = x
        m.base.y += (baseY - m.base.r - m.base.y) * e
        const topR = m.top.r
        const endY = m.base.y - m.base.r - topR * 0.62
        m.top.x = m.fromX + (x - m.fromX) * e
        m.top.y = m.fromY + (endY - m.fromY) * e - Math.sin(t * Math.PI) * topR * 1.1
        m.top.angle += dt * 5 * Math.sign(x - m.fromX || 1)
        if (m.t >= 1.15) finishMerge(m)
      }
      merges = merges.filter(m => m.t < 1.15)

      for (const f of flights) {
        f.t = Math.min(1, f.t + dt / f.time)
        f.x = f.fromX + (f.toX - f.fromX) * f.t
        f.y = f.fromY + (f.toY - f.fromY) * f.t - Math.sin(f.t * Math.PI) * Math.abs(f.toX - f.fromX) * 0.16
        f.angle += f.spin * dt
        if (f.t < 1) continue
        puff(f.toX, f.toY, 16, f.r * 12)
        splats.push(makeSplat(f.toX, f.toY, f.r * 2.3))
        if (splats.length > MAX_SPLATS) splats.shift()
      }
      flights = flights.filter(f => f.t < 1)
      for (const s of splats) s.age += dt
      splats = splats.filter(s => s.age < STICK_S + MELT_S)

      for (const p of puffs) {
        p.life -= dt
        p.vy += 520 * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
      }
      puffs = puffs.filter(p => p.life > 0)
      trails = trails.filter(t => now - t.at < TRAIL_MS)
    }

    const draw = (now: number) => {
      g.setTransform(scale, 0, 0, scale, 0, 0)
      g.clearRect(0, 0, w, h)
      for (const s of splats) drawSplat(g, s)
      // Dumaloq ketidan qolgan iz
      g.lineCap = "butt"
      for (const t of trails) {
        g.strokeStyle = `rgba(120,160,212,${0.2 * (1 - (now - t.at) / TRAIL_MS)})`
        g.lineWidth = Math.max(2, t.w * 0.2)
        g.beginPath()
        g.moveTo(t.x1, baseY)
        g.lineTo(t.x2, baseY)
        g.stroke()
      }
      const all = [...balls, ...merges.map(m => m.base), ...merges.map(m => m.top)]
      for (const b of all) {
        const high = clamp((baseY - b.r - b.y) / (maxR * 3), 0, 1)
        g.fillStyle = `rgba(84,122,178,${0.3 * (1 - high)})`
        g.beginPath()
        g.ellipse(b.x + b.r * 0.12, baseY, b.r * 0.95, b.r * 0.16, 0, 0, 6.3)
        g.fill()
      }
      for (const b of all) {
        drawBall(g, b)
        // Tagi qorga botib turadi
        if (b.y >= baseY - b.r - 1) {
          g.fillStyle = "rgba(240,247,254,0.96)"
          g.beginPath()
          g.ellipse(b.x - b.r * 0.42, baseY + b.r * 0.05, b.r * 0.42, b.r * 0.13, 0, 0, 6.3)
          g.ellipse(b.x + b.r * 0.34, baseY + b.r * 0.06, b.r * 0.5, b.r * 0.15, 0, 0, 6.3)
          g.fill()
        }
      }
      // Uchayotgan qor o'rtada biroz kattalashadi — ekranga qarab uchgandek
      for (const f of flights) drawBall(g, { ...f, r: f.r * (1 + 0.3 * Math.sin(f.t * Math.PI)) })
      for (const p of puffs) {
        g.globalAlpha = Math.min(1, (p.life / p.max) * 1.6)
        g.fillStyle = "#ffffff"
        g.strokeStyle = "rgba(110,155,215,0.75)"
        g.lineWidth = 1
        g.beginPath()
        g.arc(p.x, p.y, p.r, 0, 6.3)
        g.fill()
        g.stroke()
      }
      g.globalAlpha = 1
    }

    const frame = (now: number) => {
      raf = 0
      const dt = Math.min(0.04, Math.max(0, now - last) / 1000)
      last = now
      step(dt, now)
      draw(now)
      const busy = held || merges.length || puffs.length || trails.length || flights.length || splats.length
        || balls.some(b => b.melting || b.vx || b.vy || b.y < baseY - b.r - 0.5)
      if (busy) raf = requestAnimationFrame(frame)
      else if (balls.length) {
        // Hammasi tinch — protsessor band bo'lmasin, erish vaqtida uyg'onamiz
        window.clearTimeout(idle)
        idle = window.setTimeout(kick, Math.max(200, IDLE_MS - (now - Math.min(...balls.map(b => b.touched))) + 50))
      }
    }
    function kick() {
      if (raf) return
      last = performance.now()
      raf = requestAnimationFrame(frame)
    }

    // Barmoq yo'g'on, telefonda dumaloq va qor esa kichik — tegish joyi kengroq
    const ballAt = (x: number, y: number, touch = false) =>
      balls.findLast(b => !b.melting && Math.hypot(b.x - x, b.y - y) < b.r + (touch ? 16 : 4)) ?? null
    const onSnow = (x: number, y: number, touch = false) =>
      x < root.clientWidth && y > window.innerHeight - (touch ? ground + 12 : ground * 0.8)

    const setCursor = (value: "grab" | "grabbing" | null) => {
      if (value) root.dataset.snowGrab = value
      else delete root.dataset.snowGrab
    }

    function release() {
      if (!held) return
      const b = held.ball
      b.vx = clamp(b.vx, -900, 900)
      b.touched = performance.now()
      held = null
      setCursor(null)
      kick()
    }
    /** Siltab qo'yib yuborildimi — ushlangan qor otiladi */
    const tryThrow = () => {
      if (!held) return
      const now = performance.now()
      const z = path.at(-1)
      // Qo'l to'xtab turgan bo'lsa — otish emas, qo'yish
      if (!z || now - z.at > 110) return
      // Sekin telefonda harakat siyrak keladi — kamida oxirgi 3 nuqta olinadi
      const a = path.find((p, i) => z.at - p.at < 90 || i >= path.length - 3)
      if (!a || z.at - a.at < 8) return
      const vx = ((z.x - a.x) / (z.at - a.at)) * 1000
      const vy = ((z.y - a.y) / (z.at - a.at)) * 1000
      const b = held.ball
      const lifted = b.y < baseY - b.r - 14
      // Yerda yon tomonga siltash — dumalatish; pastga siltash — yerga qo'yish
      if (Math.hypot(vx, vy) < THROW_SPEED || vy > (lifted ? 150 : -250)) return
      const r = Math.max(b.r, throwR)
      const toX = clamp(b.x + vx * 0.34, r, w - r)
      const toY = clamp(b.y + vy * 0.34, r * 1.5, baseY - r * 2)
      const dist = Math.hypot(toX - b.x, toY - b.y)
      balls = balls.filter(k => k !== b)
      held = null
      setCursor(null)
      flights.push({
        x: b.x, y: b.y, fromX: b.x, fromY: b.y, toX, toY, t: 0, time: clamp(dist / 1500, 0.2, 0.55),
        r, angle: b.angle, seed: b.seed, spin: 9 * Math.sign(vx || 1),
      })
      kick()
    }
    /** Sudrab bo'lgach qo'yib yuborish ostidagi kartani ochib yubormasin */
    const swallowClick = () => {
      const stop = (e: Event) => { e.preventDefault(); e.stopPropagation() }
      window.addEventListener("click", stop, { capture: true, once: true })
      window.setTimeout(() => window.removeEventListener("click", stop, true), 60)
    }

    /** Yerdan yangi qor olinadi */
    const scoop = (x: number) => {
      const ball: Ball = { x: clamp(x, minR, w - minR), y: baseY - minR, r: minR, vx: 0, vy: 0, angle: 0, seed: rnd(0, 6.28), touched: performance.now(), melting: false }
      balls.push(ball)
      if (balls.length > MAX_BALLS) balls[0].melting = true
      puff(ball.x, baseY, 6, 110)
      return ball
    }
    const grab = (ball: Ball | null, x: number, y: number) => {
      const found = ball && balls.includes(ball) ? ball : null
      held = found ? { ball: found, dx: found.x - x, dy: found.y - y } : { ball: scoop(px), dx: 0, dy: 0 }
      armed = null
      window.clearTimeout(holdTimer)
      window.getSelection()?.removeAllRanges()
      setCursor("grabbing")
      kick()
    }

    let dragged = false
    let hovered: EventTarget | null = null, hoverBlocked = false
    const onDown = (e: PointerEvent) => {
      if (!e.isPrimary || e.button !== 0) return
      const touch = e.pointerType === "touch"
      dragged = false
      const ball = ballAt(e.clientX, e.clientY, touch)
      if ((!ball && !onSnow(e.clientX, e.clientY, touch)) || belongsToPage(e.target)) return
      armed = { x: e.clientX, y: e.clientY, ball }
      px = downX = e.clientX
      py = downY = e.clientY
      path = []
      window.clearTimeout(holdTimer)
      if (touch) holdTimer = window.setTimeout(() => {
        if (!armed) return
        grab(armed.ball, armed.x, armed.y)
        navigator.vibrate?.(12)
      }, HOLD_MS)
    }
    const onMove = (e: PointerEvent) => {
      if (!e.isPrimary) return
      px = e.clientX
      py = e.clientY
      if ((armed || held) && !(e.buttons & 1)) { onUp(); return }
      if (held) {
        // Bosib turib olingan bo'lsa: qimirlamay qo'yib yuborish — oddiy bosish bo'lib qoladi
        if (!dragged && Math.hypot(px - downX, py - downY) >= DRAG_START) dragged = true
        path.push({ x: px, y: py, at: performance.now() })
        if (path.length > 40) path.shift()
        kick()
        return
      }
      if (armed) {
        if (Math.hypot(px - armed.x, py - armed.y) < DRAG_START) return
        // Barmoq tik ketdi — bu sahifani aylantirish, dumaloq yasalmaydi
        if (e.pointerType === "touch" && !armed.ball && Math.abs(py - armed.y) >= Math.abs(px - armed.x)) { armed = null; return }
        dragged = true
        grab(armed.ball, armed.x, armed.y)
        return
      }
      if (e.buttons || e.pointerType === "touch") return
      if (!ballAt(px, py) && !onSnow(px, py)) { setCursor(null); return }
      if (e.target !== hovered) { hovered = e.target; hoverBlocked = belongsToPage(e.target) }
      setCursor(hoverBlocked ? null : "grab")
    }
    /* Telefon: birinchi siljish yon tomonga bo'lsa (yoki dumaloq ushlangan bo'lsa) sahifa
       aylanmaydi — aks holda brauzer barmoqni o'ziga olib, sudrashni uzib qo'yadi. */
    const onTouchMove = (e: TouchEvent) => {
      if (!armed && !held && !dragged) return
      const t = e.touches[0]
      if (e.touches.length > 1 || !e.cancelable) { onCancel(); return }
      if (!armed || armed.ball || Math.abs(t.clientX - armed.x) > Math.abs(t.clientY - armed.y)) e.preventDefault()
      else armed = null
    }
    const onUp = (e?: PointerEvent) => {
      if (e && !e.isPrimary) return
      armed = null
      window.clearTimeout(holdTimer)
      if (e) tryThrow()
      release()
      if (dragged) { dragged = false; swallowClick() }
    }
    const onCancel = () => { armed = null; window.clearTimeout(holdTimer); dragged = false; release() }
    // Sudrash paytida matn belgilanmasin va havola "ko'chirilmasin"
    const block = (e: Event) => { if (armed || held) e.preventDefault() }

    measure()
    // --winter-* o'lchamlari html[data-winter] qo'yilgach paydo bo'ladi (bu effektdan keyin) — quti o'zgarsa qayta o'lchanadi
    const watcher = new ResizeObserver(measure)
    watcher.observe(probe)
    window.addEventListener("resize", measure)
    window.addEventListener("pointerdown", onDown, true)
    window.addEventListener("pointermove", onMove, { passive: true, capture: true })
    window.addEventListener("pointerup", onUp, true)
    window.addEventListener("pointercancel", onCancel)
    window.addEventListener("touchmove", onTouchMove, { passive: false })
    window.addEventListener("blur", onCancel)
    document.addEventListener("selectstart", block)
    document.addEventListener("dragstart", block)
    // Android: uzoq bosish menyusi qor ushlab turganda chiqmasin
    document.addEventListener("contextmenu", block)
    return () => {
      cancelAnimationFrame(raf)
      window.clearTimeout(idle)
      window.clearTimeout(holdTimer)
      setCursor(null)
      watcher.disconnect()
      window.removeEventListener("resize", measure)
      window.removeEventListener("pointerdown", onDown, true)
      window.removeEventListener("pointermove", onMove, true)
      window.removeEventListener("pointerup", onUp, true)
      window.removeEventListener("pointercancel", onCancel)
      window.removeEventListener("touchmove", onTouchMove)
      window.removeEventListener("blur", onCancel)
      document.removeEventListener("selectstart", block)
      document.removeEventListener("dragstart", block)
      document.removeEventListener("contextmenu", block)
    }
  }, [])

  return (
    <>
      <div ref={probeRef} aria-hidden className={styles.probe} />
      {men.map(m => <BuiltSnowman key={m.id} man={m} />)}
      <canvas ref={canvasRef} aria-hidden className={styles.roller} />
    </>
  )
}

function BuiltSnowman({ man }: { man: Man }) {
  const ref = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState(false)

  // Kattasi kabi: sichqoncha yaqinlashsa shaffof. Lekin yangi yasalgani kursor
  // ostida turadi — kursor bir marta uzoqlashmaguncha to'liq ko'rinib tursin.
  useEffect(() => {
    let left = false, timer = 0
    const isNear = (e: PointerEvent) => {
      const box = ref.current?.getBoundingClientRect()
      return !!box && e.clientX > box.left && e.clientX < box.right && e.clientY > box.top
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "touch") return
      const near = isNear(e)
      if (!near) left = true
      setAway(near && left && !e.buttons)
    }
    // Telefonda: ustiga tegilsa 3 soniya shaffof
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || !isNear(e)) return
      setAway(true)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => setAway(false), 3000)
    }
    window.addEventListener("pointermove", onMove, { passive: true })
    window.addEventListener("pointerdown", onDown, { passive: true })
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener("pointermove", onMove)
      window.removeEventListener("pointerdown", onDown)
    }
  }, [])

  return (
    <div ref={ref} aria-hidden className={`${styles.man} ${away ? styles.away : ""}`}
      style={{ left: `${man.left}%`, right: "auto", bottom: man.bottom, width: man.width }}>
      <div className={styles.pop}><SnowmanParts /></div>
    </div>
  )
}
