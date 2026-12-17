"use client"

import { useEffect, useState, type CSSProperties, type ReactNode } from "react"
import { useRouter } from "next/navigation"
import { BriefcaseBusiness, ChevronRight, GraduationCap, Info } from "lucide-react"
import { hemisApi, zoomApi } from "@/lib/api"
import { ThemeToggle } from "@/components/theme-toggle"
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { ZOOM_REVIEW_HOME } from "@/lib/zoomReview"
import { AFTER_LOGIN_KEY } from "@/components/public/ZoomAddButton"
import { BackgroundArcs, BottomWaves, DotGrid, GradCapBooks, SloganUnderline, TopCornerSwoosh } from "./LoginArt"
import { sloganFont } from "./loginFonts"

// Institut darvozasi surati — sies.uz "Chet ellik talabalarni qabul qilish"
// sahifasidagi rasm (1600px webp qilib siqilgan).
const GATE_PHOTO = "/login/sies-gate.webp"

// Darvoza rasmi o'ng va yuqori/pastki chetlarida fonga singib ketadi
const gateMask: CSSProperties = {
  WebkitMaskImage: "linear-gradient(to right, #000 52%, transparent 97%), linear-gradient(to bottom, transparent 0%, #000 14%, #000 80%, transparent 100%)",
  WebkitMaskComposite: "source-in",
  maskImage: "linear-gradient(to right, #000 52%, transparent 97%), linear-gradient(to bottom, transparent 0%, #000 14%, #000 80%, transparent 100%)",
  maskComposite: "intersect",
}

// O'ng tomondagi xira daraxtlar — o'sha suratning yuqori-chap qismi (osmon
// ko'rinib turgan qarag'aylar), kuchli xiralashtirilib, chetlari fonga singadi
const treesStyle: CSSProperties = {
  backgroundImage: `url(${GATE_PHOTO})`,
  backgroundSize: "auto 260%",
  backgroundPosition: "0% 0%",
  filter: "blur(7px) saturate(0.75) brightness(1.12)",
  WebkitMaskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 0%, rgba(0,0,0,0.6) 45%, transparent 100%)",
  maskImage: "radial-gradient(ellipse 50% 50% at 50% 50%, #000 0%, rgba(0,0,0,0.6) 45%, transparent 100%)",
}

function Divider({ children }: { children?: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <span className="h-px flex-1 bg-gradient-to-r from-transparent to-[#a9c0e4] dark:to-white/25" />
      {children}
      <span className="h-px flex-1 bg-gradient-to-l from-transparent to-[#a9c0e4] dark:to-white/25" />
    </div>
  )
}

