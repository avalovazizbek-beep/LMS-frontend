"use client"

import { Fragment, Suspense, useEffect, useMemo, useState, type ReactNode } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { BookOpenCheck, ChevronLeft, ChevronRight, Clock3, Download, Lightbulb, PlayCircle, TriangleAlert } from "lucide-react"
import { PageHero } from "@/components/layout/PageHero"
import { guideApi, type GuideItem, type GuideRole, type GuideSection } from "@/lib/api"
import { useApi } from "@/hooks/useApi"
import { Loading, ApiError } from "@/components/ui/ApiState"
import { useLanguage } from "@/lib/i18n/LanguageContext"

/* «Qo'llanma» — sayt bo'yicha video va matnli qo'llanma. Fayllar serverdagi saqlash
   diskida (backend /api/guide), bu sahifa faqat ko'rsatadi. ?b=N — ochiq bo'lim. */

const FONT = { fontFamily: "var(--font-poppins)" }
const CARD = "rounded-[10px] border border-[var(--lms-border)] bg-[var(--lms-cell)]"

/** «UI nomi» — qalin ko'k, PDF'dagidek */
function rich(text: string): ReactNode {
  return text.split(/(«[^»]+»)/g).map((part, i) =>
    part.startsWith("«") && part.endsWith("»")
      ? <b key={i} className="font-semibold text-[var(--lms-button)]">{part}</b>
      : <Fragment key={i}>{part}</Fragment>)
}

const minutes = (s: number) => Math.max(1, Math.round(s / 60))

