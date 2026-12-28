import { siteApi } from "@/lib/api"
import { currentOwner } from "@/lib/accountKey"

/* ── Yangi o'zbek alifbosi (2026-12-18) ────────────────────────────────
   Admin «Sozlamalar»da yoqadi. Yoqilganda o'zbek (lotin) tilidagi sayt
   yangi alifboda ko'rinadi va eski alifboda yozilgan so'z probel
   bosilganda avtomatik almashadi:
     O‘ o‘ → Ö ö    G‘ g‘ → Ğ ğ    Sh sh → Ş ş    Ch ch → Ç ç
   Rus, ingliz, qoraqalpoq va kirill tillariga ta'sir qilmaydi. */

/** o‘ / g‘ dagi belgi turli klaviaturalarda turlicha yoziladi */
const APOS = "'ʻ‘’`ʼ"
const QUICK = new RegExp(`[oOgG][${APOS}]|[sScC][hH]`)
const PAIRS = new RegExp(`([oOgG])[${APOS}]|([sScC])([hH])`, "g")
/** So'z bo'lagi: harflar va o‘/g‘ belgilari */
const SEGMENT = new RegExp(`[A-Za-z${APOS}]+`, "g")

/** Ingliz so'zlari (o'zbekcha matn ichida ham uchraydi) — o'zgartirilmaydi.
    w, th yoki ch'siz c bor so'zlar alohida tekshiriladi (o'zbekchada yo'q). */
const ENGLISH = new Set([
  "she", "shall", "ship", "shop", "shopping", "shift", "english", "push", "rush", "fish", "dash", "dashboard",
  "hash", "hashtag", "finish", "publish", "polish", "spanish", "british", "short", "shot", "shoe", "sharp",
  "share", "shared", "shape", "shell", "shine", "shut", "fresh", "bush", "dish", "smash", "splash", "brush",
  "flash", "photoshop", "chat", "chatgpt", "chip", "chips", "chief", "child", "children", "china", "chinese",
  "choose", "chose", "chosen", "chance", "change", "changes", "chapter", "charge", "chart", "charts", "cheap",
  "chess", "chrome", "church", "each", "much", "such", "rich", "reach", "teach", "teacher", "teachers", "beach",
  "peach", "march", "search", "research", "approach", "speech", "punch", "lunch", "bench", "french", "branch",
  "launch", "inch", "touch", "cherry", "champion", "channel", "chain", "chair", "chalk", "cheese", "chemistry",
  "shakespeare", "chelsea", "headphones", "smartphone", "shortcut", "sheet", "sheets", "shared",
])

function isForeignWord(segment: string): boolean {
  const lower = segment.toLowerCase().replace(new RegExp(`[${APOS}]`, "g"), "")
  if (ENGLISH.has(lower)) return true
  // o'zbek lotinida w, th va yolg'iz c bo'lmaydi
  return /w|th|c(?!h)/.test(lower)
}

function convertSegment(segment: string): string {
  if (!QUICK.test(segment) || isForeignWord(segment)) return segment
  const allCaps = segment.length > 1 && segment === segment.toUpperCase()
  return segment.replace(PAIRS, (_m, og: string | undefined, sc: string | undefined) => {
    if (og) {
      if (og === "o") return "ö"
      if (og === "O") return "Ö"
      return og === "g" ? "ğ" : "Ğ"
    }
    const upper = sc === "S" || sc === "C" || allCaps
    if (sc === "s" || sc === "S") return upper ? "Ş" : "ş"
    return upper ? "Ç" : "ç"
  })
}

/** Bo'shliqsiz bo'lak havola, pochta yoki fayl nomi bo'lsa — tegilmaydi
    ("Ma'ruza/Amaliyot" kabi oddiy so'zlar o'giriladi) */
const TECHNICAL = /@|:\/\/|^www\.|[\\_]|\.(uz|com|ru|org|net|io|edu|gov|pdf|docx?|xlsx?|pptx?|txt|zip|rar|jpe?g|png|gif|webp|svg|mp4|mov|webm|mp3|wav|csv|json|html?)\b/i
function isTechnicalToken(token: string): boolean {
  return TECHNICAL.test(token)
}

/** Bitta so'zni (bo'shliqsiz bo'lak) yangi alifboga o'tkazadi */
export function toNewLatinToken(token: string): string {
  if (!QUICK.test(token) || isTechnicalToken(token)) return token
  return token.replace(SEGMENT, convertSegment)
}

/** Matnni (bir nechta so'z) yangi alifboga o'tkazadi */
export function toNewLatin(text: string): string {
  if (!text || !QUICK.test(text)) return text
  return text.replace(/\S+/g, toNewLatinToken)
}

export function hasOldLetters(text: string): boolean {
  return QUICK.test(text)
}

/* ── Holat: admin sozlamasi (localStorage'da ham — sahifa ochilganda kutmasdan) ── */
const KEY = "lms_new_alphabet"
let enabled: boolean | null = null
const listeners = new Set<() => void>()

export function subscribeNewAlphabet(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** Admin yoqqan va foydalanuvchi o'zi uchun eski alifboni tanlamagan */
export const getNewAlphabet = () => enabled === true && !userOld
/** Admin sozlamasining o'zi (til menyusidagi tugma shunga qarab chiqadi) */
export const getNewAlphabetSite = () => enabled === true

/* Shaxsiy tanlov: til menyusidagi «Eski alifbo». Har bir hisob uchun alohida
   ("lms_old_alphabet:<rol>:<id>"), kirish sahifasida — "mehmon". */
const OLD_PREFIX = "lms_old_alphabet:"
let userOld = false
const oldKey = () => OLD_PREFIX + (currentOwner() || "mehmon")

export const getOldAlphabet = () => userOld

/** Sahifa ochilganda va hisob almashganda shu odamning tanlovini o'qiydi */
export function syncOldAlphabet() {
  let next = false
  try { next = localStorage.getItem(oldKey()) === "1" } catch { /* storage yopiq */ }
  if (next === userOld) return
  userOld = next
  listeners.forEach((fn) => fn())
}

export function setOldAlphabet(value: boolean) {
  if (userOld === value) return
  userOld = value
  try { if (value) localStorage.setItem(oldKey(), "1"); else localStorage.removeItem(oldKey()) } catch { /* storage yopiq */ }
  listeners.forEach((fn) => fn())
}

export function setNewAlphabet(next: boolean) {
  if (enabled === next) return
  enabled = next
  try { localStorage.setItem(KEY, next ? "1" : "0") } catch { /* storage yopiq */ }
  listeners.forEach((fn) => fn())
}

export function restoreNewAlphabet() {
  if (enabled !== null) return
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === "1" || saved === "0") setNewAlphabet(saved === "1")
  } catch { /* serverdan olinadi */ }
}

export async function loadNewAlphabet() {
  try {
    const res = await siteApi.effects()
    const value = res?.data?.alphabet?.newLatin
    if (typeof value === "boolean") setNewAlphabet(value)
  } catch { /* ikkinchi darajali — xato ko'rsatilmaydi */ }
}
