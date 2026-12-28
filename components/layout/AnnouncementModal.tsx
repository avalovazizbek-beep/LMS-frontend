"use client"

import { useEffect, useRef, useState } from "react"
import { usePathname } from "next/navigation"
import { X, ChevronLeft, ChevronRight, Send, Loader2 } from "lucide-react"
import { announcementsApi, type Announcement } from "@/lib/api"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { AnnouncementContent } from "@/components/announcements/AnnouncementContent"
import { ReplyBox } from "@/components/announcements/ReplyBox"

/** Rejalashtirilgan e'lon vaqti kelganda sahifa yangilanmasa ham chiqsin */
const RECHECK_MS = 4 * 60_000
const EXAM_ROUTE = /^\/(test|imtihonlar)\/[^/]+/

export function AnnouncementModal() {
  const { t } = useLanguage()
  const [items, setItems] = useState<Announcement[]>([])
  const [index, setIndex] = useState(0)
  const [reply, setReply] = useState("")
  const [sending, setSending] = useState(false)
  const [replyError, setReplyError] = useState(false)

  const pathname = usePathname()
  // Test paytida va ochiq e'lon ustidan (javob yozilayotgan bo'lishi mumkin) yangisi chiqmaydi
  const onExam = EXAM_ROUTE.test(pathname ?? "")
  const held = onExam || items.length > 0
  const heldRef = useRef(held)
  useEffect(() => { heldRef.current = held }, [held])

  useEffect(() => {
    let cancelled = false
    let last = 0
    const load = () => {
      if (heldRef.current || document.visibilityState !== "visible" || Date.now() - last < 30_000) return
      last = Date.now()
      announcementsApi.mine()
        .then(res => {
          if (cancelled || heldRef.current) return
          setItems(res.data ?? [])
          setIndex(0)
        })
        .catch(() => { /* jimgina e'tiborsiz qoldirish — bu login popup, asosiy oqimga ta'sir qilmasin */ })
    }
    load()
    const timer = setInterval(load, RECHECK_MS)
    document.addEventListener("visibilitychange", load)
    return () => {
      cancelled = true
      clearInterval(timer)
      document.removeEventListener("visibilitychange", load)
    }
  }, [onExam])

  // "Ko'rildi" hisobi — ekranda turgan e'lon uchun bir marta
  const currentId = items.length && !onExam ? items[Math.min(index, items.length - 1)].id : null
  const seenRef = useRef(new Set<number>())
  useEffect(() => {
    if (currentId == null || seenRef.current.has(currentId)) return
    seenRef.current.add(currentId)
    announcementsApi.seen([currentId]).catch(() => {})
  }, [currentId])

  if (items.length === 0 || onExam) return null

  const current = items[Math.min(index, items.length - 1)]
  const hasMultiple = items.length > 1
  // "Javob talab qilinsin" e'loni — javob yozilmaguncha yopilmaydi
  const needsReply = (a: Announcement) => !!a.requireReply && !a.replied
  const currentNeedsReply = needsReply(current)

  // Oddiy e'lonlar yopiladi; javob kutayotganlari ro'yxatda qoladi
  function handleClose() {
    const closable = items.filter(a => !needsReply(a))
    const pending = items.filter(needsReply)
    setItems(pending)
    setIndex(0)
    if (closable.length) announcementsApi.dismiss(closable.map(a => a.id)).catch(() => {})
  }

  async function handleReply() {
    const text = reply.trim()
    if (!text || sending) return
    setSending(true)
    setReplyError(false)
    try {
      await announcementsApi.reply(current.id, text)
      setReply("")
      const rest = items.filter(a => a.id !== current.id)
      setItems(rest)
      setIndex(i => Math.max(0, Math.min(i, rest.length - 1)))
    } catch {
      setReplyError(true)
    } finally {
      setSending(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-[5000] flex items-center justify-center p-4"
      style={{ backgroundColor: "rgba(1,41,112,0.6)", backdropFilter: "blur(4px)" }}
    >
      <div className="w-full max-w-lg rounded-[14px] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-3 shrink-0" style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
          <div className="text-xs font-medium text-[#7293b9]" style={{ fontFamily: "var(--font-poppins)" }}>
            {hasMultiple ? t("announcementModal.counter", { current: index + 1, total: items.length }) : ""}
          </div>
          {!currentNeedsReply && (
            <button
              onClick={handleClose}
              aria-label={t("announcementModal.closeAriaLabel")}
              className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[#f0f5ff] transition-colors"
            >
              <X className="w-4 h-4 text-[#7293b9]" />
            </button>
          )}
        </div>

        <div className="overflow-y-auto flex-1">
          <AnnouncementContent item={current} fileUrl={announcementsApi.fileUrl(current.id)} />

          {current.allowReply && !current.requireReply && (
            <div className="px-5 pb-4">
              <ReplyBox key={current.id} id={current.id} replied={!!current.replied}
                onSent={() => setItems(list => list.map(a => (a.id === current.id ? { ...a, replied: true } : a)))} />
            </div>
          )}

          {currentNeedsReply && (
            <div className="px-5 pb-4 flex flex-col gap-2">
              <label htmlFor={`announcement-reply-${current.id}`} className="text-xs font-medium text-[#012970]" style={{ fontFamily: "var(--font-poppins)" }}>
                {t("announcementModal.replyLabel")}
              </label>
              <textarea
                id={`announcement-reply-${current.id}`}
                value={reply}
                onChange={e => { setReply(e.target.value); setReplyError(false) }}
                rows={3}
                maxLength={2000}
                placeholder={t("announcementModal.replyPlaceholder")}
                className="w-full px-3 py-2.5 rounded-[8px] text-sm outline-none resize-none"
                style={{ border: "1px solid rgba(1,41,112,0.2)", color: "#012970", fontFamily: "var(--font-poppins)" }}
              />
              <p className="text-xs" style={{ color: replyError ? "#dc2626" : "#7293b9", fontFamily: "var(--font-poppins)" }}>
                {replyError ? t("announcementModal.replyError") : t("announcementModal.replyRequired")}
              </p>
            </div>
          )}
        </div>

        <div className="flex items-center gap-3 px-5 py-3 shrink-0" style={{ borderTop: "1px solid rgba(1,41,112,0.08)" }}>
          {hasMultiple && (
            <>
              <button
                onClick={() => setIndex(i => Math.max(0, i - 1))}
                disabled={index === 0}
                aria-label={t("announcementModal.prevAriaLabel")}
                className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30 hover:bg-[#f0f5ff] transition-colors"
              >
                <ChevronLeft className="w-4 h-4 text-[#012970]" />
              </button>
              <button
                onClick={() => setIndex(i => Math.min(items.length - 1, i + 1))}
                disabled={index === items.length - 1}
                aria-label={t("announcementModal.nextAriaLabel")}
                className="w-9 h-9 rounded-full flex items-center justify-center disabled:opacity-30 hover:bg-[#f0f5ff] transition-colors"
              >
                <ChevronRight className="w-4 h-4 text-[#012970]" />
              </button>
            </>
          )}
          {currentNeedsReply ? (
            <button
              onClick={handleReply}
              disabled={!reply.trim() || sending}
              className="ml-auto flex items-center gap-2 px-5 py-2.5 rounded-[8px] text-sm font-semibold text-white disabled:opacity-50"
              style={{ backgroundColor: "#0e58a8", fontFamily: "var(--font-poppins)" }}
            >
              {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {sending ? t("announcementModal.replySending") : t("announcementModal.replySend")}
            </button>
          ) : (
            <button
              onClick={handleClose}
              className="ml-auto px-5 py-2.5 rounded-[8px] text-sm font-semibold text-white"
              style={{ backgroundColor: "#0e58a8", fontFamily: "var(--font-poppins)" }}
            >
              {t("announcementModal.closeBtn")}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
