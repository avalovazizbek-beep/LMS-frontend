"use client"

import { Megaphone } from "lucide-react"
import { PageHero } from "@/components/layout/PageHero"
import { announcementsApi } from "@/lib/api"
import { useApi } from "@/hooks/useApi"
import { Loading, ApiError } from "@/components/ui/ApiState"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { fmtDate } from "@/components/surveys/surveyUi"
import { AnnouncementContent } from "@/components/announcements/AnnouncementContent"
import { ReplyBox } from "@/components/announcements/ReplyBox"

export default function YoriqnomaPage() {
  const { t } = useLanguage()
  const { data, loading, error, refetch } = useApi(() => announcementsApi.guide())
  const items = data?.data ?? []

  if (loading) return <Loading />
  if (error) return <ApiError message={error} onRetry={refetch} />

  return (
    <section className="flex flex-col min-h-full">
      <div className="p-4 sm:p-6 lg:p-[30px] flex flex-col gap-5">
        <PageHero icon={Megaphone} title={t("yoriqnoma.title")} subtitle={t("yoriqnoma.subtitle")} />
        {items.length === 0 && (
          <div className="bg-white rounded-[10px] p-8 text-center" style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
            <p className="text-sm text-[#7293b9]" style={{ fontFamily: "var(--font-poppins)" }}>
              {t("yoriqnoma.empty")}
            </p>
          </div>
        )}

        {items.map((item) => (
          <div key={item.id} className="bg-white rounded-[10px] overflow-hidden" style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
            <AnnouncementContent item={item} fileUrl={announcementsApi.fileUrl(item.id)} mediaMaxHeight="480px"
              footer={
                <span className="text-xs" style={{ color: "#a3b6cf", fontFamily: "var(--font-poppins)" }}>
                  {fmtDate(item.createdAt)}
                </span>
              } />
            {item.allowReply && <div className="px-5 pb-4"><ReplyBox id={item.id} replied={!!item.replied} /></div>}
          </div>
        ))}
      </div>
    </section>
  )
}
