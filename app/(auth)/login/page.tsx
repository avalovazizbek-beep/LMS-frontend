"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { ChevronRight, Globe } from "lucide-react"
import { hemisApi, zoomApi } from "@/lib/api"
import { ThemeToggle } from "@/components/theme-toggle"
import { LanguageSwitcher } from "@/components/layout/LanguageSwitcher"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { ZOOM_REVIEW_HOME } from "@/lib/zoomReview"
import { AFTER_LOGIN_KEY } from "@/components/public/ZoomAddButton"
import { BriefcaseIcon, CornerSwoosh, DotGrid, InfoBadge, MortarboardIcon, SloganUnderline } from "./LoginArt"
import { loginFontClass } from "./loginFonts"
import styles from "./login.module.css"

// Dizayn foydalanuvchining 1280x720 maketidan: fon (to'lqinlar, shapka va
// kitoblar, daraxtlar) maketdan tozalab olingan (public/login/bg-*.webp),
// chapdagi darvoza — sies.uz "Chet ellik talabalarni qabul qilish"
// sahifasidagi haqiqiy surat, chetlari shaffof (public/login/gate.webp).
// O'lchamlar login.module.css ichida maket pikseli x --s.

export default function LoginPage() {
  const router = useRouter()
  const { t, lang, setLang } = useLanguage()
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

  return (
    <div className={`${styles.root} ${loginFontClass}`}>
      <div aria-hidden="true" className={styles.scene}>
        <div className={styles.bg} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/login/gate.webp" alt="" className={styles.gate} />
        <CornerSwoosh className={styles.swoosh} />
        <DotGrid cols={4} rows={4} className={styles.dotsTop} />
        <DotGrid cols={5} rows={4} className={styles.dotsBottom} />
      </div>

      <header className={styles.header}>
        <div className={styles.brand}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="SamISI — Masofaviy Ta'lim" className={styles.brandLogo} />
          <span className={styles.brandLine} />
          <p className={styles.brandName}>{t("login.institute")}</p>
        </div>

        <div className={styles.slogan}>
          <p className={`${styles.sloganText} ${lang === "ru" || lang === "uzc" ? styles.sloganCyr : ""}`}>{t("login.slogan")}</p>
          <SloganUnderline className={styles.sloganLine} />
        </div>

        <div className={styles.tools}>
          <LanguageSwitcher buttonClassName={styles.langBtn} icon={<Globe strokeWidth={1.9} />} />
          <ThemeToggle className={styles.themeBtn} />
        </div>
      </header>

      <main className={styles.main}>
        <div className={styles.cardWrap}>
          <section className={styles.card}>
            <div className={styles.halo}>
              <div className={styles.haloInner}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src="/logo.png" alt="" className={styles.haloLogo} />
              </div>
            </div>
            <h1 className={styles.title}>{t("login.title")}</h1>
            <div className={`${styles.divider} ${styles.subtitle}`}>{t("login.subtitle")}</div>

            {idleNotice && !error && (
              <div className={`${styles.notice} ${styles.noticeIdle}`}>{t("login.idleNotice")}</div>
            )}
            {error && (
              <div role="alert" className={`${styles.notice} ${styles.noticeError}`}>{error}</div>
            )}

            <p className={styles.question}>
              {oauthLoading ? t("login.opening") : t("login.chooseRole")}
            </p>

            <button
              type="button" onClick={() => startHemisOAuth("student")} disabled={oauthLoading}
              className={`${styles.role} ${styles.student}`}
            >
              <MortarboardIcon className={styles.roleIcon} />
              <span className={styles.roleLine} />
              <span className={styles.roleText}>
                <span className={styles.roleTitle}>{t("login.studentTitle")}</span>
                <span className={styles.roleHint}>{t("login.studentHint")}</span>
              </span>
              <ChevronRight className={styles.chevron} />
            </button>

            <button
              type="button" onClick={() => startHemisOAuth("employee")} disabled={oauthLoading}
              className={`${styles.role} ${styles.employee}`}
            >
              <BriefcaseIcon className={styles.roleIcon} />
              <span className={styles.roleLine} />
              <span className={styles.roleText}>
                <span className={styles.roleTitle}>{t("login.employeeTitle")}</span>
                <span className={styles.roleHint}>{t("login.employeeHint")}</span>
              </span>
              <ChevronRight className={styles.chevron} />
            </button>

            {!showDemoForm ? (
              <div className={`${styles.divider} ${styles.demoRow}`}>
                <button type="button" onClick={() => setShowDemoForm(true)} className={styles.demoLink}>
                  <InfoBadge className={styles.demoIcon} />
                  <span>Demo sign-in</span>
                </button>
              </div>
            ) : (
              <form
                onSubmit={(e) => { e.preventDefault(); if (demoLogin && demoPassword && !demoLoading) handleDemoLogin() }}
                className={styles.demoForm}
              >
                <input
                  type="text" value={demoLogin} onChange={(e) => setDemoLogin(e.target.value)}
                  placeholder="Username" autoComplete="username" className={styles.input}
                />
                <input
                  type="password" value={demoPassword} onChange={(e) => setDemoPassword(e.target.value)}
                  placeholder="Password" autoComplete="current-password" className={styles.input}
                />
                <button type="submit" disabled={demoLoading || !demoLogin || !demoPassword} className={styles.demoSubmit}>
                  {demoLoading ? "Signing in..." : "Sign in"}
                </button>
              </form>
            )}
          </section>
        </div>
      </main>

      <footer className={styles.footer}>
        <span className={styles.footerLine} />
        <p className={styles.footerText}>
          <span>SIES</span>
          <span aria-hidden="true">•</span>
          <span>{t("login.footerEducation")}</span>
          <span aria-hidden="true">•</span>
          <span>{t("login.footerInnovation")}</span>
          <span aria-hidden="true">•</span>
          <span>{t("login.footerGrowth")}</span>
        </p>
        <span className={styles.footerLine} />
      </footer>
    </div>
  )
}
