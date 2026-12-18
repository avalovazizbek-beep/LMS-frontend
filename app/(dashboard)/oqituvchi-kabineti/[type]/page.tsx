"use client"

import { useMemo, useState } from "react"
import { PlagAiBadge, PlagExtraDetails, usePlagAiPolling } from "@/components/teaching/PlagiarismExtras"
import Link from "next/link"
import { useParams, useSearchParams } from "next/navigation"
import {
  Plus, X, Trash2, Pencil, FileText, Lock, CheckCircle2, Clock, Users, Loader2, Download,
  Video, Link as LinkIcon, File as FileIcon, HelpCircle, Power, CalendarCheck, BarChart2, ArrowLeft, Upload,
  RefreshCw, ShieldAlert, ExternalLink, Copy, Search, Archive, RotateCcw, Send, Hourglass, XCircle,
} from "lucide-react"
import {
  teachingApi,
  hemisApi,
  hemisCalendarPlanPdfUrl,
  type TeacherContent,
  type TeacherGroup,
  type TeacherScheduleItem,
  type TeachingContentType,
  type TeachingSubmission,
  type ContentStatus,
  type ExamQuestion,
  type PlagiarismResult,
  type ReopenRequest,
  type ReopenStatus,
  reopenWindowOf,
  REOPEN_WINDOW_DAYS,
  ARCHIVE_AFTER_DAYS,
  SECOND_RETAKE_DAYS,
} from "@/lib/api"
import { useApi } from "@/hooks/useApi"
import { sortByName } from "@/lib/utils"
import { Loading, ApiError } from "@/components/ui/ApiState"
import { TaskFileCard } from "@/components/teaching/TaskFileCard"
import { SubjectBadge } from "@/components/teaching/SubjectBadge"
import { QuestionsModal } from "@/components/teaching/QuestionsModal"
import { ViolationChips } from "@/components/teaching/ViolationChips"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { GradeBudgetLine, useGradeBudget, budgetFree, oraliqPoints, LECTURE_PART, PRACTICE_PART, PART_TOTAL } from "@/components/teaching/GradeBudgetLine"
import { MUSTAQIL_CONTROL } from "@/lib/controlWork"

type TFunc = (key: string, params?: Record<string, string | number>) => string

interface TypeConfig {
  type: TeachingContentType
  title: string
  subtitle: string
  itemLabel: string
  hasFile: boolean
  gradable: boolean
  showMaterials: boolean
  hasDuration: boolean
  hasTrainingLoad: boolean
  hasActiveToggle: boolean
  readOnly?: boolean
  filterControlType?: string | null   // null = controlType yo'q itemlar, string = shu controlType
}

interface TypeConfigDef {
  type: TeachingContentType
  titleKey: string
  subtitleKey: string
  itemLabelKey: string
  hasFile: boolean
  gradable: boolean
  showMaterials: boolean
  hasDuration: boolean
  hasTrainingLoad: boolean
  hasActiveToggle: boolean
  readOnly?: boolean
  filterControlType?: string | null   // null = controlType yo'q itemlar, string = shu controlType
}

const TYPE_MAP: Record<string, TypeConfigDef> = {
  darslar: {
    type: "lesson",
    titleKey: "typeContentOq.types.darslar.title",
    subtitleKey: "typeContentOq.types.darslar.subtitle",
    itemLabelKey: "typeContentOq.types.darslar.itemLabel",
    hasFile: true, gradable: false, showMaterials: true, hasDuration: false,
    hasTrainingLoad: true, hasActiveToggle: true,
  },
  topshiriqlar: {
    type: "assignment",
    titleKey: "typeContentOq.types.topshiriqlar.title",
    subtitleKey: "typeContentOq.types.topshiriqlar.subtitle",
    itemLabelKey: "typeContentOq.types.topshiriqlar.itemLabel",
    hasFile: true, gradable: true, showMaterials: false, hasDuration: false,
    hasTrainingLoad: false, hasActiveToggle: true,
  },
  imtihonlar: {
    type: "exam",
    titleKey: "typeContentOq.types.imtihonlar.title",
    subtitleKey: "typeContentOq.types.imtihonlar.subtitle",
    itemLabelKey: "typeContentOq.types.imtihonlar.itemLabel",
    hasFile: true, gradable: true, showMaterials: false, hasDuration: true,
    hasTrainingLoad: false, hasActiveToggle: false,
    readOnly: true,
    filterControlType: null,       // controlType yo'q (oraliq emas) itemlar
  },
  "oraliq-nazorat": {
    type: "exam",
    titleKey: "typeContentOq.types.oraliqNazorat.title",
    subtitleKey: "typeContentOq.types.oraliqNazorat.subtitle",
    itemLabelKey: "typeContentOq.types.oraliqNazorat.itemLabel",
    hasFile: false, gradable: true, showMaterials: false, hasDuration: true,
    hasTrainingLoad: false, hasActiveToggle: true,
    filterControlType: "oraliq",   // faqat controlType="oraliq" itemlar
  },
  "yakuniy-nazorat": {
    type: "exam",
    titleKey: "typeContentOq.types.yakuniyNazorat.title",
    subtitleKey: "typeContentOq.types.yakuniyNazorat.subtitle",
    itemLabelKey: "typeContentOq.types.yakuniyNazorat.itemLabel",
    hasFile: false, gradable: true, showMaterials: false, hasDuration: true,
    hasTrainingLoad: false, hasActiveToggle: true,
    filterControlType: "yakuniy",   // faqat controlType="yakuniy" itemlar
  },
  mavzular: {
    type: "mavzu",
    titleKey: "typeContentOq.types.mavzular.title",
    subtitleKey: "typeContentOq.types.mavzular.subtitle",
    itemLabelKey: "typeContentOq.types.mavzular.itemLabel",
    hasFile: true, gradable: false, showMaterials: false, hasDuration: false,
    hasTrainingLoad: true, hasActiveToggle: true,
  },
  "kurs-topshiriqlar": {
    type: "kurs-topshiriq",
    titleKey: "typeContentOq.types.kursTopshiriqlar.title",
    subtitleKey: "typeContentOq.types.kursTopshiriqlar.subtitle",
    itemLabelKey: "typeContentOq.types.kursTopshiriqlar.itemLabel",
    hasFile: true, gradable: true, showMaterials: false, hasDuration: false,
    hasTrainingLoad: false, hasActiveToggle: true,
  },
  kalendar: {
    type: "kalendar",
    titleKey: "typeContentOq.types.kalendar.title",
    subtitleKey: "typeContentOq.types.kalendar.subtitle",
    itemLabelKey: "typeContentOq.types.kalendar.itemLabel",
    hasFile: true, gradable: false, showMaterials: false, hasDuration: false,
    hasTrainingLoad: false, hasActiveToggle: true,
  },
  malumotlar: {
    type: "malumot",
    titleKey: "typeContentOq.types.malumotlar.title",
    subtitleKey: "typeContentOq.types.malumotlar.subtitle",
    itemLabelKey: "typeContentOq.types.malumotlar.itemLabel",
    hasFile: true, gradable: false, showMaterials: false, hasDuration: false,
    hasTrainingLoad: false, hasActiveToggle: false,
  },
}

function getTypeConfig(t: TFunc, slug: string): TypeConfig | null {
  const def = TYPE_MAP[slug]
  if (!def) return null
  return {
    type: def.type,
    title: t(def.titleKey),
    subtitle: t(def.subtitleKey),
    itemLabel: t(def.itemLabelKey),
    hasFile: def.hasFile,
    gradable: def.gradable,
    showMaterials: def.showMaterials,
    hasDuration: def.hasDuration,
    hasTrainingLoad: def.hasTrainingLoad,
    hasActiveToggle: def.hasActiveToggle,
    readOnly: def.readOnly,
    filterControlType: def.filterControlType,
  }
}

const KIND_OPTIONS = [
  { value: "lecture", labelKey: "typeContentOq.kind.lecture" },
  { value: "presentation", labelKey: "typeContentOq.kind.presentation" },
  { value: "laboratory", labelKey: "typeContentOq.kind.laboratory" },
  { value: "video_lesson", labelKey: "typeContentOq.kind.videoLesson" },
  { value: "other", labelKey: "typeContentOq.kind.other" },
]

const STATUS_LABEL: Record<ContentStatus, { labelKey: string; color: string; bg: string; Icon: typeof Lock }> = {
  locked: { labelKey: "typeContentOq.status.locked", color: "#b91c1c", bg: "#fef2f2", Icon: Lock },
  open:   { labelKey: "typeContentOq.status.open",   color: "#15803d", bg: "#f0fdf4", Icon: CheckCircle2 },
  closed: { labelKey: "typeContentOq.status.closed", color: "#92400e", bg: "#fffbeb", Icon: Clock },
}

const inputCls =
  "w-full px-3 py-2.5 rounded-[8px] text-sm border border-[#d8e6f7] focus:border-[#0e58a8] focus:outline-none transition-colors"
const labelCls = "text-xs font-medium mb-1.5 block"

