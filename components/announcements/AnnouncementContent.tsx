"use client"

import { AlertCircle, Download, ExternalLink, FileText } from "lucide-react"
import type { Announcement } from "@/lib/api"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import { RichText } from "./RichText"

const font = { fontFamily: "var(--font-poppins)" } as const

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function ImportantBadge() {
  const { t } = useLanguage()
  return (
    <span className="inline-flex items-center gap-1 self-start rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-[#dc2626] dark:text-[#fca5a5]"
      style={{ backgroundColor: "rgba(220,38,38,0.12)", ...font }}>
      <AlertCircle className="w-3 h-3" />
      {t("announcement.important")}
    </span>
  )
}

/** E'lonning o'zi: video/rasm/fayl, sarlavha, matn va havola. Kirishdagi
    oyna, Yo'riqnoma sahifasi va admindagi "Ko'rish" — bir xil ko'rinadi. */
export function AnnouncementContent({ item, fileUrl, mediaMaxHeight = "50vh", footer }: {
  item: Pick<Announcement, "id" | "title" | "message" | "file" | "isImportant" | "linkUrl">
  fileUrl: string
  mediaMaxHeight?: string
  footer?: React.ReactNode
}) {
  const { t } = useLanguage()
  const { file } = item
  return (
    <>
      {file?.mediaKind === "video" && (
        <video key={fileUrl} controls playsInline controlsList="nodownload" preload="metadata"
          className="w-full bg-black" style={{ maxHeight: mediaMaxHeight }} src={fileUrl} />
      )}
      {file?.mediaKind === "image" && (
        // eslint-disable-next-line @next/next/no-img-element
        <img key={fileUrl} src={fileUrl} alt={item.title ?? ""} className="w-full object-contain" style={{ maxHeight: mediaMaxHeight }} />
      )}
      {file?.mediaKind === "file" && (
        <a href={fileUrl} target="_blank" rel="noopener noreferrer"
          className="flex items-center gap-3 mx-5 mt-4 p-4 rounded-[10px] hover:shadow-md transition-shadow"
          style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
          <div className="w-10 h-10 rounded-[8px] flex items-center justify-center shrink-0" style={{ backgroundColor: "rgba(37,99,235,0.1)" }}>
            <FileText className="w-5 h-5 text-[#2563eb] dark:text-[#7fb0ff]" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-medium truncate text-[#012970]" style={{ ...font }}>{file.originalName}</div>
            <div className="text-xs mt-0.5 text-[#7293b9]" style={{ ...font }}>{formatSize(file.size)}</div>
          </div>
          <Download className="w-4 h-4 shrink-0 text-[#7293b9]" />
        </a>
      )}

      {(item.title || item.message || item.linkUrl || item.isImportant || footer) && (
        <div className="px-5 py-4 flex flex-col gap-2">
          {item.isImportant && <ImportantBadge />}
          {item.title && (
            <h2 className="text-lg font-semibold break-words text-[#012970]" style={{ ...font }}>{item.title}</h2>
          )}
          {item.message && (
            <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-[#516a8f] dark:text-[#c3d0e6]" style={font}>
              <RichText text={item.message} />
            </p>
          )}
          {item.linkUrl && (
            <a href={item.linkUrl} target="_blank" rel="noopener noreferrer" title={item.linkUrl}
              className="mt-1 inline-flex items-center gap-2 self-start rounded-[8px] px-4 py-2.5 text-sm font-semibold text-[#2563eb] dark:text-[#7fb0ff]"
              style={{ backgroundColor: "rgba(37,99,235,0.12)", ...font }}>
              <ExternalLink className="w-4 h-4" />
              {t("announcement.openLink")}
            </a>
          )}
          {footer}
        </div>
      )}
    </>
  )
}
