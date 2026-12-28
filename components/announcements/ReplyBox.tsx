"use client"

import { useId, useState } from "react"
import { CheckCircle2, Loader2, Send } from "lucide-react"
import { announcementsApi } from "@/lib/api"
import { useLanguage } from "@/lib/i18n/LanguageContext"

const font = { fontFamily: "var(--font-poppins)" } as const

/** Ixtiyoriy javob ("Javob yozish mumkin" e'loni): kirishdagi oyna va E'lonlar
    sahifasida. Yuborilgach "yuborildi" deb turadi; qayta yozilsa — yangilanadi. */
export function ReplyBox({ id, replied, onSent }: { id: number; replied: boolean; onSent?: () => void }) {
  const { t } = useLanguage()
  const fieldId = useId()
  const [text, setText] = useState("")
  const [state, setState] = useState<"write" | "sending" | "error" | "sent">(replied ? "sent" : "write")

  async function send() {
    const body = text.trim()
    if (!body || state === "sending") return
    setState("sending")
    try {
      await announcementsApi.reply(id, body)
      setState("sent")
      onSent?.()
    } catch {
      setState("error")
    }
  }

  if (state === "sent") {
    return (
      <div role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[8px] px-3 py-2.5 text-sm font-medium text-[#15803d] dark:text-[#86efac]"
        style={{ backgroundColor: "rgba(21,128,61,0.12)", ...font }}>
        <span className="flex items-center gap-2"><CheckCircle2 className="h-4 w-4 shrink-0" />{t("announcementModal.replySent")}</span>
        <button type="button" onClick={() => setState("write")} className="ml-auto text-xs font-semibold underline underline-offset-2">
          {t("announcementModal.replyEdit")}
        </button>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-2 rounded-[10px] p-3" style={{ backgroundColor: "rgba(37,99,235,0.08)" }}>
      <label htmlFor={fieldId} className="text-xs font-semibold text-[#012970]" style={font}>{t("announcementModal.replyLabel")}</label>
      {/* 16px — iPhone maydonni bosganda sahifani kattalashtirib yubormaydi */}
      <textarea id={fieldId} value={text} rows={3} maxLength={2000} placeholder={t("announcementModal.replyPlaceholder")}
        onChange={e => { setText(e.target.value); if (state === "error") setState("write") }}
        className="w-full resize-none rounded-[8px] bg-white px-3 py-2.5 text-base text-[#012970] outline-none sm:text-sm"
        style={{ border: "1px solid rgba(1,41,112,0.2)", ...font }} />
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 text-xs" style={{ color: state === "error" ? "#dc2626" : "#7293b9", ...font }}>
          {t(state === "error" ? "announcementModal.replyError" : "announcementModal.replyOptional")}
        </p>
        <button type="button" onClick={send} disabled={!text.trim() || state === "sending"}
          className="flex shrink-0 items-center gap-2 rounded-[8px] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
          style={{ backgroundColor: "#0e58a8", ...font }}>
          {state === "sending" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          {t(state === "sending" ? "announcementModal.replySending" : "announcementModal.replySend")}
        </button>
      </div>
    </div>
  )
}