function toLocalParts(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: "", time: "" }
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return { date: "", time: "" }
  const pad = (n: number) => String(n).padStart(2, "0")
  return {
    date: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`,
    time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
  }
}

function combineToIso(date: string, time: string): string | null {
  if (!date || !time) return null
  const d = new Date(`${date}T${time}:00`)
  if (Number.isNaN(d.getTime())) return null
  return d.toISOString()
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {}
}

function recordId(value: unknown): string {
  const id = asRecord(value).id
  return typeof id === "string" || typeof id === "number" ? String(id) : ""
}

function textValue(value: unknown): string | null {
  return typeof value === "string" || typeof value === "number" ? String(value) : null
}

async function downloadFileWithAuth(url: string, filename: string, t: TFunc) {
  try {
    const res = await fetch(url)
    if (!res.ok) {
      const data = await res.json().catch(() => null)
      alert(data?.message || t("typeContentOq.hemis.downloadError"))
      return
    }
    const blob = await res.blob()
    const blobUrl = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = blobUrl
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    URL.revokeObjectURL(blobUrl)
  } catch (err) {
    alert(err instanceof Error ? err.message : t("typeContentOq.hemis.downloadError"))
  }
}

function recordLabel(...values: unknown[]): string {
  for (const value of values) {
    const record = asRecord(value)
    const label = record.name ?? record.title ?? record.code
    if (typeof label === "string" && label.trim()) return label.trim()
    if (typeof label === "number") return String(label)
  }
  return "-"
}

function academicYearStart() {
  const now = new Date()
  const year = now.getFullYear()
  return now.getMonth() >= 8 ? year : year - 1
}

function normalizeHemisItems(data: unknown): unknown[] {
  if (Array.isArray(data)) return data
  const record = asRecord(data)
  if (Array.isArray(record.items)) return record.items
  if (Array.isArray(record.rows)) return record.rows
  if (Array.isArray(record.data)) return record.data
  return []
}

function HemisSubjectTasksTable() {
  const { t } = useLanguage()
  const yearStart = academicYearStart()
  const [eduYear, setEduYear] = useState(String(yearStart))
  const [semester, setSemester] = useState("")
  const [search, setSearch] = useState("")

  const params = useMemo(() => {
    const p: Record<string, string> = {}
    if (eduYear) p._education_year = eduYear
    if (semester) p._semester = semester
    return p
  }, [eduYear, semester])

  const { data, loading, error, refetch } = useApi(
    () => hemisApi.employeeData("subject-tasks", params),
    [eduYear, semester]
  )

  const rows = useMemo(() => {
    const items = normalizeHemisItems(data?.data)
    const query = search.trim().toLowerCase()
    if (!query) return items
    return items.filter((item) => {
      const record = asRecord(item)
      const text = [
        recordLabel(record.subject),
        recordLabel(record.group),
        recordLabel(record.curriculum, asRecord(record.curriculumSubject).curriculum),
      ].join(" ").toLowerCase()
      return text.includes(query)
    })
  }, [data, search])

  return (
    <div className="rounded-[10px] bg-white" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
      <div className="flex flex-col gap-2 p-3" style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={eduYear}
            onChange={(event) => setEduYear(event.target.value)}
            className="w-0 min-w-[110px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
            style={{ fontFamily: "var(--font-poppins)" }}
          >
            {[yearStart, yearStart - 1, yearStart - 2, yearStart - 3].map((year) => (
              <option key={year} value={year}>{year}-{year + 1}</option>
            ))}
          </select>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("typeContentOq.hemis.searchSubjectGroup")}
            className="w-0 min-w-[160px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none placeholder:text-[#7293b9]"
            style={{ fontFamily: "var(--font-poppins)" }}
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSemester("")}
            className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
            style={{
              fontFamily: "var(--font-poppins)",
              backgroundColor: semester === "" ? "#0e58a8" : "#fff",
              color: semester === "" ? "#fff" : "#104475",
              border: "1px solid #d8e6f7",
            }}
          >
            {t("typeContentOq.hemis.allSemesters")}
          </button>
          {Array.from({ length: 8 }, (_, index) => {
            const value = index + 1
            const code = String(10 + value)
            const active = semester === code
            return (
              <button
                key={code}
                type="button"
                onClick={() => setSemester(code)}
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
                style={{
                  fontFamily: "var(--font-poppins)",
                  backgroundColor: active ? "#0e58a8" : "#fff",
                  color: active ? "#fff" : "#104475",
                  border: "1px solid #d8e6f7",
                }}
              >
                {t("typeContentOq.hemis.semesterN", { n: value })}
              </button>
            )
          })}
        </div>
      </div>

      {loading ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
              {["#", t("typeContentOq.hemis.colSubjects"), t("typeContentOq.hemis.colCurriculum"), t("typeContentOq.hemis.colGroup"), t("typeContentOq.hemis.colTraining"), t("typeContentOq.hemis.colTasks"), t("typeContentOq.hemis.colSemester"), t("typeContentOq.hemis.colLanguage")].map((label) => (
                <th key={label} className="px-4 py-2.5 text-left text-xs font-semibold whitespace-nowrap" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((item, index) => {
                const record = asRecord(item)
                const subject = asRecord(record.subject)
                const group = asRecord(record.group)
                const groupList = Array.isArray(record.groups) ? record.groups.map(asRecord) : [group]
                const trainingType = asRecord(record.trainingType)
                const semesterRecord = asRecord(record.semester)
                const educationYear = asRecord(record.educationYear)
                const curriculum = asRecord(record.curriculum)
                const curriculumSubjectCurriculum = asRecord(asRecord(record.curriculumSubject).curriculum)
                const language = asRecord(asRecord(record.educationLang ?? group.educationLang))
                const taskCount = record.task_count ?? record.tasks_count ?? 0

                const query = new URLSearchParams()
                const subjectId = recordId(subject)
                const groupId = recordId(group)
                const curriculumId = recordId(curriculum) || recordId(curriculumSubjectCurriculum)
                if (subjectId) query.set("subject", subjectId)
                if (groupId) query.set("group", groupId)
                if (curriculumId) query.set("curriculum", curriculumId)
                if (trainingType.code) query.set("training", String(trainingType.code))
                if (semesterRecord.code) query.set("semester", String(semesterRecord.code))
                if (educationYear.code) query.set("eduYear", String(educationYear.code))
                if (record.max_ball != null) query.set("maxBall", String(record.max_ball))
                query.set("name", recordLabel(subject))
                const href = `/oqituvchi-kabineti/fan-topshiriqlari?${query.toString()}`

                return (
                  <tr key={index} className="hover:bg-[#f6f9ff]" style={{ borderBottom: "1px solid rgba(1,41,112,0.06)" }}>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{index + 1}</td>
                    <td className="px-4 py-2.5 text-sm">
                      <Link href={href} className="font-medium hover:underline" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                        {recordLabel(subject)}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(curriculum, curriculumSubjectCurriculum)}
                    </td>
                    <td className="px-4 py-2.5 text-sm">
                      <div className="flex flex-wrap gap-1">
                        {groupList.map((groupItem, groupIndex) => (
                          <span
                            key={groupIndex}
                            className="rounded-[4px] bg-[#0e58a8] px-2 py-0.5 text-xs font-medium text-white whitespace-nowrap"
                            style={{ fontFamily: "var(--font-poppins)" }}
                          >
                            {recordLabel(groupItem)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(trainingType)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {String(taskCount)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      <div>{recordLabel(semesterRecord)}</div>
                      {educationYear.name ? (
                        <div className="text-xs" style={{ color: "#7293b9" }}>{String(educationYear.name)}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(language)}
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                  {t("typeContentOq.hemis.notFound")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}

function HemisCourseTasksTable() {
  const { t } = useLanguage()
  const yearStart = academicYearStart()
  const [eduYear, setEduYear] = useState(String(yearStart))
  const [semester, setSemester] = useState("")
  const [search, setSearch] = useState("")

  const params = useMemo(() => {
    const p: Record<string, string> = {}
    if (eduYear) p._education_year = eduYear
    if (semester) p._semester = semester
    return p
  }, [eduYear, semester])

  const { data, loading, error, refetch } = useApi(
    () => hemisApi.employeeData("course-tasks", params),
    [eduYear, semester]
  )

  const rows = useMemo(() => {
    const items = normalizeHemisItems(data?.data)
    const query = search.trim().toLowerCase()
    if (!query) return items
    return items.filter((item) => {
      const record = asRecord(item)
      const text = [
        recordLabel(record.subject),
        recordLabel(record.group),
        recordLabel(record.curriculum, asRecord(record.curriculumSubject).curriculum),
      ].join(" ").toLowerCase()
      return text.includes(query)
    })
  }, [data, search])

  return (
    <div className="rounded-[10px] bg-white" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
      <div className="flex flex-col gap-2 p-3" style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={eduYear}
            onChange={(event) => setEduYear(event.target.value)}
            className="w-0 min-w-[110px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
            style={{ fontFamily: "var(--font-poppins)" }}
          >
            {[yearStart, yearStart - 1, yearStart - 2, yearStart - 3].map((year) => (
              <option key={year} value={year}>{year}-{year + 1}</option>
            ))}
          </select>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("typeContentOq.hemis.searchSubjectGroup")}
            className="w-0 min-w-[160px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none placeholder:text-[#7293b9]"
            style={{ fontFamily: "var(--font-poppins)" }}
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSemester("")}
            className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
            style={{
              fontFamily: "var(--font-poppins)",
              backgroundColor: semester === "" ? "#0e58a8" : "#fff",
              color: semester === "" ? "#fff" : "#104475",
              border: "1px solid #d8e6f7",
            }}
          >
            {t("typeContentOq.hemis.allSemesters")}
          </button>
          {Array.from({ length: 8 }, (_, index) => {
            const value = index + 1
            const code = String(10 + value)
            const active = semester === code
            return (
              <button
                key={code}
                type="button"
                onClick={() => setSemester(code)}
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
                style={{
                  fontFamily: "var(--font-poppins)",
                  backgroundColor: active ? "#0e58a8" : "#fff",
                  color: active ? "#fff" : "#104475",
                  border: "1px solid #d8e6f7",
                }}
              >
                {t("typeContentOq.hemis.semesterN", { n: value })}
              </button>
            )
          })}
        </div>
      </div>

      {loading ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
              {["#", t("typeContentOq.hemis.colSubjects"), t("typeContentOq.hemis.colCurriculum"), t("typeContentOq.hemis.colGroup"), t("typeContentOq.hemis.colControlType"), t("typeContentOq.hemis.colTasks"), t("typeContentOq.hemis.colSemester"), t("typeContentOq.hemis.colLanguage")].map((label) => (
                <th key={label} className="px-4 py-2.5 text-left text-xs font-semibold whitespace-nowrap" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((item, index) => {
                const record = asRecord(item)
                const subject = asRecord(record.subject)
                const group = asRecord(record.group)
                const groupList = Array.isArray(record.groups) ? record.groups.map(asRecord) : [group]
                const controlType = asRecord(record.controlType)
                const semesterRecord = asRecord(record.semester)
                const educationYear = asRecord(record.educationYear)
                const curriculum = asRecord(record.curriculum)
                const curriculumSubjectCurriculum = asRecord(asRecord(record.curriculumSubject).curriculum)
                const language = asRecord(asRecord(record.educationLang ?? group.educationLang))
                const taskCount = record.task_count ?? record.tasks_count ?? 0

                const query = new URLSearchParams()
                const subjectId = recordId(subject)
                const groupId = recordId(group)
                const curriculumId = recordId(curriculum) || recordId(curriculumSubjectCurriculum)
                const trainingType = asRecord(record.trainingType)
                if (subjectId) query.set("subject", subjectId)
                if (groupId) query.set("group", groupId)
                if (curriculumId) query.set("curriculum", curriculumId)
                if (trainingType.code) query.set("training", String(trainingType.code))
                if (trainingType.name) query.set("trainingName", String(trainingType.name))
                if (semesterRecord.code) query.set("semester", String(semesterRecord.code))
                if (educationYear.code) query.set("eduYear", String(educationYear.code))
                if (record.max_ball != null) query.set("maxBall", String(record.max_ball))
                const groupNames = groupList.map((groupItem) => recordLabel(groupItem)).filter((label) => label !== "-").join(", ")
                if (groupNames) query.set("groupNames", groupNames)
                query.set("name", recordLabel(subject))
                const href = `/oqituvchi-kabineti/kurs-topshiriqlari?${query.toString()}`

                return (
                  <tr key={index} className="hover:bg-[#f6f9ff]" style={{ borderBottom: "1px solid rgba(1,41,112,0.06)" }}>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{index + 1}</td>
                    <td className="px-4 py-2.5 text-sm">
                      <Link href={href} className="font-medium hover:underline" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                        {recordLabel(subject)}
                      </Link>
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(curriculum, curriculumSubjectCurriculum)}
                    </td>
                    <td className="px-4 py-2.5 text-sm">
                      <div className="flex flex-wrap gap-1">
                        {groupList.map((groupItem, groupIndex) => (
                          <span
                            key={groupIndex}
                            className="rounded-[4px] bg-[#0e58a8] px-2 py-0.5 text-xs font-medium text-white whitespace-nowrap"
                            style={{ fontFamily: "var(--font-poppins)" }}
                          >
                            {recordLabel(groupItem)}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(controlType)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {String(taskCount)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      <div>{recordLabel(semesterRecord)}</div>
                      {educationYear.name ? (
                        <div className="text-xs" style={{ color: "#7293b9" }}>{String(educationYear.name)}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(language)}
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={8} className="px-4 py-12 text-center text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                  {t("typeContentOq.hemis.notFound")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}

function HemisCalendarPlanTable() {
  const { t } = useLanguage()
  const yearStart = academicYearStart()
  const [eduYear, setEduYear] = useState(String(yearStart))
  const [semester, setSemester] = useState("")
  const [search, setSearch] = useState("")

  const params = useMemo(() => {
    const p: Record<string, string> = {}
    if (eduYear) p._education_year = eduYear
    if (semester) p._semester = semester
    return p
  }, [eduYear, semester])

  const { data, loading, error, refetch } = useApi(
    () => hemisApi.employeeData("calendar-plan", params),
    [eduYear, semester]
  )

  const rows = useMemo(() => {
    const items = normalizeHemisItems(data?.data)
    const query = search.trim().toLowerCase()
    if (!query) return items
    return items.filter((item) => {
      const record = asRecord(item)
      const text = [
        recordLabel(record.subject),
        recordLabel(record.group),
        recordLabel(record.curriculum),
      ].join(" ").toLowerCase()
      return text.includes(query)
    })
  }, [data, search])

  return (
    <div className="rounded-[10px] bg-white" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
      <div className="flex flex-col gap-2 p-3" style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={eduYear}
            onChange={(event) => setEduYear(event.target.value)}
            className="w-0 min-w-[110px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
            style={{ fontFamily: "var(--font-poppins)" }}
          >
            {[yearStart, yearStart - 1, yearStart - 2, yearStart - 3].map((year) => (
              <option key={year} value={year}>{year}-{year + 1}</option>
            ))}
          </select>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("typeContentOq.hemis.searchSubjectGroup")}
            className="w-0 min-w-[160px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none placeholder:text-[#7293b9]"
            style={{ fontFamily: "var(--font-poppins)" }}
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSemester("")}
            className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
            style={{
              fontFamily: "var(--font-poppins)",
              backgroundColor: semester === "" ? "#0e58a8" : "#fff",
              color: semester === "" ? "#fff" : "#104475",
              border: "1px solid #d8e6f7",
            }}
          >
            {t("typeContentOq.hemis.allSemesters")}
          </button>
          {Array.from({ length: 8 }, (_, index) => {
            const value = index + 1
            const code = String(10 + value)
            const active = semester === code
            return (
              <button
                key={code}
                type="button"
                onClick={() => setSemester(code)}
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
                style={{
                  fontFamily: "var(--font-poppins)",
                  backgroundColor: active ? "#0e58a8" : "#fff",
                  color: active ? "#fff" : "#104475",
                  border: "1px solid #d8e6f7",
                }}
              >
                {t("typeContentOq.hemis.semesterN", { n: value })}
              </button>
            )
          })}
        </div>
      </div>

      {loading ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px]">
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
              {["#", t("typeContentOq.hemis.colSubjects"), t("typeContentOq.hemis.colCurriculum"), t("typeContentOq.hemis.colGroup"), t("typeContentOq.hemis.colTraining"), t("typeContentOq.hemis.colSemester"), t("typeContentOq.hemis.colFileName")].map((label) => (
                <th key={label} className="px-4 py-2.5 text-left text-xs font-semibold whitespace-nowrap" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((item, index) => {
                const record = asRecord(item)
                const subject = asRecord(record.subject)
                const group = asRecord(record.group)
                const curriculum = asRecord(record.curriculum)
                const trainingType = asRecord(record.trainingType)
                const semesterRecord = asRecord(record.semester)
                const educationYear = asRecord(record.educationYear)
                const calendarPlanUrl = hemisCalendarPlanPdfUrl({
                  curriculum: textValue(record._curriculum),
                  semester: textValue(record._semester),
                  educationYear: textValue(record._education_year),
                  subject: textValue(record._subject),
                  group: textValue(record._group),
                  trainingType: textValue(record._training_type),
                  educationLang: textValue(record._education_lang),
                  filename: `Calendar_plan-${recordLabel(subject)}.pdf`,
                })

                return (
                  <tr key={index} className="hover:bg-[#f6f9ff]" style={{ borderBottom: "1px solid rgba(1,41,112,0.06)" }}>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{index + 1}</td>
                    <td className="px-4 py-2.5 text-sm font-medium" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(subject)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(curriculum)}
                    </td>
                    <td className="px-4 py-2.5 text-sm">
                      {group.id != null ? (
                        <span
                          className="rounded-[4px] bg-[#0e58a8] px-2 py-0.5 text-xs font-medium text-white whitespace-nowrap"
                          style={{ fontFamily: "var(--font-poppins)" }}
                        >
                          {recordLabel(group)}
                        </span>
                      ) : (
                        <span style={{ color: "#7293b9" }}>-</span>
                      )}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(trainingType)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      <div>{recordLabel(semesterRecord)}</div>
                      {educationYear.name ? (
                        <div className="text-xs" style={{ color: "#7293b9" }}>{String(educationYear.name)}</div>
                      ) : null}
                    </td>
                    <td className="px-4 py-2.5 text-sm">
                      {calendarPlanUrl !== "#" ? (
                        <button
                          type="button"
                          onClick={() => downloadFileWithAuth(calendarPlanUrl, `Calendar_plan-${recordLabel(subject)}.pdf`, t)}
                          className="inline-flex items-center justify-center w-8 h-8 rounded-[6px] border transition-colors hover:bg-[#f0f5ff]"
                          style={{ borderColor: "#d8e6f7", backgroundColor: "#f6f9ff" }}
                          title={`Calendar_plan-${recordLabel(subject)}.pdf`}
                        >
                          <Download className="w-4 h-4" style={{ color: "#0e58a8" }} />
                        </button>
                      ) : (
                        <span
                          className="inline-flex items-center justify-center w-8 h-8 rounded-[6px] border cursor-not-allowed"
                          style={{ borderColor: "#e6edf6", backgroundColor: "#f8fafc" }}
                          title={t("typeContentOq.hemis.fileNotAvailable")}
                        >
                          <Download className="w-4 h-4" style={{ color: "#cbd5e1" }} />
                        </span>
                      )}
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={7} className="px-4 py-12 text-center text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                  {t("typeContentOq.hemis.notFound")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}

function HemisSubjectInfoTable() {
  const { t } = useLanguage()
  const yearStart = academicYearStart()
  const [eduYear, setEduYear] = useState(String(yearStart))
  const [semester, setSemester] = useState("")
  const [search, setSearch] = useState("")

  const params = useMemo(() => {
    const p: Record<string, string> = {}
    if (eduYear) p._education_year = eduYear
    if (semester) p._semester = semester
    return p
  }, [eduYear, semester])

  const { data, loading, error, refetch } = useApi(
    () => hemisApi.employeeData("subject-info", params),
    [eduYear, semester]
  )

  const rows = useMemo(() => {
    const items = normalizeHemisItems(data?.data)
    const query = search.trim().toLowerCase()
    if (!query) return items
    return items.filter((item) => {
      const record = asRecord(item)
      const text = [
        recordLabel(record.subject),
        recordLabel(record.curriculum),
      ].join(" ").toLowerCase()
      return text.includes(query)
    })
  }, [data, search])

  return (
    <div className="rounded-[10px] bg-white" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
      <div className="flex flex-col gap-2 p-3" style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={eduYear}
            onChange={(event) => setEduYear(event.target.value)}
            className="w-0 min-w-[110px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
            style={{ fontFamily: "var(--font-poppins)" }}
          >
            {[yearStart, yearStart - 1, yearStart - 2, yearStart - 3].map((year) => (
              <option key={year} value={year}>{year}-{year + 1}</option>
            ))}
          </select>
          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder={t("typeContentOq.hemis.searchSubjectCurriculum")}
            className="w-0 min-w-[160px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none placeholder:text-[#7293b9]"
            style={{ fontFamily: "var(--font-poppins)" }}
          />
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSemester("")}
            className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
            style={{
              fontFamily: "var(--font-poppins)",
              backgroundColor: semester === "" ? "#0e58a8" : "#fff",
              color: semester === "" ? "#fff" : "#104475",
              border: "1px solid #d8e6f7",
            }}
          >
            {t("typeContentOq.hemis.allSemesters")}
          </button>
          {Array.from({ length: 8 }, (_, index) => {
            const value = index + 1
            const code = String(10 + value)
            const active = semester === code
            return (
              <button
                key={code}
                type="button"
                onClick={() => setSemester(code)}
                className="shrink-0 whitespace-nowrap rounded-full px-3 py-1 text-xs font-medium transition-colors"
                style={{
                  fontFamily: "var(--font-poppins)",
                  backgroundColor: active ? "#0e58a8" : "#fff",
                  color: active ? "#fff" : "#104475",
                  border: "1px solid #d8e6f7",
                }}
              >
                {t("typeContentOq.hemis.semesterN", { n: value })}
              </button>
            )
          })}
        </div>
      </div>

      {loading ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : (
      <div className="overflow-x-auto">
        <table className="w-full min-w-[800px]">
          <thead>
            <tr style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
              {["#", t("typeContentOq.hemis.colSubjects"), t("typeContentOq.hemis.colCurriculum"), t("typeContentOq.hemis.colEducationType"), t("typeContentOq.hemis.colSemester")].map((label) => (
                <th key={label} className="px-4 py-2.5 text-left text-xs font-semibold whitespace-nowrap" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                  {label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length ? (
              rows.map((item, index) => {
                const record = asRecord(item)
                const subject = asRecord(record.subject)
                const curriculum = asRecord(record.curriculum)
                const educationType = asRecord(record.educationType)
                const educationForm = asRecord(record.educationForm)
                const department = asRecord(record.department)
                const semesterRecord = asRecord(record.semester)
                const educationYear = asRecord(record.educationYear)
                const typeFormLabel = [recordLabel(educationType), recordLabel(educationForm)]
                  .filter((label) => label && label !== "-")
                  .join(" / ")

                return (
                  <tr key={index} className="hover:bg-[#f6f9ff]" style={{ borderBottom: "1px solid rgba(1,41,112,0.06)" }}>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{index + 1}</td>
                    <td className="px-4 py-2.5 text-sm font-medium" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(subject)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      {recordLabel(curriculum)}
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      <div>{typeFormLabel || "-"}</div>
                      {department.name ? (
                        <div className="text-xs" style={{ color: "#7293b9" }}>{String(department.name)}</div>
                      ) : null}
                      <div className="text-xs" style={{ color: "#7293b9" }}>{t("typeContentOq.hemis.creditSystem")}</div>
                    </td>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                      <div>{recordLabel(semesterRecord)}</div>
                      {educationYear.name ? (
                        <div className="text-xs" style={{ color: "#7293b9" }}>{String(educationYear.name)}</div>
                      ) : null}
                    </td>
                  </tr>
                )
              })
            ) : (
              <tr>
                <td colSpan={5} className="px-4 py-12 text-center text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                  {t("typeContentOq.hemis.notFound")}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      )}
    </div>
  )
}

interface FormState {
  groupId: string
  subjectName: string
  title: string
  description: string
  kind: string
  availableFromDate: string
  availableFromTime: string
  deadlineDate: string
  deadlineTime: string
  maxScore: string
  durationMinutes: string
  questionDisplayCount: string
  isAdaptive: boolean
  trainingLoad: string
  lessonDate: string
  delivered: boolean
  docFile: File | null
  videoFile: File | null
  meetingLink: string
  /** Oraliq nazorat: jurnaldagi o'rni (ON1 / ON2) */
  slot: string
  /** Oraliq/yakuniy nazorat: urinishlar soni (kamida 1) */
  attemptsCount: string
  /** Oraliq shakli: test yoki topshiriq (talaba fayl yuklaydi, o'qituvchi baholaydi) */
  format: "test" | "assignment"
  /** Oraliq balli — ma'ruzaning 35 balidan ulush */
  gradePoints: string
  /** Oraliq nazorat yoki mustaqil ish — ikkalasi shu sahifada yaratiladi */
  controlKind: "oraliq" | "mustaqil"
  /** Mustaqil ish qaysi qism hisobidan: Ma'ruza / Amaliyot */
  gradePart: string
}

const EMPTY_FORM: FormState = {
  groupId: "",
  subjectName: "",
  title: "",
  description: "",
  kind: "lecture",
  availableFromDate: "",
  availableFromTime: "",
  deadlineDate: "",
  deadlineTime: "",
  maxScore: "",
  durationMinutes: "",
  questionDisplayCount: "",
  isAdaptive: false,
  trainingLoad: "",
  lessonDate: "",
  delivered: false,
  docFile: null,
  videoFile: null,
  meetingLink: "",
  slot: "",
  attemptsCount: "1",
  format: "test",
  gradePoints: "",
  controlKind: "oraliq",
  gradePart: LECTURE_PART,
}

export default function TeacherContentTypePage() {
  const { t } = useLanguage()
  const params = useParams<{ type: string }>()
  const slug = typeof params?.type === "string" ? params.type : Array.isArray(params?.type) ? params.type[0] : ""
  const config = getTypeConfig(t, slug)

  const { data: groupsRes } = useApi(() => teachingApi.groups(), [])
  const groups: TeacherGroup[] = groupsRes?.data ?? []

  const { data: scheduleRes } = useApi(() => teachingApi.schedule(), [])
  const scheduleItems = scheduleRes?.data ?? []

  // Oraliq test yoki topshiriq ko'rinishida bo'ladi — ikkala tur birga olinadi
  const isOraliqPage = config?.filterControlType === "oraliq"
  const { data: contentRes, loading, error, refetch } = useApi(
    () => isOraliqPage
      ? Promise.all([teachingApi.content({ type: "exam" }), teachingApi.content({ type: "assignment" })])
          .then(([exams, tasks]) => ({
            ...exams,
            data: [...(exams.data ?? []), ...(tasks.data ?? [])]
              .sort((a, b) => new Date(b.availableFrom).getTime() - new Date(a.availableFrom).getTime()),
          }))
      : teachingApi.content(config ? { type: config.type } : undefined),
    [config?.type, isOraliqPage]
  )
  const items: TeacherContent[] = useMemo(() => {
    const all: TeacherContent[] = contentRes?.data ?? []
    if (!config || config.filterControlType === undefined) return all
    if (config.filterControlType === null) {
      return all.filter(i => !i.controlType)
    }
    // Oraliq sahifasida mustaqil ishlar ham turadi — hammasi bir joyda
    if (config.filterControlType === "oraliq") {
      return all.filter(i => i.controlType === "oraliq" || i.controlType === MUSTAQIL_CONTROL)
    }
    return all.filter(i => i.controlType === config.filterControlType)
  }, [contentRes, config])

  const [showForm, setShowForm] = useState(false)
  const [editingId, setEditingId] = useState<number | null>(null)
  const [form, setForm] = useState<FormState>(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)
  // Oraliq: «Yangi qo'shish» avval HEMIS'dagi nazoratlar ro'yxatini ochadi
  const [showHemisPicker, setShowHemisPicker] = useState(false)
  const [formNote, setFormNote] = useState<string | null>(null)

  const [gradingFor, setGradingFor] = useState<TeacherContent | null>(null)
  const [questionsFor, setQuestionsFor] = useState<TeacherContent | null>(null)
  const [copyFor, setCopyFor] = useState<TeacherContent | null>(null)

  // Oraliq / mustaqil ish: muddatdan 5 kun keyin qayta ochib bo'lmaydi
  // (qizil), 10 kundan keyin "Arxiv"ga o'tadi — hech narsa o'chirilmaydi
  const [reopenFor, setReopenFor] = useState<TeacherContent | null>(null)
  const [listTab, setListTab] = useState<"current" | "archive">("current")
  const [now] = useState(() => Date.now())
  const { data: reopenRes, refetch: refetchReopen } = useApi(
    () => isOraliqPage ? teachingApi.myReopenRequests() : Promise.resolve({ success: true, data: [] as ReopenRequest[] }),
    [isOraliqPage]
  )
  // Har nazorat bo'yicha oxirgi so'rov (bekor qilinganlari hisobga olinmaydi)
  const latestReopen = useMemo(() => {
    const map = new Map<number, ReopenRequest>()
    for (const r of reopenRes?.data ?? []) if (r.status !== "cancelled" && !map.has(r.contentId)) map.set(r.contentId, r)
    return map
  }, [reopenRes])
  const archivedIds = useMemo(() => new Set(
    isOraliqPage ? items.filter(i => isScoredControl(i) && reopenWindowOf(i.deadline, now).archived).map(i => i.id) : []
  ), [items, isOraliqPage, now])

  // Nazoratlar → Oraliq nazorat (HEMIS ro'yxati) qatori bosilganda ?hemis=<id>
  // bilan kelinadi — HEMIS ro'yxati o'sha nazorat ajratilgan holda ochiladi
  const searchParams = useSearchParams()
  const [hemisFocusClosed, setHemisFocusClosed] = useState(false)
  const hemisFocus = isOraliqPage && !hemisFocusClosed ? searchParams.get("hemis") : null
  function closeHemisFocus() {
    setHemisFocusClosed(true)
    // Sahifa yangilansa ro'yxat qayta ochilmasin
    window.history.replaceState(null, "", window.location.pathname)
  }

  if (!config) {
    return (
      <div className="p-[30px]">
        <ApiError message={t("typeContentOq.pageNotFound")} />
      </div>
    )
  }

  if (config.type === "assignment") {
    return (
      <div className="flex flex-col gap-6 p-[30px]">
        <div>
          <h1 className="text-[28px] font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {config.title}
          </h1>
          <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {config.subtitle}
          </p>
        </div>
        <HemisSubjectTasksTable />
      </div>
    )
  }

  if (config.type === "kurs-topshiriq") {
    return (
      <div className="flex flex-col gap-6 p-[30px]">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h1 className="text-[28px] font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {config.title}
            </h1>
            <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
              {config.subtitle}
            </p>
          </div>
          <Link
            href="/oqituvchi-kabineti/kurs-topshiriqlari/yangi"
            className="flex items-center gap-1.5 px-3 py-2 rounded-[6px] text-sm font-medium whitespace-nowrap"
            style={{ backgroundColor: "#16a34a", color: "#fff", fontFamily: "var(--font-poppins)" }}
          >
            <Plus className="w-4 h-4" />
            {t("typeContentOq.add")}
          </Link>
        </div>
        <HemisCourseTasksTable />
      </div>
    )
  }

  if (config.type === "malumot") {
    return (
      <div className="flex flex-col gap-6 p-[30px]">
        <div>
          <h1 className="text-[28px] font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {config.title}
          </h1>
          <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {config.subtitle}
          </p>
        </div>
        <HemisSubjectInfoTable />
      </div>
    )
  }

  if (config.type === "kalendar") {
    return (
      <div className="flex flex-col gap-6 p-[30px]">
        <div>
          <h1 className="text-[28px] font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {config.title}
          </h1>
          <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {config.subtitle}
          </p>
        </div>
        <HemisCalendarPlanTable />
      </div>
    )
  }

  function openCreateForm(prefill?: Partial<FormState>, note?: string) {
    setEditingId(null)
    setForm({ ...EMPTY_FORM, ...prefill })
    setFormError(null)
    setFormNote(note ?? null)
    setShowHemisPicker(false)
    setShowForm(true)
  }

  function openEditForm(item: TeacherContent) {
    const af = toLocalParts(item.availableFrom)
    const dl = toLocalParts(item.deadline)
    setEditingId(item.id)
    setForm({
      groupId: String(item.groupId),
      subjectName: item.subjectName,
      title: item.title,
      description: item.description ?? "",
      kind: item.kind ?? "lecture",
      availableFromDate: af.date,
      availableFromTime: af.time,
      deadlineDate: dl.date,
      deadlineTime: dl.time,
      maxScore: item.maxScore != null ? String(item.maxScore) : "",
      durationMinutes: item.durationMinutes != null ? String(item.durationMinutes) : "",
      questionDisplayCount: item.questionDisplayCount != null ? String(item.questionDisplayCount) : "",
      isAdaptive: item.isAdaptive,
      trainingLoad: item.trainingLoad != null ? String(item.trainingLoad) : "",
      lessonDate: item.lessonDate ?? "",
      delivered: item.delivered,
      docFile: null,
      videoFile: null,
      meetingLink: item.meetingLink ?? "",
      slot: item.kind === "ON1" || item.kind === "ON2" ? item.kind : "",
      attemptsCount: item.attemptsCount != null ? String(item.attemptsCount) : "1",
      format: item.type === "assignment" ? "assignment" : "test",
      gradePoints: oraliqPoints(item) != null ? String(oraliqPoints(item)) : "",
      controlKind: item.controlType === MUSTAQIL_CONTROL ? "mustaqil" : "oraliq",
      gradePart: item.gradePart === PRACTICE_PART ? PRACTICE_PART : LECTURE_PART,
    })
    setFormError(null)
    setShowForm(true)
  }

  function closeForm() {
    setShowForm(false)
    setEditingId(null)
    setForm(EMPTY_FORM)
    setFormError(null)
    setFormNote(null)
  }

  async function handleSubmitForm() {
    setFormError(null)

    const availableFrom = combineToIso(form.availableFromDate, form.availableFromTime)
    const deadline = combineToIso(form.deadlineDate, form.deadlineTime)

    if (!form.groupId) { setFormError(t("typeContentOq.err.selectGroup")); return }
    if (!form.subjectName.trim()) { setFormError(t("typeContentOq.err.enterSubjectName")); return }
    if (!form.title.trim()) { setFormError(t("typeContentOq.err.enterTitle")); return }
    const requiresDate = config!.type === "lesson" || config!.gradable
    if (!editingId && requiresDate && !availableFrom) { setFormError(t("typeContentOq.err.enterAvailableFrom")); return }
    // Oraliq/yakuniy nazorat: tugash vaqti majburiy, oraliqda ON1/ON2 tanlanadi
    const isControl = config!.filterControlType === "oraliq" || config!.filterControlType === "yakuniy"
    const isOraliq = config!.filterControlType === "oraliq"
    // Shu sahifadagi mustaqil ish: ON o'rni yo'q, ball ma'ruza yoki amaliyotdan
    const isMi = isOraliq && form.controlKind === "mustaqil"
    if (isControl && !deadline) { setFormError(t("typeContentOq.err.enterDeadline")); return }
    if (isOraliq && !isMi && !form.slot) { setFormError(t("typeContentOq.err.selectSlot")); return }
    const attempts = Math.max(1, Math.round(Number(form.attemptsCount) || 1))
    // Oraliq: ball (ma'ruzaning 35 balidan) majburiy; topshiriq shaklida — fayl yoki tavsif
    const points = Number(form.gradePoints)
    if (isOraliq && !(Number.isInteger(points) && points >= 1 && points <= PART_TOTAL)) {
      setFormError(t("typeContentOq.err.enterPoints", { max: PART_TOTAL })); return
    }
    const isTask = isOraliq && form.format === "assignment"
    if (isTask && !editingId && !form.docFile && !form.description.trim()) {
      setFormError(t("typeContentOq.err.assignmentFile")); return
    }

    setSaving(true)
    try {
      if (editingId) {
        await teachingApi.updateContent(editingId, {
          title: form.title.trim(),
          description: form.description.trim() || null,
          subjectName: form.subjectName.trim(),
          availableFrom: availableFrom ?? undefined,
          deadline: deadline,
          // Oraliqning maksimal bali backendda ball bilan moslanadi (hali topshirilmagan bo'lsa)
          ...(isOraliq ? { gradePoints: points } : { maxScore: form.maxScore ? Number(form.maxScore) : null }),
          ...(isTask ? {} : {
            durationMinutes: form.durationMinutes ? Number(form.durationMinutes) : null,
            questionDisplayCount: form.questionDisplayCount ? Number(form.questionDisplayCount) : null,
            isAdaptive: config!.type === "exam" ? (isOraliq ? false : form.isAdaptive) : undefined,
          }),
          trainingLoad: form.trainingLoad ? Number(form.trainingLoad) : null,
          lessonDate: config!.type === "kalendar" ? (form.lessonDate || null) : undefined,
          delivered: config!.type === "kalendar" ? form.delivered : undefined,
          meetingLink: form.meetingLink.trim() || null,
          ...(isControl && (!isTask || isMi) ? { attemptsCount: attempts } : {}),
          ...(isOraliq && !isMi ? { kind: form.slot } : {}),
          ...(isMi ? { gradePart: form.gradePart } : {}),
        })
      } else {
        const created = await teachingApi.createContent({
          type: isTask ? "assignment" : config!.type,
          groupId: form.groupId,
          subjectName: form.subjectName.trim(),
          title: form.title.trim(),
          description: form.description.trim() || undefined,
          kind: config!.type === "lesson" ? form.kind : isOraliq && !isMi ? form.slot : undefined,
          controlType: isMi ? MUSTAQIL_CONTROL : config!.filterControlType ?? undefined,
          gradePart: isMi ? form.gradePart : undefined,
          availableFrom: availableFrom ?? new Date().toISOString(),
          deadline: deadline,
          // Oraliq topshirig'i 0..ball oralig'ida baholanadi; test 100 ballikda
          // yechiladi, jurnalda foizi shu ballga aylanadi (10 ballikda 80% → 8)
          maxScore: isTask ? points : isOraliq ? null : form.maxScore ? Number(form.maxScore) : null,
          gradePoints: isOraliq ? points : undefined,
          attemptsCount: isControl && (!isTask || isMi) ? attempts : undefined,
          durationMinutes: !isTask && form.durationMinutes ? Number(form.durationMinutes) : null,
          questionDisplayCount: !isTask && form.questionDisplayCount ? Number(form.questionDisplayCount) : null,
          isAdaptive: config!.type === "exam" && !isTask ? (isOraliq ? false : form.isAdaptive) : undefined,
          trainingLoad: form.trainingLoad ? Number(form.trainingLoad) : null,
          lessonDate: config!.type === "kalendar" ? (form.lessonDate || null) : undefined,
          delivered: config!.type === "kalendar" ? form.delivered : undefined,
          docFile: form.docFile,
          meetingLink: form.meetingLink.trim() || undefined,
        })
        if (form.videoFile && created.data?.id) {
          await teachingApi.uploadVideoFile(created.data.id, form.videoFile)
        }
      }
      closeForm()
      await refetch()
    } catch (err) {
      setFormError(err instanceof Error ? err.message : t("typeContentOq.err.saveError"))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(id: number) {
    if (!confirm(t("typeContentOq.confirmDelete"))) return
    try {
      await teachingApi.removeContent(id)
      await refetch()
    } catch (err) {
      alert(err instanceof Error ? err.message : t("typeContentOq.err.deleteError"))
    }
  }

  async function handleToggleActive(id: number) {
    try {
      await teachingApi.toggleContent(id)
      await refetch()
    } catch (err) {
      alert(err instanceof Error ? err.message : t("typeContentOq.err.toggleError"))
    }
  }

  return (
    <div className="flex flex-col gap-6 p-[30px]">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-[28px] font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {config.title}
          </h1>
          <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {config.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
        {!config.readOnly && (config.type === "lesson" ? (
          <Link
            href="/xodim/fan-resurslari/yaratish"
            className="flex items-center gap-2 px-4 py-2.5 rounded-[8px] text-sm font-medium"
            style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}
          >
            <Plus className="w-4 h-4" />
            {t("typeContentOq.addNew")}
          </Link>
        ) : (
          <button
            onClick={() => config.filterControlType === "oraliq" ? setShowHemisPicker(true) : openCreateForm()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-[8px] text-sm font-medium"
            style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}
          >
            <Plus className="w-4 h-4" />
            {t(config.filterControlType === "oraliq" ? "typeContentOq.addOn" : "typeContentOq.addNew")}
          </button>
        ))}
        {/* Mustaqil ish ham shu yerda — oraliq bilan bir joyda */}
        {!config.readOnly && config.filterControlType === "oraliq" && (
          <button
            onClick={() => openCreateForm({ controlKind: "mustaqil" })}
            className="flex items-center gap-2 px-4 py-2.5 rounded-[8px] text-sm font-medium"
            style={{ backgroundColor: "#7c3aed", color: "#fff", fontFamily: "var(--font-poppins)" }}
          >
            <Plus className="w-4 h-4" />
            {t("typeContentOq.addMi")}
          </button>
        )}
        </div>
      </div>

      {/* Oraliq sahifasi: Joriy / Arxiv (muddatdan 10 kun o'tganlari avtomatik) */}
      {isOraliqPage && !loading && !error && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            {(["current", "archive"] as const).map(k => {
              const n = k === "archive" ? archivedIds.size : items.length - archivedIds.size
              const active = listTab === k
              const TabIcon = k === "archive" ? Archive : FileText
              return (
                <button key={k} type="button" onClick={() => setListTab(k)}
                  className="flex items-center gap-2 px-4 py-2 rounded-[8px] text-sm font-medium transition-colors"
                  style={active
                    ? { backgroundColor: "#012970", color: "#fff", fontFamily: "var(--font-poppins)" }
                    : { backgroundColor: "#fff", color: "#445b7a", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
                  <TabIcon className="w-4 h-4" />
                  {t(k === "archive" ? "typeContentOq.tab.archive" : "typeContentOq.tab.current")}
                  <span className="text-[11px] font-semibold px-1.5 py-0.5 rounded-full"
                    style={active ? { backgroundColor: "rgba(255,255,255,0.2)" } : { backgroundColor: "#eef4ff", color: "#0e58a8" }}>
                    {n}
                  </span>
                </button>
              )
            })}
          </div>
          {listTab === "archive" && (
            <p className="text-xs flex items-start gap-2 px-3 py-2 rounded-[8px]" style={{ color: "#445b7a", backgroundColor: "#f1f5f9", fontFamily: "var(--font-poppins)" }}>
              <Archive className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              {t("typeContentOq.archive.hint", { days: ARCHIVE_AFTER_DAYS })}
            </p>
          )}
        </div>
      )}

      {(() => {
        const shownItems = isOraliqPage
          ? items.filter(i => (listTab === "archive") === archivedIds.has(i.id))
          : items
        const emptyText = isOraliqPage && items.length > 0
          ? t(listTab === "archive" ? "typeContentOq.archive.empty" : "typeContentOq.archive.currentEmpty")
          : t("typeContentOq.emptyState", { item: config.itemLabel })
        return loading ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : shownItems.length === 0 ? (
        <div className="bg-white rounded-[12px] p-10 text-center" style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
          <p className="text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {emptyText}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {shownItems.map(item => {
            const st = STATUS_LABEL[item.status]
            const groupName = groups.find(g => g.id === item.groupId)?.name ?? t("typeContentOq.groupFallback", { id: item.groupId })
            // Oraliq / mustaqil ish: qayta ochish oynasi (muddat + 5 kun) va so'rov holati
            const scored = isOraliqPage && isScoredControl(item)
            const win = scored ? reopenWindowOf(item.deadline, now) : null
            const inArchive = archivedIds.has(item.id)
            // 5 kundan keyin ham 30 kungacha 2-qayta topshirish mumkin — karta
            // faqat shu muddat ham o'tgach qizil bo'ladi
            const lockedRed = !!win && win.ended && !win.open && !win.secondOpen && !inArchive
            const reopenReq = scored ? latestReopen.get(item.id) : undefined
            return (
              <div key={item.id} className="bg-white rounded-[12px] p-5 flex flex-col gap-3"
                style={lockedRed
                  ? { border: "1px solid #fca5a5", boxShadow: "inset 4px 0 0 #dc2626", backgroundColor: "#fffafa" }
                  : { border: "1px solid rgba(1,41,112,0.1)" }}>
                <div className="flex items-start justify-between gap-4 flex-wrap">
                  <div className="flex items-start gap-3">
                    <div className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0" style={{ backgroundColor: "#f6f9ff" }}>
                      <FileText className="w-5 h-5" style={{ color: "#0e58a8" }} />
                    </div>
                    <div>
                      <div className="text-base font-semibold flex items-center gap-2 flex-wrap" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                        {item.title}
                        {config.filterControlType === "oraliq" && item.controlType === MUSTAQIL_CONTROL && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full" style={{ color: "#9333ea", backgroundColor: "#faf5ff" }}>
                            {t("typeContentOq.badgeMi")} · {t(item.gradePart === PRACTICE_PART ? "fanResurslariOq.trainingType.practice" : "fanResurslariOq.trainingType.lecture")}
                          </span>
                        )}
                        {config.filterControlType === "oraliq" && item.controlType !== MUSTAQIL_CONTROL && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ color: item.kind === "ON1" || item.kind === "ON2" ? "#7c3aed" : "#b91c1c", backgroundColor: item.kind === "ON1" || item.kind === "ON2" ? "#f5f3ff" : "#fef2f2" }}>
                            {item.kind === "ON1" || item.kind === "ON2" ? item.kind : t("typeContentOq.slot.missing")}
                          </span>
                        )}
                        {config.filterControlType === "oraliq" && (
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                            style={item.type === "assignment"
                              ? { color: "#c2410c", backgroundColor: "#fff7ed" }
                              : { color: "#0e58a8", backgroundColor: "#eef4ff" }}>
                            {t(item.type === "assignment" ? "typeContentOq.form.formatAssignment" : "typeContentOq.form.formatTest")}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap mt-1.5">
                        <SubjectBadge name={item.subjectName} />
                        <span className="flex items-center gap-1 text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                          <Users className="w-3.5 h-3.5" /> {groupName}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                      style={{ color: st.color, backgroundColor: st.bg, fontFamily: "var(--font-poppins)" }}>
                      <st.Icon className="w-3.5 h-3.5" />
                      {t(st.labelKey)}
                    </span>
                    {config.hasActiveToggle && (
                      <button
                        onClick={() => handleToggleActive(item.id)}
                        className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full transition-colors"
                        style={{
                          color: item.isActive ? "#15803d" : "#7293b9",
                          backgroundColor: item.isActive ? "#f0fdf4" : "#f1f5f9",
                          fontFamily: "var(--font-poppins)",
                        }}
                        title={item.isActive ? t("typeContentOq.deactivate") : t("typeContentOq.activate")}
                      >
                        <Power className="w-3.5 h-3.5" />
                        {item.isActive ? t("typeContentOq.active") : t("typeContentOq.inactive")}
                      </button>
                    )}
                  </div>
                </div>

                {item.description && (
                  <p className="text-sm" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{item.description}</p>
                )}

                <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                  {config.type === "kalendar" ? (
                    <>
                      <span>{t("typeContentOq.lessonDate")} <strong style={{ color: "#012970" }}>{item.lessonDate ?? "—"}</strong></span>
                      <span className="flex items-center gap-1">
                        {t("typeContentOq.delivered")}
                        <strong style={{ color: item.delivered ? "#15803d" : "#b91c1c" }}>
                          <CalendarCheck className="w-3.5 h-3.5 inline -mt-0.5 mr-0.5" />
                          {item.delivered ? t("typeContentOq.yes") : t("typeContentOq.no")}
                        </strong>
                      </span>
                    </>
                  ) : (
                    <>
                      <span>{t("typeContentOq.opensAt")} <strong style={{ color: "#012970" }}>{formatDateTime(item.availableFrom)}</strong></span>
                      <span>{t("typeContentOq.deadline")} <strong style={{ color: "#012970" }}>{formatDateTime(item.deadline)}</strong></span>
                    </>
                  )}
                  {config.filterControlType === "oraliq" && oraliqPoints(item) != null && (
                    <span>{t("typeContentOq.points")} <strong style={{ color: "#7c3aed" }}>{oraliqPoints(item)}</strong></span>
                  )}
                  {item.maxScore != null && <span>{t("typeContentOq.maxScore")} <strong style={{ color: "#012970" }}>{item.maxScore}</strong></span>}
                  {item.durationMinutes != null && <span>{t("typeContentOq.duration")} <strong style={{ color: "#012970" }}>{t("typeContentOq.minutesUnit", { n: item.durationMinutes })}</strong></span>}
                  {item.trainingLoad != null && <span>{t("typeContentOq.load")} <strong style={{ color: "#012970" }}>{t("typeContentOq.hoursUnit", { n: item.trainingLoad })}</strong></span>}
                  {item.controlType && item.attemptsCount != null && <span>{t("typeContentOq.attempts")} <strong style={{ color: "#012970" }}>{item.attemptsCount}</strong></span>}
                  {/* Har guruh nusxasining o'z soni bor — bazadagi (106) emas, talabaga beriladigani ko'rinsin */}
                  {item.type === "exam" && item.questionCount > 0 && (() => {
                    const shown = item.questionDisplayCount && item.questionDisplayCount > 0 && item.questionDisplayCount < item.questionCount
                      ? item.questionDisplayCount : item.questionCount
                    return (
                      <span>{t("typeContentOq.shownToStudent")} <strong style={{ color: "#0e58a8" }}>{shown}</strong>
                        {shown < item.questionCount && <span> / {item.questionCount}</span>}
                      </span>
                    )
                  })()}
                </div>

                {win && (win.ended || reopenReq) && (
                  <div className="flex flex-wrap items-center gap-2">
                    {inArchive ? (
                      <span className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                        style={{ color: "#475569", backgroundColor: "#f1f5f9", fontFamily: "var(--font-poppins)" }}>
                        <Archive className="w-3.5 h-3.5" /> {t("typeContentOq.archive.badge")}
                      </span>
                    ) : win.ended && (win.open ? (
                      <span className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                        style={{ color: "#b45309", backgroundColor: "#fffbeb", border: "1px solid #fde68a", fontFamily: "var(--font-poppins)" }}>
                        <Hourglass className="w-3.5 h-3.5" /> {reopenLeftLabel(t, win.closesAt, now, "long")}
                      </span>
                    ) : win.secondOpen ? null : (
                      <span className="flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full"
                        title={t("typeContentOq.reopen.closedHint", { days: REOPEN_WINDOW_DAYS })}
                        style={{ color: "#fff", backgroundColor: "#dc2626", fontFamily: "var(--font-poppins)" }}>
                        <Lock className="w-3.5 h-3.5" /> {t("typeContentOq.reopen.closed")}
                      </span>
                    ))}
                    {/* 2-qayta topshirish: arxivdagi kartada ham ko'rinadi (30 kungacha) */}
                    {win.ended && win.secondOpen && (
                      <span className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
                        title={t("typeContentOq.reopen2.hint", { days: REOPEN_WINDOW_DAYS, second: SECOND_RETAKE_DAYS })}
                        style={{ color: "#6d28d9", backgroundColor: "#f5f3ff", border: "1px solid #ddd6fe", fontFamily: "var(--font-poppins)" }}>
                        <Hourglass className="w-3.5 h-3.5" /> {t("typeContentOq.reopen2.left", { left: reopenLeftLabel(t, win.secondClosesAt ?? null, now, "short") })}
                      </span>
                    )}
                    {reopenReq && <ReopenStatusPill req={reopenReq} />}
                  </div>
                )}

                {/* Oraliq topshirig'i fayli — API uni `file` sifatida beradi */}
                {!item.docFile && item.file && item.type === "assignment" && (
                  <TaskFileCard files={[item.file]} controlType={item.controlType} audience="teacher" />
                )}
                {item.docFile && (
                  <a
                    href={teachingApi.fileUrl(item.docFile.url)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-medium w-fit px-3 py-1.5 rounded-[6px]"
                    style={{ color: "#0e58a8", backgroundColor: "#f0f5ff", fontFamily: "var(--font-poppins)" }}
                  >
                    <Download className="w-3.5 h-3.5" />
                    {item.docFile.originalName}
                  </a>
                )}
                {item.videoFile && (
                  <div className="flex items-center gap-2 text-xs font-medium w-fit px-3 py-1.5 rounded-[6px]"
                    style={{ color: "#7c3aed", backgroundColor: "#f5f3ff", fontFamily: "var(--font-poppins)" }}>
                    <Video className="w-3.5 h-3.5" />
                    {item.videoFile.originalName}
                  </div>
                )}
                {item.meetingLink && (
                  <a
                    href={item.meetingLink.startsWith("http") ? item.meetingLink : `https://${item.meetingLink}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-2 text-xs font-medium w-fit px-3 py-1.5 rounded-[6px]"
                    style={{ color: "#0891b2", backgroundColor: "#ecfeff", fontFamily: "var(--font-poppins)" }}
                  >
                    <LinkIcon className="w-3.5 h-3.5" />
                    {t("typeContentOq.meetingPrefix")} {item.meetingLink.length > 40 ? item.meetingLink.slice(0, 40) + "…" : item.meetingLink}
                  </a>
                )}

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  {config.type === "exam" && item.type === "exam" && (
                    <button
                      onClick={() => setQuestionsFor(item)}
                      className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors"
                      style={{ color: "#7c3aed", border: "1px solid #e9d5ff", fontFamily: "var(--font-poppins)" }}
                    >
                      <HelpCircle className="w-3.5 h-3.5" />
                      {t("typeContentOq.questions")}{item.questionCount > 0 ? ` (${item.questionCount})` : ""}
                    </button>
                  )}
                  {config.gradable && (
                    <button
                      onClick={() => setGradingFor(item)}
                      className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors"
                      style={{ color: "#0e58a8", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}
                    >
                      <Users className="w-3.5 h-3.5" />
                      {t("typeContentOq.viewGrade")}
                    </button>
                  )}
                  {!config.readOnly && win && win.ended && win.open && (
                    <button
                      onClick={() => setReopenFor(item)}
                      className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors"
                      style={{ color: "#b45309", border: "1px solid #fde68a", backgroundColor: "#fffbeb", fontFamily: "var(--font-poppins)" }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t("typeContentOq.reopen.button")}
                    </button>
                  )}
                  {!config.readOnly && win && win.ended && win.secondOpen && (
                    <button
                      onClick={() => setReopenFor(item)}
                      className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors"
                      style={{ color: "#6d28d9", border: "1px solid #ddd6fe", backgroundColor: "#f5f3ff", fontFamily: "var(--font-poppins)" }}
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      {t("typeContentOq.reopen2.button")}
                    </button>
                  )}
                  {!config.readOnly && config.type === "exam" && !!item.controlType && (
                    <button
                      onClick={() => setCopyFor(item)}
                      className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors"
                      style={{ color: "#0891b2", border: "1px solid #a5f3fc", fontFamily: "var(--font-poppins)" }}
                    >
                      <Copy className="w-3.5 h-3.5" />
                      {t("typeContentOq.copy.button")}
                    </button>
                  )}
                  {!config.readOnly && (
                    <>
                      <button
                        onClick={() => openEditForm(item)}
                        className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors"
                        style={{ color: "#445b7a", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                        {t("typeContentOq.edit")}
                      </button>
                      <button
                        onClick={() => handleDelete(item.id)}
                        className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors"
                        style={{ color: "#dc2626", border: "1px solid #fecaca", fontFamily: "var(--font-poppins)" }}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        {t("typeContentOq.delete")}
                      </button>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )
      })()}

      {showForm && (
        <ContentFormModal
          config={config}
          groups={groups}
          scheduleItems={scheduleItems}
          form={form}
          setForm={setForm}
          editing={editingId !== null}
          editingId={editingId}
          saving={saving}
          error={formError}
          note={formNote}
          onClose={closeForm}
          onSubmit={handleSubmitForm}
        />
      )}

      {(showHemisPicker || hemisFocus) && (
        <HemisControlPickerModal
          groups={groups}
          existing={items}
          onPick={(prefill, note) => { closeHemisFocus(); openCreateForm(prefill, note) }}
          onManual={() => { closeHemisFocus(); openCreateForm() }}
          onClose={() => { closeHemisFocus(); setShowHemisPicker(false) }}
          focusKey={hemisFocus}
        />
      )}

      {gradingFor && (
        <GradingModal content={gradingFor} onClose={() => setGradingFor(null)} readOnly={config.readOnly} />
      )}

      {questionsFor && (
        <QuestionsModal
          content={questionsFor}
          onClose={() => setQuestionsFor(null)}
          onSaved={refetch}
        />
      )}

      {reopenFor && (
        <ReopenRequestModal
          content={reopenFor}
          groupName={groups.find(g => g.id === reopenFor.groupId)?.name ?? t("typeContentOq.groupFallback", { id: reopenFor.groupId })}
          onClose={() => setReopenFor(null)}
          onChanged={refetchReopen}
        />
      )}

      {copyFor && (
        <CopyToGroupsModal
          content={copyFor}
          groups={groups}
          scheduleItems={scheduleItems}
          onClose={() => setCopyFor(null)}
          onDone={refetch}
        />
      )}
    </div>
  )
}

