"use client"

import { useEffect, useState } from "react"
import { Loader2, RefreshCw, ShieldCheck } from "lucide-react"
import { adminApi, type TelegramPerson } from "@/lib/api"
import { useLanguage } from "@/lib/i18n/LanguageContext"

const font = { fontFamily: "var(--font-poppins)" } as const

/* Botda /start bosganlar ro'yxati. "Admin" qilingan odamning shaxsiy chatiga
   so'rovnoma hisoboti boradi (backend: services/telegramBot.ts). */
export function TelegramAdminsSection() {
  const { t } = useLanguage()
  const [data, setData] = useState<{ running: boolean; botUsername: string | null; people: TelegramPerson[] } | null>(null)
  const [reload, setReload] = useState(0)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState<string | null>(null)
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    let alive = true
    adminApi.telegramPeople()
      .then(res => { if (alive) setData(res.data) })
      .catch(() => { if (alive) setNotice({ ok: false, text: t("adminSozlamalar.tgAdmins.error") }) })
      .finally(() => { if (alive) setLoading(false) })
    return () => { alive = false }
  }, [reload]) // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(p: TelegramPerson) {
    setBusy(p.id)
    setNotice(null)
    try {
      const res = await adminApi.setTelegramAdmin(p.id, !p.isAdmin)
      setData(d => d && { ...d, people: d.people.map(x => (x.id === p.id ? { ...x, isAdmin: !p.isAdmin } : x)) })
      setNotice({ ok: true, text: res.message ?? "" })
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : t("adminSozlamalar.tgAdmins.error") })
    } finally {
      setBusy(null)
    }
  }

  return (
    <section className="bg-white rounded-[16px] p-4 sm:p-5 flex flex-col gap-4"
      style={{ border: "1px solid var(--adm-border)", boxShadow: "0 6px 22px -14px rgba(1,41,112,0.28)" }}>
      <div className="flex flex-wrap items-start gap-3.5">
        <div className="w-11 h-11 rounded-[12px] flex items-center justify-center shrink-0 text-[#fff]" style={{ background: "linear-gradient(135deg, #38bdf8, #0369a1)" }}>
          <ShieldCheck className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1 basis-52">
          <div className="text-[15px] font-bold leading-snug" style={{ color: "var(--adm-text)", ...font }}>{t("adminSozlamalar.tgAdmins.title")}</div>
          <div className="text-xs mt-1 leading-[18px]" style={{ color: "var(--adm-muted)", ...font }}>{t("adminSozlamalar.tgAdmins.desc")}</div>
        </div>
        <button type="button" disabled={loading} onClick={() => { setLoading(true); setNotice(null); setReload(n => n + 1) }}
          className="flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-xs font-semibold disabled:opacity-60"
          style={{ color: "#0284c7", border: "1px solid rgba(2,132,199,0.4)", ...font }}>
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} /> {t("adminSozlamalar.tgAdmins.refresh")}
        </button>
      </div>

      {data && !data.running && (
        <p className="text-xs" style={{ color: "#b45309", ...font }}>{t("adminSozlamalar.tgAdmins.notRunning")}</p>
      )}
      {data && data.people.length === 0 && (
        <p className="rounded-[10px] px-3 py-3 text-xs leading-5" style={{ color: "var(--adm-muted)", border: "1px dashed var(--adm-border-strong)", ...font }}>
          {t("adminSozlamalar.tgAdmins.empty", { bot: data.botUsername ? `@${data.botUsername}` : "bot" })}
        </p>
      )}
      {!!data?.people.length && (
        <ul className="flex flex-col gap-2">
          {data.people.map(p => (
            <li key={p.id} className="flex items-center gap-3 rounded-[10px] px-3 py-2.5" style={{ border: "1px solid var(--adm-border)" }}>
              <span data-no-translit className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold" style={{ color: "var(--adm-text)", ...font }}>{p.name}</span>
                <span className="block truncate text-xs" style={{ color: "var(--adm-muted)", ...font }}>{p.username ? `@${p.username} · ` : ""}{p.id}</span>
              </span>
              <span className="hidden text-xs font-medium sm:inline" style={{ color: p.isAdmin ? "#0f8a5f" : "var(--adm-muted)", ...font }}>
                {p.isAdmin ? t("adminSozlamalar.tgAdmins.on") : t("adminSozlamalar.tgAdmins.off")}
              </span>
              <button type="button" role="switch" aria-checked={p.isAdmin} aria-label={`${t("adminSozlamalar.tgAdmins.on")}: ${p.name}`}
                disabled={busy !== null} onClick={() => void toggle(p)}
                className="relative flex h-7 w-12 shrink-0 items-center rounded-full transition-colors disabled:cursor-wait" style={{ backgroundColor: p.isAdmin ? "#0f8a5f" : "#b9c7da" }}>
                <span className="absolute top-1 flex h-5 w-5 items-center justify-center rounded-full bg-[#fff] shadow transition-all" style={{ left: p.isAdmin ? 25 : 3 }}>
                  {busy === p.id && <Loader2 className="h-3 w-3 animate-spin text-[#0284c7]" />}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {notice && <p className="text-xs" role="status" style={{ color: notice.ok ? "#15803d" : "#b91c1c", ...font }}>{notice.text}</p>}
    </section>
  )
}
