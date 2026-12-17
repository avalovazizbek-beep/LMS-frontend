import type { ReactNode } from "react"

/* E'lon matni: **qalin**, *qiya*, `nusxalanadigan` va havolalar. HTML umuman
   qabul qilinmaydi — matn React tugunlariga bo'linadi (XSS bo'lmaydi). */

const TOKEN = /\*\*(.+?)\*\*(?!\*)|\*(\S(?:[^*\n]*?\S)?)\*|`([^`\n]+)`|((?:https?:\/\/|www\.)[^\s<>"']+)/g

function render(text: string, depth: number): ReactNode[] {
  const out: ReactNode[] = []
  const re = new RegExp(TOKEN)
  let last = 0
  for (let m = re.exec(text); m; m = re.exec(text)) {
    const [whole, bold, italic, code, url] = m
    // "5*3*2" — ko'paytirish, qiya matn emas
    if (italic !== undefined && m.index > 0 && /[\p{L}\p{N}*]/u.test(text[m.index - 1])) {
      re.lastIndex = m.index + 1
      continue
    }
    if (m.index > last) out.push(text.slice(last, m.index))
    last = m.index + whole.length
    const key = `${depth}-${m.index}`
    if (bold !== undefined) out.push(<strong key={key} className="font-semibold">{depth < 3 ? render(bold, depth + 1) : bold}</strong>)
    else if (italic !== undefined) out.push(<em key={key}>{depth < 3 ? render(italic, depth + 1) : italic}</em>)
    else if (code !== undefined) {
      out.push(
        <code key={key} className="rounded px-1 py-0.5 text-[0.93em] break-all"
          style={{ backgroundColor: "rgba(37,99,235,0.12)", fontFamily: "ui-monospace, Consolas, monospace" }}>{code}</code>
      )
    } else {
      // Gap oxiridagi tinish belgisi havolaga kirmaydi
      const clean = url.replace(/[.,;:!?)\]}»”*]+$/, "")
      last = m.index + clean.length
      re.lastIndex = last
      out.push(
        <a key={key} href={clean.startsWith("www.") ? `https://${clean}` : clean} target="_blank" rel="noopener noreferrer"
          className="underline underline-offset-2 break-all text-[#2563eb] dark:text-[#7fb0ff]">{clean}</a>
      )
    }
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

export function RichText({ text }: { text: string }) {
  return <>{render(text, 0)}</>
}

/** Ro'yxatdagi qisqa ko'rinish uchun — belgilarsiz oddiy matn */
export function plainText(text: string): string {
  return text
    .replace(/\*\*(.+?)\*\*(?!\*)/g, "$1")
    .replace(/(^|[^\p{L}\p{N}*])\*(\S(?:[^*\n]*?\S)?)\*/gu, "$1$2")
    .replace(/`([^`\n]+)`/g, "$1")
}