/* ── Oraliq / mustaqil ishni qayta ochish (2026-11-27) ─────────────────
   Muddat tugagach 5 kun ichida o'qituvchi talabalarni belgilab adminga
   so'rov yuboradi, admin tasdiqlasa o'shalarga bir martalik ruxsat
   ochiladi. 5 kundan keyin karta qizil — qayta ochib bo'lmaydi.
   10 kundan keyin karta "Arxiv" bo'limiga o'tadi. */
const DAY_MS = 24 * 60 * 60 * 1000
const HOUR_MS = 60 * 60 * 1000

function isScoredControl(i: { controlType: string | null }): boolean {
  return i.controlType === "oraliq" || i.controlType === MUSTAQIL_CONTROL
}

/** "3 kun qoldi" / "5 soat qoldi" — qayta ochish oynasi yopilguncha */
function reopenLeftLabel(t: TFunc, closesAt: string | null, now: number, variant: "long" | "short"): string {
  const left = closesAt ? new Date(closesAt).getTime() - now : 0
  if (left >= DAY_MS) {
    return t(variant === "long" ? "typeContentOq.reopen.leftDays" : "typeContentOq.reopen.leftShortDays", { n: Math.ceil(left / DAY_MS) })
  }
  return t(variant === "long" ? "typeContentOq.reopen.leftHours" : "typeContentOq.reopen.leftShortHours", { n: Math.max(1, Math.ceil(left / HOUR_MS)) })
}

