"use client"

import Link from "next/link"
import Image from "next/image"
import { usePathname } from "next/navigation"
import { useEffect, useMemo, useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import {
  BookOpen, RefreshCw, Wallet, User, Video,
  Settings, Search, ChevronDown, GraduationCap, LayoutDashboard, ScanFace,
  CalendarDays, ClipboardList, UserCog, ShieldCheck,
  MessageSquareText, ListChecks, Megaphone, BookOpenCheck,
} from "lucide-react"
import { adminApi, surveysApi, SURVEYS_CHANGED_EVENT } from "@/lib/api"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { isZoomReviewSession } from "@/lib/zoomReview"
import { loadExamBoard, todoCount, EXAMS_CHANGED_EVENT } from "@/lib/studentExams"


type NavItem = { label: string; href: string; tKey?: string }
type Section = {
  title: string
  tKey?: string
  icon: React.ComponentType<{ className?: string; style?: React.CSSProperties }>
  items: NavItem[]
}

const studentSections: Section[] = [
  {
    title: "O'quv reja",
    tKey: "sidebar.section.studyPlan",
    icon: BookOpen,
    items: [
      { label: "O'quv reja",        href: "/o-qish-rejasi",   tKey: "sidebar.item.studyPlan" },
      { label: "Dars jadvali",      href: "/dars-jadvali",    tKey: "sidebar.item.schedule" },
      { label: "Nazorat jadvali",   href: "/nazorat-jadvali", tKey: "sidebar.item.controlSchedule" },
      { label: "Fanlar resurslari", href: "/fan-resurslari",  tKey: "sidebar.item.subjectResources" },
      { label: "Davomat",           href: "/davomat",         tKey: "sidebar.item.attendance" },
      { label: "O'zlashtirish",     href: "/o-zlashtirish",   tKey: "sidebar.item.performance" },
      { label: "Imtihonlar",        href: "/imtihonlar",      tKey: "sidebar.item.exams" },
      { label: "Reyting daftarcha", href: "/reyting",         tKey: "sidebar.item.rating" },
    ],
  },
  {
    title: "Qayta o'qish",
    tKey: "sidebar.section.retake",
    icon: RefreshCw,
    items: [
      { label: "Ariza qayta o'qish",       href: "/qayta-o-qish",                tKey: "sidebar.item.retakeApplication" },
      { label: "Q.O'qish mashg'ulotlari",  href: "/qayta-o-qish/mashgulotlar",   tKey: "sidebar.item.retakeLessons" },
      { label: "Q.O'qish nazorat jadvali", href: "/qayta-o-qish/nazorat-jadvali", tKey: "sidebar.item.retakeControlSchedule" },
      { label: "Q.O'qish o'zlashtirish",   href: "/qayta-o-qish/ozlashtirish",   tKey: "sidebar.item.retakePerformance" },
    ],
  },
  {
    title: "Talaba ma'lumoti",
    tKey: "sidebar.section.studentInfo",
    icon: User,
    items: [
      { label: "Rezyume",                   href: "/talaba-malumotlari",                     tKey: "sidebar.item.resume" },
      { label: "Shartnomalar",              href: "/talaba-malumotlari/shartnomalar",        tKey: "sidebar.item.contracts" },
      { label: "Talaba GPA bali",           href: "/talaba-malumotlari/gpa",                 tKey: "sidebar.item.gpa" },
      { label: "Plagiat ma'lumotlari",      href: "/talaba-malumotlari/plagiat",             tKey: "sidebar.item.plagiarism" },
      { label: "Shaxsiy ma'lumotlar",       href: "/talaba-malumotlari/shaxsiy",             tKey: "sidebar.item.personalInfo" },
      { label: "Bitiruv ishi",              href: "/talaba-malumotlari/bitiruv-ishi",        tKey: "sidebar.item.thesis" },
      { label: "Ijtimoiy faollik arizasi",  href: "/talaba-malumotlari/ijtimoiy-faollik",    tKey: "sidebar.item.socialActivity" },
      { label: "Student Grant Application", href: "/talaba-malumotlari/grant",               tKey: "sidebar.item.grantApplication" },
    ],
  },
  {
    title: "Moliyaviy to'lov",
    tKey: "sidebar.section.finance",
    icon: Wallet,
    items: [
      { label: "Kontraktlar ro'yxati", href: "/moliyaviy",             tKey: "sidebar.item.contractsList" },
    ],
  },
  {
    title: "Tizim",
    tKey: "sidebar.section.system",
    icon: Settings,
    items: [
      { label: "Profil",            href: "/tizim/profil",         tKey: "sidebar.item.profile" },
      { label: "Hemis so'rovnoma",  href: "/tizim/hemis",          tKey: "sidebar.item.hemisSurvey" },
      { label: "Global so'rovnoma", href: "/tizim/global",         tKey: "sidebar.item.globalSurvey" },
      { label: "Kirish tarixi",     href: "/tizim/kirish-tarixi",  tKey: "sidebar.item.loginHistory" },
    ],
  },
  {
    title: "Face ID",
    tKey: "sidebar.section.faceId",
    icon: ScanFace,
    items: [
      { label: "Face ID holati",     href: "/face-id",             tKey: "sidebar.item.faceIdStatus" },
      { label: "Yuzni sinab ko'rish", href: "/face-id/sinov",      tKey: "sidebar.item.faceIdPractice" },
      { label: "Yuzni ro'yxatdan o'tkazish", href: "/face-id/register",   tKey: "sidebar.item.faceIdRegister" },
      { label: "Qayta ro'yxatdan o'tish",    href: "/face-id/re-register", tKey: "sidebar.item.faceIdReregister" },
      { label: "Arizalar",           href: "/face-id/requests",    tKey: "sidebar.item.applications" },
    ],
  },
]

const employeeSections: Section[] = [
  {
    title: "Fanlar bazasi",
    tKey: "sidebar.section.subjectBase",
    icon: BookOpen,
    items: [
      { label: "Mavzu va resurslar",       href: "/oqituvchi-kabineti/fan-resurslari",   tKey: "sidebar.item.subjectTopics" },
      { label: "Baholash",                 href: "/oqituvchi-kabineti/baholash-page",    tKey: "sidebar.item.grading" },
      { label: "Mavzular bo'yicha natijalar", href: "/oqituvchi-kabineti/natijalar",     tKey: "sidebar.item.topicResults" },
    ],
  },
  {
    title: "O'quv jarayoni",
    tKey: "sidebar.section.studyProcess",
    icon: GraduationCap,
    items: [
      { label: "Imtihonlar ro'yxati", href: "/oqituvchi-kabineti/oraliq-nazorat", tKey: "sidebar.item.examsList" },
      { label: "Yakuniy nazorat",     href: "/oqituvchi-kabineti/yakuniy-nazorat", tKey: "sidebar.item.finalControl" },
      { label: "Fan imtihonlari",     href: "/oqituvchi-kabineti/imtihonlar",    tKey: "sidebar.item.subjectExams" },
    ],
  },
  {
    title: "Qayta o'qish",
    tKey: "sidebar.section.retake",
    icon: RefreshCw,
    items: [
      { label: "Qayta o'qish ro'yxati", href: "/xodim/qayta-oqish", tKey: "sidebar.item.retakeList" },
    ],
  },
  {
    title: "Mashg'ulotlar",
    tKey: "sidebar.section.lessons",
    icon: CalendarDays,
    items: [
      { label: "Dars jadvali",    href: "/xodim/dars-jadvali",     tKey: "sidebar.item.schedule" },
      { label: "Dars o'tish",     href: "/xodim/dars-otish",       tKey: "dashboard.lessonList" },
      { label: "Davomat jurnali", href: "/xodim/davomat-jurnali",  tKey: "dashboard.attendanceJournal" },
    ],
  },
  {
    title: "Nazoratlar",
    tKey: "dashboard.controlsSection",
    icon: ClipboardList,
    items: [
      { label: "Oraliq nazorat", href: "/xodim/oraliq-nazorat",     tKey: "dashboard.midtermControl" },
      { label: "Yakuniy nazorat", href: "/xodim/yakuniy-nazorat",   tKey: "dashboard.finalControl" },
      { label: "Boshqa nazoratlar", href: "/xodim/boshqa-nazoratlar", tKey: "dashboard.otherControls" },
    ],
  },
  {
    title: "Tizim",
    tKey: "sidebar.section.system",
    icon: Settings,
    items: [
      { label: "Profil", href: "/tizim/profil",   tKey: "sidebar.item.profile" },
    ],
  },
]

export function Sidebar({ onNavigate }: { onNavigate?: () => void } = {}) {
  const pathname = usePathname()
  const { t } = useLanguage()
  const [role, setRole] = useState<string | null>(null)
  const [isAdmin, setIsAdmin] = useState(false)
  // Zoom test hisobi: faqat Profil (Tizim bo'limi) va Meeting
  const [zoomReview, setZoomReview] = useState(false)
  const sections = zoomReview
    ? employeeSections.filter(s => s.tKey === "sidebar.section.system")
    : role === "employee" ? employeeSections : studentSections
  const murojaatlarHref = role === "employee" ? "/oqituvchi-kabineti/murojaatlar" : "/murojaatlar"

  const [openSection, setOpenSection] = useState<string | null>(() => {
    const allSections = [...studentSections, ...employeeSections]
    const match = allSections.find(s => s.items.some(i => pathname === i.href || pathname.startsWith(i.href + "/")))
    return match?.title ?? "O'quv reja"
  })

  useEffect(() => {
    const id = window.setTimeout(() => {
      setRole(localStorage.getItem("lms_role"))
      setZoomReview(isZoomReviewSession())
    }, 0)
    return () => window.clearTimeout(id)
  }, [])

  useEffect(() => {
    adminApi.check().then(r => setIsAdmin(r.isAdmin)).catch(() => {})
  }, [])

  // Talaba: "Imtihonlar" yonida topshirish kerak bo'lgan ishlar soni.
  // Imtihonlar sahifasi ma'lumotni yangilaganda son hodisa orqali keladi.
  const [examBadge, setExamBadge] = useState(0)
  const isStudent = !!role && role !== "employee" && !zoomReview
  useEffect(() => {
    if (!isStudent) return
    let alive = true
    loadExamBoard().then(b => { if (alive) setExamBadge(todoCount(b)) }).catch(() => {})
    const onChange = (e: Event) => setExamBadge(Number((e as CustomEvent<number>).detail) || 0)
    window.addEventListener(EXAMS_CHANGED_EVENT, onChange)
    return () => { alive = false; window.removeEventListener(EXAMS_CHANGED_EVENT, onChange) }
  }, [isStudent])

  // So'rovnomalar: javob berilmagan ochiq so'rovnomalar soni (talaba va o'qituvchi)
  const [surveyBadge, setSurveyBadge] = useState(0)
  useEffect(() => {
    if (!role || zoomReview) return
    let alive = true
    const load = () => surveysApi.pendingCount().then(r => { if (alive) setSurveyBadge(r.count || 0) }).catch(() => {})
    load()
    const id = window.setInterval(load, 5 * 60_000)
    window.addEventListener(SURVEYS_CHANGED_EVENT, load)
    return () => { alive = false; window.clearInterval(id); window.removeEventListener(SURVEYS_CHANGED_EVENT, load) }
  }, [role, zoomReview])

  useEffect(() => {
    const match = sections.find(s => s.items.some(i => pathname === i.href || pathname.startsWith(i.href + "/")))
    if (!match) return
    const id = window.setTimeout(() => setOpenSection(match.title), 0)
    return () => window.clearTimeout(id)
  }, [pathname, sections])

  const toggle = (title: string) =>
    setOpenSection((prev) => (prev === title ? null : title))

  // Agar joriy sahifa ro'yxatdagi bironta havolaga ANIQ mos kelsa (masalan
  // /qayta-o-qish/ozlashtirish), faqat O'SHA band faol bo'lishi kerak —
  // "prefix" tekshiruvi /qayta-o-qish kabi ota-havolani ham noto'g'ri faol
  // qilib qo'yardi, chunki u ham shu yo'l bilan boshlanadi.
  const allHrefs = useMemo(() => {
    const list = ["/dashboard", "/meeting", "/yoriqnoma", "/qollanma", "/sorovnomalar"]
    if (isAdmin) list.push("/admin")
    sections.forEach(s => s.items.forEach(i => list.push(i.href)))
    return list
  }, [sections, isAdmin])
  const hasExactMatch = allHrefs.includes(pathname)

  const isActive = (href: string) =>
    hasExactMatch
      ? pathname === href
      : href !== "/dashboard" && pathname.startsWith(href + "/")

  return (
    <aside
      className="flex flex-col w-[300px] max-w-[85vw] h-dvh bg-[var(--lms-cell)] shrink-0"
      style={{ boxShadow: "var(--lms-shadow)" }}
    >
      {/* Logo + Search — qotgan, scroll bo'lmaydi */}
      <div className="shrink-0 flex flex-col gap-4 px-[25px] pt-5 pb-3">
        <motion.div
          className="flex items-center gap-2"
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
        >
          <Image src="/logo.png" alt="SamISI" width={40} height={40} className="w-10 h-10 shrink-0 object-contain" />
          <div className="flex flex-col min-w-0">
            <span
              className="font-semibold text-base leading-tight truncate"
              style={{ color: "var(--lms-primary)", fontFamily: "var(--font-poppins)" }}
            >
              SamISI
            </span>
            <span
              className="text-xs truncate"
              style={{ color: "var(--lms-muted)", fontFamily: "var(--font-poppins)" }}
            >
              {t("sidebar.appSubtitle")}
            </span>
          </div>
        </motion.div>

        <form
          className="h-9 px-2.5 py-2 w-full bg-[var(--lms-cell)] rounded-[5px] border border-[var(--lms-border)] flex items-center gap-2"
          role="search"
        >
          <Search className="w-[18px] h-[18px] text-[var(--lms-primary)] shrink-0" />
          <input
            type="search"
            placeholder={t("sidebar.searchPlaceholder")}
            className="flex-1 bg-transparent outline-none text-sm font-medium text-[var(--lms-primary)] placeholder:text-[var(--lms-muted)]"
            style={{ fontFamily: "var(--font-poppins)" }}
          />
        </form>
      </div>

      {/* Nav — scrollable */}
      <div className="flex-1 overflow-y-auto overscroll-contain px-[25px] pb-4 min-h-0">
        <nav className="flex flex-col gap-0.5">

          {/* Dashboard */}
          {!zoomReview && <Link
            href="/dashboard"
            onClick={onNavigate}
            className="flex items-center gap-[15px] px-[15px] py-2.5 rounded-[5px] transition-colors group"
            style={{ backgroundColor: isActive("/dashboard") ? "#f6f9ff" : "transparent" }}
          >
            <LayoutDashboard
              className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
              style={{ color: isActive("/dashboard") ? "#1cc2dc" : "#012970" }}
            />
            <span
              className="text-[14px] font-medium truncate"
              style={{
                color: isActive("/dashboard") ? "#1cc2dc" : "#012970",
                fontFamily: "var(--font-poppins)",
              }}
            >
              {t("sidebar.dashboard")}
            </span>
          </Link>}

          {/* Admin Panel link */}
          {isAdmin && (
            <Link
              href="/admin"
              onClick={onNavigate}
              className="flex items-center gap-[15px] px-[15px] py-2.5 rounded-[5px] transition-colors group mt-1"
              style={{ backgroundColor: pathname.startsWith("/admin") ? "#fef2f2" : "transparent" }}
            >
              <ShieldCheck
                className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
                style={{ color: pathname.startsWith("/admin") ? "#b91c1c" : "#012970" }}
              />
              <span
                className="text-[14px] font-medium truncate"
                style={{
                  color: pathname.startsWith("/admin") ? "#b91c1c" : "#012970",
                  fontFamily: "var(--font-poppins)",
                }}>
                {t("sidebar.adminPanel")}
              </span>
            </Link>
          )}

          {/* Accordion sections */}
          {sections.map((section) => {
            const SectionIcon = section.icon
            const isOpen = openSection === section.title
            return (
              <div key={section.title}>
                {/* Header */}
                <button
                  onClick={() => toggle(section.title)}
                  className="flex items-center gap-[15px] w-full px-[15px] py-2.5 rounded-[5px] transition-colors hover:bg-[#f6f9ff]/60 mt-1 group"
                >
                  <SectionIcon
                    className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
                    style={{ color: "#012970" }}
                  />
                  <span
                    className="flex-1 text-left text-[14px] font-medium"
                    style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}
                  >
                    {section.tKey ? t(section.tKey) : section.title}
                  </span>
                  <motion.div
                    animate={{ rotate: isOpen ? 0 : -90 }}
                    transition={{ duration: 0.22, ease: "easeInOut" }}
                  >
                    <ChevronDown className="w-4 h-4" style={{ color: "#7293b9" }} />
                  </motion.div>
                </button>

                {/* Items — accordion animatsiya */}
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      key="items"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.28, ease: [0.25, 0.46, 0.45, 0.94] }}
                      style={{ overflow: "hidden" }}
                    >
                      <div className="flex flex-col ml-[37px]">
                        {section.items
                          .filter((item) => item.href !== "/face-id/requests" || isAdmin)
                          .map((item, iIdx) => {
                          const active = isActive(item.href)
                          return (
                            <motion.div
                              key={item.href}
                              initial={{ opacity: 0, x: -8 }}
                              animate={{ opacity: 1, x: 0 }}
                              transition={{ duration: 0.18, delay: iIdx * 0.025 }}
                            >
                              <Link
                                href={item.href}
                                onClick={onNavigate}
                                className="flex items-center gap-2.5 px-[15px] py-[7px] rounded-[5px] transition-all hover:bg-[#f6f9ff] group"
                                style={{ backgroundColor: active ? "#f6f9ff" : "transparent" }}
                              >
                                <motion.span
                                  className="w-[6px] h-[6px] rounded-full shrink-0"
                                  style={{
                                    backgroundColor: active ? "#1cc2dc" : "#7293b9",
                                    opacity: active ? 1 : 0.45,
                                  }}
                                  animate={{ scale: active ? 1.35 : 1 }}
                                  transition={{ duration: 0.2 }}
                                />
                                <span
                                  className="text-[13px] transition-colors group-hover:text-[#1cc2dc]"
                                  style={{
                                    color: active ? "#1cc2dc" : "#012970",
                                    fontFamily: "var(--font-poppins)",
                                    fontWeight: active ? 500 : 400,
                                  }}
                                >
                                  {item.tKey ? t(item.tKey) : item.label}
                                </span>
                                {isStudent && item.href === "/imtihonlar" && examBadge > 0 && (
                                  <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold text-white"
                                    style={{ backgroundColor: "#2563eb", fontFamily: "var(--font-poppins)" }}>
                                    {examBadge > 99 ? "99+" : examBadge}
                                  </span>
                                )}
                              </Link>
                            </motion.div>
                          )
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            )
          })}

          {/* Murojaatlar — standalone */}
          {!zoomReview && <Link
            href={murojaatlarHref}
            onClick={onNavigate}
            className="flex items-center gap-[15px] px-[15px] py-2.5 rounded-[5px] transition-colors mt-1 group"
            style={{ backgroundColor: isActive(murojaatlarHref) ? "#f6f9ff" : "transparent" }}
          >
            <MessageSquareText
              className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
              style={{ color: isActive(murojaatlarHref) ? "#1cc2dc" : "#012970" }}
            />
            <span
              className="text-[14px] font-medium"
              style={{
                color: isActive(murojaatlarHref) ? "#1cc2dc" : "#012970",
                fontFamily: "var(--font-poppins)",
              }}
            >
              {t("sidebar.murojaatlar")}
            </span>
          </Link>}

          {/* So'rovnomalar — standalone, javob kutilayotganlar soni bilan */}
          {!zoomReview && <Link
            href="/sorovnomalar"
            onClick={onNavigate}
            className="flex items-center gap-[15px] px-[15px] py-2.5 rounded-[5px] transition-colors mt-1 group"
            style={{ backgroundColor: isActive("/sorovnomalar") ? "#f6f9ff" : "transparent" }}
          >
            <ListChecks
              className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
              style={{ color: isActive("/sorovnomalar") ? "#1cc2dc" : "#012970" }}
            />
            <span
              className="text-[14px] font-medium"
              style={{
                color: isActive("/sorovnomalar") ? "#1cc2dc" : "#012970",
                fontFamily: "var(--font-poppins)",
              }}
            >
              {t("sidebar.surveys")}
            </span>
            {surveyBadge > 0 && (
              <span className="ml-auto flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[11px] font-semibold text-white"
                style={{ backgroundColor: "#2563eb", fontFamily: "var(--font-poppins)" }}
                aria-label={`${surveyBadge}`}>
                {surveyBadge > 99 ? "99+" : surveyBadge}
              </span>
            )}
          </Link>}

          {/* Meeting — standalone */}
          <Link
            href="/meeting"
            onClick={onNavigate}
            className="flex items-center gap-[15px] px-[15px] py-2.5 rounded-[5px] transition-colors mt-1 group"
            style={{ backgroundColor: isActive("/meeting") ? "#f6f9ff" : "transparent" }}
          >
            <Video
              className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
              style={{ color: isActive("/meeting") ? "#1cc2dc" : "#012970" }}
            />
            <span
              className="text-[14px] font-medium"
              style={{
                color: isActive("/meeting") ? "#1cc2dc" : "#012970",
                fontFamily: "var(--font-poppins)",
              }}
            >
              {t("sidebar.meeting")}
            </span>
          </Link>

          {/* Qo'llanma — sayt bo'yicha video qo'llanma (hozircha o'qituvchilar uchun) */}
          {!zoomReview && role === "employee" && <Link
            href="/qollanma"
            onClick={onNavigate}
            className="flex items-center gap-[15px] px-[15px] py-2.5 rounded-[5px] transition-colors mt-1 group"
            style={{ backgroundColor: isActive("/qollanma") ? "#f6f9ff" : "transparent" }}
          >
            <BookOpenCheck
              className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
              style={{ color: isActive("/qollanma") ? "#1cc2dc" : "#012970" }}
            />
            <span
              className="text-[14px] font-medium"
              style={{
                color: isActive("/qollanma") ? "#1cc2dc" : "#012970",
                fontFamily: "var(--font-poppins)",
              }}
            >
              {t("sidebar.qollanma")}
            </span>
          </Link>}

          {/* E'lonlar (avval «Yo'riqnoma») — standalone, eng pastda */}
          {!zoomReview && <Link
            href="/yoriqnoma"
            onClick={onNavigate}
            className="flex items-center gap-[15px] px-[15px] py-2.5 rounded-[5px] transition-colors mt-1 group"
            style={{ backgroundColor: isActive("/yoriqnoma") ? "#f6f9ff" : "transparent" }}
          >
            <Megaphone
              className="w-[22px] h-[22px] shrink-0 transition-transform group-hover:scale-110"
              style={{ color: isActive("/yoriqnoma") ? "#1cc2dc" : "#012970" }}
            />
            <span
              className="text-[14px] font-medium"
              style={{
                color: isActive("/yoriqnoma") ? "#1cc2dc" : "#012970",
                fontFamily: "var(--font-poppins)",
              }}
            >
              {t("sidebar.yoriqnoma")}
            </span>
          </Link>}
        </nav>
      </div>

      {/* Institut darvozasi — pastki bezak. Ekran balandligiga qarab kattalashadi;
          juda past ekranda menyuga joy qolsin deb yashiriladi */}
      <div className="relative hidden h-[190px] shrink-0 overflow-hidden [@media(min-height:700px)]:block [@media(min-height:860px)]:h-[250px] [@media(min-height:1000px)]:h-[290px]" aria-hidden>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/samisi.webp" alt="" loading="lazy" decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[38%_70%] dark:opacity-50" />
        <div className="absolute inset-0"
          style={{ background: "linear-gradient(to bottom, var(--lms-cell) 0%, color-mix(in srgb, var(--lms-cell) 35%, transparent) 18%, transparent 40%, rgba(37,99,235,0.08) 100%)" }} />
      </div>
    </aside>
  )
}
