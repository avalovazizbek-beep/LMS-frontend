"use client"

import { useRef, useState, type ReactNode } from "react"
import {
  Bell, Bold, CalendarClock, CheckCircle2, Code, FilePen, Italic, Link2, Paperclip, Pencil, RefreshCw, RotateCcw, Save,
  Send, Star, X,
} from "lucide-react"
import { adminApi, type AdminAnnouncement, type AnnouncementAudience, type AnnouncementInput } from "@/lib/api"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { fmtDateTime, fromLocalInput, toLocalInput } from "@/components/surveys/surveyUi"
import { formatSize } from "@/components/announcements/AnnouncementContent"

const font = { fontFamily: "var(--font-poppins)" } as const
const inputStyle = { border: "1px solid var(--adm-border-strong)", color: "var(--adm-text)", ...font } as const
const labelStyle = { color: "var(--adm-muted)", ...font } as const

export function audienceColor(audience: AnnouncementAudience) {
  return audience === "student" ? "#0e58a8" : audience === "employee" ? "#7c3aed" : "#15803d"
}

export const AUDIENCES: { value: AnnouncementAudience; labelKey: string }[] = [
  { value: "all", labelKey: "adminElonlar.audienceAll" },
  { value: "student", labelKey: "adminElonlar.audienceStudent" },
  { value: "employee", labelKey: "adminElonlar.audienceEmployee" },
]

function SwitchRow({ icon, color, on, onChange, label, hint }: {
  icon: ReactNode
  color: string
  on: boolean
  onChange: (on: boolean) => void
  label: string
  hint: string
}) {
  return (
    <label className="flex items-start gap-3 cursor-pointer select-none">
      <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)}
        className="relative shrink-0 rounded-full transition-colors mt-0.5"
        style={{ backgroundColor: on ? color : "#c3d3e8", height: 22, width: 40 }}>
        <span className="absolute top-0.5 rounded-full bg-[#fff] transition-transform"
          style={{ width: 18, height: 18, left: 2, transform: on ? "translateX(18px)" : "none" }} />
      </button>
      <span className="flex flex-col gap-0.5 min-w-0">
        <span className="text-sm font-medium flex items-center gap-1.5" style={{ color: "var(--adm-text)", ...font }}>
          <span style={{ color }}>{icon}</span>{label}
        </span>
        <span className="text-xs" style={labelStyle}>{hint}</span>
      </span>
    </label>
  )
}

/** E'lon yaratish va tahrirlash — bitta forma. Boshqa e'longa o'tganda
    chaqiruvchi `key` beradi, shunda maydonlar yangidan to'ladi. */