function Section({ s, role }: { s: GuideSection; role: GuideRole }) {
  const { t } = useLanguage()
  const figs = s.figs.map((f) => (
    <figure key={f.img} className="flex flex-col gap-2">
      <a href={guideApi.mediaUrl(role, f.img)} target="_blank" rel="noreferrer"
        className="block overflow-hidden rounded-[8px] border border-[var(--lms-border)]">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={guideApi.mediaUrl(role, f.img)} alt={f.cap} loading="lazy" className="block h-auto w-full" />
      </a>
      {f.cap && <figcaption className="text-center text-xs text-[var(--lms-muted)]">{rich(f.cap)}</figcaption>}
    </figure>
  ))
  const first = s.p2 ? figs.slice(0, 1) : []
  const rest = s.p2 ? figs.slice(1) : figs

  return (
    <section className={`${CARD} flex flex-col gap-3 p-4 sm:p-6`} style={FONT}>
      <h2 className="flex flex-wrap items-center gap-2 text-lg font-semibold text-[var(--lms-primary)]">
        {s.step != null && (
          <span className="rounded-full bg-[var(--lms-button)] px-2.5 py-0.5 text-xs font-semibold text-white">
            {t("qollanma.step", { n: s.step })}
          </span>
        )}
        <span>{rich(s.h)}</span>
      </h2>
      {s.p.map((p, i) => <p key={i} className="text-sm leading-6 text-[var(--lms-primary)]">{rich(p)}</p>)}
      {s.steps.length > 0 && (
        <ol className="flex flex-col gap-2">
          {s.steps.map((x, i) => (
            <li key={i} className="flex gap-3 text-sm leading-6 text-[var(--lms-primary)]">
              <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--lms-soft)] text-xs font-semibold text-[var(--lms-button)]">{i + 1}</span>
              <span>{rich(x)}</span>
            </li>
          ))}
        </ol>
      )}
      {first}
      {s.p2 && <p className="text-sm leading-6 text-[var(--lms-primary)]">{rich(s.p2)}</p>}
      {s.table && (
        <div className="overflow-x-auto rounded-[8px] border border-[var(--lms-border)]">
          <table className="w-full text-left text-sm">
            <thead className="bg-[var(--lms-soft)]">
              <tr>{s.table.head.map((h, i) => <th key={i} className="px-3 py-2 font-semibold text-[var(--lms-primary)]">{rich(h)}</th>)}</tr>
            </thead>
            <tbody>
              {s.table.rows.map((r, i) => (
                <tr key={i} className="border-t border-[var(--lms-border)]">
                  {r.map((c, j) => <td key={j} className="px-3 py-2 align-top text-[var(--lms-primary)]">{rich(c)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {s.code && <pre className="overflow-x-auto rounded-[8px] bg-[var(--lms-soft)] p-3 text-xs text-[var(--lms-primary)]">{s.code}</pre>}
      {rest}
      {s.bullets.length > 0 && (
        <ul className="flex flex-col gap-1.5 pl-1">
          {s.bullets.map((x, i) => (
            <li key={i} className="flex gap-2.5 text-sm leading-6 text-[var(--lms-primary)]">
              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--lms-button)]" />
              <span>{rich(x)}</span>
            </li>
          ))}
        </ul>
      )}
      {s.tip && (
        <div className="flex gap-2.5 rounded-[8px] border border-emerald-200 bg-emerald-50 p-3 text-sm leading-6 text-emerald-900 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-100">
          <Lightbulb className="mt-0.5 h-4 w-4 shrink-0" />
          <div><b>{t("qollanma.tip")}</b> {rich(s.tip)}</div>
        </div>
      )}
      {s.warn && (
        <div className="flex gap-2.5 rounded-[8px] border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-100">
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
          <div><b>{t("qollanma.warn")}</b> {rich(s.warn)}</div>
        </div>
      )}
    </section>
  )
}

function ItemView({ item, role, items, open }: { item: GuideItem; role: GuideRole; items: GuideItem[]; open: (no: number | null) => void }) {
  const { t } = useLanguage()
  const idx = items.findIndex((x) => x.no === item.no)
  const prev = idx > 0 ? items[idx - 1] : null
  const next = idx < items.length - 1 ? items[idx + 1] : null
  const btn = "inline-flex items-center gap-1.5 rounded-[8px] border border-[var(--lms-border)] bg-[var(--lms-cell)] px-3 py-2 text-sm font-medium text-[var(--lms-primary)] transition-colors hover:bg-[var(--lms-bg)]"

  return (
    <>
      <PageHero icon={BookOpenCheck} title={item.title} onBack={() => open(null)}
        badge={<span className="rounded-full bg-[var(--lms-soft)] px-2.5 py-0.5 text-xs font-semibold text-[var(--lms-button)]">{t("qollanma.part", { n: item.no })}</span>} />

      <div className={`${CARD} overflow-hidden`}>
        {/* Subtitr videoning o'zida yozilgan — alohida <track> qo'shilmaydi */}
        <video key={item.video} controls preload="metadata" playsInline
          poster={guideApi.mediaUrl(role, item.poster)} className="block aspect-video w-full bg-black">
          <source src={guideApi.mediaUrl(role, item.video)} type="video/mp4" />
        </video>
        <div className="flex flex-wrap items-center gap-2 p-3 sm:p-4" style={FONT}>
          <a href={guideApi.mediaUrl(role, item.pdf)} download={item.pdfName} className={btn}>
            <Download className="h-4 w-4" /> {t("qollanma.pdf")}
          </a>
          <span className="inline-flex items-center gap-1 text-xs text-[var(--lms-muted)]">
            <Clock3 className="h-3.5 w-3.5" /> {t("qollanma.min", { m: minutes(item.duration) })}
          </span>
          <span className="flex-1" />
          {prev && <button type="button" onClick={() => open(prev.no)} className={btn}><ChevronLeft className="h-4 w-4" /> {t("qollanma.prev")}</button>}
          {next && <button type="button" onClick={() => open(next.no)} className={btn}>{t("qollanma.next")} <ChevronRight className="h-4 w-4" /></button>}
        </div>
      </div>

      <div className={`${CARD} flex flex-col gap-3 p-4 sm:p-6`} style={FONT}>
        <div className="text-xs font-semibold uppercase tracking-wide text-[var(--lms-muted)]">{t("qollanma.learn")}</div>
        <div className="flex flex-wrap gap-2">
          {item.learn.map((x, i) => <span key={i} className="rounded-[8px] bg-[var(--lms-soft)] px-3 py-1.5 text-sm font-medium text-[var(--lms-primary)]">{rich(x)}</span>)}
        </div>
        <p className="border-l-4 border-[var(--lms-button)] pl-3 text-sm leading-6 text-[var(--lms-primary)]">{rich(item.intro)}</p>
      </div>

      {item.sections.map((s, i) => <Section key={i} s={s} role={role} />)}

      {item.faq.length > 0 && (
        <section className={`${CARD} flex flex-col gap-3 p-4 sm:p-6`} style={FONT}>
          <h2 className="text-lg font-semibold text-[var(--lms-primary)]">{t("qollanma.faq")}</h2>
          {item.faq.map((f, i) => (
            <div key={i} className="rounded-[8px] border border-[var(--lms-border)] p-3">
              <b className="text-sm text-[var(--lms-primary)]">{rich(f.q)}</b>
              <p className="mt-1 text-sm leading-6 text-[var(--lms-muted)]">{rich(f.a)}</p>
            </div>
          ))}
        </section>
      )}

      {next && (
        <button type="button" onClick={() => open(next.no)} className={`${CARD} flex items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-[var(--lms-bg)]`} style={FONT}>
          <span>
            <span className="block text-xs text-[var(--lms-muted)]">{t("qollanma.next")} · {t("qollanma.part", { n: next.no })}</span>
            <span className="block font-semibold text-[var(--lms-primary)]">{next.title}</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-[var(--lms-button)]" />
        </button>
      )}
    </>
  )
}

function QollanmaInner() {
  const { t } = useLanguage()
  const router = useRouter()
  const params = useSearchParams()
  const [role, setRole] = useState<GuideRole | null>(null)

  useEffect(() => {
    const id = window.setTimeout(() => setRole(localStorage.getItem("lms_role") === "student" ? "talaba" : "oqituvchi"), 0)
    return () => window.clearTimeout(id)
  }, [])

  const { data, loading, error, refetch } = useApi(() => (role ? guideApi.manifest(role) : Promise.resolve(null)), [role])
  const items = useMemo(() => data?.data?.items ?? [], [data])
  const selected = items.find((x) => x.no === Number(params?.get("b"))) ?? null

  const open = (no: number | null) => {
    router.push(no ? `/qollanma?b=${no}` : "/qollanma", { scroll: false })
    // Dashboard'da sahifa oynada emas, ichki blokda aylanadi — tepaga qaytaramiz
    document.querySelector<HTMLElement>("main")?.scrollTo({ top: 0 })
    window.scrollTo({ top: 0 })
  }

  if (!role || loading) return <Loading />
  if (error) return <ApiError message={error} onRetry={refetch} />

  return (
    <section className="flex min-h-full flex-col">
      <div className="flex flex-col gap-5 p-4 sm:p-6 lg:p-[30px]">
        {selected ? <ItemView item={selected} role={role} items={items} open={open} /> : (
          <>
            <PageHero icon={BookOpenCheck} title={t("qollanma.title")} subtitle={t("qollanma.subtitle")} />
            {items.length === 0 ? (
              <div className={`${CARD} p-8 text-center`}>
                <p className="text-sm text-[var(--lms-muted)]" style={FONT}>{t("qollanma.empty")}</p>
              </div>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3" style={FONT}>
                {items.map((item) => (
                  <button key={item.no} type="button" onClick={() => open(item.no)}
                    className={`${CARD} group flex flex-col overflow-hidden text-left transition-shadow hover:shadow-[var(--lms-shadow)]`}>
                    <span className="relative block aspect-video w-full overflow-hidden bg-[var(--lms-soft)]">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={guideApi.mediaUrl(role, item.poster)} alt="" loading="lazy" className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
                      <span className="absolute inset-0 bg-black/0 transition-colors group-hover:bg-black/10" />
                      {/* sarlavha muqovaning yuqori qismida — tugma pastroqda */}
                      <span className="absolute left-1/2 top-[68%] -translate-x-1/2 -translate-y-1/2">
                        <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--lms-button)]/90 shadow-lg transition-transform group-hover:scale-110">
                          <PlayCircle className="h-8 w-8 text-white" />
                        </span>
                      </span>
                      <span className="absolute bottom-2 right-2 rounded-[6px] bg-black/70 px-1.5 py-0.5 text-xs font-medium text-white">
                        {t("qollanma.min", { m: minutes(item.duration) })}
                      </span>
                    </span>
                    <span className="flex flex-1 flex-col gap-1.5 p-4">
                      <span className="text-xs font-semibold text-[var(--lms-button)]">{t("qollanma.part", { n: item.no })}</span>
                      <span className="font-semibold leading-snug text-[var(--lms-primary)]">{item.title}</span>
                      <span className="line-clamp-2 text-sm text-[var(--lms-muted)]">{item.summary}</span>
                    </span>
                  </button>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}

export default function QollanmaPage() {
  return <Suspense fallback={<Loading />}><QollanmaInner /></Suspense>
}
