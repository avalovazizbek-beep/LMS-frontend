"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import {
  AlertCircle, ArrowDownWideNarrow, CalendarClock, Clock, Eye, FileText, Image as ImageIcon, Link2, Megaphone,
  MessageSquareReply, Paperclip, Pencil, Radio, RefreshCw, Search, Send, Trash2, Video, X,
} from "lucide-react"
import { adminApi, type AdminAnnouncement, type AnnouncementReply } from "@/lib/api"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { Modal } from "@/components/ui/Modal"
import { FieldSelect, type CssVars } from "@/components/admin/AdminUi"
import { AnnouncementForm, AUDIENCES, audienceColor } from "@/components/admin/AnnouncementForm"
import { AnnouncementContent, formatSize } from "@/components/announcements/AnnouncementContent"
import { plainText } from "@/components/announcements/RichText"
import { fmtDateTime } from "@/components/surveys/surveyUi"

const font = { fontFamily: "var(--font-poppins)" } as const

type State = "live" | "scheduled" | "draft" | "ended" | "off"

const STATE: Record<State, { labelKey: string; color: string }> = {
  live: { labelKey: "adminElonlar.stateLive", color: "var(--adm-up)" },
  scheduled: { labelKey: "adminElonlar.stateScheduled", color: "var(--role-dean)" },
  draft: { labelKey: "adminElonlar.stateDraft", color: "var(--role-pending)" },
  ended: { labelKey: "adminElonlar.stateEnded", color: "var(--adm-muted)" },
  off: { labelKey: "adminElonlar.stateOff", color: "var(--adm-muted)" },
}

type Filter = "all" | "live" | "scheduled" | "draft" | "archive"
const FILTERS: { value: Filter; labelKey: string }[] = [
  { value: "all", labelKey: "adminElonlar.filterAll" },
  { value: "live", labelKey: "adminElonlar.stateLive" },
  { value: "scheduled", labelKey: "adminElonlar.stateScheduled" },
  { value: "draft", labelKey: "adminElonlar.stateDraft" },
  { value: "archive", labelKey: "adminElonlar.filterArchive" },
]

function stateOf(a: AdminAnnouncement, now: number): State {
  if (a.isDraft) return "draft"
  if (a.endsAt && new Date(a.endsAt).getTime() <= now) return "ended"
  if (!a.isActive) return "off"
  if (a.startsAt && new Date(a.startsAt).getTime() > now) return "scheduled"
  return "live"
}

/** Arxiv — muddati tugagan va o'chirib qo'yilganlar */
function matches(filter: Filter, state: State) {
  return filter === "all" || filter === state || (filter === "archive" && (state === "ended" || state === "off"))
}

