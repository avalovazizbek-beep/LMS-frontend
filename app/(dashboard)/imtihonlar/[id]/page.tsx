"use client"

import { useEffect, useState, useCallback, useRef, type ComponentProps } from "react"
import { useParams, useRouter } from "next/navigation"
import {
  Clock, ChevronLeft, ChevronRight, CheckCircle2, Flag,
  GraduationCap, RefreshCw, ShieldAlert, Maximize, AlertTriangle,
} from "lucide-react"
import { teachingApi, type ExamQuestionPublic, type AdaptiveProgress } from "@/lib/api"
import { useApi } from "@/hooks/useApi"
import { Loading, ApiError } from "@/components/ui/ApiState"
import FaceProctor from "@/components/ui/FaceProctor"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { speak } from "@/lib/voiceAssist"
import { isProctoredControlTest } from "@/lib/controlWork"
import { FacePracticeNotice, FacePracticePassed, useFacePractice } from "@/components/teaching/FacePracticeNotice"

type Phase = "intro" | "face_scan" | "exam" | "submitted_now"

/** Intl'siz (brauzerda uz locale ma'lumotlari yo'q): 21.12.2026 23:59 */
function formatUntil(iso: string): string {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return "—"
  const pad = (n: number) => String(n).padStart(2, "0")
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/* Maxsus ehtiyojli talabada (Face ID talab qilinmaydi) kamera umuman ochilmaydi —
   savollar to'g'ridan-to'g'ri ko'rsatiladi; qolgan hammada odatdagi FaceProctor */
function ProctorShell({ skip, children, ...props }: { skip: boolean } & ComponentProps<typeof FaceProctor>) {
  if (skip) return <>{children}</>
  return <FaceProctor {...props}>{children}</FaceProctor>
}

export default function ImtihonTopshirish() {
  const { t } = useLanguage()
  const params  = useParams<{ id: string }>()
  const router  = useRouter()
  const id = typeof params?.id === "string" ? params.id : Array.isArray(params?.id) ? params.id[0] : ""

  const { data: contentRes, loading: lContent, error: eContent } = useApi(() => teachingApi.contentItem(id), [id])
  const content = contentRes?.data ?? null

  const { data: subRes, loading: lSub, refetch: refetchSub } = useApi(() => teachingApi.mySubmission(id), [id])
  const mySubmission = subRes?.data ?? null

  // Muddat o'tgan bo'lsa ham shu talaba uchun ochiq: mavzu qayta ochilgan
  // yoki admin/o'qituvchi aynan unga qo'shimcha urinish bergan (retake grant)
  // (oraliqqa kelmagan, umuman topshirmagan talabaga ham — content.retakeGranted)
  const retakeGranted = mySubmission?.retakeGranted === true || content?.retakeGranted === true
  const topicReopened = content?.isReopened === true
  const openForMe = content?.status === "open" ||
    (content?.status === "closed" && (topicReopened || retakeGranted))
  // Qayta topshirish ruxsati: admin qo'ygan muddatgacha amal qiladi
  const secondRetakeNotice = content?.retakeGranted === true && (content.retakeRound === 2 || content.retakeUntil) ? (
    <div className="mt-4 px-4 py-3 rounded-[8px] text-sm" style={{ backgroundColor: "#f5f3ff", border: "1px solid #ddd6fe" }}>
      <p style={{ color: "#5b21b6", fontFamily: "var(--font-poppins)", margin: 0 }}>
        <strong>{t(content.retakeRound === 2 ? "scc.secondRetake" : "scc.retakeNoLimit")}</strong>
        {content.retakeUntil ? ` · ${t("scc.secondRetakeUntil", { date: formatUntil(content.retakeUntil) })}` : ""}
      </p>
    </div>
  ) : null

  const { data: settingsRes } = useApi(() => teachingApi.examSettings(), [])
  const examSettings = settingsRes?.data ?? null
  const tabLimit = examSettings?.tabLeaveLimit && examSettings.tabLeaveLimit > 0 ? examSettings.tabLeaveLimit : 3
  // Maxsus ehtiyojli talaba (admin belgilagan): qo'shimcha vaqt, Face ID'siz,
  // oynadan chiqish chegarasisiz, to'liq ekransiz (ekran o'quvchi dastur bilan ishlash uchun)
  const a11y = examSettings?.accessibility?.enabled ? examSettings.accessibility : null
  const a11ySkipFace = a11y?.skipFace === true
  const a11yNoTabLimit = a11y?.noTabLimit === true
  const a11yRef = useRef({ enabled: false, noTabLimit: false })
  a11yRef.current = { enabled: !!a11y, noTabLimit: a11yNoTabLimit }
  const lastA11yBlurRef = useRef(0)
  // Ekran o'quvchi uchun e'lonlar (aria-live): qolgan vaqt, tanlangan javob
  const [announce, setAnnounce] = useState("")
  const questionHeadingRef = useRef<HTMLHeadingElement>(null)

  // Oraliq / mustaqil ish testidan oldin "Yuzni sinab ko'rish" demo testi
  const isControlTest = content ? isProctoredControlTest(content) : false
  const facePractice = useFacePractice(isControlTest)
  const practiceGate = isControlTest && !a11ySkipFace && !facePractice.loading && !facePractice.passed
  const practiceBlocks = isControlTest && !a11ySkipFace && (facePractice.loading || (practiceGate && facePractice.required))

  const [attemptKey, setAttemptKey]   = useState(0)

  const { data: questionsRes, loading: lQuestions, error: questionsError } = useApi(
    () => (attemptKey > 0 && openForMe ? teachingApi.questions(id) : Promise.resolve({ success: true, data: [] })),
    [id, openForMe, attemptKey]
  )
  const questions = (questionsRes?.data ?? []) as ExamQuestionPublic[]

  const [phase,         setPhase]         = useState<Phase>("intro")
  const [answers,       setAnswers]       = useState<Record<number, number>>({})
  const [current,       setCurrent]       = useState(0)
  const [flagged,       setFlagged]       = useState<Set<number>>(new Set())
  const [timeLeft,      setTimeLeft]      = useState<number | null>(null)
  const [submitting,    setSubmitting]    = useState(false)
  const submittingRef = useRef(false)   // ikki marta yuborishdan himoya (race condition)
  const [submitError,   setSubmitError]   = useState<string | null>(null)
  const [result,        setResult]        = useState<{ grade: number | null; maxScore: number | null; attemptsUsed: number; attemptScore?: number | null } | null>(null)
  const [fsExited,      setFsExited]      = useState(false)   // to'liq ekrandan chiqildi
  const [fsHint,        setFsHint]        = useState(false)   // telefonda: savollarni yopmaydigan "qaytish" tugmasi
  const [winHidden,     setWinHidden]     = useState(false)   // Alt+Tab: oyna yashirildi
  // Oynadan chiqish chegarasiga yetib, test avtomatik yuborildi (Face ID testni yakunlamaydi)
  const [tabEnded,      setTabEnded]      = useState(false)
  // Shu urinishda chegaraga sanalgan oynadan chiqishlar (server sanaydi — sahifa yangilansa ham saqlanadi)
  const [tabLeaves,     setTabLeaves]     = useState(0)
  const leftOutRef = useRef(false)   // oyna yashirilgan, talaba hali "Imtihonga qaytish"ni bosmagan
  const isAdaptiveRef = useRef(false)
  // Chegaraga yetganda chaqiriladi; har renderdan keyin yangilanadi (eng so'nggi javoblar bilan)
  const onTabLimitRef = useRef<() => void>(() => {})
  const [isMobile,      setIsMobile]      = useState(false)

  // Moslashuvchan (adaptive) test — bitta-bittalab savol, sinovga qarab qiyinlik moslashadi
  const isAdaptive = content?.isAdaptive === true
  const [adaptiveQuestion, setAdaptiveQuestion] = useState<ExamQuestionPublic | null>(null)
  const [adaptiveProgress, setAdaptiveProgress] = useState<AdaptiveProgress | null>(null)
  const [adaptiveSelected, setAdaptiveSelected] = useState<number | null>(null)
  const [adaptiveLoading,  setAdaptiveLoading]  = useState(false)
  const [adaptiveError,    setAdaptiveError]    = useState<string | null>(null)

  const phaseRef = useRef<Phase>("intro")
  useEffect(() => { phaseRef.current = phase }, [phase])

  useEffect(() => {
    const mql = window.matchMedia("(max-width: 640px)")
    const apply = () => setIsMobile(mql.matches)
    apply()
    mql.addEventListener("change", apply)
    return () => mql.removeEventListener("change", apply)
  }, [])

  const screenshotOverlayRef = useRef<HTMLDivElement>(null)   // DOM ref — React re-render kutilmaydi
  const contentHideRef       = useRef<HTMLDivElement>(null)   // kontent berkilash (snipping tool uchun)

  const maxAttempts  = content?.attemptsCount && content.attemptsCount > 0 ? content.attemptsCount : null
  const attemptsUsed = mySubmission?.attemptsUsed ?? 0
  // Testdan o'tgan (60%) talabaga keyingi urinish ochilmaydi — server ham shunday;
  // baho baribir eng yuqori urinishdan olinadi
  const passThreshold = content?.maxScore && content.maxScore > 0 ? content.maxScore * 0.6 : 60
  const isPassed = (grade: number | null | undefined) => grade != null && grade >= passThreshold
  const alreadyPassed = isPassed(mySubmission?.grade)
  // Admin/o'qituvchi shu talabaga qo'shimcha urinish bergan bo'lsa (retake grant)
  // yoki mavzu qayta ochilgan bo'lsa — limitga va muddatga qaramasdan qayta urinish mumkin
  const canRetry     = openForMe && mySubmission !== null && (!alreadyPassed || retakeGranted || topicReopened) &&
    (maxAttempts === null || attemptsUsed < maxAttempts || retakeGranted || topicReopened)

  /* ── To'liq ekran lock ────────────────────────────────────────────── */
  useEffect(() => {
    // Telefon/planshet: to'liq ekrandan chiqish (ko'pincha chetdan "orqaga"
    // surish tasodifan) boshqa ilova yoki oynani ko'rsatmaydi — ilova
    // almashtirish "Oynadan chiqdi" bilan alohida ushlanadi. Shuning uchun
    // u yerda savollar yopilmaydi: qayd etiladi va kichik qaytish tugmasi chiqadi.
    const coarse = window.matchMedia("(pointer: coarse)").matches
    const onFsChange = () => {
      if (document.fullscreenElement) { setFsHint(false); return }
      if (phaseRef.current === "exam" || phaseRef.current === "face_scan") {
        if (coarse) setFsHint(true)
        else setFsExited(true)
        teachingApi.reportViolation(id, "fullscreen_exit").catch(() => {})
      }
    }
    document.addEventListener("fullscreenchange", onFsChange)
    return () => document.removeEventListener("fullscreenchange", onFsChange)
  }, [])

  /* ── Ekran o'chib qolmasin ────────────────────────────────────────────
     Telefonda savolni o'qib, ekranga tegmay turganda 30 s–1 daqiqada ekran
     o'chardi: bu "Oynadan chiqdi" + "To'liq ekrandan chiqdi" deb yozilib,
     qaytganda savollar yopiq turardi. Wake Lock brauzer sahifa yashirilganda
     o'zi bo'shatadi — qaytganda qayta olinadi. */
  const inExam = phase === "exam" || phase === "face_scan"
  useEffect(() => {
    if (!inExam || !("wakeLock" in navigator)) return
    let sentinel: WakeLockSentinel | null = null
    let cancelled = false
    const acquire = () => {
      if (document.visibilityState !== "visible" || (sentinel && !sentinel.released)) return
      navigator.wakeLock.request("screen")
        .then(s => { if (cancelled) s.release().catch(() => {}); else sentinel = s })
        .catch(() => { /* quvvat tejash rejimi va h.k. — ekran odatdagidek o'chadi */ })
    }
    acquire()
    document.addEventListener("visibilitychange", acquire)
    return () => {
      cancelled = true
      document.removeEventListener("visibilitychange", acquire)
      sentinel?.release().catch(() => {})
    }
  }, [inExam])

  // iOS Safari doesn't implement the Fullscreen API for non-<video> elements —
  // requestFullscreen is simply undefined there, and calling it throws a
  // TypeError that aborts startExam() before setPhase("face_scan") runs, so
  // the "Imtihonni boshlash" button silently does nothing. Optional-chain the
  // whole call (same fix already used in meeting/page.tsx for this exact issue).
  function requestFS() {
    document.documentElement.requestFullscreen?.()?.catch(() => {})
    setFsExited(false)
    setFsHint(false)
  }
  function exitFS() {
    if (document.fullscreenElement) document.exitFullscreen?.()?.catch(() => {})
  }

  /* ── Alt+Tab / oyna yashirish aniqlash ───────────────────────────── */
  useEffect(() => {
    if (phase !== "exam" && phase !== "face_scan") return

    // Ref orqali darhol DOM → React re-render'dan tezroq (Snipping Tool uchun kritik)
    function showHideOverlay(show: boolean) {
      // Maxsus ehtiyojli talaba: ekran o'quvchi dasturning o'z oynalari (elementlar
      // ro'yxati, sozlamalar) fokusni olib qo'yadi — savollar yopilmaydi, chiqish
      // faqat qayd etiladi (ko'pi bilan 10 soniyada bir marta)
      if (a11yRef.current.noTabLimit) {
        if (show && Date.now() - lastA11yBlurRef.current > 10_000) {
          lastA11yBlurRef.current = Date.now()
          teachingApi.reportViolation(id, "tab_blur").catch(() => {})
        }
        return
      }
      const el = contentHideRef.current
      if (el) el.style.display = show ? "flex" : "none"
      // React state ham yangilanadi (qaytish tugmasi uchun)
      setWinHidden(show)
      if (!show) return
      // Bitta chiqishda blur va visibilitychange ikkalasi keladi; talaba
      // "Imtihonga qaytish"ni bosmaguncha bu — bitta chiqish
      if (leftOutRef.current) return
      leftOutRef.current = true
      // Savollar ochiq paytdagi chiqish chegaraga sanaladi (moslashuvchan
      // testni erta yakunlab bo'lmaydi — u yerda faqat qayd)
      if (phaseRef.current === "exam" && !isAdaptiveRef.current) {
        setTabLeaves(n => n + 1)
        teachingApi.reportTabLeave(id)
          .then(res => {
            if (!res.data) return
            setTabLeaves(res.data.tabLeaves)
            if (res.data.blocked) onTabLimitRef.current()
          })
          .catch(() => {})
      } else {
        teachingApi.reportViolation(id, "tab_blur").catch(() => {})
      }
    }

    const onBlur = () => showHideOverlay(true)
    const onHide = () => { if (document.hidden) showHideOverlay(true) }
    // Focus/visibility qaytganda AVTOMATIK yashirmaymiz — faqat "Imtihonga qaytish" tugmasi yashiradi.
    // Shunday qilmasak Win+Shift+S bossa 1 soniya qizarib so'nadi — himoya ishlamaydi.
    window.addEventListener("blur", onBlur)
    document.addEventListener("visibilitychange", onHide)

    // Ekran yozish APIni bloklash — brauzer screen share urinishlarini oldini olish.
    // MUHIM: bu global navigator.mediaDevices ob'ektini o'zgartiradi (faqat shu
    // komponentga xos emas) — asl funksiyani saqlab, tozalashda albatta qaytarish
    // kerak, aks holda imtihondan keyin meeting'da screen-share butun tab
    // sessiyasi davomida (sahifa yangilanmaguncha) buzilib qoladi.
    let originalGetDisplayMedia: typeof navigator.mediaDevices.getDisplayMedia | undefined
    try {
      const md = navigator.mediaDevices as MediaDevices & { getDisplayMedia?: unknown }
      if (md && "getDisplayMedia" in md) {
        originalGetDisplayMedia = md.getDisplayMedia as typeof navigator.mediaDevices.getDisplayMedia
        Object.defineProperty(md, "getDisplayMedia", {
          value: () => Promise.reject(new DOMException("Imtihon vaqtida ekran yozish taqiqlangan", "NotAllowedError")),
          configurable: true, writable: true,
        })
      }
    } catch { /* brauzer ruxsat bermasa ignore */ }

    return () => {
      window.removeEventListener("blur", onBlur)
      document.removeEventListener("visibilitychange", onHide)
      try {
        const md = navigator.mediaDevices as MediaDevices & { getDisplayMedia?: unknown }
        if (md && originalGetDisplayMedia) {
          Object.defineProperty(md, "getDisplayMedia", { value: originalGetDisplayMedia, configurable: true, writable: true })
        }
      } catch { /* ignore */ }
    }
  }, [phase])

  /* ── Klaviatura + sichqoncha o'ng tugma bloklash ────────────────── */
  useEffect(() => {
    if (phase !== "exam" && phase !== "face_scan") return
    const blockKey = (e: KeyboardEvent) => {
      if (e.key === "F12") { e.preventDefault(); e.stopPropagation(); return }
      if (e.key === "PrintScreen") {
        e.preventDefault(); e.stopPropagation()
        // Ref orqali to'g'ridan-to'g'ri DOM — React re-render kechikishisiz darhol ko'rsatish
        const el = screenshotOverlayRef.current
        if (el) {
          el.style.display = "flex"
          setTimeout(() => { if (el) el.style.display = "none" }, 3000)
        }
        teachingApi.reportViolation(id, "screenshot_attempt").catch(() => {})
        return
      }
      if (e.ctrlKey && !e.altKey) {
        const k = e.key.toLowerCase()
        if (["c", "u", "p", "a", "s", "r"].includes(k)) { e.preventDefault(); e.stopPropagation(); return }
        if (e.shiftKey && ["i", "j", "c"].includes(k)) { e.preventDefault(); e.stopPropagation(); return }
      }
      if (e.altKey && (e.key === "Tab" || e.key === "F4")) { e.preventDefault(); e.stopPropagation(); return }
    }
    // Maxsus ehtiyojli talabada kontekst menyu bloklanmaydi (klaviaturadagi menyu tugmasi)
    const blockMenu = (e: MouseEvent) => { if (a11yRef.current.enabled) return; e.preventDefault(); e.stopPropagation() }
    window.addEventListener("keydown", blockKey, { capture: true })
    document.addEventListener("contextmenu", blockMenu, { capture: true })
    return () => {
      window.removeEventListener("keydown", blockKey, { capture: true })
      document.removeEventListener("contextmenu", blockMenu, { capture: true })
    }
  }, [phase])

  /* ── Imtihon boshqarish ───────────────────────────────────────────── */
  function startExam() {
    setAttemptKey(k => k + 1)
    setAnswers({})
    setCurrent(0)
    setFlagged(new Set())
    setSubmitError(null)
    setResult(null)
    setTimeLeft(content?.durationMinutes ? Math.round(content.durationMinutes * 60 * (a11y?.timePercent ?? 100) / 100) : null)
    setFsExited(false)
    setWinHidden(false)
    setTabEnded(false)
    setTabLeaves(0)
    leftOutRef.current = false
    setAnnounce("")
    // Ekran o'quvchi bilan to'liq ekran noqulay: Escape (NVDA fokus rejimidan
    // chiqish) to'liq ekrandan ham chiqarib, savollarni yopib qo'yardi
    if (!a11y) requestFS()
    setPhase(a11ySkipFace ? "exam" : "face_scan")
  }

  function handleFirstVerified() {
    if (phaseRef.current === "face_scan") setPhase("exam")
  }

  const handleSubmit = useCallback(async () => {
    if (submittingRef.current) return   // ref bilan himoya — state race condition'dan xavfsiz
    submittingRef.current = true
    setSubmitting(true)
    setSubmitError(null)
    try {
      const ordered = questions.map((_, i) => answers[i] ?? -1)
      const res = await teachingApi.submitExam(id, ordered)
      setResult({
        grade:        res.data.submission.grade,
        maxScore:     res.data.maxScore,
        attemptsUsed: res.data.submission.attemptsUsed ?? 1,
        attemptScore: res.data.attemptScore ?? null,
      })
      setPhase("submitted_now")
      refetchSub()
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : t("examTake.submitError"))
      setPhase("submitted_now")
    } finally {
      submittingRef.current = false
      setSubmitting(false)
      exitFS()
    }
  }, [questions, answers, id, refetchSub])

  /* Oynadan chiqish chegarasiga yetildi (server aytdi): test shu chiqishda
     yakunlanadi — belgilangan javoblar yuboriladi. Face ID testni yakunlamaydi. */
  useEffect(() => {
    isAdaptiveRef.current = isAdaptive
    onTabLimitRef.current = () => {
      if (phaseRef.current !== "exam" || isAdaptive) return
      const el = contentHideRef.current
      if (el) el.style.display = "none"
      setWinHidden(false)
      setTabEnded(true)
      handleSubmit()
    }
  })

  /* Savollar ochilmadi (masalan, oldingi urinish oynadan chiqish sababli
     yakunlangan yoki urinishlar tugagan) — cheksiz yuklanish o'rniga sabab */
  useEffect(() => {
    if (!questionsError || attemptKey === 0) return
    if (phaseRef.current !== "face_scan" && phaseRef.current !== "exam") return
    setResult(null)
    setSubmitError(questionsError)
    setPhase("submitted_now")
    exitFS()
    refetchSub()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [questionsError, attemptKey])

  /* ── Moslashuvchan test: fazaga kirganda birinchi savolni yuklash ──── */
  useEffect(() => {
    if (phase !== "exam" || !isAdaptive) return
    let cancelled = false
    setAdaptiveLoading(true)
    teachingApi.adaptiveNext(id)
      .then(res => {
        if (cancelled) return
        if (res.data.done) {
          setAdaptiveQuestion(null)
          setAdaptiveProgress(res.data.progress ?? null)
        } else {
          setAdaptiveQuestion(res.data.question ?? null)
          setAdaptiveProgress(res.data.progress ?? null)
        }
      })
      .catch(err => { if (!cancelled) setAdaptiveError(err instanceof Error ? err.message : t("examTake.submitError")) })
      .finally(() => { if (!cancelled) setAdaptiveLoading(false) })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, isAdaptive, attemptKey])

  const handleAdaptiveAnswer = useCallback(async () => {
    if (!adaptiveQuestion || adaptiveSelected === null || submittingRef.current) return
    submittingRef.current = true
    setSubmitting(true)
    setAdaptiveError(null)
    try {
      const res = await teachingApi.adaptiveAnswer(id, adaptiveQuestion.id, adaptiveSelected)
      if (res.data.done) {
        setResult({
          grade:        res.data.submission?.grade ?? null,
          maxScore:     res.data.maxScore ?? null,
          attemptsUsed: res.data.submission?.attemptsUsed ?? 1,
          attemptScore: res.data.score ?? null,
        })
        setPhase("submitted_now")
        refetchSub()
        exitFS()
      } else {
        setAdaptiveQuestion(res.data.question ?? null)
        setAdaptiveProgress(res.data.progress ?? null)
        setAdaptiveSelected(null)
      }
    } catch (err) {
      setAdaptiveError(err instanceof Error ? err.message : t("examTake.submitError"))
    } finally {
      submittingRef.current = false
      setSubmitting(false)
    }
  }, [adaptiveQuestion, adaptiveSelected, id, refetchSub, t])

  useEffect(() => {
    if (phase !== "exam" || timeLeft === null) return
    if (timeLeft <= 0) { handleSubmit(); return }
    const t = setInterval(() => setTimeLeft(v => (v === null ? null : v - 1)), 1000)
    return () => clearInterval(t)
  }, [phase, timeLeft, handleSubmit])

  /* Ekran o'quvchi: qolgan vaqt 10, 5 va 1 daqiqada ovoz chiqarib aytiladi */
  useEffect(() => {
    if (phase !== "exam" || timeLeft === null) return
    if (timeLeft === 600 || timeLeft === 300 || timeLeft === 60) {
      const msg = t("a11y.exam.timeLeftMin", { n: timeLeft / 60 })
      setAnnounce(msg)
      speak(msg, { interrupt: false })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, timeLeft])

  /* Ovozli yordamchi (maxsus ehtiyojli talaba): savol almashganda savol va
     variantlar ovoz chiqarib o'qiladi; boshqa talabalarda speak() hech narsa qilmaydi */
  useEffect(() => {
    if (phase !== "exam") return
    const item = isAdaptive ? adaptiveQuestion : questions[current]
    if (!item) return
    const perm = item.optionPerm ?? item.options.map((_, i) => i)
    const options = perm.map((orig, pos) => `${t("a11y.exam.optionN", { n: pos + 1 })}: ${item.options[orig]}.`).join(" ")
    const head = isAdaptive
      ? item.questionText
      : t("voice.examQuestion", { n: current + 1, total: questions.length, text: item.questionText })
    const intro = !isAdaptive && current === 0 && timeLeft != null && Object.keys(answers).length === 0
      ? `${t("voice.examStart", { n: Math.ceil(timeLeft / 60) })} ` : ""
    // Fokus sarlavhaga o'tgandan keyin (pastdagi effekt) — uni kesib qo'ymasin
    const timer = setTimeout(() => speak(`${intro}${/[.!?]$/.test(head.trim()) ? head.trim() : `${head.trim()}.`} ${t("voice.examOptions")} ${options}`), 250)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, current, questions.length, adaptiveQuestion?.id])

  /* Ovozli yordamchi: natija */
  useEffect(() => {
    if (phase !== "submitted_now" || !result) return
    const timer = setTimeout(() => speak(t("voice.examResult", { grade: result.grade ?? 0, max: result.maxScore ?? 100 })), 400)
    return () => clearTimeout(timer)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, result])

  /* Maxsus ehtiyojli talaba: savol almashganda fokus savol sarlavhasiga o'tadi —
     ekran o'quvchi yangi savolni o'zi o'qiydi */
  useEffect(() => {
    if (phase !== "exam" || !a11yRef.current.enabled) return
    const timer = setTimeout(() => questionHeadingRef.current?.focus(), 50)
    return () => clearTimeout(timer)
  }, [phase, current, questions.length, adaptiveQuestion?.id])

  /* ── Umumiy hisob ─────────────────────────────────────────────────── */
  const mm            = timeLeft != null ? String(Math.floor(timeLeft / 60)).padStart(2, "0") : null
  const ss            = timeLeft != null ? String(timeLeft % 60).padStart(2, "0") : null
  const isLow         = timeLeft != null && timeLeft < 300
  const answeredCount = Object.keys(answers).length

  if (lContent || lSub) return <Loading />
  if (eContent)         return <ApiError message={eContent} />
  if (!content)         return <ApiError message={t("examTake.notFound")} />

  /* ── Topshirildi ──────────────────────────────────────────────────── */
  if (phase === "submitted_now") {
    // Agar topshirish xato bilan tugagan bo'lsa (result === null — masalan
    // Face ID buzilishi savollar yuklanmasdan avtomatik yubordi va backend
    // bo'sh javobni rad etdi), haqiqiy urinish sarflanmagan — attemptsUsed
    // o'zgarmagan holicha qoladi, aks holda talaba "qolgan urinish yo'q"
    // holatiga tushib qolib, qayta kira olmay qolardi.
    const usedNow      = result?.attemptsUsed ?? attemptsUsed
    // Qo'shimcha urinish ruxsati bir martalik — topshirilgach sarflangan bo'ladi
    const passedNow    = isPassed(result?.grade)
    const canRetryNow  = (content.status === "open" || (content.status === "closed" && topicReopened)) &&
      (!passedNow || topicReopened) &&
      (maxAttempts === null || usedNow < maxAttempts || topicReopened)
    // Bu urinish oldingisidan past chiqdi — hisobga yuqorisi qoldi
    const lowerThanBest = result?.attemptScore != null && result.grade != null && result.attemptScore < result.grade
    return (
      <div className="min-h-full flex items-center justify-center p-[30px]">
        <div className="bg-white rounded-[10px] p-10 text-center max-w-md w-full"
          style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 20px rgba(1,41,112,0.1)" }}>
          {result ? (
            <>
              <CheckCircle2 className="w-16 h-16 mx-auto mb-4" style={{ color: "#22c55e" }} />
              <h2 className="text-2xl font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                {t("examTake.finished")}
              </h2>
              <p className="text-base mt-3 font-semibold" style={{ color: "#1cc2dc", fontFamily: "var(--font-poppins)" }}>
                {t("examTake.result")} {result.grade ?? "—"}{result.maxScore != null ? ` / ${result.maxScore}` : ""}
              </p>
              {lowerThanBest && (
                <p className="text-sm mt-1" style={{ color: "#445b7a", fontFamily: "var(--font-poppins)" }}>
                  {t("examTake.thisAttemptLower", { score: `${result.attemptScore}${result.maxScore != null ? ` / ${result.maxScore}` : ""}` })}
                </p>
              )}
              {maxAttempts !== null && (
                <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                  {t("examTake.attemptsUsedOf", { used: usedNow, max: maxAttempts })}
                </p>
              )}
              {passedNow && maxAttempts !== null && usedNow < maxAttempts && (
                <p className="text-sm mt-2" style={{ color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                  {t("examTake.passedNoMore")}
                </p>
              )}
              {tabEnded && (
                <div className="mt-4 px-4 py-3 rounded-[8px] text-sm flex items-start gap-2 text-left"
                  style={{ backgroundColor: "#fef2f2", border: "1px solid rgba(185,28,28,0.2)" }}>
                  <ShieldAlert className="w-4 h-4 mt-0.5 shrink-0" style={{ color: "#b91c1c" }} />
                  <p style={{ color: "#b91c1c", fontFamily: "var(--font-poppins)", margin: 0 }}>
                    {t("examTake.tabLimitNotice", { n: tabLeaves })}
                  </p>
                </div>
              )}
            </>
          ) : (
            <ApiError message={submitError ?? t("examTake.submitError")} />
          )}
          <div className="flex flex-col gap-3 mt-6">
            {canRetryNow && (
              <button onClick={startExam}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-[5px] text-white font-medium"
                style={{ backgroundColor: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                <RefreshCw className="w-4 h-4" />
                {maxAttempts !== null && usedNow < maxAttempts ? t("examTake.retryWithLeft", { n: maxAttempts - usedNow }) : t("examTake.retry")}
              </button>
            )}
            <button onClick={() => router.push("/imtihonlar")}
              className="px-6 py-2.5 rounded-[5px] font-medium"
              style={{ border: "1px solid rgba(1,41,112,0.2)", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
              {t("examTake.backToExams")}
            </button>
          </div>
        </div>
      </div>
    )
  }

  /* ── Allaqachon topshirilgan ──────────────────────────────────────── */
  if (mySubmission && phase === "intro") {
    if (!canRetry) {
      return (
        <div className="min-h-full flex items-center justify-center p-[30px]">
          <div className="bg-white rounded-[10px] p-10 text-center max-w-md w-full"
            style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 20px rgba(1,41,112,0.1)" }}>
            <CheckCircle2 className="w-16 h-16 mx-auto mb-4" style={{ color: "#22c55e" }} />
            <h2 className="text-2xl font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
              {content.title}
            </h2>
            <p className="text-base mt-3 font-semibold" style={{ color: "#1cc2dc", fontFamily: "var(--font-poppins)" }}>
              {t("examTake.result")} {mySubmission.grade ?? "—"}{content.maxScore != null ? ` / ${content.maxScore}` : ""}
            </p>
            {mySubmission.feedback && (
              <p className="text-sm mt-2" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{mySubmission.feedback}</p>
            )}
            {alreadyPassed && maxAttempts !== null && attemptsUsed < maxAttempts ? (
              <p className="text-sm mt-1" style={{ color: "#15803d", fontFamily: "var(--font-poppins)" }}>
                {t("examTake.passedNoMore")}
              </p>
            ) : maxAttempts !== null && (
              <p className="text-sm mt-1" style={{ color: "#92400e", fontFamily: "var(--font-poppins)" }}>
                {t("examTake.allAttemptsUsed", { n: maxAttempts })}
              </p>
            )}
            <button onClick={() => router.push("/imtihonlar")}
              className="inline-block mt-6 px-6 py-2.5 rounded-[5px] text-white font-medium"
              style={{ backgroundColor: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
              {t("examTake.backToExams")}
            </button>
          </div>
        </div>
      )
    }
    return (
      <div className="min-h-full flex items-center justify-center p-[30px]">
        <div className="bg-white rounded-[10px] p-10 text-center max-w-md w-full"
          style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 20px rgba(1,41,112,0.1)" }}>
          <GraduationCap className="w-14 h-14 mx-auto mb-4" style={{ color: "#0e58a8" }} />
          <h2 className="text-2xl font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>{content.title}</h2>
          <p className="text-sm mt-2" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{content.subjectName}</p>
          <div className="mt-4 px-4 py-3 rounded-[8px] text-sm"
            style={{ backgroundColor: "#f0fdf4", border: "1px solid rgba(34,197,94,0.2)" }}>
            <span style={{ color: "#15803d", fontFamily: "var(--font-poppins)" }}>
              {t("examTake.previousResult")} <strong>{mySubmission.grade ?? "—"}{content.maxScore ? ` / ${content.maxScore}` : ""}</strong>
              {maxAttempts !== null && ` · ${attemptsUsed}/${maxAttempts} ${t("examTake.attemptsShort")}`}
            </span>
          </div>
          <div className="flex flex-col gap-1 mt-4 text-sm" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {content.durationMinutes != null && <span>{t("examTake.duration")} <strong>{t("examTake.minutes", { n: content.durationMinutes })}</strong></span>}
            {content.maxScore != null && <span>{t("examTake.maxScore")} <strong>{content.maxScore}</strong></span>}
            {maxAttempts !== null && (
              attemptsUsed < maxAttempts
                ? <span>{t("examTake.attemptsLeft")} <strong>{maxAttempts - attemptsUsed}</strong></span>
                : <span style={{ color: "#0e58a8" }}>{t("examTake.retakeGrantedNotice")}</span>
            )}
          </div>
          {secondRetakeNotice}
          {practiceGate && (
            <div className="mt-4"><FacePracticeNotice back={`/imtihonlar/${id}`} required={facePractice.required} /></div>
          )}
          <div className="flex flex-col gap-3 mt-6">
            {!practiceBlocks && (
              <button onClick={startExam}
                className="flex items-center justify-center gap-2 px-6 py-2.5 rounded-[5px] text-white font-medium"
                style={{ backgroundColor: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                <RefreshCw className="w-4 h-4" /> {t("examTake.retry")}
              </button>
            )}
            <button onClick={() => router.push("/imtihonlar")}
              className="px-6 py-2 rounded-[5px] text-sm font-medium"
              style={{ border: "1px solid rgba(1,41,112,0.2)", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
              {t("examTake.backToExams")}
            </button>
          </div>
        </div>
      </div>
    )
  }

  /* ── Imtihon hali ochiq emas ──────────────────────────────────────── */
  if (!openForMe) {
    return (
      <div className="min-h-full flex items-center justify-center p-[30px]">
        <div className="bg-white rounded-[10px] p-10 text-center max-w-md w-full"
          style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
          <GraduationCap className="w-12 h-12 mx-auto mb-3" style={{ color: "#7293b9" }} />
          <p className="text-sm font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {content.status === "locked" ? t("examTake.notOpenedYet") : t("examTake.deadlinePassed")}
          </p>
          <button onClick={() => router.push("/imtihonlar")}
            className="inline-block mt-6 px-6 py-2.5 rounded-[5px] text-white font-medium"
            style={{ backgroundColor: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
            {t("examTake.backToExams")}
          </button>
        </div>
      </div>
    )
  }

  /* ── Intro ────────────────────────────────────────────────────────── */
  if (phase === "intro") {
    return (
      <div className="min-h-full flex items-center justify-center p-[30px]">
        <div className="bg-white rounded-[10px] p-10 text-center max-w-md w-full"
          style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 20px rgba(1,41,112,0.1)" }}>
          <GraduationCap className="w-14 h-14 mx-auto mb-4" style={{ color: "#0e58a8" }} />
          <h2 className="text-2xl font-semibold" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>{content.title}</h2>
          <p className="text-sm mt-2" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{content.subjectName}</p>
          <div className="flex flex-col gap-1 mt-4 text-sm" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {content.questionCount > 0 && (
              <span>{t("examTake.questionCount")} <strong>
                {(content.questionDisplayCount && content.questionDisplayCount > 0)
                  ? content.questionDisplayCount
                  : content.questionCount}
              </strong></span>
            )}
            {content.durationMinutes != null && <span>{t("examTake.duration")} <strong>{t("examTake.minutes", { n: Math.round(content.durationMinutes * (a11y?.timePercent ?? 100) / 100) })}</strong></span>}
            {content.maxScore != null && <span>{t("examTake.maxScore")} <strong>{content.maxScore}</strong></span>}
            {maxAttempts !== null && <span>{t("examTake.attemptsTimes")} <strong>{t("examTake.timesUnit", { n: maxAttempts })}</strong></span>}
          </div>
          {secondRetakeNotice}
          {!a11y && (
          <div className="mt-4 px-4 py-3 rounded-[8px] text-sm"
            style={{ backgroundColor: "#f0f5ff", border: "1px solid rgba(14,88,168,0.15)" }}>
            <p style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)", margin: 0 }}>
              {t("examTake.fullscreenNotice")}
            </p>
          </div>
          )}
          {!isAdaptive && !a11yNoTabLimit && (
            <div className="mt-3 px-4 py-3 rounded-[8px] text-sm text-left"
              style={{ backgroundColor: "#fef2f2", border: "1px solid rgba(185,28,28,0.2)" }}>
              <p style={{ color: "#b91c1c", fontFamily: "var(--font-poppins)", margin: 0 }}>
                {t("examTake.tabLimitRule", { max: tabLimit })}
              </p>
            </div>
          )}
          {!a11ySkipFace && (
          <div className="mt-3 px-4 py-3 rounded-[8px] text-sm text-left"
            style={{ backgroundColor: "#fff7ed", border: "1px solid rgba(234,88,12,0.25)" }}>
            <p style={{ color: "#9a3412", fontFamily: "var(--font-poppins)", margin: 0 }}>
              {t("examTake.cameraTips")}
            </p>
          </div>
          )}
          {a11y && (
            <div role="note" className="mt-3 px-4 py-3 rounded-[8px] text-sm text-left"
              style={{ backgroundColor: "#f0fdf4", border: "1px solid rgba(21,128,61,0.3)" }}>
              <p style={{ color: "#14532d", fontFamily: "var(--font-poppins)", margin: 0 }}>
                {t("a11y.exam.notice", { x: a11y.timePercent / 100 })}
                {a11ySkipFace ? ` ${t("a11y.exam.noFace")}` : ""}
                {a11yNoTabLimit ? ` ${t("a11y.exam.noTab")}` : ""}
              </p>
              <p style={{ color: "#14532d", fontFamily: "var(--font-poppins)", margin: "6px 0 0" }}>{t("a11y.exam.keys")}</p>
            </div>
          )}
          {/* Oraliq / mustaqil ish: avval yuz sinovi (sinovdan o'tgan bo'lsa — belgi) */}
          {practiceGate && (
            <div className="mt-3"><FacePracticeNotice back={`/imtihonlar/${id}`} required={facePractice.required} /></div>
          )}
          {isControlTest && !a11ySkipFace && facePractice.passed && !facePractice.loading && (
            <div className="mt-3"><FacePracticePassed /></div>
          )}
          {!practiceBlocks && (
            <button onClick={startExam}
              className="inline-flex items-center gap-2 mt-6 px-6 py-2.5 rounded-[5px] text-white font-medium"
              style={{ backgroundColor: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
              {t("examTake.start")}
            </button>
          )}
        </div>
      </div>
    )
  }

  /* ── To'liq ekran overlay (face_scan + exam) ──────────────────────── */
  const q           = phase === "exam" && questions.length > 0 ? questions[current] : null
  const toggleFlag  = () => setFlagged(f => { const n = new Set(f); n.has(current) ? n.delete(current) : n.add(current); return n })

  return (
    <div style={{ position: "fixed", inset: 0, zIndex: 9999, background: "#f6f9ff", display: "flex", flexDirection: "column", overflow: "hidden", userSelect: "none", WebkitUserSelect: "none" }}>

      {/* === Watermark (skrinshot oldini olish) — faqat yuz tekshiruvi fazasida === */}
      {phase === "face_scan" && (
        <div aria-hidden style={{
          position: "fixed", inset: 0, zIndex: 10000, pointerEvents: "none",
          backgroundImage: `url("data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="260" height="130"><text transform="rotate(-30,130,65)" x="5" y="70" font-size="14" fill="rgba(1,41,112,0.13)" font-family="sans-serif" font-weight="bold">SamISI LMS imtihon nazorati</text></svg>')}")`,
          backgroundRepeat: "repeat",
        }} />
      )}

      {/* === PrintScreen bloklash overlay (ref orqali darhol ko'rsatiladi) === */}
      <div ref={screenshotOverlayRef} style={{
        display: "none", position: "fixed", inset: 0, zIndex: 10003,
        flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 16,
        backgroundColor: "rgba(220,38,38,0.95)", backdropFilter: "blur(12px)",
      }}>
        <ShieldAlert className="w-20 h-20" style={{ color: "#fde68a" }} />
        <p style={{ color: "#fff", fontSize: 24, fontWeight: 800, margin: 0, fontFamily: "var(--font-poppins)" }}>
          {t("examTake.screenshotBlocked")}
        </p>
        <p style={{ color: "rgba(255,255,255,0.8)", fontSize: 14, margin: 0, fontFamily: "var(--font-poppins)" }}>
          {t("examTake.screenshotBlockedDesc")}
        </p>
      </div>

      {/* === Oynadan chiqildi ogohlantirishlar === */}

      {/* To'liq ekrandan chiqildi */}
      {fsExited && (
        <div style={{
          position: "fixed", inset: 0, zIndex: 10002,
          display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
          backgroundColor: "rgba(1,41,112,0.88)", backdropFilter: "blur(8px)",
        }}>
          <Maximize className="w-14 h-14 mb-4" style={{ color: "#fff" }} />
          <h2 style={{ color: "#fff", fontFamily: "var(--font-poppins)", fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
            {t("examTake.fullscreenStopped")}
          </h2>
          <p style={{ color: "rgba(255,255,255,0.7)", fontFamily: "var(--font-poppins)", marginBottom: 24 }}>
            {t("examTake.fullscreenForbidden")}
          </p>
          <button onClick={requestFS} style={{
            display: "flex", alignItems: "center", gap: 8,
            padding: "12px 28px", borderRadius: 8, backgroundColor: "#0e58a8",
            color: "#fff", fontFamily: "var(--font-poppins)", fontWeight: 600, fontSize: 15,
            border: "none", cursor: "pointer",
          }}>
            <Maximize className="w-5 h-5" /> {t("examTake.returnFullscreen")}
          </button>
        </div>
      )}

      {/* Telefonda to'liq ekrandan chiqilgan — savollar ochiq qoladi */}
      {fsHint && !fsExited && (
        <button onClick={requestFS} style={{
          position: "fixed", left: 12, bottom: 12, zIndex: 10002,
          display: "flex", alignItems: "center", gap: 6,
          padding: "8px 14px", borderRadius: 999, backgroundColor: "rgba(1,41,112,0.88)",
          color: "#fff", fontFamily: "var(--font-poppins)", fontWeight: 600, fontSize: 12,
          border: "none", cursor: "pointer", boxShadow: "0 4px 14px rgba(0,0,0,0.2)",
        }}>
          <Maximize className="w-4 h-4" /> {t("examTake.returnFullscreen")}
        </button>
      )}

      {/* Alt+Tab / Snipping Tool — ref orqali darhol DOM (React re-render kutilmaydi, Snipping Tool uchun kritik) */}
      <div ref={contentHideRef} style={{
        display: "none", position: "fixed", inset: 0, zIndex: 10002,
        flexDirection: "column", alignItems: "center", justifyContent: "center",
        backgroundColor: "rgba(220,38,38,0.92)", backdropFilter: "blur(12px)",
      }}>
        <AlertTriangle className="w-16 h-16 mb-4" style={{ color: "#fbbf24" }} />
        <h2 style={{ color: "#fff", fontFamily: "var(--font-poppins)", fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
          {t("examTake.leftWindow")}
        </h2>
        <p style={{ color: "rgba(255,255,255,0.8)", fontFamily: "var(--font-poppins)", marginBottom: 24, textAlign: "center" }}>
          {t("examTake.leftWindowDesc")}
        </p>
        {phase === "exam" && !isAdaptive && tabLeaves > 0 && (
          <p style={{
            color: "#fff", fontFamily: "var(--font-poppins)", fontWeight: 700, fontSize: 16,
            marginTop: -12, marginBottom: 24, textAlign: "center", padding: "0 16px",
          }}>
            {t("examTake.leftWindowCount", { n: tabLeaves, max: tabLimit })}
          </p>
        )}
        <button onClick={() => {
          const el = contentHideRef.current
          if (el) el.style.display = "none"
          setWinHidden(false)
          leftOutRef.current = false
          window.focus()
        }} style={{
          padding: "12px 28px", borderRadius: 8, backgroundColor: "#fff",
          color: "#dc2626", fontFamily: "var(--font-poppins)", fontWeight: 700, fontSize: 15,
          border: "none", cursor: "pointer",
        }}>
          {t("examTake.returnToExam")}
        </button>
      </div>

      {/* === FaceProctor (katta, fixed top-right) === */}
      {/* Ekran o'quvchi uchun e'lonlar (ko'rinmaydi) */}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{announce}</div>

      <ProctorShell
        skip={a11ySkipFace}
        key={attemptKey}
        fixed
        onFirstVerified={handleFirstVerified}
        onViolation={(type, detail, snapshot) => { teachingApi.reportViolation(id, type, detail, snapshot).catch(() => {}) }}
        maxViolations={examSettings?.faceBlockThreshold}
        // Face ID testni hech qachon yakunlamaydi — xatolar faqat rasm bilan qayd etiladi (2026-11-05)
        terminate={false}
      >
        {/* ── Yuz tekshiruvi fazasi ───────────────────────────────── */}
        {phase === "face_scan" && (
          <div className="exam-vh-fix" style={{
            display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center",
            gap: 20, textAlign: "center", padding: isMobile ? 20 : 32,
            background: "#f6f9ff",
          }}>
            <div style={{
              width: 80, height: 80, borderRadius: "50%",
              display: "flex", alignItems: "center", justifyContent: "center",
              backgroundColor: "rgba(14,88,168,0.1)",
            }}>
              <ShieldAlert className="w-10 h-10" style={{ color: "#0e58a8" }} />
            </div>
            <div>
              <h2 style={{ color: "#012970", fontFamily: "var(--font-poppins)", fontSize: 22, fontWeight: 700, marginBottom: 8 }}>
                {t("examTake.faceScan")}
              </h2>
              <p style={{ color: "#7293b9", fontFamily: "var(--font-poppins)", fontSize: 14, maxWidth: 380 }}>
                {t("examTake.faceScanDesc")}
              </p>
            </div>
            <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
              {[0, 1, 2].map(i => (
                <div key={i} style={{
                  width: 8, height: 8, borderRadius: "50%", backgroundColor: "#0e58a8",
                  animation: `examDotPulse 1.4s ${i * 0.2}s infinite`,
                }} />
              ))}
            </div>
            {lQuestions && (
              <p style={{ color: "#b0c4de", fontFamily: "var(--font-poppins)", fontSize: 12 }}>
                {t("examTake.questionsLoading")}
              </p>
            )}
          </div>
        )}

        {/* ── Imtihon fazasi — Moslashuvchan (adaptive) test: bitta-bittalab savol ── */}
        {phase === "exam" && isAdaptive && (
          <div className="exam-vh-fix" style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", overflow: "auto", padding: isMobile ? 16 : 32 }}>
            {adaptiveLoading && !adaptiveQuestion ? (
              <Loading />
            ) : adaptiveQuestion ? (
              <div style={{
                width: "100%", maxWidth: 640,
                backgroundColor: "white", borderRadius: 10, padding: isMobile ? 16 : 24,
                border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.05)",
              }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
                  <span style={{ fontSize: 12, fontWeight: 600, color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                    {adaptiveProgress ? t("examTake.questionsAnswered", { total: adaptiveProgress.total, answered: adaptiveProgress.answered }) : ""}
                  </span>
                  {timeLeft != null && (
                    <div style={{
                      display: "flex", alignItems: "center", gap: 6,
                      padding: "5px 14px", borderRadius: 20,
                      backgroundColor: isLow ? "#fff0f0" : "#f0f5ff",
                      border: `1px solid ${isLow ? "rgba(239,68,68,0.3)" : "rgba(14,88,168,0.15)"}`,
                    }}>
                      <Clock className="w-4 h-4" aria-hidden style={{ color: isLow ? "#ef4444" : "#0e58a8" }} />
                      <span role="timer" aria-label={t("a11y.exam.timer")} style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 15, color: isLow ? "#b91c1c" : "#0e58a8" }}>
                        {mm}:{ss}
                      </span>
                    </div>
                  )}
                </div>

                <h2 id="exam-question-text" ref={questionHeadingRef} tabIndex={-1} className="exam-qhead" data-voice-nofocus style={{ color: "#012970", fontFamily: "var(--font-poppins)", fontSize: 15, fontWeight: 500, margin: "4px 0 0", lineHeight: 1.55 }}>
                  {adaptiveQuestion.questionText}
                </h2>
                {adaptiveQuestion.imageUrl && (
                  <img
                    src={adaptiveQuestion.imageUrl.startsWith("/api/") ? teachingApi.fileUrl(adaptiveQuestion.imageUrl) : adaptiveQuestion.imageUrl}
                    alt={t("qModal.questionImage")}
                    style={{ marginTop: 10, maxHeight: 200, width: "auto", borderRadius: 8, objectFit: "contain", border: "1px solid rgba(1,41,112,0.1)" }}
                  />
                )}

                <div role="radiogroup" aria-labelledby="exam-question-text" style={{ display: "flex", flexDirection: "column", gap: 10, marginTop: 20 }}>
                  {(adaptiveQuestion.optionPerm ?? adaptiveQuestion.options.map((_, i) => i)).map((origIdx, shuffledPos) => {
                    const opt = adaptiveQuestion.options[origIdx]
                    const optImg = adaptiveQuestion.optionImages?.[origIdx] ?? null
                    const isSelected = adaptiveSelected === origIdx
                    return (
                      <label key={shuffledPos} className="exam-opt" style={{ position: "relative",
                        display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 16px",
                        borderRadius: 8, cursor: "pointer",
                        border: `1.5px solid ${isSelected ? "#1cc2dc" : "rgba(1,41,112,0.1)"}`,
                        backgroundColor: isSelected ? "rgba(28,194,220,0.05)" : "#fff",
                        transition: "all 0.12s",
                      }}>
                        <div aria-hidden style={{
                          width: 20, height: 20, borderRadius: "50%", flexShrink: 0, marginTop: 2,
                          display: "flex", alignItems: "center", justifyContent: "center",
                          border: `2px solid ${isSelected ? "#1cc2dc" : "rgba(1,41,112,0.2)"}`,
                        }}>
                          {isSelected && <div style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#1cc2dc" }} />}
                        </div>
                        <input type="radio" name={`aq-${adaptiveQuestion.id}`} style={{ position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }} checked={isSelected}
                          aria-label={`${t("a11y.exam.optionN", { n: shuffledPos + 1 })}: ${opt}`}
                          onChange={() => { setAdaptiveSelected(origIdx); setAnnounce(t("a11y.exam.answerSaved", { n: shuffledPos + 1 })) }} />
                        <div style={{ flex: 1 }}>
                          <span style={{ color: "#012970", fontFamily: "var(--font-poppins)", fontSize: 14, lineHeight: 1.5 }}>{opt}</span>
                          {optImg && (
                            <img
                              src={optImg.startsWith("/api/") ? teachingApi.fileUrl(optImg) : optImg}
                              alt={t("qModal.optionImageAlt", { n: shuffledPos + 1 })}
                              style={{ marginTop: 8, maxHeight: 120, width: "auto", maxWidth: "100%", display: "block",
                                borderRadius: 6, objectFit: "contain", border: "1px solid rgba(1,41,112,0.1)" }}
                            />
                          )}
                        </div>
                      </label>
                    )
                  })}
                </div>

                {adaptiveError && <div style={{ marginTop: 12 }}><ApiError message={adaptiveError} /></div>}

                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 24, paddingTop: 16, borderTop: "1px solid rgba(1,41,112,0.08)" }}>
                  <button onClick={handleAdaptiveAnswer} disabled={adaptiveSelected === null || submitting} style={{
                    display: "flex", alignItems: "center", gap: 6,
                    padding: "9px 22px", borderRadius: 7, fontSize: 13, fontWeight: 600,
                    backgroundColor: adaptiveSelected !== null ? "#0e58a8" : "rgba(1,41,112,0.15)",
                    color: adaptiveSelected !== null ? "#fff" : "#7293b9",
                    border: "none", cursor: adaptiveSelected !== null ? "pointer" : "not-allowed",
                    fontFamily: "var(--font-poppins)", opacity: submitting ? 0.7 : 1,
                  }}>
                    <CheckCircle2 className="w-4 h-4" />
                    {submitting ? t("examTake.submitting") : t("examTake.nextQuestion")}
                  </button>
                </div>
              </div>
            ) : (
              <Loading />
            )}
          </div>
        )}

        {/* ── Imtihon fazasi — ESKI dizayn (chap panel) ──────────── */}
        {phase === "exam" && !isAdaptive && (
          <div className="exam-vh-fix" style={{ display: "flex", flexDirection: "column", overflow: "hidden" }}>

            {/* Header */}
            <div style={{
              display: "flex", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap", rowGap: 6,
              padding: isMobile ? "8px 12px" : "10px 24px",
              paddingRight: isMobile ? 128 : 234,           /* kamera vidgeti uchun bo'sh joy */
              backgroundColor: "white",
              borderBottom: "1px solid rgba(1,41,112,0.1)",
              flexShrink: 0,
            }}>
              <div>
                <h1 style={{ color: "#012970", fontFamily: "var(--font-poppins)", fontWeight: 700, fontSize: 15, margin: 0 }}>
                  {content.title}
                </h1>
                <p style={{ color: "#7293b9", fontFamily: "var(--font-poppins)", fontSize: 11, margin: 0 }}>
                  {t("examTake.questionsAnswered", { total: questions.length, answered: answeredCount })}
                </p>
              </div>
              {timeLeft != null && (
                <div style={{
                  display: "flex", alignItems: "center", gap: 6,
                  padding: "5px 14px", borderRadius: 20,
                  backgroundColor: isLow ? "#fff0f0" : "#f0f5ff",
                  border: `1px solid ${isLow ? "rgba(239,68,68,0.3)" : "rgba(14,88,168,0.15)"}`,
                }}>
                  <Clock className="w-4 h-4" aria-hidden style={{ color: isLow ? "#ef4444" : "#0e58a8" }} />
                  <span role="timer" aria-label={t("a11y.exam.timer")} style={{ fontFamily: "monospace", fontWeight: 700, fontSize: 15, color: isLow ? "#b91c1c" : "#0e58a8" }}>
                    {mm}:{ss}
                  </span>
                  <button type="button" className="sr-only exam-focus"
                    onClick={() => setAnnounce(`${t("a11y.exam.timer")}: ${t("a11y.exam.timeLeftMin", { n: Math.max(1, Math.ceil((timeLeft ?? 0) / 60)) })}`)}>
                    {t("a11y.exam.sayTime")}
                  </button>
                </div>
              )}
            </div>

            {/* Asosiy kontent: chap panel + savol maydoni — mobilda ustma-ust (panel yuqorida, gorizontal scroll) */}
            <div style={{ flex: 1, display: "flex", flexDirection: isMobile ? "column" : "row", overflow: "hidden" }}>

              {/* Chap panel: savol raqamlari */}
              <div style={{
                width: isMobile ? "100%" : 230, flexShrink: 0,
                borderRight: isMobile ? "none" : "1px solid rgba(1,41,112,0.1)",
                borderBottom: isMobile ? "1px solid rgba(1,41,112,0.1)" : "none",
                padding: isMobile ? "10px 12px" : "14px 14px 14px 56px",
                overflowY: isMobile ? "hidden" : "auto",
                backgroundColor: "white",
              }}>
                <p style={{ fontSize: 11, fontWeight: 600, color: "#7293b9", margin: "0 0 8px", fontFamily: "var(--font-poppins)" }}>
                  {t("examTake.questionsHeading")}
                </p>
                <div role="group" aria-label={t("a11y.exam.navLabel")} style={
                  isMobile
                    ? { display: "flex", gap: 6, overflowX: "auto", paddingBottom: 4 }
                    : { display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: 4 }
                }>
                  {questions.map((_, i) => (
                    <button key={i} onClick={() => setCurrent(i)} className="exam-focus"
                      aria-current={i === current ? "true" : undefined}
                      aria-label={`${t("a11y.exam.qBtn", { n: i + 1 })}, ${answers[i] !== undefined ? t("a11y.exam.qAnswered") : t("a11y.exam.qUnanswered")}${flagged.has(i) ? `, ${t("a11y.exam.qFlagged")}` : ""}`}
                      style={{
                      width: 36, height: 36, borderRadius: 6, fontSize: 11, fontWeight: 700,
                      cursor: "pointer", fontFamily: "var(--font-poppins)", flexShrink: 0,
                      backgroundColor:
                        i === current           ? "#0e58a8"
                        : answers[i] !== undefined ? "#f0fbfd"
                        : "#f6f9ff",
                      color:
                        i === current           ? "#fff"
                        : answers[i] !== undefined ? "#1cc2dc"
                        : "#7293b9",
                      border: flagged.has(i)
                        ? "2px solid #f59e0b"
                        : "1px solid rgba(1,41,112,0.1)",
                    }}>
                      {i + 1}
                    </button>
                  ))}
                </div>

                {/* Izoh — mobilda joy tejash uchun yashiriladi */}
                {!isMobile && (
                  <div aria-hidden style={{ marginTop: 12, display: "flex", flexDirection: "column", gap: 4 }}>
                    {[
                      { color: "#0e58a8", bg: "#f0f5ff", label: t("examTake.legend.current") },
                      { color: "#1cc2dc", bg: "#f0fbfd", label: t("examTake.legend.answered") },
                      { color: "#7293b9", bg: "#f6f9ff", label: t("examTake.legend.unanswered") },
                      { color: "#f59e0b", bg: "#fff8e6", label: t("examTake.legend.flagged") },
                    ].map(l => (
                      <div key={l.label} style={{ display: "flex", alignItems: "center", gap: 6 }}>
                        <div style={{ width: 12, height: 12, borderRadius: 2, backgroundColor: l.bg, border: `1px solid ${l.color}` }} />
                        <span style={{ fontSize: 11, color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{l.label}</span>
                      </div>
                    ))}
                  </div>
                )}

                {maxAttempts !== null && (
                  <div style={{ marginTop: 12, padding: "6px 8px", borderRadius: 6, backgroundColor: "#f0f5ff", textAlign: "center" }}>
                    <span style={{ fontSize: 11, color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                      {t("examTake.attemptOf", { used: attemptsUsed + 1, max: maxAttempts })}
                    </span>
                  </div>
                )}
              </div>

              {/* O'ng: savol maydoni */}
              <div style={{
                flex: 1, overflowY: "auto",
                padding: isMobile ? "14px 12px" : "20px 20px 20px",
                paddingRight: isMobile ? 12 : 234,
              }}>
                {lQuestions || questions.length === 0 ? (
                  <Loading />
                ) : q ? (
                  <div style={{
                    backgroundColor: "white", borderRadius: 10, padding: isMobile ? "16px" : "24px",
                    border: "1px solid rgba(1,41,112,0.1)",
                    boxShadow: "0px 0px 5px rgba(1,41,112,0.05)",
                  }}>
                    {/* Savol matni */}
                    <div style={{ display: "flex", alignItems: "flex-start", justifyContent: "space-between", gap: 12, marginBottom: 20 }}>
                      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, flex: 1 }}>
                        <span style={{
                          display: "flex", alignItems: "center", justifyContent: "center",
                          width: 32, height: 32, borderRadius: "50%",
                          backgroundColor: "#0e58a8", color: "#fff",
                          fontSize: 13, fontWeight: 700, flexShrink: 0, fontFamily: "var(--font-poppins)",
                        }} aria-hidden>{current + 1}</span>
                        <div style={{ flex: 1 }}>
                          <h2 id="exam-question-text" ref={questionHeadingRef} tabIndex={-1} className="exam-qhead" data-voice-nofocus style={{ color: "#012970", fontFamily: "var(--font-poppins)", fontSize: 15, fontWeight: 500, margin: "4px 0 0", lineHeight: 1.55 }}>
                            <span className="sr-only">{t("a11y.exam.questionOf", { n: current + 1, total: questions.length })}. </span>
                            {q.questionText}
                          </h2>
                          {q.imageUrl && (
                            <img
                              src={q.imageUrl.startsWith("/api/") ? teachingApi.fileUrl(q.imageUrl) : q.imageUrl}
                              alt={t("qModal.questionImage")}
                              style={{ marginTop: 10, maxHeight: 200, width: "auto", borderRadius: 8, objectFit: "contain",
                                border: "1px solid rgba(1,41,112,0.1)" }}
                            />
                          )}
                        </div>
                      </div>
                      <button onClick={toggleFlag} className="exam-focus" aria-label={t("a11y.exam.flag")} aria-pressed={flagged.has(current)}
                        style={{ padding: 6, border: "none", background: "none", cursor: "pointer", borderRadius: 6 }}>
                        <Flag className="w-4 h-4" aria-hidden style={{ color: flagged.has(current) ? "#f59e0b" : "#c4cfe0" }} />
                      </button>
                    </div>

                    {/* Javob variantlari */}
                    <div role="radiogroup" aria-labelledby="exam-question-text" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                      {(q.optionPerm ?? q.options.map((_, i) => i)).map((origIdx, shuffledPos) => {
                        const opt        = q.options[origIdx]
                        const optImg     = q.optionImages?.[origIdx] ?? null
                        const isSelected = answers[current] === origIdx
                        return (
                          <label key={shuffledPos} className="exam-opt" style={{ position: "relative",
                            display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 16px",
                            borderRadius: 8, cursor: "pointer",
                            border: `1.5px solid ${isSelected ? "#1cc2dc" : "rgba(1,41,112,0.1)"}`,
                            backgroundColor: isSelected ? "rgba(28,194,220,0.05)" : "#fff",
                            transition: "all 0.12s",
                          }}>
                            <div aria-hidden style={{
                              width: 20, height: 20, borderRadius: "50%", flexShrink: 0, marginTop: 2,
                              display: "flex", alignItems: "center", justifyContent: "center",
                              border: `2px solid ${isSelected ? "#1cc2dc" : "rgba(1,41,112,0.2)"}`,
                            }}>
                              {isSelected && <div style={{ width: 10, height: 10, borderRadius: "50%", backgroundColor: "#1cc2dc" }} />}
                            </div>
                            <input type="radio" name={`q-${current}`} style={{ position: "absolute", width: 1, height: 1, margin: -1, padding: 0, overflow: "hidden", clip: "rect(0 0 0 0)", whiteSpace: "nowrap", border: 0 }} checked={isSelected}
                              aria-label={`${t("a11y.exam.optionN", { n: shuffledPos + 1 })}: ${opt}`}
                              onChange={() => { setAnswers(a => ({ ...a, [current]: origIdx })); setAnnounce(t("a11y.exam.answerSaved", { n: shuffledPos + 1 })) }} />
                            <div style={{ flex: 1 }}>
                              <span style={{ color: "#012970", fontFamily: "var(--font-poppins)", fontSize: 14, lineHeight: 1.5 }}>{opt}</span>
                              {optImg && (
                                <img
                                  src={optImg.startsWith("/api/") ? teachingApi.fileUrl(optImg) : optImg}
                                  alt={t("qModal.optionImageAlt", { n: shuffledPos + 1 })}
                                  style={{ marginTop: 8, maxHeight: 120, width: "auto", maxWidth: "100%", display: "block",
                                    borderRadius: 6, objectFit: "contain", border: "1px solid rgba(1,41,112,0.1)" }}
                                />
                              )}
                            </div>
                          </label>
                        )
                      })}
                    </div>

                    {submitError && <div style={{ marginTop: 12 }}><ApiError message={submitError} /></div>}

                    {/* Navigatsiya — javoblar PASTIDA */}
                    <div style={{
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      flexWrap: "wrap", gap: 10,
                      marginTop: 24, paddingTop: 16,
                      borderTop: "1px solid rgba(1,41,112,0.08)",
                    }}>
                      <button onClick={() => setCurrent(c => Math.max(0, c - 1))} disabled={current === 0}
                        style={{
                          display: "flex", alignItems: "center", gap: 6,
                          padding: "9px 18px", borderRadius: 7, fontSize: 13, fontWeight: 600,
                          border: "1px solid rgba(1,41,112,0.2)", color: "#012970", backgroundColor: "white",
                          cursor: current === 0 ? "not-allowed" : "pointer",
                          opacity: current === 0 ? 0.4 : 1, fontFamily: "var(--font-poppins)",
                        }}>
                        <ChevronLeft className="w-4 h-4" /> {t("examTake.prevQuestion")}
                      </button>

                      <button onClick={handleSubmit} disabled={submitting} style={{
                        display: "flex", alignItems: "center", gap: 6,
                        padding: "9px 22px", borderRadius: 7, fontSize: 13, fontWeight: 600,
                        backgroundColor: answeredCount === questions.length ? "#22c55e" : "rgba(34,197,94,0.15)",
                        color: answeredCount === questions.length ? "#fff" : "#15803d",
                        border: answeredCount === questions.length ? "none" : "1px solid rgba(34,197,94,0.3)",
                        cursor: "pointer", fontFamily: "var(--font-poppins)",
                        opacity: submitting ? 0.7 : 1,
                      }}>
                        <CheckCircle2 className="w-4 h-4" />
                        {submitting ? t("examTake.submitting") : t("examTake.finish", { done: answeredCount, total: questions.length })}
                      </button>

                      {current < questions.length - 1 ? (
                        <button onClick={() => setCurrent(c => Math.min(questions.length - 1, c + 1))} style={{
                          display: "flex", alignItems: "center", gap: 6,
                          padding: "9px 18px", borderRadius: 7, fontSize: 13, fontWeight: 600,
                          backgroundColor: "#0e58a8", color: "#fff", border: "none",
                          cursor: "pointer", fontFamily: "var(--font-poppins)",
                        }}>
                          {t("examTake.nextQuestion")} <ChevronRight className="w-4 h-4" />
                        </button>
                      ) : (
                        <div style={{ width: 100 }} />
                      )}
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          </div>
        )}
      </ProctorShell>

      <style>{`
        /* Javob varianti: klaviatura fokusi ko'rinib tursin (radio ko'rinmas, lekin fokus oladi) */
        .exam-opt:focus-within { outline: 3px solid #0e58a8; outline-offset: 2px; }
        .exam-focus:focus-visible, .exam-qhead:focus-visible { outline: 3px solid #0e58a8; outline-offset: 2px; }
        @keyframes examDotPulse {
          0%, 100% { opacity: 0.3; transform: scale(0.8); }
          50% { opacity: 1; transform: scale(1.1); }
        }
        /* Mobil brauzerlarda 100vh manzil satri tufayli ko'rinadigan
           maydondan kattaroq bo'lib, bo'sh joy qoldirishi mumkin —
           100dvh qo'llab-quvvatlansa shu ustun keladi. */
        .exam-vh-fix {
          height: 100vh;
          height: 100dvh;
        }
      `}</style>
    </div>
  )
}
