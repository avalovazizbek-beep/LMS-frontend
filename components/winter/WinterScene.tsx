"use client"

import { useEffect, useRef, useState, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { getWinter, getWinterPaused, getWinterUserOff, loadWinter, restoreWinter, subscribeWinter, syncWinterOwner } from "@/lib/winter"
import { SnowCanvas } from "./SnowCanvas"
import styles from "./winter.module.css"
import "./winter-page.css"

/* Qishki bezak: qor yog'ishi, burchaklarda archa shoxlari, pastda qor uyumi va
   qo'l silkitayotgan qorbobo. Hammasi pointer-events: none — tugmalarga xalaqit
   bermaydi. Admin → Sozlamalar → "Qor yog'ishi" dan boshqariladi. */

/** "full" — kabinetlar, "login" — kirish sahifasi, null — bezaksiz */
function sceneFor(pathname: string): "full" | "login" | null {
  if (pathname === "/login") return "login"
  // Imtihon va kamera sahifalari: diqqat bo'linmasin, protsessor bo'sh tursin.
  // Ochiq hujjatlar (Zoom, Google tekshiruvchilari ko'radi) ham bezaksiz.
  if (/^\/(test|imtihonlar)\/[^/]+/.test(pathname)) return null
  if (/^\/(face-id|docs|privacy|terms|support|zoom)(\/|$)/.test(pathname) || pathname === "/") return null
  return "full"
}

const reducedQuery = "(prefers-reduced-motion: reduce)"
const subscribeReduced = (fn: () => void) => {
  const mql = window.matchMedia(reducedQuery)
  mql.addEventListener("change", fn)
  return () => mql.removeEventListener("change", fn)
}

function Snowman() {
  const ref = useRef<HTMLDivElement>(null)
  const [away, setAway] = useState(false)

  // Ostidagi yozuv yoki tugma kerak bo'lsa: sichqoncha (barmoq) yaqinlashsa shaffof bo'ladi
  useEffect(() => {
    let timer = 0
    const near = (e: PointerEvent) => {
      const box = ref.current?.getBoundingClientRect()
      return !!box && e.clientX > box.left - 12 && e.clientX < box.right + 12 && e.clientY > box.top - 12
    }
    const onMove = (e: PointerEvent) => { if (e.pointerType !== "touch") setAway(near(e)) }
    const onDown = (e: PointerEvent) => {
      if (e.pointerType !== "touch" || !near(e)) return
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

  const part = (name: string, cls: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/winter/snowman-${name}.svg`} alt="" draggable={false} className={`${styles.part} ${cls}`} />
  )
  return (
    <div ref={ref} aria-hidden className={`${styles.man} ${away ? styles.away : ""}`}>
      {part("sparkle", styles.sparkle)}
      <div className={styles.sway}>
        {part("arm", styles.arm)}
        {part("body", "")}
        {part("head", styles.head)}
        {part("band", "")}
        {part("tail", styles.tail)}
      </div>
    </div>
  )
}

export default function WinterScene() {
  const pathname = usePathname() ?? ""
  const { resolvedTheme } = useTheme()
  const config = useSyncExternalStore(subscribeWinter, getWinter, () => null)
  const paused = useSyncExternalStore(subscribeWinter, getWinterPaused, () => false)
  const userOff = useSyncExternalStore(subscribeWinter, getWinterUserOff, () => false)
  const reduced = useSyncExternalStore(subscribeReduced, () => window.matchMedia(reducedQuery).matches, () => false)

  // Admin o'chirsa yoki tezlikni o'zgartirsa — ochiq turgan sahifalarga ham yetib boradi
  useEffect(() => {
    restoreWinter()
    void loadWinter()
    let last = Date.now()
    const refresh = () => {
      if (document.hidden || Date.now() - last < 60_000) return
      last = Date.now()
      void loadWinter()
    }
    const id = window.setInterval(refresh, 3 * 60_000)
    document.addEventListener("visibilitychange", refresh)
    return () => {
      window.clearInterval(id)
      document.removeEventListener("visibilitychange", refresh)
    }
  }, [])

  // Kirish/chiqishda sahifa almashadi — shu payt kim kirganini qayta tekshiramiz
  useEffect(() => { syncWinterOwner() }, [pathname])

  const scene = config?.enabled && !paused ? sceneFor(pathname) : null
  useEffect(() => {
    const root = document.documentElement
    if (!scene) return
    root.dataset.winter = scene
    return () => { delete root.dataset.winter }
  }, [scene])

  if (!config || !scene) return null
  return (
    <>
      <div aria-hidden className={`${styles.fir} ${styles.firLeft} ${scene === "login" ? styles.onLogin : ""}`} />
      <div aria-hidden className={`${styles.fir} ${styles.firRight} ${scene === "login" ? styles.onLogin : ""}`} />
      {scene === "full" && (
        <>
          <div aria-hidden className={styles.ground} />
          <Snowman />
        </>
      )}
      {!reduced && !userOff && <SnowCanvas speed={config.speed} dark={resolvedTheme === "dark"} className={styles.snow} />}
    </>
  )
}