const REOPEN_STATUS_STYLE: Record<ReopenStatus, { color: string; bg: string; Icon: typeof Lock }> = {
  pending:   { color: "#1d4ed8", bg: "#eff6ff", Icon: Send },
  approved:  { color: "#15803d", bg: "#f0fdf4", Icon: CheckCircle2 },
  rejected:  { color: "#b91c1c", bg: "#fef2f2", Icon: XCircle },
  expired:   { color: "#64748b", bg: "#f1f5f9", Icon: Clock },
  cancelled: { color: "#64748b", bg: "#f1f5f9", Icon: X },
}

function ReopenStatusPill({ req }: { req: ReopenRequest }) {
  const { t } = useLanguage()
  const s = REOPEN_STATUS_STYLE[req.status]
  const second = req.round === 2
  return (
    <span className="flex items-center gap-1.5 text-xs font-medium px-2.5 py-1 rounded-full"
      title={req.adminNote ? t("typeContentOq.reopen.adminNote", { note: req.adminNote }) : undefined}
      style={{ color: s.color, backgroundColor: s.bg, fontFamily: "var(--font-poppins)" }}>
      <s.Icon className="w-3.5 h-3.5" />
      {second && <strong>{t("typeContentOq.reopen2.short")} ·</strong>}
      {t(`typeContentOq.reopen.status.${req.status}`, { n: req.grantedCount })}
      {second && req.status === "approved" && req.retakeUntil && ` · ${t("typeContentOq.reopen2.until", { date: formatDateTime(req.retakeUntil) })}`}
    </span>
  )
}