export function AnnouncementForm({ editing, onSaved, onCancel }: {
  editing: AdminAnnouncement | null
  onSaved: () => void
  onCancel: () => void
}) {
  const { t } = useLanguage()
  const [title, setTitle] = useState(editing?.title ?? "")
  const [message, setMessage] = useState(editing?.message ?? "")
  const [audience, setAudience] = useState<AnnouncementAudience>(editing?.audience ?? "all")
  // Faqat xodimlarga e'londa: javob yozmaguncha yopilmaydi
  const [requireReply, setRequireReply] = useState(!!editing?.requireReply)
  // Talabalar / hammaga: javob maydoni chiqadi, lekin yozish ixtiyoriy
  const [allowReply, setAllowReply] = useState(!!editing?.allowReply)
  const [linkUrl, setLinkUrl] = useState(editing?.linkUrl ?? "")
  const [linkOpen, setLinkOpen] = useState(!!editing?.linkUrl)
  const [isImportant, setIsImportant] = useState(!!editing?.isImportant)
  const [notify, setNotify] = useState(!!editing?.notify)
  const [scheduled, setScheduled] = useState(!!(editing?.startsAt || editing?.endsAt))
  const [startsAt, setStartsAt] = useState(editing?.startsAt ? toLocalInput(editing.startsAt) : "")
  const [endsAt, setEndsAt] = useState(editing?.endsAt ? toLocalInput(editing.endsAt) : "")
  const [file, setFile] = useState<File | null>(null)
  const [removeFile, setRemoveFile] = useState(false)
  const [resurface, setResurface] = useState(false)
  const [progress, setProgress] = useState<number | null>(null)
  const [busy, setBusy] = useState<"save" | "draft" | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [error, setError] = useState("")
  const fileInputRef = useRef<HTMLInputElement>(null)
  const messageRef = useRef<HTMLTextAreaElement>(null)

  const keptFile = editing?.file && !removeFile && !file ? editing.file : null
  const publishing = !editing || editing.isDraft
  // Ochilish vaqti kelajakda — tugma "Rejaga qo'yish" deb turadi
  const opensLater = scheduled && !!startsAt && new Date(startsAt) > new Date()

  /** Belgilangan matnni belgilar bilan o'raydi (yana bosilsa — olib tashlaydi).
      Bir necha qator belgilansa — har biri alohida; chetdagi bo'shliq tashqarida qoladi */
  function wrap(mark: string) {
    const el = messageRef.current
    if (!el) return
    const raw = message.slice(el.selectionStart, el.selectionEnd)
    const from = el.selectionStart + (raw.length - raw.trimStart().length)
    const to = Math.max(from, el.selectionEnd - (raw.length - raw.trimEnd().length))
    const picked = message.slice(from, to)
    const before = message.slice(0, from), after = message.slice(to)
    // "**" ichida "*" bosilsa — qalinlik buzilmaydi, ustiga qiya qo'shiladi
    const inBold = mark === "*" && before.endsWith("**") && !before.endsWith("***")
    const inside = !inBold && before.endsWith(mark) && after.startsWith(mark)
    const body = inside ? picked : picked.split("\n").map(line => (line.trim() || !picked ? mark + line + mark : line)).join("\n")
    setMessage(inside ? before.slice(0, -mark.length) + body + after.slice(mark.length) : before + body + after)
    const start = inside ? from - mark.length : picked.includes("\n") ? from : from + mark.length
    const end = start + (picked.includes("\n") ? body.length : picked.length)
    requestAnimationFrame(() => { el.focus(); el.setSelectionRange(start, end) })
  }

  function validate(asDraft: boolean): string | null {
    if (!title.trim() && !message.trim() && !file && !keptFile) return t("adminElonlar.validationMsg")
    if (!scheduled || asDraft) return null
    if (!startsAt && !endsAt) return t("adminElonlar.scheduleEmpty")
    if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) return t("adminElonlar.scheduleOrder")
    if (endsAt && new Date(endsAt) <= new Date()) return t("adminElonlar.schedulePast")
    return null
  }

  function pickFile(next: File | null) {
    setFile(next)
    if (!next && fileInputRef.current) fileInputRef.current.value = ""
  }

  async function submit(asDraft: boolean) {
    const problem = validate(asDraft)
    setError(problem ?? "")
    if (problem) return
    setBusy(asDraft ? "draft" : "save")
    setDone(null)
    const body: AnnouncementInput = {
      title: title.trim() || null,
      message: message.trim() || null,
      audience,
      requireReply: audience === "employee" && requireReply,
      allowReply: audience !== "employee" && allowReply,
      linkUrl: linkUrl.trim() || null,
      isImportant,
      notify,
      startsAt: scheduled && startsAt ? fromLocalInput(startsAt) : null,
      endsAt: scheduled && endsAt ? fromLocalInput(endsAt) : null,
    }
    try {
      if (editing) {
        if (file) { setProgress(0); await adminApi.replaceAnnouncementFile(editing.id, file, setProgress) }
        await adminApi.updateAnnouncement(editing.id, {
          ...body,
          ...(editing.isDraft || asDraft ? { isDraft: asDraft } : {}),
          ...(removeFile && !file ? { removeFile: true } : {}),
          ...(resurface ? { resurface: true } : {}),
        })
      } else if (file) {
        setProgress(0)
        // Uzun matn yuklash manziliga (URL) sig'maydi: avval fayl, keyin matn
        const long = (body.message ?? "").length > 500
        const created = await adminApi.uploadAnnouncement(file, long ? { ...body, message: null, isDraft: true } : { ...body, isDraft: asDraft }, setProgress)
        if (long) {
          try {
            await adminApi.updateAnnouncement(created.data.id, { message: body.message, isDraft: asDraft })
          } catch (err) {
            await adminApi.deleteAnnouncement(created.data.id).catch(() => {})
            throw err
          }
        }
      } else {
        await adminApi.createAnnouncement({ ...body, isDraft: asDraft })
      }
      if (!editing) {
        setTitle(""); setMessage(""); setAudience("all"); setRequireReply(false); setAllowReply(false)
        setLinkUrl(""); setLinkOpen(false); setIsImportant(false); setNotify(false)
        setScheduled(false); setStartsAt(""); setEndsAt(""); pickFile(null)
        setDone(asDraft ? t("adminElonlar.draftSaved") : t("adminElonlar.createdMsg"))
        setTimeout(() => setDone(null), 3000)
      }
      onSaved()
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t("common.saveError"))
    } finally {
      setBusy(null)
      setProgress(null)
    }
  }

  const tool = "w-8 h-8 rounded-[6px] flex items-center justify-center hover:bg-[rgba(37,99,235,0.12)] transition-colors"
  const softBtn = "flex items-center gap-2 text-sm font-medium px-4 py-2.5 rounded-[8px]"

  return (
    <div className="bg-white rounded-[12px] p-4 sm:p-6 flex flex-col gap-4"
      style={{
        border: editing ? "1.5px solid #2563eb" : "1px solid var(--adm-border)",
        boxShadow: editing ? "0 0 0 4px rgba(37,99,235,0.1)" : "0 0 6px rgba(1,41,112,0.04)",
      }}>
      {editing && (
        <div className="flex items-center gap-2.5">
          <Pencil className="w-4 h-4 shrink-0" style={{ color: "var(--adm-accent)" }} />
          <span className="flex-1 text-sm font-semibold" style={{ color: "var(--adm-text)", ...font }}>{t("adminElonlar.editTitle")}</span>
          <button type="button" onClick={onCancel} aria-label={t("common.cancel")} className="p-1 rounded-full hover:bg-[rgba(37,99,235,0.12)]">
            <X className="w-4 h-4" style={{ color: "var(--adm-muted)" }} />
          </button>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor="elon-title" className="text-xs font-medium" style={labelStyle}>{t("adminElonlar.titleLabel")}</label>
        <input id="elon-title" value={title} onChange={e => setTitle(e.target.value)} placeholder={t("adminElonlar.titlePlaceholder")}
          className="w-full px-3 py-2.5 rounded-[5px] text-sm outline-none" style={inputStyle} />
      </div>

      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-2">
          <label htmlFor="elon-message" className="text-xs font-medium" style={labelStyle}>{t("adminElonlar.messageLabel")}</label>
          <div className="flex items-center" style={{ color: "var(--adm-muted)" }}>
            {([["**", Bold, "bold"], ["*", Italic, "italic"], ["`", Code, "code"]] as const).map(([mark, Icon, key]) => (
              <button key={key} type="button" className={tool} title={t(`adminElonlar.${key}`)} aria-label={t(`adminElonlar.${key}`)}
                onMouseDown={e => e.preventDefault()} onClick={() => wrap(mark)}>
                <Icon className="w-4 h-4" />
              </button>
            ))}
          </div>
        </div>
        <textarea id="elon-message" ref={messageRef} value={message} onChange={e => setMessage(e.target.value)}
          placeholder={t("adminElonlar.messagePlaceholder")} rows={editing ? 8 : 5}
          className="w-full px-3 py-2.5 rounded-[5px] text-sm outline-none resize-y" style={{ ...inputStyle, minHeight: 96, maxHeight: "50vh" }} />
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-xs font-medium" style={labelStyle}>{t("adminElonlar.audienceLabel")}</span>
        <div className="flex flex-wrap gap-2">
          {AUDIENCES.map(opt => {
            const active = audience === opt.value
            const color = audienceColor(opt.value)
            return (
              <button key={opt.value} type="button" aria-pressed={active} onClick={() => setAudience(opt.value)}
                className="px-4 py-2 rounded-full text-xs font-semibold transition-colors"
                style={{
                  backgroundColor: active ? color : `color-mix(in srgb, ${color} 12%, transparent)`,
                  color: active ? "#fff" : `color-mix(in srgb, ${color} 72%, var(--adm-text))`,
                  ...font,
                }}>
                {t(opt.labelKey)}
              </button>
            )
          })}
        </div>
      </div>

      {audience === "employee" && (
        <SwitchRow icon={<Send className="w-3.5 h-3.5" />} color="#7c3aed" on={requireReply} onChange={setRequireReply}
          label={t("adminElonlar.requireReply")} hint={t("adminElonlar.requireReplyHint")} />
      )}
      {audience !== "employee" && (
        <SwitchRow icon={<Send className="w-3.5 h-3.5" />} color="#0e58a8" on={allowReply} onChange={setAllowReply}
          label={t("adminElonlar.allowReply")} hint={t("adminElonlar.allowReplyHint")} />
      )}

      {/* Fayl va havola */}
      <div className="flex flex-col gap-2.5">
        <input ref={fileInputRef} type="file" className="hidden" onChange={e => pickFile(e.target.files?.[0] ?? null)} />
        {(file || keptFile) && (
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-[8px]" style={{ border: "1px solid var(--adm-border)" }}>
            <Paperclip className="w-4 h-4 shrink-0" style={{ color: "var(--adm-accent)" }} />
            <div className="min-w-0 flex-1">
              <div className="text-sm truncate" style={{ color: "var(--adm-text)", ...font }}>{file?.name ?? keptFile?.originalName}</div>
              <div className="text-xs" style={labelStyle}>{formatSize(file?.size ?? keptFile?.size ?? 0)}</div>
            </div>
            <button type="button" onClick={() => fileInputRef.current?.click()} className="text-xs font-semibold px-2 py-1 rounded-[6px]" style={{ color: "var(--adm-accent)", ...font }}>
              {t("adminElonlar.fileReplaceBtn")}
            </button>
            <button type="button" aria-label={t("adminElonlar.fileRemoveBtn")} title={t("adminElonlar.fileRemoveBtn")}
              onClick={() => (file ? pickFile(null) : setRemoveFile(true))} className="p-1 rounded-full hover:bg-[rgba(220,38,38,0.12)] shrink-0">
              <X className="w-4 h-4" style={{ color: "var(--adm-muted)" }} />
            </button>
          </div>
        )}
        {linkOpen && (
          <div className="flex items-center gap-2 px-3 rounded-[8px]" style={{ border: "1px solid var(--adm-border-strong)" }}>
            <Link2 className="w-4 h-4 shrink-0" style={{ color: "var(--adm-accent)" }} />
            <input value={linkUrl} onChange={e => setLinkUrl(e.target.value)} inputMode="url" placeholder="https://..."
              aria-label={t("adminElonlar.linkAdd")} className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none" style={{ color: "var(--adm-text)", ...font }} />
            <button type="button" aria-label={t("adminElonlar.fileRemoveBtn")} onClick={() => { setLinkUrl(""); setLinkOpen(false) }}
              className="p-1 rounded-full hover:bg-[rgba(220,38,38,0.12)] shrink-0">
              <X className="w-4 h-4" style={{ color: "var(--adm-muted)" }} />
            </button>
          </div>
        )}
        {(!(file || keptFile) || !linkOpen) && (
          <div className="flex flex-wrap gap-2.5">
            {!(file || keptFile) && (
              <button type="button" onClick={() => fileInputRef.current?.click()} className={softBtn}
                style={{ backgroundColor: "rgba(37,99,235,0.1)", color: "var(--adm-accent)", ...font }}>
                <Paperclip className="w-4 h-4" />{t("adminElonlar.filePickBtn")}
              </button>
            )}
            {!linkOpen && (
              <button type="button" onClick={() => setLinkOpen(true)} className={softBtn}
                style={{ backgroundColor: "rgba(37,99,235,0.1)", color: "var(--adm-accent)", ...font }}>
                <Link2 className="w-4 h-4" />{t("adminElonlar.linkAdd")}
              </button>
            )}
          </div>
        )}
      </div>

      <div className="flex flex-col gap-3.5 pt-4" style={{ borderTop: "1px solid var(--adm-border)" }}>
        <SwitchRow icon={<CalendarClock className="w-3.5 h-3.5" />} color="#2563eb" on={scheduled} onChange={setScheduled}
          label={t("adminElonlar.schedule")} hint={t("adminElonlar.scheduleHint")} />
        {scheduled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {([["startsAt", startsAt, setStartsAt], ["endsAt", endsAt, setEndsAt]] as const).map(([key, value, set]) => (
              <div key={key} className="flex flex-col gap-1 min-w-0">
                <label htmlFor={`elon-${key}`} className="text-xs font-medium" style={labelStyle}>{t(`adminElonlar.${key}`)}</label>
                <input id={`elon-${key}`} type="datetime-local" value={value} onChange={e => set(e.target.value)}
                  min={key === "endsAt" ? startsAt || undefined : undefined}
                  className="w-full min-w-0 px-3 h-[42px] rounded-[5px] text-sm outline-none" style={inputStyle} />
                <span className="text-[11px]" style={labelStyle}>{value ? "" : t(`adminElonlar.${key}Empty`)}</span>
              </div>
            ))}
          </div>
        )}
        <SwitchRow icon={<Star className="w-3.5 h-3.5" />} color="#dc2626" on={isImportant} onChange={setIsImportant}
          label={t("adminElonlar.important")} hint={t("adminElonlar.importantHint")} />
        <SwitchRow icon={<Bell className="w-3.5 h-3.5" />} color="#0891b2" on={notify} onChange={setNotify}
          label={t("adminElonlar.notify")}
          hint={editing?.notifiedAt && notify ? t("adminElonlar.notifySent", { date: fmtDateTime(editing.notifiedAt) }) : t("adminElonlar.notifyHint")} />
        {editing && !editing.isDraft && (
          <SwitchRow icon={<RotateCcw className="w-3.5 h-3.5" />} color="#15803d" on={resurface} onChange={setResurface}
            label={t("adminElonlar.resurface")} hint={t("adminElonlar.resurfaceHint")} />
        )}
      </div>

      {progress !== null && (
        <div style={{ height: 6, backgroundColor: "rgba(37,99,235,0.15)", borderRadius: 3 }}>
          <div style={{ height: "100%", borderRadius: 3, backgroundColor: "#2563eb", width: `${progress}%`, transition: "width 0.2s" }} />
        </div>
      )}
      {error && <div role="alert" className="text-xs font-medium" style={{ color: "#dc2626", ...font }}>{error}</div>}

      <div className="flex flex-wrap gap-2.5">
        <button type="button" onClick={() => submit(false)} disabled={!!busy}
          className="flex items-center gap-2 text-sm font-semibold px-5 py-2.5 rounded-[8px] disabled:opacity-60 transition-colors"
          style={{ backgroundColor: done ? "#15803d" : "#0e58a8", color: "#fff", ...font }}>
          {busy === "save" ? <RefreshCw className="w-4 h-4 animate-spin" />
            : done ? <CheckCircle2 className="w-4 h-4" />
              : !publishing ? <Save className="w-4 h-4" />
                : opensLater ? <CalendarClock className="w-4 h-4" /> : <Send className="w-4 h-4" />}
          {busy === "save" ? t("common.saving")
            : done ?? (!publishing ? t("common.save") : opensLater ? t("adminElonlar.scheduleBtn") : t("adminElonlar.createBtn"))}
        </button>
        {publishing && (
          <button type="button" onClick={() => submit(true)} disabled={!!busy}
            className="adm-btn-outline flex items-center gap-2 text-sm font-semibold px-4 py-2.5 rounded-[8px] disabled:opacity-60" style={font}>
            {busy === "draft" ? <RefreshCw className="w-4 h-4 animate-spin" /> : <FilePen className="w-4 h-4" />}
            {t("adminElonlar.saveDraft")}
          </button>
        )}
        {editing && (
          <button type="button" onClick={onCancel} disabled={!!busy}
            className="text-sm font-medium px-4 py-2.5 rounded-[8px]" style={{ color: "var(--adm-muted)", ...font }}>
            {t("common.cancel")}
          </button>
        )}
      </div>
    </div>
  )
}
