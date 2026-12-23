"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import {
  Lock, CheckCircle2, Clock, Download, Paperclip, X, Loader2, Send, AlertCircle,
  Video, Link as LinkIcon, FileText, Camera, Trash2, RotateCcw,
} from "lucide-react"
import { teachingApi, type TeacherContent, type TeachingFile, type TeachingSubmission, type ContentStatus } from "@/lib/api"
import { useApi } from "@/hooks/useApi"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { ViolationChips } from "./ViolationChips"
import { oraliqPoints } from "./GradeBudgetLine"
import { TaskFileCard } from "./TaskFileCard"
import { SubjectBadge } from "./SubjectBadge"

const STATUS_CONFIG: Record<ContentStatus, { labelKey: string; color: string; bg: string; Icon: typeof Lock }> = {
  locked: { labelKey: "scc.status.locked", color: "#b91c1c", bg: "#fef2f2", Icon: Lock },
  open:   { labelKey: "scc.status.open",   color: "#15803d", bg: "#f0fdf4", Icon: CheckCircle2 },
  closed: { labelKey: "scc.status.closed", color: "#92400e", bg: "#fffbeb", Icon: Clock },
}

// Kengaytma + MIME birga: iOS kengaytmani, Android fayl menejeri MIME'ni tushunadi
const DOCUMENT_ACCEPT = [
  ".pdf", ".doc", ".docx", ".ppt", ".pptx", ".xls", ".xlsx", ".txt", ".rtf", ".zip", ".rar", ".7z",
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/plain", "application/rtf",
  "application/zip", "application/x-zip-compressed",
  "application/vnd.rar", "application/x-rar-compressed", "application/x-7z-compressed",
].join(",")