const fold = (v: string) => v.toLowerCase().replace(/[‘’ʻʼ`´']/g, "'")

function MediaIcon({ a }: { a: AdminAnnouncement }) {
  if (!a.file) return <Megaphone className="w-5 h-5" />
  if (a.file.mediaKind === "video") return <Video className="w-5 h-5" />
  return a.file.mediaKind === "image" ? <ImageIcon className="w-5 h-5" /> : <FileText className="w-5 h-5" />
}

function Pill({ color, children }: { color: string; children: React.ReactNode }) {
  return <span className="adm-pill" style={{ "--c": color, fontSize: 11, padding: "2px 9px", ...font } as CssVars}>{children}</span>
}

/* ── "Javoblar" bo'limi: javob talab qilingan e'lonni tanlab,
   yozilgan javoblarni ko'rish ─────────────────────────────────────────── */
function RepliesPanel({ items, selectedId, onSelect }: {
  items: AdminAnnouncement[]
  selectedId: number | null
  onSelect: (id: number) => void
}) {
  const { t, locale } = useLanguage()
  const [replies, setReplies] = useState<AnnouncementReply[] | null>(null)
  const [loading, setLoading] = useState(false)
  const withReplies = items.filter(a => a.requireReply || a.allowReply || (a.replyCount ?? 0) > 0)

  useEffect(() => {
    if (selectedId == null) return
    let cancelled = false
    setLoading(true)
    adminApi.announcementReplies(selectedId)
      .then(res => { if (!cancelled) setReplies(res.data ?? []) })
      .catch(() => { if (!cancelled) setReplies([]) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [selectedId])

  if (withReplies.length === 0) {
    return (
      <div className="text-center text-sm py-12 bg-white rounded-[12px]" style={{ color: "var(--adm-muted)", border: "1px solid var(--adm-border)", ...font }}>
        {t("adminElonlar.noReplyAnnouncements")}
      </div>
    )
  }

  const selected = withReplies.find(a => a.id === selectedId) ?? null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        <label className="text-xs font-medium" style={{ color: "var(--adm-muted)", ...font }}>
          {t("adminElonlar.pickAnnouncement")}
        </label>
        <select
          value={selectedId ?? ""}
          onChange={e => e.target.value && onSelect(Number(e.target.value))}
          className="w-full px-3 py-2.5 rounded-[8px] text-sm outline-none bg-white"
          style={{ border: "1px solid var(--adm-border-strong)", color: "var(--adm-text)", ...font }}
        >
          <option value="">{t("common.select")}</option>
          {withReplies.map(a => (
            <option key={a.id} value={a.id}>
              {(a.title || plainText(a.message ?? "").slice(0, 60) || t("adminElonlar.untitled"))} — {t("adminElonlar.repliesCount", { n: a.replyCount ?? 0 })}
            </option>
          ))}
        </select>
      </div>

      {selected && (
        <div className="bg-white rounded-[12px] overflow-hidden" style={{ border: "1px solid var(--adm-border)" }}>
          <div className="px-5 py-3 text-sm font-semibold" style={{ color: "var(--adm-text)", borderBottom: "1px solid var(--adm-border)", ...font }}>
            {selected.title || t("adminElonlar.untitled")}
            {replies && <span className="ml-2 text-xs font-medium" style={{ color: "var(--adm-muted)" }}>{t("adminElonlar.repliesCount", { n: replies.length })}</span>}
          </div>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <RefreshCw className="w-5 h-5 animate-spin" style={{ color: "var(--adm-accent)" }} />
            </div>
          ) : !replies || replies.length === 0 ? (
            <div className="text-center text-sm py-10" style={{ color: "var(--adm-muted)", ...font }}>
              {t("adminElonlar.noReplies")}
            </div>
          ) : (
            replies.map(r => (
              <div key={r.id} className="px-5 py-3.5" style={{ borderBottom: "1px solid var(--adm-border)" }}>
                <div className="flex items-center justify-between gap-3 flex-wrap">
                  <span className="text-sm font-medium" style={{ color: "var(--adm-text)", ...font }}>
                    {r.fullName || t("adminElonlar.unknownUser")}
                  </span>
                  <span className="text-[11px]" style={{ color: "var(--adm-muted)", ...font }}>
                    {new Date(r.createdAt).toLocaleString(locale, { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })}
                  </span>
                </div>
                <p className="text-sm mt-1 whitespace-pre-wrap break-words" style={{ color: "var(--adm-text-2)", ...font }}>{r.body}</p>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}

/* ── Ro'yxatdagi bitta e'lon ───────────────────────────────────────── */
function AnnouncementRow({ a, state, active, onView, onEdit, onToggle, onDelete, onReplies }: {
  a: AdminAnnouncement
  state: State
  /** Hozir chapda tahrirlanmoqda */
  active: boolean
  onView: () => void
  onEdit: () => void
  onToggle: () => void
  onDelete: () => void
  onReplies: () => void
}) {
  const { t } = useLanguage()
  const iconBtn = "p-2 rounded-[8px] transition-colors hover:bg-[color-mix(in_srgb,var(--adm-accent)_12%,transparent)]"
  const StateIcon = state === "live" ? Radio : state === "scheduled" ? CalendarClock : state === "draft" ? Pencil : Clock

  return (
    <div className="bg-white rounded-[12px] p-4 sm:p-5 flex items-start gap-3 sm:gap-4"
      style={{
        border: active ? "1.5px solid var(--adm-accent)" : "1px solid var(--adm-border)",
        boxShadow: "0px 0px 6px rgba(1,41,112,0.04)",
        opacity: state === "ended" || state === "off" ? 0.82 : 1,
      }}>
      <div className="adm-icon-soft hidden sm:flex w-11 h-11 rounded-[10px] items-center justify-center shrink-0"
        style={{ "--c": a.isImportant ? "var(--role-admin)" : "var(--adm-accent)" } as CssVars}>
        <MediaIcon a={a} />
      </div>

      <div className="min-w-0 flex-1 flex flex-col gap-1.5">
        <div className="flex items-start gap-3">
          <button type="button" onClick={onView} className="min-w-0 flex-1 text-left text-[15px] font-semibold leading-snug break-words hover:underline underline-offset-2"
            style={{ color: "var(--adm-text)", ...font }}>
            {a.title || plainText(a.message ?? "").slice(0, 80) || a.file?.originalName || t("adminElonlar.untitled")}
          </button>
          {a.isDraft ? (
            <button type="button" onClick={onToggle}
              className="adm-btn-outline flex items-center gap-1.5 shrink-0 text-xs font-semibold px-3 py-1.5 rounded-[8px]" style={font}>
              <Send className="w-3.5 h-3.5" />{t("adminElonlar.createBtn")}
            </button>
          ) : (
            <button type="button" role="switch" aria-checked={a.isActive} onClick={onToggle}
              className="relative rounded-full transition-colors shrink-0 mt-0.5"
              style={{ backgroundColor: a.isActive ? "#0e58a8" : "#c3d3e8", height: 22, width: 40 }}
              aria-label={a.isActive ? t("adminElonlar.activeLabel") : t("adminElonlar.inactiveLabel")}
              title={a.isActive ? t("adminElonlar.activeLabel") : t("adminElonlar.inactiveLabel")}>
              <span className="absolute top-0.5 rounded-full bg-[#fff] transition-transform"
                style={{ width: 18, height: 18, left: 2, transform: a.isActive ? "translateX(18px)" : "none" }} />
            </button>
          )}
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          <Pill color={STATE[state].color}><StateIcon className="w-3 h-3" />{t(STATE[state].labelKey)}</Pill>
          {a.isImportant && <Pill color="var(--role-admin)"><AlertCircle className="w-3 h-3" />{t("announcement.important")}</Pill>}
          <Pill color={`color-mix(in srgb, ${audienceColor(a.audience)} 75%, var(--adm-text))`}>
            {t(AUDIENCES.find(o => o.value === a.audience)?.labelKey ?? "adminElonlar.audienceAll")}
          </Pill>
          {a.requireReply && <Pill color="var(--role-dean)">{t("adminElonlar.requireReplyBadge")}</Pill>}
          {a.allowReply && <Pill color="var(--adm-accent)">{t("adminElonlar.allowReplyBadge")}</Pill>}
        </div>

        {a.title && a.message && (
          <p className="text-[13px] leading-snug line-clamp-2 break-words text-[var(--adm-text-2)]" style={font}>{plainText(a.message)}</p>
        )}

        {(a.startsAt || a.endsAt) && (
          <div className="flex items-center gap-x-3 gap-y-0.5 flex-wrap text-xs font-medium text-[var(--adm-text-2)]" style={font}>
            <CalendarClock className="w-3.5 h-3.5 shrink-0" style={{ color: STATE[state].color }} />
            {a.startsAt && <span>{t("adminElonlar.startsAt")}: {fmtDateTime(a.startsAt)}</span>}
            {a.endsAt && <span>{t("adminElonlar.endsAt")}: {fmtDateTime(a.endsAt)}</span>}
          </div>
        )}

        <div className="flex items-end justify-between gap-x-4 gap-y-1 flex-wrap">
          <div className="flex items-center gap-x-3.5 gap-y-1 flex-wrap text-xs min-w-0 text-[var(--adm-muted)]" style={font}>
            <span className="flex items-center gap-1" title={t("adminElonlar.createdAt")}><Clock className="w-3.5 h-3.5" />{fmtDateTime(a.createdAt)}</span>
            <span className="flex items-center gap-1" title={t("adminElonlar.viewsHint")}><Eye className="w-3.5 h-3.5" />{t("adminElonlar.viewsCount", { n: a.viewCount ?? 0 })}</span>
            {a.file && (
              <span className="flex items-center gap-1 min-w-0" title={a.file.originalName}>
                <Paperclip className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate max-w-[180px]">{a.file.originalName}</span>
                <span className="shrink-0">· {formatSize(a.file.size)}</span>
              </span>
            )}
            {a.linkUrl && <span className="flex items-center gap-1" title={a.linkUrl}><Link2 className="w-3.5 h-3.5" />{t("adminElonlar.link")}</span>}
            {a.createdByName && <span className="truncate max-w-[220px]">{a.createdByName}</span>}
          </div>

          <div className="flex items-center gap-0.5 ml-auto">
            {(a.requireReply || a.allowReply) && (
              <button type="button" onClick={onReplies}
                className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1.5 mr-1 rounded-[6px]"
                style={{ backgroundColor: "color-mix(in srgb, var(--role-dean) 12%, transparent)", color: "var(--role-dean)", ...font }}>
                <MessageSquareReply className="w-3.5 h-3.5" />
                {t("adminElonlar.repliesBtn", { n: a.replyCount ?? 0 })}
              </button>
            )}
            <button type="button" onClick={onView} className={iconBtn} title={t("adminElonlar.viewBtn")} aria-label={t("adminElonlar.viewBtn")}>
              <Eye className="w-[18px] h-[18px] text-[var(--adm-accent)]" />
            </button>
            <button type="button" onClick={onEdit} className={iconBtn} title={t("common.edit")} aria-label={t("common.edit")}>
              <Pencil className="w-[17px] h-[17px] text-[var(--adm-accent)]" />
            </button>
            <button type="button" onClick={onDelete} className="p-2 rounded-[8px] hover:bg-[rgba(220,38,38,0.12)] transition-colors"
              title={t("adminElonlar.deleteBtn")} aria-label={t("adminElonlar.deleteBtn")}>
              <Trash2 className="w-[17px] h-[17px] text-[var(--role-admin)]" />
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default function AdminElonlar() {
  const { t } = useLanguage()
  const [items, setItems] = useState<AdminAnnouncement[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState(false)
  // Rejadagi e'lon vaqti kelganda belgisi o'zi almashsin
  const [now, setNow] = useState(() => Date.now())

  const [tab, setTab] = useState<"list" | "replies">("list")
  const [replyTargetId, setReplyTargetId] = useState<number | null>(null)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [viewingId, setViewingId] = useState<number | null>(null)
  const [confirmDeleteId, setConfirmDeleteId] = useState<number | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [query, setQuery] = useState("")
  const [filter, setFilter] = useState<Filter>("all")
  const [sort, setSort] = useState("new")
  const formRef = useRef<HTMLDivElement>(null)

  function load() {
    setLoading(true)
    return adminApi.announcements()
      .then(res => { setItems(res.data ?? []); setNow(Date.now()); setLoadError(false) })
      .catch(() => setLoadError(true))
      .finally(() => setLoading(false))
  }

  useEffect(() => {
    load()
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => clearInterval(timer)
  }, [])

  // Ko'rish oynasi Esc bilan ham yopiladi
  useEffect(() => {
    if (viewingId == null) return
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setViewingId(null) }
    document.addEventListener("keydown", onKey)
    return () => document.removeEventListener("keydown", onKey)
  }, [viewingId])

  const rows = useMemo(() => items.map(a => ({ a, state: stateOf(a, now) })), [items, now])
  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map(f => [f.value, rows.filter(r => matches(f.value, r.state)).length])) as Record<Filter, number>,
    [rows]
  )
  const visible = useMemo(() => {
    const q = fold(query.trim())
    return rows
      .filter(({ a, state }) => matches(filter, state)
        && (!q || fold([a.title, a.message, a.file?.originalName, a.createdByName].filter(Boolean).join(" ")).includes(q)))
      .sort((x, y) => sort === "views"
        ? (y.a.viewCount ?? 0) - (x.a.viewCount ?? 0)
        : (new Date(y.a.createdAt).getTime() - new Date(x.a.createdAt).getTime()) * (sort === "old" ? -1 : 1))
  }, [rows, query, filter, sort])

  const editing = items.find(a => a.id === editingId) ?? null
  const viewing = rows.find(r => r.a.id === viewingId) ?? null

  function startEdit(id: number) {
    setViewingId(null)
    setTab("list")
    setEditingId(id)
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }))
  }

  async function handleToggle(a: AdminAnnouncement) {
    setItems(prev => prev.map(x => (x.id === a.id ? { ...x, isActive: !x.isActive, isDraft: x.isActive && x.isDraft } : x)))
    try {
      await adminApi.toggleAnnouncement(a.id)
    } catch {
      load()
    }
  }

  async function handleDelete() {
    if (confirmDeleteId == null) return
    setDeleting(true)
    try {
      await adminApi.deleteAnnouncement(confirmDeleteId)
      setItems(prev => prev.filter(a => a.id !== confirmDeleteId))
      if (editingId === confirmDeleteId) setEditingId(null)
      setConfirmDeleteId(null)
    } catch {
      /* error shown by api layer */
    } finally {
      setDeleting(false)
    }
  }

  const stats = [
    { labelKey: "adminElonlar.statTotal", value: items.length, icon: Megaphone, color: "var(--adm-accent)" },
    { labelKey: "adminElonlar.statLive", value: counts.live, icon: Radio, color: "var(--adm-up)" },
    { labelKey: "adminElonlar.statViews", value: items.reduce((sum, a) => sum + (a.viewCount ?? 0), 0), icon: Eye, color: "var(--role-prorector)" },
    { labelKey: "adminElonlar.statReplies", value: items.reduce((sum, a) => sum + (a.replyCount ?? 0), 0), icon: MessageSquareReply, color: "var(--role-dean)" },
  ]

  return (
    <div className="flex flex-col gap-6 p-4 sm:p-8">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h1 className="text-[28px] font-semibold flex items-center gap-2.5" style={{ color: "var(--adm-text)", ...font }}>
            <Megaphone className="w-6 h-6 text-[var(--adm-accent)]" />
            {t("adminElonlar.pageTitle")}
          </h1>
          <p className="text-sm mt-1" style={{ color: "var(--adm-muted)", ...font }}>
            {t("adminElonlar.pageSubtitle")}
          </p>
        </div>
        <button onClick={load} disabled={loading} aria-label={t("adminSozlamalar.refresh")}
          className="adm-btn-outline flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-[8px] shrink-0" style={font}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {stats.map(({ labelKey, value, icon: Icon, color }) => (
          <div key={labelKey} className="adm-card flex items-center gap-3 sm:gap-4 p-3.5 sm:p-5">
            <span className="adm-icon-soft flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-[12px]" style={{ "--c": color } as CssVars}>
              <Icon className="w-5 h-5 sm:w-6 sm:h-6" />
            </span>
            <div className="min-w-0">
              <div className="text-xs sm:text-[13px] leading-tight text-[var(--adm-muted)]" style={font}>{t(labelKey)}</div>
              <div className="text-xl sm:text-2xl font-bold leading-tight tabular-nums text-[var(--adm-text)]" style={font}>
                {loading && !items.length ? "—" : value.toLocaleString("ru-RU")}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Tablar: e'lonlar / javoblar */}
      <div className="flex gap-1 border-b" style={{ borderColor: "var(--adm-border-strong)" }}>
        {(["list", "replies"] as const).map(key => (
          <button key={key} type="button" onClick={() => setTab(key)}
            className="px-4 py-2.5 text-sm font-medium relative transition-colors"
            style={{ color: tab === key ? "var(--adm-accent)" : "var(--adm-muted)", ...font }}>
            {key === "list" ? t("adminElonlar.tabList") : t("adminElonlar.tabReplies")}
            {tab === key && <span className="absolute bottom-0 left-0 right-0 h-0.5 rounded-full" style={{ backgroundColor: "var(--adm-accent)" }} />}
          </button>
        ))}
      </div>

      {tab === "replies" ? (
        <RepliesPanel items={items} selectedId={replyTargetId} onSelect={setReplyTargetId} />
      ) : (
        // Keng ekranda: chapda forma, o'ngda ro'yxat
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)] gap-6 items-start">
          <div ref={formRef} className="scroll-mt-24 min-w-0">
            <AnnouncementForm key={editing ? `edit-${editing.id}` : "new"} editing={editing}
              onCancel={() => setEditingId(null)}
              onSaved={() => { setEditingId(null); load() }} />
          </div>

          <div className="flex flex-col gap-3 min-w-0">
            <div className="text-sm font-semibold" style={{ color: "var(--adm-text)", ...font }}>{t("adminElonlar.listTitle")}</div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <label className="adm-input flex h-11 flex-1 items-center gap-2.5 rounded-[10px] px-3">
                <Search className="w-4 h-4 shrink-0 text-[var(--adm-muted)]" />
                <input value={query} onChange={e => setQuery(e.target.value)} placeholder={t("adminElonlar.searchPlaceholder")}
                  className="min-w-0 flex-1 bg-transparent text-sm outline-none" style={font} />
                {query && (
                  <button type="button" onClick={() => setQuery("")} aria-label={t("common.cancel")}><X className="w-4 h-4 text-[var(--adm-muted)]" /></button>
                )}
              </label>
              <div className="adm-input flex h-11 items-center gap-2.5 rounded-[10px] px-3 sm:w-[210px]">
                <ArrowDownWideNarrow className="w-4 h-4 shrink-0 text-[var(--adm-muted)]" />
                <div className="min-w-0 flex-1">
                  <FieldSelect value={sort} onChange={setSort}>
                    <option value="new">{t("adminElonlar.sortNew")}</option>
                    <option value="old">{t("adminElonlar.sortOld")}</option>
                    <option value="views">{t("adminElonlar.sortViews")}</option>
                  </FieldSelect>
                </div>
              </div>
            </div>

            <div className="flex gap-2 flex-wrap">
              {FILTERS.map(f => (
                <button key={f.value} type="button" data-active={filter === f.value} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}
                  className="adm-chip flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-semibold" style={font}>
                  {t(f.labelKey)}<span className="opacity-70 tabular-nums">{counts[f.value]}</span>
                </button>
              ))}
            </div>

            {loading && !items.length ? (
              <div className="flex items-center justify-center py-16">
                <RefreshCw className="w-5 h-5 animate-spin text-[var(--adm-accent)]" />
              </div>
            ) : visible.length === 0 ? (
              <div className="text-center text-sm py-12 bg-white rounded-[12px]" style={{ color: "var(--adm-muted)", border: "1px solid var(--adm-border)", ...font }}>
                {loadError ? t("common.error") : items.length ? t("adminElonlar.nothingFound") : t("adminElonlar.emptyState")}
              </div>
            ) : visible.map(({ a, state }) => (
              <AnnouncementRow key={a.id} a={a} state={state} active={a.id === editingId}
                onView={() => setViewingId(a.id)} onEdit={() => startEdit(a.id)} onToggle={() => handleToggle(a)}
                onDelete={() => setConfirmDeleteId(a.id)}
                onReplies={() => { setReplyTargetId(a.id); setTab("replies") }} />
            ))}
          </div>
        </div>
      )}

      {/* Ko'rish — foydalanuvchi ekranidagi ko'rinishda */}
      {viewing && (
        <div className="fixed inset-0 z-[5000] flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={t("adminElonlar.viewBtn")}
          style={{ backgroundColor: "rgba(1,41,112,0.6)", backdropFilter: "blur(4px)" }} onClick={() => setViewingId(null)}>
          <div className="w-full max-w-lg rounded-[14px] bg-white shadow-2xl overflow-hidden flex flex-col max-h-[90vh]" onClick={e => e.stopPropagation()}>
            <div className="flex items-center gap-2 px-5 py-3 shrink-0" style={{ borderBottom: "1px solid var(--adm-border)" }}>
              <Pill color={STATE[viewing.state].color}>{t(STATE[viewing.state].labelKey)}</Pill>
              <span className="flex-1 text-xs truncate text-[var(--adm-muted)]" style={font}>{t("adminElonlar.viewHint")}</span>
              <button type="button" onClick={() => setViewingId(null)} aria-label={t("common.close")}
                className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-[color-mix(in_srgb,var(--adm-accent)_12%,transparent)]">
                <X className="w-4 h-4 text-[var(--adm-muted)]" />
              </button>
            </div>
            <div className="overflow-y-auto flex-1">
              <AnnouncementContent item={viewing.a} fileUrl={`${adminApi.announcementFileUrl(viewing.a.id)}&v=${encodeURIComponent(viewing.a.updatedAt)}`} />
            </div>
            <div className="flex items-center justify-end gap-3 px-5 py-3 shrink-0" style={{ borderTop: "1px solid var(--adm-border)" }}>
              <button type="button" onClick={() => startEdit(viewing.a.id)}
                className="adm-btn-outline flex items-center gap-2 px-4 py-2.5 rounded-[8px] text-sm font-semibold" style={font}>
                <Pencil className="w-4 h-4" />{t("common.edit")}
              </button>
              <button type="button" onClick={() => setViewingId(null)} className="px-5 py-2.5 rounded-[8px] text-sm font-semibold text-white"
                style={{ backgroundColor: "#0e58a8", ...font }}>
                {t("common.close")}
              </button>
            </div>
          </div>
        </div>
      )}

      <Modal open={confirmDeleteId != null} title={t("adminElonlar.deleteConfirmTitle")} onClose={() => setConfirmDeleteId(null)}>
        <p className="text-sm mb-5" style={{ color: "var(--adm-text-2)", ...font }}>
          {t("adminElonlar.deleteConfirmBody")}
        </p>
        <div className="flex gap-3 justify-end">
          <button onClick={() => setConfirmDeleteId(null)}
            className="h-[38px] px-4 rounded-[5px] text-sm transition-colors hover:bg-[#f6f9ff]"
            style={{ border: "1px solid var(--adm-border-strong)", color: "var(--adm-muted)", ...font }}>
            {t("common.cancel")}
          </button>
          <button onClick={handleDelete} disabled={deleting}
            className="h-[38px] px-5 rounded-[5px] text-sm text-white disabled:opacity-60 transition-opacity"
            style={{ backgroundColor: "#dc2626", ...font }}>
            {deleting ? t("adminElonlar.deletingLabel") : t("adminElonlar.deleteBtn")}
          </button>
        </div>
      </Modal>
    </div>
  )
}