function ReopenRequestModal({ content, groupName, onClose, onChanged }: {
  content: TeacherContent
  groupName: string
  onClose: () => void
  onChanged: () => void
}) {
  const { t } = useLanguage()
  const { data, loading, error, refetch } = useApi(() => teachingApi.reopenInfo(content.id), [content.id])
  const info = data?.data ?? null
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)
  const [cancelling, setCancelling] = useState<number | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [now] = useState(() => Date.now())

  const students = info?.students ?? []
  const eligible = students.filter(s => s.eligible)
  const absent = eligible.filter(s => s.submittedAt === null)
  const pendingReq = info?.requests.find(r => r.status === "pending") ?? null
  const history = (info?.requests ?? []).filter(r => r.status !== "pending")
  const win = info?.window ?? null
  // Hozir qaysi bosqich: 1 — oddiy qayta ochish (5 kun), 2 — 2-qayta
  // topshirish (30 kungacha), null — hech biri (eski backendda round yo'q)
  const round = win ? (win.round !== undefined ? win.round : win.open ? 1 : null) : null
  const second = round === 2
  const canSend = round !== null && !pendingReq
  const days = info?.windowDays ?? REOPEN_WINDOW_DAYS
  const secondDays = info?.secondDays ?? SECOND_RETAKE_DAYS
  const font = { fontFamily: "var(--font-poppins)" }

  function toggle(id: number) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function send() {
    if (!selected.size) { setMsg({ ok: false, text: t("typeContentOq.reopen.needStudents") }); return }
    if (!reason.trim()) { setMsg({ ok: false, text: t("typeContentOq.reopen.needReason") }); return }
    setBusy(true)
    setMsg(null)
    try {
      const res = await teachingApi.createReopenRequest(content.id, [...selected], reason.trim())
      setMsg({ ok: true, text: res.message || t("typeContentOq.reopen.sent") })
      setSelected(new Set())
      setReason("")
      await refetch()
      onChanged()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : t("typeContentOq.err.saveError") })
    } finally {
      setBusy(false)
    }
  }

  async function cancel(id: number) {
    setCancelling(id)
    setMsg(null)
    try {
      await teachingApi.cancelReopenRequest(id)
      await refetch()
      onChanged()
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : t("typeContentOq.err.saveError") })
    } finally {
      setCancelling(null)
    }
  }

  const slotLabel = content.controlType === MUSTAQIL_CONTROL
    ? t("typeContentOq.badgeMi")
    : content.kind === "ON1" || content.kind === "ON2" ? content.kind : null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(1,41,112,0.35)" }}>
      <div className="bg-white rounded-[14px] w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold flex items-center gap-2" style={{ color: "#012970", ...font }}>
              <RotateCcw className="w-5 h-5" style={{ color: second ? "#6d28d9" : "#b45309" }} />
              {t(second ? "typeContentOq.reopen2.button" : "typeContentOq.reopen.button")}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "#7293b9", ...font }}>
              {content.title}{slotLabel ? ` · ${slotLabel}` : ""} · {content.subjectName} · {groupName}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-[#f0f5ff] transition-colors" aria-label="×">
            <X className="w-5 h-5" style={{ color: "#7293b9" }} />
          </button>
        </div>

        <p className="text-xs" style={{ color: "#445b7a", ...font }}>
          {second ? t("typeContentOq.reopen2.intro", { days, second: secondDays }) : t("typeContentOq.reopen.intro", { days })}
        </p>

        {win && win.closesAt && (win.open ? (
          <div className="text-xs px-3 py-2 rounded-[8px] flex items-center gap-2" style={{ color: "#92400e", backgroundColor: "#fffbeb", border: "1px solid #fde68a", ...font }}>
            <Hourglass className="w-4 h-4 shrink-0" />
            {t("typeContentOq.reopen.until", { date: formatDateTime(win.closesAt), left: reopenLeftLabel(t, win.closesAt, now, "short") })}
          </div>
        ) : second && win.secondClosesAt ? (
          <div className="text-xs px-3 py-2 rounded-[8px] flex items-center gap-2" style={{ color: "#5b21b6", backgroundColor: "#f5f3ff", border: "1px solid #ddd6fe", ...font }}>
            <Hourglass className="w-4 h-4 shrink-0" />
            {t("typeContentOq.reopen2.untilBanner", { date: formatDateTime(win.secondClosesAt), left: reopenLeftLabel(t, win.secondClosesAt, now, "short") })}
          </div>
        ) : (
          <div className="text-xs font-medium px-3 py-2 rounded-[8px] flex items-center gap-2" style={{ color: "#fff", backgroundColor: "#dc2626", ...font }}>
            <Lock className="w-4 h-4 shrink-0" />
            {t("typeContentOq.reopen.closedBanner", { date: formatDateTime(win.secondClosesAt ?? win.closesAt) })}
          </div>
        ))}

        {msg && (
          <div className="text-sm px-3 py-2 rounded-[6px]"
            style={{ backgroundColor: msg.ok ? "#f0fdf4" : "#fef2f2", color: msg.ok ? "#15803d" : "#b91c1c", ...font }}>
            {msg.text}
          </div>
        )}

        {pendingReq && (
          <div className="rounded-[10px] px-4 py-3 flex flex-col gap-2" style={{ backgroundColor: "#eff6ff", border: "1px solid #bfdbfe" }}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="text-sm font-semibold flex items-center gap-1.5" style={{ color: "#1d4ed8", ...font }}>
                <Send className="w-4 h-4" />
                {t("typeContentOq.reopen.pendingBox", { n: pendingReq.students.length, date: formatDateTime(pendingReq.createdAt) })}
              </span>
              <button onClick={() => cancel(pendingReq.id)} disabled={cancelling === pendingReq.id}
                className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] disabled:opacity-60"
                style={{ color: "#dc2626", border: "1px solid #fecaca", backgroundColor: "#fff", ...font }}>
                {cancelling === pendingReq.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <X className="w-3.5 h-3.5" />}
                {t("typeContentOq.reopen.cancel")}
              </button>
            </div>
            <p className="text-xs" style={{ color: "#445b7a", ...font }}>{pendingReq.reason}</p>
            <p className="text-xs" style={{ color: "#012970", ...font }}>{pendingReq.students.map(s => s.fullName).join(", ")}</p>
          </div>
        )}

        {loading && !info ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : students.length === 0 ? (
          <p className="text-sm" style={{ color: "#7293b9", ...font }}>{t("typeContentOq.reopen.noStudents")}</p>
        ) : (
          <div className="flex flex-col gap-2">
            {canSend && (
              <div className="flex items-center gap-2 flex-wrap">
                {absent.length > 0 && (
                  <button type="button" onClick={() => setSelected(new Set(absent.map(s => s.userId)))}
                    className="text-xs font-medium px-3 py-1.5 rounded-[6px]" style={{ color: "#0e58a8", border: "1px solid #d8e6f7", ...font }}>
                    {t("typeContentOq.reopen.selectAbsent", { n: absent.length })}
                  </button>
                )}
                {eligible.length > 0 && eligible.length !== absent.length && (
                  <button type="button" onClick={() => setSelected(new Set(eligible.map(s => s.userId)))}
                    className="text-xs font-medium px-3 py-1.5 rounded-[6px]" style={{ color: "#0e58a8", border: "1px solid #d8e6f7", ...font }}>
                    {t("typeContentOq.reopen.selectAll", { n: eligible.length })}
                  </button>
                )}
                {selected.size > 0 && (
                  <button type="button" onClick={() => setSelected(new Set())}
                    className="text-xs font-medium px-2 py-1.5" style={{ color: "#7293b9", ...font }}>
                    {t("typeContentOq.reopen.clear")}
                  </button>
                )}
              </div>
            )}
            <div className="overflow-x-auto rounded-[10px]" style={{ border: "1px solid #e5edf7" }}>
              <table className="w-full text-sm" style={{ borderCollapse: "collapse", ...font }}>
                <thead>
                  <tr style={{ backgroundColor: "#f6f9ff" }}>
                    {["", "#", t("typeContentOq.reopen.colStudent"), t("typeContentOq.reopen.colResult"), t("typeContentOq.reopen.colStatus")].map((h, i) => (
                      <th key={i} className="px-3 py-2 text-left text-[11px] font-semibold uppercase tracking-wider" style={{ color: "#7293b9" }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {students.map((s, i) => {
                    const status = s.retakeGranted ? { key: "granted", color: "#1d4ed8", bg: "#eff6ff" }
                      : s.pending ? { key: "pending", color: "#1d4ed8", bg: "#eff6ff" }
                      : s.passed ? { key: "passed", color: "#15803d", bg: "#f0fdf4" }
                      : second && s.secondRetakeUsed ? { key: "secondUsed", color: "#6d28d9", bg: "#f5f3ff" }
                      : s.submittedAt ? { key: "failed", color: "#b45309", bg: "#fffbeb" }
                      : { key: "absent", color: "#b91c1c", bg: "#fef2f2" }
                    return (
                      <tr key={s.userId} style={{ borderTop: "1px solid #eef3fa" }}>
                        <td className="w-8 px-3 py-2">
                          {canSend && s.eligible && (
                            <input type="checkbox" checked={selected.has(s.userId)} onChange={() => toggle(s.userId)}
                              className="h-4 w-4 cursor-pointer" aria-label={s.fullName} />
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs" style={{ color: "#7293b9" }}>{i + 1}</td>
                        <td className="px-3 py-2 text-[13px] font-medium" style={{ color: "#012970" }}>{s.fullName}</td>
                        <td className="px-3 py-2 text-xs whitespace-nowrap" style={{ color: "#445b7a" }}>
                          {s.submittedAt ? `${s.grade ?? "—"}${content.maxScore ? ` / ${content.maxScore}` : ""}` : "—"}
                        </td>
                        <td className="px-3 py-2">
                          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap" style={{ color: status.color, backgroundColor: status.bg }}>
                            {t(`typeContentOq.reopen.st.${status.key}`)}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {canSend && students.length > 0 && (
          <div>
            <label className={labelCls} style={{ color: "#445b7a", ...font }}>{t("typeContentOq.reopen.reasonLabel")}</label>
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={2} maxLength={1000}
              placeholder={t("typeContentOq.reopen.reasonPh")} className={inputCls} style={font} />
          </div>
        )}

        {history.length > 0 && (
          <div className="flex flex-col gap-2">
            <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "#7293b9", ...font }}>{t("typeContentOq.reopen.history")}</p>
            {history.map(r => (
              <div key={r.id} className="rounded-[8px] px-3 py-2 flex flex-col gap-1" style={{ border: "1px solid #eef3fa" }}>
                <div className="flex items-center gap-2 flex-wrap">
                  <ReopenStatusPill req={r} />
                  <span className="text-xs" style={{ color: "#7293b9", ...font }}>{formatDateTime(r.createdAt)} · {r.students.length}</span>
                </div>
                <p className="text-xs" style={{ color: "#445b7a", ...font }}>{r.reason}</p>
                {r.adminNote && <p className="text-xs" style={{ color: "#b91c1c", ...font }}>{t("typeContentOq.reopen.adminNote", { note: r.adminNote })}</p>}
              </div>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-[8px] text-sm font-medium"
            style={{ color: "#445b7a", border: "1px solid #d8e6f7", ...font }}>
            {t("typeContentOq.copy.close")}
          </button>
          {canSend && students.length > 0 && (
            <button onClick={send} disabled={busy || selected.size === 0}
              className="flex items-center gap-2 px-4 py-2.5 rounded-[8px] text-sm font-medium disabled:opacity-60"
              style={{ backgroundColor: second ? "#6d28d9" : "#b45309", color: "#fff", ...font }}>
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              {t("typeContentOq.reopen.send", { n: selected.size })}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

/* Oraliq/yakuniy nazoratni (savollari bilan) boshqa guruhlarga tarqatish:
   bir guruhda yaratib, savollarini kiritgach qolgan guruhlarga bir bosishda. */
function CopyToGroupsModal({
  content, groups, scheduleItems, onClose, onDone,
}: {
  content: TeacherContent
  groups: TeacherGroup[]
  scheduleItems: TeacherScheduleItem[]
  onClose: () => void
  onDone: () => void
}) {
  const { t } = useLanguage()
  const [selected, setSelected] = useState<Set<number>>(new Set())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<{ message: string; skipped: { groupId: number; reason: string }[] } | null>(null)

  // Jadvalda shu fan o'tiladigan guruhlar; jadvalda ma'lumot bo'lmasa — barchasi
  const options = useMemo(() => {
    const subj = content.subjectName.trim().toLowerCase()
    const withSubject = new Set(scheduleItems.filter(s => s.subjectName.trim().toLowerCase() === subj).map(s => Number(s.groupId)))
    const others = groups.filter(g => g.id !== content.groupId)
    return withSubject.size ? others.filter(g => withSubject.has(g.id)) : others
  }, [groups, scheduleItems, content])
  const groupName = (id: number) => groups.find(g => g.id === id)?.name ?? t("typeContentOq.groupFallback", { id })

  function toggle(id: number) {
    setSelected(prev => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  async function submit() {
    if (!selected.size) return
    setSaving(true)
    setError(null)
    try {
      const res = await teachingApi.copyToGroups(content.id, [...selected])
      setResult({ message: res.message, skipped: res.data.skipped })
      setSelected(new Set())
      onDone()
    } catch (err) {
      setError(err instanceof Error ? err.message : t("typeContentOq.err.saveError"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(1,41,112,0.35)" }}>
      <div className="bg-white rounded-[14px] w-full max-w-md max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.copy.title")}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
              {content.title}{content.kind === "ON1" || content.kind === "ON2" ? ` · ${content.kind}` : ""} · {content.subjectName} · {groupName(content.groupId)}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-[#f0f5ff] transition-colors">
            <X className="w-5 h-5" style={{ color: "#7293b9" }} />
          </button>
        </div>

        <p className="text-xs" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
          {t(content.type === "assignment" ? "typeContentOq.copy.hintTask" : "typeContentOq.copy.hint", { n: content.questionCount })}
        </p>

        {error && (
          <div className="text-sm px-3 py-2 rounded-[6px]" style={{ backgroundColor: "#fef2f2", color: "#b91c1c", fontFamily: "var(--font-poppins)" }}>
            {error}
          </div>
        )}
        {result && (
          <div className="text-sm px-3 py-2 rounded-[6px] flex flex-col gap-1" style={{ backgroundColor: "#f0fdf4", color: "#15803d", fontFamily: "var(--font-poppins)" }}>
            <span>{result.message}</span>
            {result.skipped.map(s => (
              <span key={s.groupId} className="text-xs" style={{ color: "#92400e" }}>{groupName(s.groupId)}: {s.reason}</span>
            ))}
          </div>
        )}

        {options.length === 0 ? (
          <p className="text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.copy.noGroups")}</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <button type="button"
              onClick={() => setSelected(selected.size === options.length ? new Set() : new Set(options.map(g => g.id)))}
              className="text-xs font-medium w-fit" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
              {selected.size === options.length ? t("typeContentOq.copy.clear") : t("typeContentOq.copy.all", { n: options.length })}
            </button>
            {options.map(g => (
              <label key={g.id} className="flex items-center gap-2 px-3 py-2 rounded-[8px] cursor-pointer text-sm"
                style={{ border: `1px solid ${selected.has(g.id) ? "#0e58a8" : "#d8e6f7"}`, color: "#012970", fontFamily: "var(--font-poppins)" }}>
                <input type="checkbox" checked={selected.has(g.id)} onChange={() => toggle(g.id)} />
                {g.name}
              </label>
            ))}
          </div>
        )}

        <div className="flex justify-end gap-2">
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-[8px] text-sm font-medium"
            style={{ color: "#445b7a", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
            {t("typeContentOq.copy.close")}
          </button>
          <button onClick={submit} disabled={saving || selected.size === 0}
            className="flex items-center gap-2 px-4 py-2.5 rounded-[8px] text-sm font-medium disabled:opacity-60"
            style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Copy className="w-4 h-4" />}
            {t("typeContentOq.copy.submit", { n: selected.size })}
          </button>
        </div>
      </div>
    </div>
  )
}

/* HEMIS'da o'quv bo'limi qo'ygan nazoratlar (subject-exam-list): «Oraliq nazorat»
   va «Boshqa nazoratlar»dagi turlar (masalan «1-on», «2-on»). O'qituvchi bittasini
   tanlaydi — guruh, fan, sana/vaqt va ON1/ON2 forma ichiga o'zi tushadi.
   Yakuniy va joriy nazoratlar bu ro'yxatga kirmaydi. */
interface HemisControlRow {
  key: string
  groupId: number | null
  groupName: string
  subjectName: string
  typeName: string
  slot: "ON1" | "ON2" | ""
  date: string
  startTime: string
  endTime: string
  pairName: string
  ts: number
}

// «1-on», «ON-2», «2-oraliq» → ON1/ON2; aniqlanmasa o'qituvchi o'zi tanlaydi
function guessOraliqSlot(name: string): HemisControlRow["slot"] {
  const m = name.match(/(?<!\d)([12])\s*[-–.]?\s*(?:on|oraliq|он|оралиқ)(?!\p{L})/iu)
    ?? name.match(/(?<!\p{L})(?:on|oraliq|он|оралиқ)\s*[-–.]?\s*([12])(?!\d)/iu)
  return m ? (m[1] === "1" ? "ON1" : "ON2") : ""
}

function toHemisControlRow(item: unknown): HemisControlRow | null {
  const record = asRecord(item)
  const typeName = recordLabel(record.examType)
  const lowered = typeName.toLowerCase()
  if (lowered.includes("yakuniy") || lowered.includes("final") || lowered.includes("joriy")) return null
  const groupName = recordLabel(record.group)
  // LMS faqat masofaviy guruhlar uchun (IK-M-124, MI(M)-125)
  if (!/-M-|\(M\)/i.test(groupName)) return null
  const ts = Number(record.examDate) || 0
  const pair = asRecord(record.lessonPair)
  const groupId = Number(recordId(record.group))
  return {
    key: recordId(record) || `${groupId}-${recordId(record.subject)}-${ts}`,
    groupId: Number.isFinite(groupId) && groupId > 0 ? groupId : null,
    groupName,
    subjectName: recordLabel(record.subject),
    typeName,
    slot: guessOraliqSlot(typeName),
    date: ts ? toLocalParts(new Date(ts * 1000).toISOString()).date : "",
    startTime: textValue(pair.start_time) ?? "",
    endTime: textValue(pair.end_time) ?? "",
    pairName: textValue(pair.name) ?? "",
    ts,
  }
}

function HemisControlPickerModal({
  groups, existing, onPick, onManual, onClose, focusKey = null,
}: {
  groups: TeacherGroup[]
  existing: TeacherContent[]
  onPick: (prefill: Partial<FormState>, note: string) => void
  onManual: () => void
  onClose: () => void
  /** Nazoratlar ro'yxatidan bosilgan HEMIS nazorati — ro'yxatda faqat u ko'rsatiladi */
  focusKey?: string | null
}) {
  const { t } = useLanguage()
  const [search, setSearch] = useState("")
  const [showAll, setShowAll] = useState(false)
  const { data, loading, error, refetch } = useApi(
    () => hemisApi.employeeData("controls", { _education_year: String(academicYearStart()) }),
    []
  )

  const rows = useMemo(() => {
    const list = normalizeHemisItems(data?.data)
      .map(toHemisControlRow)
      .filter((row): row is HemisControlRow => row !== null)
    list.sort((a, b) => a.ts - b.ts || a.subjectName.localeCompare(b.subjectName) || a.groupName.localeCompare(b.groupName))
    const focused = focusKey && !showAll ? list.filter(row => row.key === focusKey) : []
    if (focused.length) return focused
    const query = search.trim().toLowerCase()
    if (!query) return list
    return list.filter(row => `${row.subjectName} ${row.groupName} ${row.typeName}`.toLowerCase().includes(query))
  }, [data, search, focusKey, showAll])
  const focusedOnly = !!focusKey && !showAll && rows.length === 1 && rows[0].key === focusKey

  const ownGroupIds = useMemo(() => new Set(groups.map(g => g.id)), [groups])

  // Shu guruh+fan+ON uchun faol oraliq allaqachon yaratilgan bo'lsa — qayta yaratib bo'lmaydi
  function alreadyCreated(row: HemisControlRow) {
    if (!row.slot || row.groupId === null) return false
    const subject = row.subjectName.trim().toLowerCase()
    return existing.some(c => c.isActive && c.groupId === row.groupId && c.kind === row.slot
      && c.subjectName.trim().toLowerCase() === subject)
  }

  function dateLabel(row: HemisControlRow) {
    const parts = [
      row.date ? row.date.split("-").reverse().join(".") : "",
      row.pairName ? t("typeContentOq.hemisPick.pair", { n: row.pairName }) : "",
      row.startTime && row.endTime ? `${row.startTime}–${row.endTime}` : "",
    ]
    return parts.filter(Boolean).join(" · ")
  }

  function pick(row: HemisControlRow) {
    const hasPair = Boolean(row.startTime && row.endTime)
    onPick({
      groupId: row.groupId !== null ? String(row.groupId) : "",
      subjectName: row.subjectName,
      title: row.slot ? t("typeContentOq.hemisPick.slotTitle", { n: row.slot === "ON1" ? 1 : 2 }) : row.typeName,
      slot: row.slot,
      availableFromDate: row.date,
      availableFromTime: row.date ? (hasPair ? row.startTime : "00:00") : "",
      deadlineDate: row.date,
      deadlineTime: row.date ? (hasPair ? row.endTime : "23:59") : "",
    }, t("typeContentOq.hemisPick.fromHemis", { info: [row.typeName, row.groupName, dateLabel(row)].filter(Boolean).join(" · ") }))
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(1,41,112,0.35)" }}>
      <div className="bg-white rounded-[14px] w-full max-w-2xl max-h-[90vh] p-6 flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.hemisPick.title")}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.hemisPick.subtitle")}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-[#f0f5ff] transition-colors">
            <X className="w-5 h-5" style={{ color: "#7293b9" }} />
          </button>
        </div>

        <div className="relative">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: "#7293b9" }} />
          <input className={`${inputCls} pl-9`} style={{ fontFamily: "var(--font-poppins)" }}
            value={search} onChange={e => { setSearch(e.target.value); setShowAll(true) }} placeholder={t("typeContentOq.hemisPick.search")} />
        </div>

        {focusedOnly && (
          <div className="flex items-center justify-between gap-2 flex-wrap px-3 py-2 rounded-[8px]"
            style={{ backgroundColor: "#eef4ff", fontFamily: "var(--font-poppins)" }}>
            <span className="text-xs font-medium" style={{ color: "#0e58a8" }}>{t("typeContentOq.hemisPick.focused")}</span>
            <button type="button" onClick={() => setShowAll(true)} className="text-xs font-semibold underline" style={{ color: "#0e58a8" }}>
              {t("typeContentOq.hemisPick.showAll")}
            </button>
          </div>
        )}

        <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2">
          {loading ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : rows.length === 0 ? (
            <p className="text-sm text-center py-6" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.hemisPick.empty")}
            </p>
          ) : rows.map(row => {
            const created = alreadyCreated(row)
            const notOwn = row.groupId === null || !ownGroupIds.has(row.groupId)
            const disabled = created || notOwn
            return (
              <button key={row.key} type="button" disabled={disabled} onClick={() => pick(row)}
                className="text-left px-4 py-3 rounded-[10px] flex items-start justify-between gap-3 transition-colors enabled:hover:bg-[#f6f9ff] disabled:opacity-60 disabled:cursor-not-allowed"
                style={{ border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
                <div className="min-w-0">
                  <div className="text-sm font-medium" style={{ color: "#012970" }}>{row.subjectName}</div>
                  <div className="text-xs mt-0.5" style={{ color: "#445b7a" }}>
                    {row.groupName}{dateLabel(row) ? ` · ${dateLabel(row)}` : ""}
                  </div>
                  {(created || notOwn) && (
                    <div className="text-xs mt-1" style={{ color: created ? "#15803d" : "#92400e" }}>
                      {created ? t("typeContentOq.hemisPick.exists") : t("typeContentOq.hemisPick.notYourGroup")}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {row.slot && (
                    <span className="text-xs font-semibold px-2 py-0.5 rounded-full" style={{ backgroundColor: "#eef4ff", color: "#0e58a8" }}>
                      {row.slot}
                    </span>
                  )}
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: "#f6f9ff", color: "#445b7a", border: "1px solid #d8e6f7" }}>
                    {row.typeName}
                  </span>
                </div>
              </button>
            )
          })}
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <button onClick={onManual} className="text-sm font-medium" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
            {t("typeContentOq.hemisPick.manual")}
          </button>
          <button onClick={onClose}
            className="px-4 py-2.5 rounded-[8px] text-sm font-medium"
            style={{ color: "#445b7a", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
            {t("typeContentOq.copy.close")}
          </button>
        </div>
      </div>
    </div>
  )
}

function formatFileSize(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${Math.max(1, Math.round(bytes / 1024))} KB`
}

/* Fayl tanlash: tortib tashlash yoki bosib tanlash; tanlangach nomi va hajmi */
function FilePickZone({ file, onChange, accept, hint, color = "#0e58a8" }: {
  file: File | null
  onChange: (file: File | null) => void
  accept: string
  hint?: string
  color?: string
}) {
  const { t } = useLanguage()
  const [over, setOver] = useState(false)

  if (file) {
    return (
      <div className="flex items-center gap-3 px-3 py-2.5 rounded-[8px] bg-white" style={{ border: "1px solid rgba(1,41,112,0.15)" }}>
        <div className="w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0" style={{ backgroundColor: "#f0f5ff" }}>
          <FileIcon className="w-4 h-4" style={{ color }} />
        </div>
        <div className="flex-1 min-w-0" style={{ fontFamily: "var(--font-poppins)" }}>
          <div className="text-sm font-medium truncate" style={{ color: "#012970" }}>{file.name}</div>
          <div className="text-[11px]" style={{ color: "#7293b9" }}>{formatFileSize(file.size)}</div>
        </div>
        <button type="button" onClick={() => onChange(null)} title={t("typeContentOq.form.remove")}
          className="p-1.5 rounded-full transition-colors hover:bg-[#fef2f2]">
          <X className="w-4 h-4" style={{ color: "#b91c1c" }} />
        </button>
      </div>
    )
  }

  return (
    <label
      onDragOver={e => { e.preventDefault(); setOver(true) }}
      onDragLeave={() => setOver(false)}
      onDrop={e => {
        e.preventDefault()
        setOver(false)
        const dropped = e.dataTransfer.files?.[0]
        if (dropped) onChange(dropped)
      }}
      className="flex flex-col items-center justify-center gap-1 px-4 py-6 rounded-[10px] cursor-pointer text-center transition-colors"
      style={{ border: `2px dashed ${over ? color : "rgba(14,88,168,0.3)"}`, backgroundColor: over ? "#eef4ff" : "#fff", fontFamily: "var(--font-poppins)" }}>
      <div className="w-10 h-10 rounded-full flex items-center justify-center mb-1" style={{ backgroundColor: "#f0f5ff" }}>
        <Upload className="w-5 h-5" style={{ color }} />
      </div>
      <span className="text-sm font-medium" style={{ color: "#012970" }}>{t("typeContentOq.form.dropTitle")}</span>
      <span className="text-xs" style={{ color: "#7293b9" }}>
        {t("typeContentOq.form.dropOr")} <span className="font-semibold underline" style={{ color }}>{t("typeContentOq.form.dropChoose")}</span>
      </span>
      {hint && <span className="text-[11px] mt-1" style={{ color: "#94a3b8" }}>{hint}</span>}
      <input type="file" accept={accept} className="hidden"
        onChange={e => { onChange(e.target.files?.[0] ?? null); e.target.value = "" }} />
    </label>
  )
}

function ContentFormModal({
  config, groups, scheduleItems, form, setForm, editing, editingId = null, saving, error, note, onClose, onSubmit,
}: {
  config: TypeConfig
  groups: TeacherGroup[]
  scheduleItems: TeacherScheduleItem[]
  form: FormState
  setForm: React.Dispatch<React.SetStateAction<FormState>>
  editing: boolean
  /** Tahrirlanayotgan yozuv — ball taqsimotida o'zining eski balli hisobga olinmaydi */
  editingId?: number | null
  saving: boolean
  error: string | null
  /** Forma qayerdan to'ldirilgani (masalan HEMIS nazoratidan) */
  note?: string | null
  onClose: () => void
  onSubmit: () => void
}) {
  const { t } = useLanguage()
  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm(prev => ({ ...prev, [key]: value }))
  }

  // Guruhdagi fanlar: HEMIS dars jadvali + o'qituvchining shu guruhdagi
  // kontenti (jadvali yo'q guruhda ham fan ro'yxatda bo'lsin). Bitta fan
  // bo'lsa — o'zi tanlanadi.
  const [groupSubjects, setGroupSubjects] = useState<string[]>([])
  async function changeGroup(groupId: string) {
    setForm(prev => ({ ...prev, groupId, subjectName: "" }))
    setGroupSubjects([])
    if (!groupId) return
    const names = new Set(scheduleItems.filter(s => String(s.groupId) === groupId).map(s => s.subjectName).filter(Boolean))
    try {
      const res = await teachingApi.mySubjects(Number(groupId))
      for (const s of res.data ?? []) if (s.subjectName) names.add(s.subjectName)
    } catch { /* jadvaldagilar bilan qoladi */ }
    const list = [...names].sort()
    setGroupSubjects(list)
    if (list.length === 1) {
      setForm(prev => prev.groupId === groupId && !prev.subjectName ? { ...prev, subjectName: list[0] } : prev)
    }
  }

  const subjects = useMemo(() => {
    const pool = form.groupId
      ? scheduleItems.filter(s => String(s.groupId) === String(form.groupId))
      : scheduleItems
    const names = new Set([...pool.map(s => s.subjectName).filter(Boolean), ...groupSubjects])
    // HEMIS nazoratidan kelgan fan nomi jadvalda bo'lmasa ham tanlangan holda ko'rinsin
    // (ro'yxat bo'sh bo'lsa — qo'lda yoziladigan maydon qoladi)
    if (names.size && form.subjectName) names.add(form.subjectName)
    return [...names].sort()
  }, [scheduleItems, form.groupId, form.subjectName, groupSubjects])

  const isLesson  = config.type === "lesson"
  const isKalendar = config.type === "kalendar"
  const isMalumot = config.type === "malumot"
  const isMavzu   = config.type === "mavzu"
  const isOraliq  = config.filterControlType === "oraliq"
  const isControl = isOraliq || config.filterControlType === "yakuniy"
  // Oraliq topshiriq shaklida: test sozlamalari o'rniga fayl; ball ma'ruzaning 35 balidan
  const isTask    = isOraliq && form.format === "assignment"
  const isMi      = isOraliq && form.controlKind === "mustaqil"
  const budgetPart = isMi ? form.gradePart : LECTURE_PART
  const { budget } = useGradeBudget(isOraliq ? form.groupId : null, isOraliq ? form.subjectName : null)
  const pointsValue = form.gradePoints.trim() ? Number(form.gradePoints) : null
  // Ball qolgan (bo'sh) balldan oshmaydi — tahrirlanayotganining o'z eski balli bo'sh hisoblanadi
  const maxPoints = budget ? Math.min(PART_TOTAL, budgetFree(budget, budgetPart, editingId).free) : PART_TOTAL

  const availFromLabel = isKalendar ? t("typeContentOq.form.availFromKalendar") : isMavzu ? t("typeContentOq.form.availFromMavzu") : t("typeContentOq.form.availFromDefault")
  const deadlineLabel  = isKalendar ? t("typeContentOq.form.deadlineKalendar") : config.gradable ? t("typeContentOq.form.deadlineGradable") : t("typeContentOq.form.deadlineDefault")

  const showAvailableFrom = !isMalumot
  const showDeadline      = config.gradable || isKalendar || isLesson
  const showMaxScore      = config.gradable && !isOraliq
  const showKind          = isLesson && !editing
  const showDocFile       = !editing && (config.hasFile || isTask)
  const showVideoFile     = isLesson && !editing
  const showMeetingLink   = isLesson

  const titlePlaceholder =
    isLesson              ? t("typeContentOq.form.titlePlaceholderLesson") :
    isMavzu               ? t("typeContentOq.form.titlePlaceholderMavzu") :
    isKalendar            ? t("typeContentOq.form.titlePlaceholderKalendar") :
    isMalumot             ? t("typeContentOq.form.titlePlaceholderMalumot") :
    config.type === "kurs-topshiriq" ? t("typeContentOq.form.titlePlaceholderKurs") :
    config.type === "exam" ? t("typeContentOq.form.titlePlaceholderExam") :
    t("typeContentOq.form.titlePlaceholderDefault")

  const descPlaceholder =
    isKalendar ? t("typeContentOq.form.descPlaceholderKalendar") :
    isMalumot  ? t("typeContentOq.form.descPlaceholderMalumot") :
    isLesson   ? t("typeContentOq.form.descPlaceholderLesson") :
    isMavzu    ? t("typeContentOq.form.descPlaceholderMavzu") :
    t("typeContentOq.form.descPlaceholderDefault")

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(1,41,112,0.35)" }}>
      <div className="bg-white rounded-[14px] w-full max-w-xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {editing ? t("typeContentOq.form.editTitle") : t("typeContentOq.form.newTitle", { item: isMi ? t("typeContentOq.miItemLabel") : config.itemLabel })}
            </h2>
            {!editing && (
              <p className="text-xs mt-0.5" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                {config.subtitle}
              </p>
            )}
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-[#f0f5ff] transition-colors">
            <X className="w-5 h-5" style={{ color: "#7293b9" }} />
          </button>
        </div>

        {note && (
          <div className="text-xs px-3 py-2 rounded-[6px]" style={{ backgroundColor: "#f0f5ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
            {note}
          </div>
        )}

        {error && (
          <div className="text-sm px-3 py-2 rounded-[6px]" style={{ backgroundColor: "#fef2f2", color: "#b91c1c", fontFamily: "var(--font-poppins)" }}>
            {error}
          </div>
        )}

        <div className="grid grid-cols-2 gap-4">

          {/* Oraliq shakli: test yoki topshiriq — yaratilgandan keyin o'zgarmaydi */}
          {isOraliq && (
            <div className="col-span-2">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.format")}</label>
              <div className="flex gap-2">
                {(["test", "assignment"] as const).map(f => {
                  const active = form.format === f
                  return (
                    <button key={f} type="button" disabled={editing} onClick={() => update("format", f)}
                      className="flex-1 px-3 py-2 rounded-[8px] text-sm font-medium transition-colors disabled:cursor-not-allowed"
                      style={{
                        border: `1px solid ${active ? "#0e58a8" : "rgba(1,41,112,0.2)"}`,
                        backgroundColor: active ? "#eef4ff" : "transparent",
                        color: active ? "#0e58a8" : editing ? "#b6c4d8" : "#445b7a",
                        fontFamily: "var(--font-poppins)",
                      }}>
                      {t(f === "test" ? "typeContentOq.form.formatTest" : "typeContentOq.form.formatAssignment")}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Guruh */}
          <div className="col-span-2 sm:col-span-1">
            <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.group")}</label>
            <select className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
              value={form.groupId} disabled={editing}
              onChange={e => changeGroup(e.target.value)}>
              <option value="">{t("typeContentOq.form.selectPlaceholder")}</option>
              {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select>
          </div>

          {/* Fan nomi */}
          <div className="col-span-2 sm:col-span-1">
            <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.subjectName")}</label>
            {subjects.length > 0 ? (
              <select className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.subjectName} onChange={e => update("subjectName", e.target.value)}>
                <option value="">{t("typeContentOq.form.selectPlaceholder")}</option>
                {subjects.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
            ) : (
              <input className={inputCls} style={{ fontFamily: "var(--font-poppins)" }} value={form.subjectName}
                onChange={e => update("subjectName", e.target.value)} placeholder={t("typeContentOq.form.subjectNamePlaceholder")} />
            )}
          </div>

          {/* Sarlavha */}
          <div className="col-span-2">
            <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.title")}</label>
            <input className={inputCls} style={{ fontFamily: "var(--font-poppins)" }} value={form.title}
              onChange={e => update("title", e.target.value)} placeholder={titlePlaceholder} />
          </div>

          {/* Tavsif */}
          <div className="col-span-2">
            <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.description")}</label>
            <textarea className={inputCls} style={{ fontFamily: "var(--font-poppins)", minHeight: 80 }} value={form.description}
              onChange={e => update("description", e.target.value)} placeholder={descPlaceholder} />
          </div>

          {/* Dars turi — faqat lesson, yaratishda */}
          {showKind && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.kind")}</label>
              <select className={inputCls} style={{ fontFamily: "var(--font-poppins)" }} value={form.kind}
                onChange={e => update("kind", e.target.value)}>
                {KIND_OPTIONS.map(k => <option key={k.value} value={k.value}>{t(k.labelKey)}</option>)}
              </select>
            </div>
          )}

          {/* Maksimal ball — topshiriq, imtihon, kurs */}
          {showMaxScore && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.maxScore")}</label>
              <input type="number" min={0} className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.maxScore} onChange={e => update("maxScore", e.target.value)} placeholder="100" />
            </div>
          )}

          {/* Mustaqil ish: qaysi qism hisobidan — ma'ruza yoki amaliyot */}
          {isMi && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("fanResurslariOq.mi.part")}</label>
              <div className="flex gap-2">
                {[LECTURE_PART, PRACTICE_PART].map(p => {
                  const active = form.gradePart === p
                  return (
                    <button key={p} type="button" onClick={() => update("gradePart", p)}
                      className="flex-1 px-3 py-2 rounded-[8px] text-sm font-medium transition-colors"
                      style={{
                        border: `1px solid ${active ? "#7c3aed" : "rgba(1,41,112,0.2)"}`,
                        backgroundColor: active ? "#f5f3ff" : "transparent",
                        color: active ? "#7c3aed" : "#445b7a",
                        fontFamily: "var(--font-poppins)",
                      }}>
                      {t(p === LECTURE_PART ? "fanResurslariOq.trainingType.lecture" : "fanResurslariOq.trainingType.practice")}
                    </button>
                  )
                })}
              </div>
            </div>
          )}

          {/* Oraliq / mustaqil ish balli — 35 balldan; qancha band / qolgani ko'rinib turadi */}
          {isOraliq && (
            <>
              <div className="col-span-2 sm:col-span-1">
                <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
                  {isMi ? t("fanResurslariOq.mi.points", { total: PART_TOTAL })
                    : form.slot ? t("typeContentOq.form.gradePointsSlot", { n: form.slot === "ON1" ? 1 : 2, total: PART_TOTAL }) : t("typeContentOq.form.gradePoints")}
                </label>
                <input type="number" min={1} max={maxPoints} className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                  value={form.gradePoints} placeholder="10"
                  onChange={e => {
                    const raw = e.target.value
                    const n = Number(raw)
                    update("gradePoints", raw.trim() && Number.isFinite(n) && n > maxPoints ? String(maxPoints) : raw)
                  }} />
                {budget && (
                  <p className="mt-1 text-xs font-medium" style={{ color: maxPoints > 0 ? "#0e58a8" : "#b91c1c", fontFamily: "var(--font-poppins)" }}>
                    {t("typeContentOq.form.pointsMax", { n: maxPoints })}
                  </p>
                )}
              </div>
              {form.groupId && form.subjectName && (
                <div className="col-span-2">
                  <GradeBudgetLine budget={budget} part={budgetPart} excludeId={editingId} points={pointsValue} />
                </div>
              )}
            </>
          )}

          {/* Davomiyligi — faqat imtihon */}
          {config.hasDuration && !isTask && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.duration")}</label>
              <input type="number" min={0} className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.durationMinutes} onChange={e => update("durationMinutes", e.target.value)} placeholder="90" />
            </div>
          )}

          {/* Talabaga ko'rsatiladigan savollar soni — savol bazasidan tasodifiy tanlanadi */}
          {config.hasDuration && !isTask && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.questionDisplayCount")}</label>
              <input type="number" min={0} className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.questionDisplayCount} onChange={e => update("questionDisplayCount", e.target.value)}
                placeholder={t("typeContentOq.form.questionDisplayCountAll")} />
              <p className="mt-1 text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.questionDisplayCountHint")}</p>
            </div>
          )}

          {/* Oraliq: jurnaldagi o'rni — ON1 yoki ON2 (mustaqil ishda yo'q) */}
          {isOraliq && !isMi && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.slot")}</label>
              <select className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.slot} onChange={e => update("slot", e.target.value)}>
                <option value="">{t("typeContentOq.form.selectPlaceholder")}</option>
                <option value="ON1">{t("typeContentOq.form.slotOn1")}</option>
                <option value="ON2">{t("typeContentOq.form.slotOn2")}</option>
              </select>
            </div>
          )}

          {/* Oraliq/yakuniy: urinishlar soni — cheksiz bo'lmaydi. Mustaqil ish
              topshirig'ida — baholangan ishni necha marta qayta yuklash mumkin */}
          {isControl && (!isTask || isMi) && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.attempts")}</label>
              <input type="number" min={1} className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.attemptsCount} onChange={e => update("attemptsCount", e.target.value)} placeholder="1" />
              <p className="mt-1 text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                {t(isTask ? "typeContentOq.form.attemptsHintTask" : "typeContentOq.form.attemptsHint")}
              </p>
            </div>
          )}

          {/* Moslashuvchan test — savol qiyinligi talaba javobiga qarab moslashadi
              (oraliq va mustaqil ishda yo'q — oddiy test) */}
          {config.hasDuration && !isOraliq && (
            <div className="col-span-2">
              <button type="button" onClick={() => update("isAdaptive", !form.isAdaptive)}
                className="flex items-center gap-2 px-3 py-2 rounded-[8px] text-sm font-medium transition-colors"
                style={{
                  border: `1px solid ${form.isAdaptive ? "#7c3aed" : "rgba(1,41,112,0.2)"}`,
                  backgroundColor: form.isAdaptive ? "#fdf4ff" : "transparent",
                  color: form.isAdaptive ? "#7c3aed" : "#445b7a",
                  fontFamily: "var(--font-poppins)",
                }}>
                {form.isAdaptive ? "☑" : "☐"} {t("typeContentOq.adaptive.toggle")}
              </button>
              <p className="mt-1 text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                {t("typeContentOq.adaptive.hint")}
              </p>
            </div>
          )}

          {/* Yuklama (soat) — mashg'ulot turi bo'yicha o'quv yuki */}
          {config.hasTrainingLoad && (
            <div className="col-span-2 sm:col-span-1">
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.load")}</label>
              <input type="number" min={0} className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.trainingLoad} onChange={e => update("trainingLoad", e.target.value)} placeholder="2" />
            </div>
          )}

          {/* Kalendar reja — dars sanasi va o'tildi belgisi */}
          {isKalendar && (
            <>
              <div className="col-span-2 sm:col-span-1">
                <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.form.lessonDate")}</label>
                <input type="date" className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                  value={form.lessonDate} onChange={e => update("lessonDate", e.target.value)} />
              </div>
              <div className="col-span-2 sm:col-span-1 flex items-end pb-2.5">
                <label className="flex items-center gap-2 text-sm" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
                  <input type="checkbox" checked={form.delivered}
                    onChange={e => update("delivered", e.target.checked)} />
                  {t("typeContentOq.form.delivered")}
                </label>
              </div>
            </>
          )}

          {/* Sana maydonlari */}
          {showAvailableFrom && (
            <div className={`col-span-2 ${showDeadline ? "sm:col-span-1" : ""}`}>
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{availFromLabel}</label>
              <div className="flex gap-2">
                <input type="date" className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                  value={form.availableFromDate} onChange={e => update("availableFromDate", e.target.value)} />
                <input type="time" className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                  value={form.availableFromTime} onChange={e => update("availableFromTime", e.target.value)} />
              </div>
            </div>
          )}

          {showDeadline && (
            <div className={`col-span-2 ${showAvailableFrom ? "sm:col-span-1" : ""}`}>
              <label className={labelCls} style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{deadlineLabel}</label>
              <div className="flex gap-2">
                <input type="date" className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                  value={form.deadlineDate} onChange={e => update("deadlineDate", e.target.value)} />
                <input type="time" className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                  value={form.deadlineTime} onChange={e => update("deadlineTime", e.target.value)} />
              </div>
            </div>
          )}

          {isControl && !editing && (
            <p className="col-span-2 text-xs px-3 py-2 rounded-[8px]" style={{ color: "#0e58a8", backgroundColor: "#f0f5ff", fontFamily: "var(--font-poppins)" }}>
              {t(isMi ? "typeContentOq.form.miHint" : isTask ? "typeContentOq.form.oraliqTaskHint" : isOraliq ? "typeContentOq.form.oraliqHint" : "typeContentOq.form.controlHint")}
            </p>
          )}

          {/* Materiallar bo'limi — yaratishda */}
          {!editing && (showDocFile || showVideoFile) && (
            <div className="col-span-2 flex flex-col gap-3">
              <div className="text-xs font-semibold pt-1" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                {showVideoFile ? t("typeContentOq.form.materialsMulti") : t("typeContentOq.form.materials")}
              </div>

              {showDocFile && (
                <div className="rounded-[10px] p-3 flex flex-col gap-2" style={{ backgroundColor: "#f0f5ff", border: "1px solid #d8e6f7" }}>
                  <div className="flex items-center gap-2">
                    <FileIcon className="w-4 h-4" style={{ color: "#0e58a8" }} />
                    <span className="text-xs font-medium" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                      {isLesson ? t("typeContentOq.form.docLesson") :
                       isTask ? t("typeContentOq.form.docTask") :
                       isKalendar ? t("typeContentOq.form.docKalendar") :
                       isMalumot  ? t("typeContentOq.form.docMalumot") :
                       t("typeContentOq.form.docDefault")}
                    </span>
                  </div>
                  <FilePickZone file={form.docFile} onChange={f => update("docFile", f)}
                    accept=".pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.zip,.rar"
                    hint={t("typeContentOq.form.docHint")} />
                </div>
              )}

              {showVideoFile && (
                <div className="rounded-[10px] p-3 flex flex-col gap-2" style={{ backgroundColor: "#faf5ff", border: "1px solid #e9d5ff" }}>
                  <div className="flex items-center gap-2">
                    <Video className="w-4 h-4" style={{ color: "#7c3aed" }} />
                    <span className="text-xs font-medium" style={{ color: "#7c3aed", fontFamily: "var(--font-poppins)" }}>
                      {t("typeContentOq.form.video")}
                    </span>
                  </div>
                  <FilePickZone file={form.videoFile} onChange={f => update("videoFile", f)} color="#7c3aed"
                    accept="video/*,.mp4,.avi,.mov,.mkv,.webm" hint="MP4, MOV, AVI, MKV, WEBM" />
                </div>
              )}

              {showMeetingLink && !editing && (
                <div className="rounded-[10px] p-3 flex flex-col gap-2" style={{ backgroundColor: "#ecfeff", border: "1px solid #a5f3fc" }}>
                  <div className="flex items-center gap-2">
                    <LinkIcon className="w-4 h-4" style={{ color: "#0891b2" }} />
                    <span className="text-xs font-medium" style={{ color: "#0891b2", fontFamily: "var(--font-poppins)" }}>
                      {t("typeContentOq.form.meetingLink")}
                    </span>
                  </div>
                  <input type="url" className={inputCls} style={{ fontFamily: "var(--font-poppins)", backgroundColor: "#fff" }}
                    value={form.meetingLink} onChange={e => update("meetingLink", e.target.value)}
                    placeholder="https://zoom.us/j/..." />
                </div>
              )}
            </div>
          )}

          {/* Tahrirlashda faqat meeting link — lesson uchun */}
          {editing && showMeetingLink && (
            <div className="col-span-2 rounded-[10px] p-3" style={{ backgroundColor: "#ecfeff", border: "1px solid #a5f3fc" }}>
              <div className="flex items-center gap-2 mb-2">
                <LinkIcon className="w-4 h-4" style={{ color: "#0891b2" }} />
                <span className="text-xs font-medium" style={{ color: "#0891b2", fontFamily: "var(--font-poppins)" }}>
                  {t("typeContentOq.form.meetingLinkUpdate")}
                </span>
              </div>
              <input type="url" className={inputCls} style={{ fontFamily: "var(--font-poppins)" }}
                value={form.meetingLink} onChange={e => update("meetingLink", e.target.value)}
                placeholder="https://zoom.us/j/..." />
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 pt-2">
          <button onClick={onClose} className="px-4 py-2.5 rounded-[8px] text-sm font-medium"
            style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
            {t("common.cancel")}
          </button>
          <button onClick={onSubmit} disabled={saving}
            className="flex items-center gap-2 px-5 py-2.5 rounded-[8px] text-sm font-medium disabled:opacity-60"
            style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}>
            {saving && <Loader2 className="w-4 h-4 animate-spin" />}
            {t("common.save")}
          </button>
        </div>
      </div>
    </div>
  )
}

function GradingModal({ content, onClose, readOnly = false }: { content: TeacherContent; onClose: () => void; readOnly?: boolean }) {
  const { t } = useLanguage()
  const { data, loading, error, refetch } = useApi(() => teachingApi.submissions(content.id), [content.id])
  const submissions: TeachingSubmission[] = useMemo(() => sortByName(data?.data ?? [], (s) => s.studentFullName), [data?.data])
  const [viewSub, setViewSub] = useState<TeachingSubmission | null>(null)

  // Imtihon davomidagi buzilishlar (fullscreen/tab/Face ID) — faqat "exam" turida
  const { data: violData } = useApi(
    () => content.type === "exam" ? teachingApi.violations(content.id) : Promise.resolve({ success: true, data: [] }),
    [content.id, content.type]
  )
  const violationsByStudent = new Map((violData?.data ?? []).map(v => [v.studentUserId, v]))

  // Antiplagiat — imtihondan tashqari (topshiriq/kurs-topshiriq) turlarda
  const isPlagiarismCheckable = content.type !== "exam"
  const { data: plagData, refetch: refetchPlag } = useApi(
    () => isPlagiarismCheckable ? teachingApi.plagiarismResults(content.id) : Promise.resolve({ success: true, data: [] }),
    [content.id, isPlagiarismCheckable]
  )
  const plagByStudent = new Map((plagData?.data ?? []).map(p => [p.studentUserId, p]))
  // AI tavsiya fonda tayyorlanadi — kutilayotgani bo'lsa natijalar o'zi yangilanadi
  usePlagAiPolling(plagData?.data, refetchPlag)
  const [plagChecking, setPlagChecking] = useState(false)
  const [plagError, setPlagError] = useState<string | null>(null)
  const [plagDetail, setPlagDetail] = useState<{ studentName: string; result: PlagiarismResult } | null>(null)

  async function runPlagCheck() {
    setPlagChecking(true)
    setPlagError(null)
    try {
      await teachingApi.runPlagiarismCheck(content.id)
      await refetchPlag()
    } catch (err) {
      setPlagError(err instanceof Error ? err.message : t("typeContentOq.plag.checkError"))
    } finally {
      setPlagChecking(false)
    }
  }

  const graded = submissions.filter(s => s.grade != null)
  const avg = graded.length > 0
    ? Math.round(graded.reduce((a, s) => a + s.grade!, 0) / graded.length)
    : null

  if (viewSub) {
    return (
      <SubmissionDetailModal
        content={content}
        sub={viewSub}
        readOnly={readOnly}
        onBack={() => setViewSub(null)}
        onClose={onClose}
        onGraded={async () => { await refetch() }}
      />
    )
  }

  if (plagDetail) {
    const { studentName, result } = plagDetail
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(1,41,112,0.35)" }}>
        <div className="bg-white rounded-[14px] w-full max-w-lg max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.plag.title", { name: studentName })}
            </h2>
            <button onClick={() => setPlagDetail(null)} className="p-1.5 rounded-full hover:bg-[#f0f5ff] transition-colors">
              <X className="w-5 h-5" style={{ color: "#7293b9" }} />
            </button>
          </div>

          <div className="rounded-[10px] p-4" style={{ backgroundColor: "#f6f9ff" }}>
            <p className="text-sm font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.plag.studentSimilarity", { pct: result.maxSimilarityPct })}
            </p>
            <p className="text-xs mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
              {result.matchedStudentName ? t("typeContentOq.plag.mostSimilar", { name: result.matchedStudentName }) : t("typeContentOq.plag.noSimilar")}
            </p>
          </div>

          {/* Matn manbai (rasmdan o'qilgan / o'qilmagan), boshqa guruh, AI tavsiya */}
          <PlagExtraDetails result={plagByStudent.get(result.studentUserId) ?? result} />

          {/* Internet qidiruvi o'chirilgan bo'lsa (hozircha faqat saytdagi ishlar solishtiriladi) — blok chiqmaydi */}
          <div className="rounded-[10px] p-4" style={{ backgroundColor: "#f6f9ff", display: result.internetEnabled ? undefined : "none" }}>
            <p className="text-sm font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.plag.internetCheck")}
            </p>
            {!result.internetEnabled ? (
              <p className="text-xs mt-1" style={{ color: "#92400e", fontFamily: "var(--font-poppins)" }}>
                {t("typeContentOq.plag.noApiKey")}
              </p>
            ) : result.internetMatches.length === 0 ? (
              <p className="text-xs mt-1" style={{ color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                {t("typeContentOq.plag.noInternetMatch")}
              </p>
            ) : (
              <div className="flex flex-col gap-2 mt-2">
                {result.internetMatches.map((m, i) => (
                  <a key={i} href={m.link} target="_blank" rel="noreferrer"
                    className="flex items-start gap-2 text-xs p-2 rounded-[6px] transition-colors hover:bg-[#eef4ff]"
                    style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
                    <ExternalLink className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: "#0e58a8" }} />
                    <div className="min-w-0">
                      <p className="font-medium truncate" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>{m.title || m.link}</p>
                      <p className="mt-0.5" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{m.snippet}</p>
                    </div>
                  </a>
                ))}
              </div>
            )}
          </div>

          <p className="text-[11px]" style={{ color: "#94a3b8", fontFamily: "var(--font-poppins)" }}>
            {t("typeContentOq.plag.checkedAt", { time: formatDateTime(result.checkedAt) })}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(1,41,112,0.35)" }}>
      <div className="bg-white rounded-[14px] w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.grading.title")}
            </h2>
            <p className="text-xs mt-0.5" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.grading.subtitle", { title: content.title, count: submissions.length })}{avg != null ? t("typeContentOq.grading.avgSuffix", { avg }) : ""}
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isPlagiarismCheckable && submissions.length > 0 && (
              <button onClick={runPlagCheck} disabled={plagChecking}
                className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors hover:bg-[#f0f5ff] disabled:opacity-60"
                style={{ color: "#0e58a8", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
                <ShieldAlert className={`w-3.5 h-3.5 ${plagChecking ? "animate-pulse" : ""}`} />
                {plagChecking ? t("common.checking") : t("typeContentOq.plag.run")}
              </button>
            )}
            <button onClick={onClose} className="p-1.5 rounded-full hover:bg-[#f0f5ff] transition-colors">
              <X className="w-5 h-5" style={{ color: "#7293b9" }} />
            </button>
          </div>
        </div>

        {plagError && <ApiError message={plagError} />}

        {loading ? <Loading /> : error ? <ApiError message={error} onRetry={refetch} /> : submissions.length === 0 ? (
          <p className="text-sm text-center py-8" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {t("typeContentOq.grading.noSubmissions")}
          </p>
        ) : (
          <div className="overflow-x-auto rounded-[10px]" style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
            <table className="w-full text-sm" style={{ borderCollapse: "collapse" }}>
              <thead>
                <tr style={{ backgroundColor: "#f6f9ff", borderBottom: "1px solid rgba(1,41,112,0.1)" }}>
                  {[
                    "#", t("typeContentOq.grading.colStudent"), t("typeContentOq.grading.colScore"), t("typeContentOq.grading.colPercent"),
                    ...(content.type === "exam" ? [t("viol.column")] : []),
                    ...(isPlagiarismCheckable ? ["Antiplagiat"] : []),
                    t("typeContentOq.grading.colSubmitted"), t("typeContentOq.grading.colView"),
                  ].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-xs font-semibold"
                      style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {submissions.map((sub, i) => {
                  const pct = content.maxScore && sub.grade != null
                    ? `${Math.round(sub.grade / content.maxScore * 100)}%` : "—"
                  return (
                    <tr key={sub.id} style={{ borderBottom: i < submissions.length - 1 ? "1px solid rgba(1,41,112,0.06)" : "none" }}>
                      <td className="px-4 py-3 text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{i + 1}</td>
                      <td className="px-4 py-3 font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                        {sub.studentFullName}
                        {sub.retakeGranted && (
                          <span className="ml-2 inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-medium align-middle"
                            style={{ backgroundColor: "#eef4ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                            <RefreshCw className="w-2.5 h-2.5" />
                            {t("typeContentOq.grading.retakeGranted")}
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold" style={{ color: sub.grade != null ? "#012970" : "#7293b9", fontFamily: "var(--font-poppins)" }}>
                        {sub.grade ?? "—"}
                      </td>
                      <td className="px-4 py-3" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{pct}</td>
                      {content.type === "exam" && (
                        <td className="px-4 py-3">
                          <ViolationChips counts={violationsByStudent.get(sub.studentUserId)?.counts} contentId={content.id} studentUserId={sub.studentUserId} />
                        </td>
                      )}
                      {isPlagiarismCheckable && (
                        <td className="px-4 py-3">
                          {(() => {
                            const p = plagByStudent.get(sub.studentUserId)
                            if (!p) return <span className="text-xs" style={{ color: "#94a3b8", fontFamily: "var(--font-poppins)" }}>—</span>
                            const hot = p.maxSimilarityPct >= 50 || p.internetMatches.length > 0
                            const warm = p.maxSimilarityPct >= 20
                            return (<span className="inline-flex flex-wrap items-center gap-1">
                              <button onClick={() => setPlagDetail({ studentName: sub.studentFullName, result: p })}
                                className="text-xs font-semibold px-2 py-0.5 rounded-full transition-opacity hover:opacity-80"
                                style={{
                                  backgroundColor: hot ? "#fff0f0" : warm ? "#fff8e6" : "#f0fdf4",
                                  color: hot ? "#b91c1c" : warm ? "#92400e" : "#15803d",
                                  fontFamily: "var(--font-poppins)",
                                }}>
                                {p.maxSimilarityPct}%{p.internetMatches.length > 0 ? " · web" : ""}
                              </button>
                              <PlagAiBadge result={p} onClick={() => setPlagDetail({ studentName: sub.studentFullName, result: p })} />
                            </span>)
                          })()}
                        </td>
                      )}
                      <td className="px-4 py-3 text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                        {formatDateTime(sub.submittedAt)}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          onClick={() => setViewSub(sub)}
                          className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors hover:bg-[#f0f5ff]"
                          style={{ color: "#0e58a8", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
                          <BarChart2 className="w-3.5 h-3.5" />
                          {t("typeContentOq.grading.view")}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="flex items-center justify-between pt-1">
          <span className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {t("typeContentOq.grading.total", { count: submissions.length })}
          </span>
          <button onClick={onClose}
            className="px-4 py-1.5 rounded-[6px] text-sm font-medium transition-colors hover:bg-[#f0f5ff]"
            style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
            {t("common.close")}
          </button>
        </div>
      </div>
    </div>
  )
}

function SubmissionDetailModal({ content, sub, readOnly, onBack, onClose, onGraded }: {
  content: TeacherContent
  sub: TeachingSubmission
  readOnly: boolean
  onBack: () => void
  onClose: () => void
  onGraded: () => Promise<void>
}) {
  const { t } = useLanguage()
  const isExam = content.type === "exam" && Array.isArray(sub.questionIds) && Array.isArray(sub.answers)

  const { data: questionsData, loading: qLoading } = useApi(
    () => isExam
      ? teachingApi.questions(content.id) as Promise<{ data: ExamQuestion[] }>
      : Promise.resolve({ data: [] as ExamQuestion[] }),
    [content.id, isExam]
  )
  const questions = questionsData?.data ?? []

  const questionsMap = useMemo(() => {
    const m = new Map<number, ExamQuestion>()
    for (const q of questions) { if (q.id != null) m.set(q.id, q) }
    return m
  }, [questions])

  // Talaba javobi variantning bazadagi ASL raqami bo'lib saqlanadi: imtihon
  // sahifasi origIdx yozadi, server ham shu raqamni kalit bilan solishtiradi.
  // optionPerms faqat talaba ko'rgan tartibni tiklash uchun — javobni u orqali
  // qayta almashtirish talaba bosmagan variantni ko'rsatardi (2026-11-04 xatosi).
  const questionResults = useMemo(() => {
    if (!isExam || !sub.questionIds || !sub.answers) return []
    return sub.questionIds.map((qId, i) => {
      const q = questionsMap.get(qId)
      const originalAnswer = sub.answers![i] ?? -1
      const correctSet = q ? (q.correctIndexes?.length ? q.correctIndexes : [q.correctIndex]) : []
      const isCorrect = q != null && correctSet.includes(originalAnswer)
      const order = sub.optionPerms?.[qId] ?? q?.options.map((_, oi) => oi) ?? []
      return { q, qId, originalAnswer, isCorrect, correctSet, order }
    })
  }, [isExam, sub, questionsMap])

  const [grade, setGrade] = useState(sub.grade != null ? String(sub.grade) : "")
  const [feedback, setFeedback] = useState(sub.feedback ?? "")
  const [saving, setSaving] = useState(false)
  const [gradeError, setGradeError] = useState<string | null>(null)
  // Maksimal ball qo'yilmagan topshiriq jurnalda 100 ballik hisoblanadi
  const maxScore = content.maxScore && content.maxScore > 0 ? content.maxScore : 100

  async function saveGrade() {
    const num = Number(grade)
    if (!grade.trim() || Number.isNaN(num)) { setGradeError(t("typeContentOq.submission.enterGrade")); return }
    if (num < 0 || num > maxScore) { setGradeError(t("typeContentOq.submission.gradeRange", { n: maxScore })); return }
    setSaving(true)
    try {
      await teachingApi.grade(sub.id, { grade: num, feedback: feedback.trim() || undefined })
      await onGraded()
      onBack()
    } catch (err) {
      setGradeError(err instanceof Error ? err.message : t("typeContentOq.submission.gradeError"))
    } finally {
      setSaving(false)
    }
  }

  const correct = questionResults.filter(r => r.isCorrect).length
  const total = questionResults.length

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ backgroundColor: "rgba(1,41,112,0.35)" }}>
      <div className="bg-white rounded-[14px] w-full max-w-3xl max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-4">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <button onClick={onBack}
              className="flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px] transition-colors hover:bg-[#f0f5ff]"
              style={{ color: "#445b7a", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
              <ArrowLeft className="w-3.5 h-3.5" />
              {t("typeContentOq.submission.back")}
            </button>
            <div>
              <h2 className="text-base font-semibold flex items-center gap-2" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                {sub.studentFullName}
                {sub.retakeGranted && (
                  <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-full font-medium"
                    style={{ backgroundColor: "#eef4ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                    <RefreshCw className="w-2.5 h-2.5" />
                    {t("typeContentOq.grading.retakeGranted")}
                  </span>
                )}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                {content.title} · {t("typeContentOq.submission.submittedAt", { date: formatDateTime(sub.submittedAt) })}
              </p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-full hover:bg-[#f0f5ff] transition-colors">
            <X className="w-5 h-5" style={{ color: "#7293b9" }} />
          </button>
        </div>

        {/* Score summary */}
        {(sub.grade != null || total > 0) && (
          <div className="flex flex-wrap items-center gap-4 px-4 py-3 rounded-[10px]" style={{ backgroundColor: "#f6f9ff" }}>
            {sub.grade != null && (
              <div className="flex flex-col">
                <span className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.submission.score")}</span>
                <span className="text-xl font-bold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                  {sub.grade}{content.maxScore ? `/${content.maxScore}` : ""}
                </span>
              </div>
            )}
            {total > 0 && !qLoading && (
              <div className="flex flex-col">
                <span className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.submission.correctAnswers")}</span>
                <span className="text-xl font-bold" style={{ color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                  {correct}/{total}
                </span>
              </div>
            )}
            {sub.feedback && (
              <div className="flex flex-col">
                <span className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.submission.comment")}</span>
                <span className="text-sm italic" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{sub.feedback}</span>
              </div>
            )}
          </div>
        )}

        {/* Exam Q&A */}
        {isExam && (
          qLoading ? <Loading /> : (
            <div className="flex flex-col gap-3">
              {questionResults.map(({ q, qId, originalAnswer, isCorrect, correctSet, order }, i) => (
                <div key={i} className="rounded-[10px] p-4 flex flex-col gap-2"
                  style={{ border: `1px solid ${isCorrect ? "#bbf7d0" : "#fecaca"}`, backgroundColor: isCorrect ? "#f0fdf4" : "#fff5f5" }}>
                  <div className="text-sm font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                    {i + 1}. {q?.questionText ?? t("typeContentOq.submission.questionFallback", { id: qId })}
                  </div>
                  {q?.options && (
                    <div className="flex flex-col gap-1 mt-1">
                      {/* Variantlar talaba ekranda ko'rgan tartibda va harflar bilan */}
                      {order.map((oi, pos) => {
                        const opt = q.options[oi]
                        const isStudentChoice = oi === originalAnswer
                        const isCorrectOpt = correctSet.includes(oi)
                        const bg = isCorrectOpt ? "#dcfce7" : isStudentChoice ? "#fee2e2" : "transparent"
                        const color = isCorrectOpt ? "#15803d" : isStudentChoice ? "#dc2626" : "#445b7a"
                        return (
                          <div key={oi} className="text-sm px-3 py-1.5 rounded-[6px]"
                            style={{ backgroundColor: bg, color, fontFamily: "var(--font-poppins)", fontWeight: isStudentChoice || isCorrectOpt ? 600 : 400 }}>
                            {String.fromCharCode(65 + pos)}. {opt}
                            {isStudentChoice && ` ${t("typeContentOq.submission.studentAnswer")}`}
                            {isCorrectOpt && " ✓"}
                          </div>
                        )
                      })}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )
        )}

        {/* File */}
        {sub.file && (
          <a href={teachingApi.fileUrl(sub.file.url)} target="_blank" rel="noreferrer"
            className="inline-flex items-center gap-2 text-xs font-medium w-fit px-3 py-1.5 rounded-[6px]"
            style={{ color: "#0e58a8", backgroundColor: "#f0f5ff", fontFamily: "var(--font-poppins)" }}>
            <Download className="w-3.5 h-3.5" />
            {sub.file.originalName}
          </a>
        )}

        {/* Comment */}
        {sub.comment && (
          <p className="text-sm" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{sub.comment}</p>
        )}

        {/* Grading form */}
        {!readOnly && (
          <div className="flex flex-col gap-2 pt-2" style={{ borderTop: "1px solid rgba(1,41,112,0.08)" }}>
            <h3 className="text-sm font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>{t("typeContentOq.submission.grading")}</h3>
            <p className="text-xs" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
              {t("typeContentOq.submission.gradeOutOf", { n: maxScore })}
            </p>
            {gradeError && (
              <div className="text-xs px-3 py-1.5 rounded-[6px]" style={{ backgroundColor: "#fef2f2", color: "#b91c1c", fontFamily: "var(--font-poppins)" }}>
                {gradeError}
              </div>
            )}
            <div className="flex gap-2">
              <input type="number" min={0} max={maxScore} placeholder={t("typeContentOq.submission.gradePlaceholder")} value={grade} onChange={e => setGrade(e.target.value)}
                className={inputCls} style={{ fontFamily: "var(--font-poppins)", maxWidth: 120 }} />
              <input placeholder={t("typeContentOq.submission.commentPlaceholder")} value={feedback} onChange={e => setFeedback(e.target.value)}
                className={inputCls} style={{ fontFamily: "var(--font-poppins)" }} />
            </div>
            <div className="flex justify-end gap-2">
              <button onClick={onBack} className="px-3 py-1.5 rounded-[6px] text-xs font-medium"
                style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{t("common.cancel")}</button>
              <button onClick={saveGrade} disabled={saving}
                className="flex items-center gap-1.5 px-4 py-1.5 rounded-[6px] text-xs font-medium disabled:opacity-60"
                style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}>
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {t("common.save")}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