export default function LoginPage() {
  const router = useRouter()
  const { t, setLang } = useLanguage()
  const [oauthLoading, setOauthLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // 30 daqiqa harakatsizlikdan keyin chiqarilgan bo'lsa (IdleLogout)
  const [idleNotice, setIdleNotice] = useState(false)
  useEffect(() => {
    setIdleNotice(new URLSearchParams(window.location.search).get("reason") === "idle")
  }, [])

  // "Demo sign-in" — Zoom Marketplace tekshiruvchilari uchun test hisobi
  // (backend: services/zoomReview.ts). Matn ataylab inglizcha: uni Zoom
  // reviewerlari ishlatadi. Boshqa login-parol bu yerda qabul qilinmaydi.
  const [showDemoForm, setShowDemoForm] = useState(false)
  const [demoLogin, setDemoLogin] = useState("")
  const [demoPassword, setDemoPassword] = useState("")
  const [demoLoading, setDemoLoading] = useState(false)

  const handleDemoLogin = async () => {
    setDemoLoading(true)
    setError(null)
    try {
      localStorage.removeItem("lms_token")
      localStorage.removeItem("lms_role")
      const res = await zoomApi.reviewLogin(demoLogin.trim(), demoPassword)
      localStorage.setItem("lms_token", res.token)
      localStorage.setItem("lms_role", res.role)
      try { sessionStorage.removeItem(AFTER_LOGIN_KEY) } catch { /* storage yopiq */ }
      setLang("en")
      router.push(ZOOM_REVIEW_HOME)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Sign-in failed")
      setDemoLoading(false)
    }
  }

  // HEMIS talaba (student.sies.uz) va xodim (hemis.sies.uz) uchun
  // ALOHIDA-ALOHIDA tizimlar — bitta OAuth so'rovi ikkalasini ham
  // aniqlay olmaydi (talaba login-paroli hodim tizimida "topilmadi"
  // deb rad etiladi). Shu sabab foydalanuvchi avval o'z rolini tanlaydi.
  const startHemisOAuth = async (role: "student" | "employee") => {
    setOauthLoading(true)
    setError(null)
    try {
      localStorage.removeItem("lms_token")
      localStorage.removeItem("lms_role")
      sessionStorage.removeItem("hemis_oauth_state")
      sessionStorage.removeItem("hemis_oauth_role")
      sessionStorage.removeItem("hemis_oauth_redirect_uri")
      window.location.href = hemisApi.oauthStartUrl(role)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("login.hemisError"))
      setOauthLoading(false)
    }
  }

  const pillClass =
    "flex h-9 items-center justify-center gap-1.5 rounded-[10px] border border-white/80 bg-white/90 text-[#1a3a8f] shadow-[0_4px_14px_rgba(30,64,175,0.14)] transition-colors hover:bg-white dark:border-white/10 dark:bg-white/10 dark:text-white dark:hover:bg-white/15"
  const roleButtonBase =
    "group flex w-full items-center rounded-[14px] px-4 py-3 text-left sm:px-5 transition-all duration-200 hover:-translate-y-px focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-blue-300/60 disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:translate-y-0"
  const inputClass =
    "rounded-[10px] border border-[#c7d7ef] bg-white/85 px-3.5 py-2.5 text-sm text-[#0f2a6b] outline-none transition-colors placeholder:text-[#8aa0c2] focus:border-[#2f6fe4] dark:border-white/15 dark:bg-white/5 dark:text-white dark:placeholder:text-slate-400"

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-gradient-to-b from-[#eef5ff] via-[#dfeafb] to-[#cfe0f8] text-[#0f2a6b] dark:from-[#0a1430] dark:via-[#0d1a3d] dark:to-[#0b1636] dark:text-slate-100">
      {/* ── Fon bezaklari ─────────────────────────────────────────── */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <BackgroundArcs className="absolute inset-0 h-full w-full dark:opacity-20" />
        <TopCornerSwoosh className="absolute left-0 top-0 h-[96px] w-[230px] sm:h-[130px] sm:w-[320px] dark:opacity-70" />

        <div className="absolute left-0 top-[15%] hidden h-[66%] w-[38vw] max-w-[660px] lg:block dark:opacity-55" style={gateMask}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={GATE_PHOTO} alt="" className="h-full w-full object-cover object-[28%_center]" />
        </div>
        <div className="absolute right-[-4vw] top-[30%] hidden h-[52%] w-[38vw] opacity-30 lg:block dark:opacity-10" style={treesStyle} />

        <GradCapBooks className="absolute bottom-[84px] right-[1.5vw] hidden w-[24vw] max-w-[420px] xl:w-[27vw] drop-shadow-[0_18px_30px_rgba(30,58,138,0.25)] lg:block" />
        <BottomWaves className="absolute bottom-0 left-0 h-[150px] w-full sm:h-[200px] dark:opacity-80" />
        <DotGrid className="absolute right-[70px] top-[128px] hidden text-[#3b82f6]/60 lg:block" />
        <DotGrid className="absolute bottom-[72px] left-8 hidden text-[#3b82f6]/60 lg:block" cols={5} />
      </div>

      {/* ── Yuqori qator: logo + institut nomi | shior + til + mavzu ── */}
      <header className="relative z-20 flex items-start justify-between gap-3 px-4 pt-4 sm:px-10 sm:pt-7">
        <div className="flex items-center gap-3 sm:gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo.png" alt="SamISI — Masofaviy Ta'lim"
            className="h-12 w-12 shrink-0 drop-shadow-[0_6px_14px_rgba(29,78,216,0.35)] sm:h-[76px] sm:w-[76px]"
          />
          <span className="h-10 w-px shrink-0 bg-[#1e3a8a]/40 sm:h-14 dark:bg-white/30" />
          <p className="max-w-[170px] text-[10.5px] font-semibold uppercase leading-snug tracking-wide text-[#1a3a8f] sm:max-w-[290px] sm:text-[15px] dark:text-blue-100">
            {t("login.institute")}
          </p>
        </div>

        <div className="flex items-center gap-7">
          <div className="hidden -rotate-[4deg] text-[#1a3a8f] xl:block dark:text-blue-200">
            <p className={`${sloganFont.className} whitespace-nowrap text-[34px] leading-none`}>
              {t("login.slogan")}
            </p>
            <SloganUnderline className="ml-auto mt-0.5 h-4 w-[80%]" />
          </div>
          <div className="flex items-center gap-2">
            <LanguageSwitcher buttonClassName={`${pillClass} px-3 text-xs font-semibold`} />
            <ThemeToggle className={`${pillClass} w-9`} />
          </div>
        </div>
      </header>

      {/* ── Kirish kartasi ─────────────────────────────────────────── */}
      <main className="relative z-10 flex flex-1 items-center justify-center px-4 pb-10 pt-24 lg:pb-7 lg:pt-[84px]">
        <div className="relative w-full max-w-[440px]">
          {/* Logo: karta tepasida, halqalar ichida */}
          <div className="absolute left-1/2 top-0 z-10 -translate-x-1/2 -translate-y-1/2">
            <div className="flex h-[152px] w-[152px] items-center justify-center rounded-full border border-white/70 bg-white/25 backdrop-blur-sm dark:border-white/10 dark:bg-white/5">
              <div className="flex h-[126px] w-[126px] items-center justify-center rounded-full border border-white/90 bg-white/60 shadow-[0_10px_30px_rgba(29,78,216,0.2)] dark:border-white/15 dark:bg-[#13245a]/80">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.png" alt="" className="h-[108px] w-[108px]" />
              </div>
            </div>
          </div>

          <section className="rounded-[24px] border border-white/80 bg-white/75 px-6 pb-7 pt-[90px] shadow-[0_24px_60px_rgba(30,64,175,0.18)] backdrop-blur-xl sm:px-9 dark:border-white/10 dark:bg-[#0f1b3d]/80 dark:shadow-[0_24px_60px_rgba(0,0,0,0.45)]">
            <h1 className="text-center text-[28px] font-bold leading-tight text-[#1a3a8f] sm:text-[32px] dark:text-white">
              {t("login.title")}
            </h1>
            <div className="mt-2.5">
              <Divider>
                <span className="text-[15px] text-[#334e7a] dark:text-slate-300">{t("login.subtitle")}</span>
              </Divider>
            </div>

            {idleNotice && !error && (
              <div className="mt-5 rounded-[10px] border border-[#eab308] bg-[rgba(234,179,8,0.12)] px-3 py-2.5 text-sm text-[#a16207] dark:text-yellow-300">
                {t("login.idleNotice")}
              </div>
            )}
            {error && (
              <div className="mt-5 rounded-[10px] border border-[#ef4444] bg-[rgba(239,68,68,0.12)] px-3 py-2.5 text-sm text-[#ef4444]">
                {error}
              </div>
            )}

            <p className="mt-6 text-center text-[15px] text-[#2d3f5f] dark:text-slate-300">
              {oauthLoading ? t("login.opening") : t("login.chooseRole")}
            </p>

            <div className="mt-4 flex flex-col gap-3.5">
              <button
                type="button" onClick={() => startHemisOAuth("student")} disabled={oauthLoading}
                className={`${roleButtonBase} bg-gradient-to-r from-[#1f6cf0] to-[#0b47c8] text-white shadow-[0_12px_26px_rgba(29,78,216,0.35)] hover:shadow-[0_16px_32px_rgba(29,78,216,0.45)]`}
              >
                <GraduationCap className="h-7 w-7 shrink-0" strokeWidth={2.1} />
                <span className="mx-3 h-9 w-px shrink-0 sm:mx-4 bg-white/45" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-semibold leading-tight sm:text-[16px]">{t("login.studentTitle")}</span>
                  <span className="mt-0.5 text-[12.5px] text-white/85">{t("login.studentHint")}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>

              <button
                type="button" onClick={() => startHemisOAuth("employee")} disabled={oauthLoading}
                className={`${roleButtonBase} border-[1.5px] border-[#2f6fe4]/70 bg-white/70 text-[#1a3a8f] hover:bg-white hover:shadow-[0_10px_24px_rgba(29,78,216,0.15)] dark:border-blue-400/50 dark:bg-white/5 dark:text-white dark:hover:bg-white/10`}
              >
                <BriefcaseBusiness className="h-7 w-7 shrink-0 text-[#1d4ed8] dark:text-blue-300" strokeWidth={2.1} />
                <span className="mx-3 h-9 w-px shrink-0 sm:mx-4 bg-[#2f6fe4]/35 dark:bg-blue-300/30" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="text-[15px] font-semibold leading-tight sm:text-[16px]">{t("login.employeeTitle")}</span>
                  <span className="mt-0.5 text-[12.5px] text-[#475569] dark:text-slate-300">{t("login.employeeHint")}</span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 transition-transform group-hover:translate-x-0.5" />
              </button>
            </div>

            {!showDemoForm ? (
              <div className="mt-6">
                <Divider>
                  <button
                    type="button" onClick={() => setShowDemoForm(true)}
                    className="flex items-center gap-1.5 text-[14px] font-medium text-[#1d4ed8] underline underline-offset-4 transition-colors hover:text-[#1e40af] dark:text-blue-300 dark:hover:text-blue-200"
                  >
                    <Info className="h-[18px] w-[18px] fill-[#1d4ed8] text-white dark:fill-blue-400 dark:text-[#0f1b3d]" />
                    Demo sign-in
                  </button>
                </Divider>
              </div>
            ) : (
              <form
                onSubmit={(e) => { e.preventDefault(); if (demoLogin && demoPassword && !demoLoading) handleDemoLogin() }}
                className="mt-6 flex flex-col gap-2.5 border-t border-[#c7d7ef] pt-5 dark:border-white/10"
              >
                <input
                  type="text" value={demoLogin} onChange={(e) => setDemoLogin(e.target.value)}
                  placeholder="Username" autoComplete="username" className={inputClass}
                />
                <input
                  type="password" value={demoPassword} onChange={(e) => setDemoPassword(e.target.value)}
                  placeholder="Password" autoComplete="current-password" className={inputClass}
                />
                <button
                  type="submit" disabled={demoLoading || !demoLogin || !demoPassword}
                  className="rounded-[10px] bg-gradient-to-r from-[#1f6cf0] to-[#0b47c8] py-2.5 text-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-60"
                >
                  {demoLoading ? "Signing in..." : "Sign in"}
                </button>
              </form>
            )}
          </section>
        </div>
      </main>

      {/* ── Pastki qator (to'q ko'k to'lqin ustida) ────────────────── */}
      <footer className="relative z-10 flex items-center justify-center gap-5 px-4 pb-4 sm:pb-5">
        <span className="hidden h-px w-[16vw] max-w-[240px] bg-white/45 sm:block" />
        <p className="flex flex-wrap items-center justify-center gap-x-2.5 text-[13px] font-medium tracking-wide text-white sm:gap-x-3.5 sm:text-[17px]">
          <span>SIES</span>
          <span aria-hidden="true">•</span>
          <span>{t("login.footerEducation")}</span>
          <span aria-hidden="true">•</span>
          <span>{t("login.footerInnovation")}</span>
          <span aria-hidden="true">•</span>
          <span>{t("login.footerGrowth")}</span>
        </p>
        <span className="hidden h-px w-[16vw] max-w-[240px] bg-white/45 sm:block" />
      </footer>
    </div>
  )
}