function formatDateTime(iso: string | null): string {
  if (!iso) return "—"
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return "—"
  return d.toLocaleString("uz-UZ", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" })
}

function isVideoFile(mimeType: string, name: string): boolean {
  return mimeType.startsWith("video/") || /\.(mp4|avi|mov|mkv|webm)$/i.test(name)
}

interface SubmitState {
  file: File | null
  comment: string
  loading: boolean
  error: string | null
  success: boolean
}

const defaultSubmit = (): SubmitState => ({ file: null, comment: "", loading: false, error: null, success: false })

interface Props {
  item: TeacherContent
  /** assignment/exam — talaba topshirishi mumkin bo'lgan turlar */
  submittable?: boolean
  /** Imtihonlar sahifasidagi qator ichida: sarlavha/fan/holat qatorda turibdi,
      bu yerda takrorlanmaydi; ramka ham yo'q */
  embedded?: boolean
  /** Qatordagi "Topshirish" bosilgan — yuklash formasi darhol ochiq */
  autoOpenForm?: boolean
  /** Ish yuborilgach yoki o'chirilgach — sahifa holatlarni yangilaydi */
  onChanged?: () => void
}

export function StudentContentCard({ item, submittable = false, embedded = false, autoOpenForm = false, onChanged }: Props) {
  const { t } = useLanguage()
  const st = STATUS_CONFIG[item.status]
  const locked = item.status === "locked"

  const shouldFetchSubmission = submittable && !locked
  const { data: subRes, loading: subLoading, refetch: refetchSubmission } = useApi(
    () => (shouldFetchSubmission ? teachingApi.mySubmission(item.id) : Promise.resolve({ success: true, data: null })),
    [item.id, shouldFetchSubmission]
  )
  const mySubmission: TeachingSubmission | null = subRes?.data ?? null

  const [formOpen, setFormOpen] = useState(autoOpenForm)
  const [sub, setSub] = useState<SubmitState>(defaultSubmit())
  const [deleteStep, setDeleteStep] = useState<"idle" | "confirm" | "deleting">("idle")
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const mediaInputRef = useRef<HTMLInputElement | null>(null)

  // Mavzu qayta ochilgan bo'lsa (admin/o'qituvchi) — muddat o'tgan bo'lsa ham topshirsa bo'ladi
  const reopened = item.isReopened === true
  // Topshiriq yuklangach keyingi mavzu ochiladi (baho kutilmaydi). Baho 60% dan
  // past bo'lsa — bahoni oshirish uchun qayta yuklash mumkin; o'tgach qayta
  // yuklash yopiq, qo'yilgan baho o'chib ketmasligi uchun
  const isAssignment = item.type === "assignment"
  const assignmentThreshold = (item.maxScore && item.maxScore > 0) ? item.maxScore * 0.6 : 60
  const assignmentPassed = isAssignment && mySubmission?.grade != null && mySubmission.grade >= assignmentThreshold
  // Oraliq / mustaqil ish topshirig'i ballga baholanadi: 60% qoidasi yo'q,
  // baho qo'yilgach qayta yuklanmaydi. Admin qayta ochgan (kelmagan) talaba
  // muddat o'tgan bo'lsa ham yuklay oladi.
  const isScored = item.controlType === "oraliq" || (item.gradePoints != null && item.gradePoints > 0)
  // Mustaqil ishga o'qituvchi bir necha urinish bergan bo'lsa — baholangach
  // ham urinishlar tugaguncha qayta yuklanadi (oxirgi baho hisoblanadi)
  const taskMaxAttempts = item.attemptsCount && item.attemptsCount > 0 ? item.attemptsCount : 1
  const taskAttemptsUsed = mySubmission?.attemptsUsed ?? 1
  const taskAttemptLeft = isAssignment && isScored && mySubmission?.grade != null && taskAttemptsUsed < taskMaxAttempts
  const scoredGraded = isAssignment && isScored && mySubmission?.grade != null && item.retakeGranted !== true && !taskAttemptLeft
  // Ball qo'yilgan test 100 ballikda yechiladi — jurnalga foizi shu ballga
  // aylanib tushadi (10 ballik testda 80% → 8)
  const journalMax = item.controlType === "oraliq" ? oraliqPoints(item) : item.gradePoints
  const journalBall = !isAssignment && journalMax != null && mySubmission?.grade != null
    ? Math.round(Math.min(100, (mySubmission.grade / (item.maxScore && item.maxScore > 0 ? item.maxScore : 100)) * 100) * journalMax / 100)
    : null
  const canSubmit = submittable && !(isScored ? scoredGraded : assignmentPassed) &&
    (item.status === "open" || (item.status === "closed" && (reopened || item.retakeGranted === true)))

  // Backend faylni `file` (asosiy) va `files` (qo'shimcha) sifatida yuboradi —
  // docFile/videoFile API'da to'ldirilmaydi, ularga qarab o'qituvchi
  // biriktirgan topshiriq fayli talabaga umuman chiqmasdi
  const attachments = [item.file, ...(item.files ?? [])]
    .filter((f, i, all): f is TeachingFile => !!f && all.findIndex(o => o?.url === f.url) === i)
  const videos = attachments.filter(f => isVideoFile(f.mimeType, f.originalName))
  const docs = attachments.filter(f => !isVideoFile(f.mimeType, f.originalName))

  // Oraliq / mustaqil ish: baholanmagan (birinchi urinishdagi) ishni talaba o'zi
  // o'chira oladi — masalan xato fayl yuklagan bo'lsa. Server ham shu shartni tekshiradi.
  const canDeleteWork = isAssignment && !item.topicKey && canSubmit && mySubmission != null &&
    mySubmission.grade == null && (mySubmission.attemptsUsed ?? 1) <= 1

  async function handleDeleteWork() {
    setDeleteStep("deleting")
    setDeleteError(null)
    try {
      await teachingApi.deleteMySubmission(item.id)
      setDeleteStep("idle")
      refetchSubmission()
      onChanged?.()
    } catch (err) {
      setDeleteStep("confirm")
      setDeleteError(err instanceof Error ? err.message : t("scc.errSend"))
    }
  }

  async function handleSubmit() {
    if (!sub.file && !sub.comment.trim()) {
      setSub(prev => ({ ...prev, error: t("scc.errFileOrComment") }))
      return
    }
    setSub(prev => ({ ...prev, loading: true, error: null }))
    try {
      await teachingApi.submit(item.id, { file: sub.file, comment: sub.comment || undefined })
      setSub(prev => ({ ...prev, loading: false, success: true }))
      setTimeout(() => {
        setFormOpen(false)
        setSub(defaultSubmit())
        refetchSubmission()
        onChanged?.()
      }, 1500)
    } catch (err) {
      setSub(prev => ({ ...prev, loading: false, error: err instanceof Error ? err.message : t("scc.errSend") }))
    }
  }

  return (
    <div className={embedded ? "overflow-hidden" : "bg-white rounded-[10px] overflow-hidden"}
      style={embedded ? undefined : { border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.05)" }}>
      <div className={`${embedded ? "px-4 py-4" : "p-5"} flex flex-col gap-3`}>
        {embedded && !locked && item.description && (
          <p className="text-xs whitespace-pre-line" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {item.description}
          </p>
        )}
        {!embedded && <div className="flex items-start justify-between gap-4 flex-wrap">
          <div className="flex items-start gap-3 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-[10px] flex items-center justify-center shrink-0" style={{ backgroundColor: st.bg }}>
              <st.Icon className="w-5 h-5" style={{ color: st.color }} />
            </div>
            <div className="min-w-0">
              <h3 className="font-semibold text-sm" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                {item.title}
              </h3>
              {/* Mavzusiz ishlar (oraliq, mustaqil ish) bir sahifada aralash turadi — qaysi fan, kimniki */}
              {!item.topicKey && (
                <div className="flex items-center gap-2 flex-wrap mt-1.5">
                  <SubjectBadge name={item.subjectName} />
                  {item.teacherName && (
                    <span className="text-xs" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>{item.teacherName}</span>
                  )}
                </div>
              )}
              {!locked && item.description && (
                <p className={`text-xs mt-1 ${isAssignment ? "whitespace-pre-line" : "line-clamp-2"}`} style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                  {item.description}
                </p>
              )}
            </div>
          </div>
          <span className="px-3 py-1 rounded-full text-xs font-semibold shrink-0"
            style={{ backgroundColor: st.bg, color: st.color, border: `1px solid ${st.color}`, fontFamily: "var(--font-poppins)" }}>
            {t(st.labelKey)}
          </span>
        </div>}

        <div className="flex items-center gap-3 flex-wrap text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
          {locked ? (
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              {t("scc.opensAt")} <strong style={{ color: "#012970" }}>{formatDateTime(item.availableFrom)}</strong>
            </span>
          ) : (
            <>
              <span>{t("scc.openedAt")} <strong style={{ color: "#012970" }}>{formatDateTime(item.availableFrom)}</strong></span>
              {item.deadline && (
                <span className="flex items-center gap-1">
                  {item.status === "closed" && <AlertCircle className="w-3.5 h-3.5" style={{ color: "#ef4444" }} />}
                  {t("scc.deadline")} <strong style={{ color: item.status === "closed" ? "#ef4444" : "#012970" }}>{formatDateTime(item.deadline)}</strong>
                </span>
              )}
              {item.maxScore != null && <span>{t("scc.maxScore")} <strong style={{ color: "#012970" }}>{item.maxScore}</strong></span>}
              {item.durationMinutes != null && <span>{t("scc.duration")} <strong style={{ color: "#012970" }}>{t("scc.minutesShort", { n: item.durationMinutes })}</strong></span>}
            </>
          )}
        </div>

        {/* Qayta topshirish: o'sha nazoratning o'zida, admin qo'ygan muddatgacha */}
        {item.retakeGranted === true && (item.retakeRound === 2 || item.retakeUntil) && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-[8px]" style={{ backgroundColor: "#f5f3ff", border: "1px solid #ddd6fe" }}>
            <RotateCcw className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "#6d28d9" }} />
            <p className="text-xs" style={{ color: "#5b21b6", fontFamily: "var(--font-poppins)" }}>
              <strong>{t(item.retakeRound === 2 ? "scc.secondRetake" : "scc.retakeNoLimit")}</strong>
              {item.retakeUntil ? ` · ${t("scc.secondRetakeUntil", { date: formatDateTime(item.retakeUntil) })}` : ""}
            </p>
          </div>
        )}

        {locked && (
          <div className="flex items-start gap-2 px-3 py-2.5 rounded-[8px]" style={{ backgroundColor: "#fef2f2" }}>
            <Lock className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "#b91c1c" }} />
            <p className="text-xs" style={{ color: "#b91c1c", fontFamily: "var(--font-poppins)" }}>
              {t("scc.lockedNotice")}
            </p>
          </div>
        )}

        {!locked && (attachments.length > 0 || item.meetingLink) && (
          <div className="flex flex-col gap-2">
            {/* Topshiriqda biriktirilgan fayl — bajariladigan vazifaning o'zi */}
            {isAssignment && <TaskFileCard files={docs} controlType={item.controlType} audience="student" />}

            {/* Hujjat fayllari */}
            {!isAssignment && docs.map(f => (
              <a key={f.url} href={teachingApi.fileUrl(f.url)} target="_blank" rel="noreferrer" download
                className="flex items-center gap-2 w-fit max-w-full px-3 py-2 rounded-[6px] text-xs font-medium"
                style={{ backgroundColor: "#f0f5ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                <FileText className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">{f.originalName}</span>
              </a>
            ))}

            {/* Video darslik */}
            {videos.map(f => (
              <div key={f.url} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-1.5 text-xs font-medium" style={{ color: "#7c3aed", fontFamily: "var(--font-poppins)" }}>
                  <Video className="w-3.5 h-3.5" />
                  {t("scc.videoLesson")}
                </div>
                <video controls playsInline preload="metadata" className="aspect-video w-full rounded-[8px] bg-black"
                  src={teachingApi.fileUrl(f.url)} />
              </div>
            ))}

            {/* Online meeting */}
            {item.meetingLink && (
              <a
                href={item.meetingLink.startsWith("http") ? item.meetingLink : `https://${item.meetingLink}`}
                target="_blank" rel="noreferrer"
                className="flex items-center gap-2 w-fit px-3 py-2 rounded-[6px] text-xs font-medium"
                style={{ backgroundColor: "#ecfeff", color: "#0891b2", fontFamily: "var(--font-poppins)" }}>
                <LinkIcon className="w-3.5 h-3.5" />
                {t("scc.joinOnline")}
              </a>
            )}
          </div>
        )}

        {!locked && submittable && item.type === "exam" && item.questionCount > 0 && (
          <div className="pt-3" style={{ borderTop: "1px solid rgba(1,41,112,0.06)" }}>
            {subLoading ? (
              <p className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("common.loading")}</p>
            ) : mySubmission ? (() => {
              const maxAttempts = item.attemptsCount && item.attemptsCount > 0 ? item.attemptsCount : null
              const used = mySubmission.attemptsUsed ?? 1
              const passThreshold = (item.maxScore && item.maxScore > 0) ? item.maxScore * 0.6 : 60
              const alreadyPassed = mySubmission.grade !== null && mySubmission.grade !== undefined && mySubmission.grade >= passThreshold
              // Admin/o'qituvchi shu talabaga qo'shimcha urinish bergan bo'lsa (retake grant)
              // yoki mavzu qayta ochilgan bo'lsa — muddat/urinishlar tugagan bo'lsa ham ochiq
              const retakeGranted = mySubmission.retakeGranted === true || item.retakeGranted === true
              const openNow = item.status === "open" || (item.status === "closed" && (reopened || retakeGranted))
              const hasRegularAttempt = maxAttempts === null || used < maxAttempts
              const canRetry = (!alreadyPassed || reopened || retakeGranted) && openNow && (hasRegularAttempt || reopened || retakeGranted)
              return (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <CheckCircle2 className="w-4 h-4" style={{ color: "#22c55e" }} />
                    <span className="text-xs font-medium" style={{ color: "#22c55e", fontFamily: "var(--font-poppins)" }}>
                      {t("scc.submittedAt", { time: formatDateTime(mySubmission.submittedAt) })}
                    </span>
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full"
                      style={{ backgroundColor: "#f0fdf4", color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                      {t("scc.result", { score: `${mySubmission.grade}${item.maxScore ? ` / ${item.maxScore}` : ""}` })}
                    </span>
                    {journalBall != null && (
                      <span className="text-xs font-semibold px-2.5 py-1 rounded-full"
                        style={{ backgroundColor: "#f5f3ff", color: "#7c3aed", fontFamily: "var(--font-poppins)" }}>
                        {t("scc.toJournal", { n: journalBall, max: journalMax! })}
                      </span>
                    )}
                    {maxAttempts !== null && (
                      <span className="text-xs px-2 py-0.5 rounded-full"
                        style={{ backgroundColor: "#f0f5ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                        {t("scc.attempts", { used, max: Math.max(maxAttempts, used) })}
                      </span>
                    )}
                  </div>
                  {/* Imtihon paytida qayd etilgan qoidabuzarliklar — test nega to'xtaganini talaba ham ko'rsin */}
                  {mySubmission.violationCounts && Object.keys(mySubmission.violationCounts).length > 0 && (
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("viol.mine")}</span>
                      <ViolationChips counts={mySubmission.violationCounts} compact />
                    </div>
                  )}
                  {canRetry && (
                    <Link href={`/imtihonlar/${item.id}`}
                      className="flex items-center gap-2 w-fit px-4 py-2 rounded-[8px] text-sm font-medium"
                      style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}>
                      <Send className="w-4 h-4" />{" "}
                      {maxAttempts !== null && used < maxAttempts
                        ? t("scc.retake", { n: maxAttempts - used })
                        : retakeGranted ? t("scc.retakeExtra") : t("scc.retakeNoLimit")}
                    </Link>
                  )}
                  {!canRetry && alreadyPassed && (
                    <p className="text-xs font-medium" style={{ color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                      {t("scc.testPassed")}
                    </p>
                  )}
                  {!canRetry && !alreadyPassed && maxAttempts !== null && used >= maxAttempts && (
                    <p className="text-xs" style={{ color: "#92400e", fontFamily: "var(--font-poppins)" }}>
                      {t("scc.allAttemptsUsed", { n: Math.max(maxAttempts, used) })}
                    </p>
                  )}
                </div>
              )
            })() : item.status === "open" || (item.status === "closed" && item.retakeGranted) ? (
              <Link href={`/imtihonlar/${item.id}`}
                className="flex items-center gap-2 w-fit px-4 py-2 rounded-[8px] text-sm font-medium"
                style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}>
                <Send className="w-4 h-4" /> {t("scc.startExam")}
              </Link>
            ) : (
              <p className="text-xs" style={{ color: "#92400e", fontFamily: "var(--font-poppins)" }}>
                {t("scc.deadlineMissed")}
              </p>
            )}
          </div>
        )}

        {!locked && submittable && !(item.type === "exam" && item.questionCount > 0) && (
          <div className="pt-3" style={{ borderTop: "1px solid rgba(1,41,112,0.06)" }}>
            {subLoading ? (
              <p className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{t("common.loading")}</p>
            ) : mySubmission ? (
              <div className="flex flex-col gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <CheckCircle2 className="w-4 h-4" style={{ color: "#22c55e" }} />
                  <span className="text-xs font-medium" style={{ color: "#22c55e", fontFamily: "var(--font-poppins)" }}>
                    {t("scc.submittedAt2", { time: formatDateTime(mySubmission.submittedAt) })}
                  </span>
                  {isAssignment && isScored && taskMaxAttempts > 1 && (
                    <span className="text-xs px-2 py-0.5 rounded-full"
                      style={{ backgroundColor: "#f0f5ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                      {t("scc.taskAttempts", { used: Math.min(taskAttemptsUsed, taskMaxAttempts), max: taskMaxAttempts })}
                    </span>
                  )}
                  {mySubmission.grade != null && (
                    <span className="text-xs font-semibold px-2.5 py-1 rounded-full"
                      style={isAssignment && !isScored && !assignmentPassed
                        ? { backgroundColor: "#fef2f2", color: "#b91c1c", fontFamily: "var(--font-poppins)" }
                        : { backgroundColor: "#f0fdf4", color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                      {t("scc.grade", { score: `${mySubmission.grade}${item.maxScore ? ` / ${item.maxScore}` : ""}` })}
                    </span>
                  )}
                </div>
                {isAssignment && mySubmission.grade == null && (
                  <p className="text-xs" style={{ color: "#92400e", fontFamily: "var(--font-poppins)" }}>
                    {t("scc.assignmentPending")}
                  </p>
                )}
                {isAssignment && !isScored && mySubmission.grade != null && !assignmentPassed && (
                  <p className="text-xs font-medium" style={{ color: "#b91c1c", fontFamily: "var(--font-poppins)" }}>
                    {t(canSubmit ? "scc.assignmentFailed" : "scc.assignmentFailedClosed", { min: Math.ceil(assignmentThreshold) })}
                  </p>
                )}
                {assignmentPassed && !isScored && (
                  <p className="text-xs font-medium" style={{ color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                    {t("scc.assignmentPassed")}
                  </p>
                )}
                {scoredGraded && (
                  <p className="text-xs" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
                    {t("scc.scoredGraded")}
                  </p>
                )}
                {taskAttemptLeft && canSubmit && (
                  <p className="text-xs" style={{ color: "#92400e", fontFamily: "var(--font-poppins)" }}>
                    {t("scc.taskRetryNote", { n: taskMaxAttempts - taskAttemptsUsed })}
                  </p>
                )}
                {mySubmission.comment && (
                  <p className="text-xs" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{mySubmission.comment}</p>
                )}
                {mySubmission.file && (
                  <a href={teachingApi.fileUrl(mySubmission.file.url)} target="_blank" rel="noreferrer"
                    className="flex items-center gap-1.5 w-fit px-2.5 py-1.5 rounded-[5px] text-xs"
                    style={{ backgroundColor: "#f0f5ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                    <Paperclip className="w-3.5 h-3.5" />
                    {mySubmission.file.originalName}
                  </a>
                )}
                {mySubmission.feedback && (
                  <p className="text-xs italic" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                    {t("scc.teacherComment", { text: mySubmission.feedback })}
                  </p>
                )}
                {(canSubmit || canDeleteWork) && (
                  <div className="flex items-center gap-2 flex-wrap mt-1">
                    {canSubmit && (
                      <button onClick={() => setFormOpen(o => !o)}
                        className="w-fit text-xs font-medium px-3 py-1.5 rounded-[6px]"
                        style={{ color: "#0e58a8", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
                        {formOpen ? t("common.cancel") : mySubmission.grade != null ? t("scc.replaceOld") : t("scc.resubmit")}
                      </button>
                    )}
                    {canDeleteWork && deleteStep === "idle" && (
                      <button onClick={() => { setDeleteStep("confirm"); setDeleteError(null) }}
                        className="w-fit flex items-center gap-1.5 text-xs font-medium px-3 py-1.5 rounded-[6px]"
                        style={{ color: "#b91c1c", border: "1px solid rgba(185,28,28,0.25)", fontFamily: "var(--font-poppins)" }}>
                        <Trash2 className="w-3.5 h-3.5" /> {t("scc.deleteWork")}
                      </button>
                    )}
                  </div>
                )}
                {canDeleteWork && deleteStep !== "idle" && (
                  <div className="flex flex-col gap-2 px-3 py-2.5 rounded-[8px]" style={{ backgroundColor: "#fef2f2", border: "1px solid rgba(185,28,28,0.2)" }}>
                    <p className="text-xs" style={{ color: "#b91c1c", fontFamily: "var(--font-poppins)" }}>{t("scc.deleteConfirm")}</p>
                    {deleteError && <p className="text-xs font-medium" style={{ color: "#b91c1c", fontFamily: "var(--font-poppins)" }}>{deleteError}</p>}
                    <div className="flex items-center gap-2">
                      <button onClick={handleDeleteWork} disabled={deleteStep === "deleting"}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] text-xs font-semibold text-white disabled:opacity-60"
                        style={{ backgroundColor: "#dc2626", fontFamily: "var(--font-poppins)" }}>
                        {deleteStep === "deleting" ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                        {t("scc.deleteYes")}
                      </button>
                      <button onClick={() => { setDeleteStep("idle"); setDeleteError(null) }} disabled={deleteStep === "deleting"}
                        className="px-3 py-1.5 rounded-[6px] text-xs font-medium"
                        style={{ color: "#445b7a", border: "1px solid #d8e6f7", fontFamily: "var(--font-poppins)" }}>
                        {t("common.cancel")}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : canSubmit ? (
              <button onClick={() => setFormOpen(o => !o)}
                className="flex items-center gap-2 px-4 py-2 rounded-[8px] text-sm font-medium transition-colors"
                style={{
                  backgroundColor: formOpen ? "#f6f9ff" : "#0e58a8",
                  color: formOpen ? "#0e58a8" : "#fff",
                  border: formOpen ? "1px solid rgba(1,41,112,0.2)" : "none",
                  fontFamily: "var(--font-poppins)",
                }}>
                {formOpen ? <><X className="w-4 h-4" /> {t("common.cancel")}</> : <><Send className="w-4 h-4" /> {t("scc.submit")}</>}
              </button>
            ) : (
              <p className="text-xs" style={{ color: "#92400e", fontFamily: "var(--font-poppins)" }}>
                {t("scc.deadlineMissed")}
              </p>
            )}
          </div>
        )}
      </div>

      {canSubmit && formOpen && (!mySubmission || isAssignment) && (
        <div className={embedded ? "px-4 pb-4" : "px-5 pb-5"}>
          <div className="rounded-[10px] p-4 flex flex-col gap-3" style={{ backgroundColor: "#f6f9ff", border: "1px solid rgba(1,41,112,0.1)" }}>
            {sub.success ? (
              <div className="flex items-center gap-2 py-2">
                <CheckCircle2 className="w-5 h-5" style={{ color: "#22c55e" }} />
                <p className="text-sm font-medium" style={{ color: "#22c55e", fontFamily: "var(--font-poppins)" }}>
                  {t("scc.sentSuccess")}
                </p>
              </div>
            ) : (
              <>
                <div>
                  <p className="text-xs font-medium mb-1.5" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                    {t("scc.fileOptional")}
                  </p>
                  {/* accept'siz input telefonda faqat kamera/galereyani ochadi — hujjat
                      turlari berilsa fayl menejeri (PDF, Word...) ochiladi */}
                  <input ref={fileInputRef} type="file" className="hidden" accept={DOCUMENT_ACCEPT}
                    onChange={e => setSub(prev => ({ ...prev, file: e.target.files?.[0] ?? null, error: null }))} />
                  <input ref={mediaInputRef} type="file" className="hidden" accept="image/*,video/*"
                    onChange={e => setSub(prev => ({ ...prev, file: e.target.files?.[0] ?? null, error: null }))} />
                  {sub.file ? (
                    <div className="flex items-center gap-2 px-3 py-2 rounded-[8px]" style={{ backgroundColor: "#fff", border: "1px solid rgba(1,41,112,0.15)" }}>
                      <Paperclip className="w-4 h-4 shrink-0" style={{ color: "#0e58a8" }} />
                      <span className="text-xs flex-1 truncate" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>{sub.file.name}</span>
                      <span className="text-xs shrink-0" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                        {(sub.file.size / 1024).toFixed(0)} KB
                      </span>
                      <button onClick={() => setSub(prev => ({ ...prev, file: null }))}>
                        <X className="w-3.5 h-3.5" style={{ color: "#7293b9" }} />
                      </button>
                    </div>
                  ) : (
                    <>
                      <button onClick={() => fileInputRef.current?.click()}
                        className="flex items-center gap-2 w-full px-3 py-2.5 rounded-[8px] text-sm transition-colors hover:opacity-80"
                        style={{ backgroundColor: "#fff", border: "1.5px dashed rgba(14,88,168,0.35)", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                        <Paperclip className="w-4 h-4" />
                        {t("scc.chooseFile")}
                      </button>
                      <p className="text-[11px] mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                        PDF, Word, Excel, PowerPoint, TXT, ZIP/RAR
                      </p>
                      <button onClick={() => mediaInputRef.current?.click()}
                        className="flex items-center gap-2 mt-2 text-xs font-medium transition-colors hover:opacity-80"
                        style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                        <Camera className="w-4 h-4" />
                        {t("scc.orPhotoVideo")}
                      </button>
                    </>
                  )}
                </div>

                <div>
                  <p className="text-xs font-medium mb-1.5" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>{t("scc.commentOptional")}</p>
                  <textarea rows={2} value={sub.comment}
                    onChange={e => setSub(prev => ({ ...prev, comment: e.target.value }))}
                    placeholder={t("scc.commentPh")}
                    className="w-full px-3 py-2 rounded-[8px] text-sm resize-none outline-none"
                    style={{ border: "1px solid rgba(1,41,112,0.15)", color: "#012970", fontFamily: "var(--font-poppins)", backgroundColor: "#fff" }} />
                </div>

                {sub.error && (
                  <div className="flex items-center gap-2 px-3 py-2 rounded-[8px]" style={{ backgroundColor: "#fff5f5", border: "1px solid rgba(239,68,68,0.2)" }}>
                    <AlertCircle className="w-4 h-4 shrink-0" style={{ color: "#ef4444" }} />
                    <p className="text-xs" style={{ color: "#ef4444", fontFamily: "var(--font-poppins)" }}>{sub.error}</p>
                  </div>
                )}

                <button onClick={handleSubmit} disabled={sub.loading}
                  className="flex items-center justify-center gap-2 w-full py-2.5 rounded-[8px] text-sm font-medium transition-opacity disabled:opacity-60"
                  style={{ backgroundColor: "#0e58a8", color: "#fff", fontFamily: "var(--font-poppins)" }}>
                  {sub.loading ? <><Loader2 className="w-4 h-4 animate-spin" /> {t("scc.sending")}</> : <><Send className="w-4 h-4" /> {t("common.send")}</>}
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export { formatDateTime, STATUS_CONFIG }
