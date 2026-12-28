/* Shaxsiy tanlovlar (qor, alifbo) brauzerda har bir hisob uchun alohida saqlanadi */

/** Kirgan hisobni tokendan aniqlaydi (bir kompyuterda bir necha kishi kirishi mumkin) */
export function currentOwner(): string {
  try {
    const token = localStorage.getItem("lms_token")
    const part = token?.split(".")[1]
    if (!part) return ""
    const bin = atob(part.replace(/-/g, "+").replace(/_/g, "/"))
    const json = new TextDecoder().decode(Uint8Array.from(bin, ch => ch.charCodeAt(0)))
    const p = JSON.parse(json) as Record<string, unknown>
    const id = p.id ?? p.userId ?? p.hemisLogin ?? p.username
    return id != null && id !== "" ? `${String(p.role ?? "user")}:${String(id)}` : ""
  } catch { return "" }
}
