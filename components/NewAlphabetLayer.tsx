"use client"

import { useEffect, useSyncExternalStore } from "react"
import { usePathname } from "next/navigation"
import { useLanguage } from "@/lib/i18n/LanguageContext"
import {
  getNewAlphabet, hasOldLetters, loadNewAlphabet, restoreNewAlphabet, subscribeNewAlphabet, syncOldAlphabet,
  toNewLatin, toNewLatinToken,
} from "@/lib/newAlphabet"

/* ── Yangi o'zbek alifbosi qatlami (2026-12-18) ─────────────────────────
   Admin yoqqan, til o'zbekcha (lotin) va foydalanuvchi til menyusida
   «Eski alifbo»ni yoqmagan bo'lsa:
   1) Sahifadagi barcha matn (menyular, ismlar, fan nomlari, server
      xabarlari) yangi alifboda ko'rsatiladi. Matn tugunlari joyida
      o'zgartiriladi (React tugunlarni almashtirmaydi), o'chirilganda yoki
      til almashganda asl matn qaytariladi.
   2) Eski alifboda yozilgan so'z probel/Enter bosilganda yoki maydondan
      chiqilganda yangi alifboga o'tadi. Darhol Backspace bosilsa — so'z
      asl holiga qaytadi (masalan inglizcha so'z).
   Qidiruv, login, parol, pochta, havola maydonlariga va
   data-no-translit belgilangan joylarga tegilmaydi. */

const NO_TRANSLIT = '[data-no-translit],[translate="no"]'
const TEXT_SKIP = `script,style,noscript,code,pre,textarea,[contenteditable=""],[contenteditable="true"],${NO_TRANSLIT}`
const ATTRS = ["placeholder", "title", "aria-label"] as const

export default function NewAlphabetLayer() {
  const { lang } = useLanguage()
  const pathname = usePathname()
  const enabled = useSyncExternalStore(subscribeNewAlphabet, getNewAlphabet, () => false)

  // Avval shaxsiy tanlov o'qiladi — eski alifbodagi odamda sahifa bir lahza ham o'girilmasin.
  // Kirish/chiqishda sahifa almashadi, shu payt hisob qayta tekshiriladi.
  useEffect(() => { syncOldAlphabet() }, [pathname])

  useEffect(() => {
    restoreNewAlphabet()
    void loadNewAlphabet()
    // Admin o'zgartirsa — boshqa oynalar ham qaytib kelganda yangilanadi
    const onVisible = () => { if (document.visibilityState === "visible") void loadNewAlphabet() }
    document.addEventListener("visibilitychange", onVisible)
    return () => document.removeEventListener("visibilitychange", onVisible)
  }, [])

  const active = enabled && lang === "uz"
  useEffect(() => {
    if (!active) return
    const stopTyping = startTypingConversion()
    // Matn — sahifa to'liq yuklanib, React gidratatsiyasi tugagach
    // (serverdan kelgan HTML'ni oldinroq o'zgartirish «mismatch» beradi)
    let stopDom: (() => void) | null = null
    let cancelled = false
    let idleId: number | null = null
    let timerId: number | null = null
    const begin = () => {
      if (cancelled || stopDom) return
      stopDom = startDomConversion()
    }
    const schedule = () => {
      if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(begin, { timeout: 800 })
      else timerId = window.setTimeout(begin, 150)
    }
    if (document.readyState === "complete") schedule()
    else window.addEventListener("load", schedule, { once: true })
    return () => {
      cancelled = true
      window.removeEventListener("load", schedule)
      if (idleId !== null) window.cancelIdleCallback?.(idleId)
      if (timerId !== null) window.clearTimeout(timerId)
      stopTyping()
      stopDom?.()
    }
  }, [active])

  return null
}

/* ── 1) Ko'rinish ─────────────────────────────────────────────────── */
function startDomConversion(): () => void {
  const textMemo = new Map<Text, { orig: string; conv: string }>()
  const attrMemo = new Map<Element, Map<string, { orig: string; conv: string }>>()
  let titleMemo: { orig: string; conv: string } | null = null

  function convertText(node: Text) {
    const value = node.nodeValue
    if (!value || !hasOldLetters(value)) return
    const conv = toNewLatin(value)
    if (conv === value) return
    textMemo.set(node, { orig: value, conv })
    node.nodeValue = conv
  }

  function convertAttrs(el: Element) {
    for (const name of ATTRS) {
      const value = el.getAttribute(name)
      if (!value || !hasOldLetters(value)) continue
      const conv = toNewLatin(value)
      if (conv === value) continue
      let memo = attrMemo.get(el)
      if (!memo) attrMemo.set(el, (memo = new Map()))
      memo.set(name, { orig: value, conv })
      el.setAttribute(name, conv)
    }
  }

  function convertTitle() {
    const title = document.title
    if (!hasOldLetters(title)) return
    const conv = toNewLatin(title)
    if (conv === title) return
    titleMemo = { orig: title, conv }
    document.title = conv
  }

  function walk(root: Node) {
    if (root.nodeType === Node.TEXT_NODE) {
      const parent = root.parentElement
      if (parent && !parent.closest(TEXT_SKIP)) convertText(root as Text)
      return
    }
    if (root.nodeType !== Node.ELEMENT_NODE) return
    const start = root as Element
    if (start.closest(NO_TRANSLIT)) return
    convertAttrs(start)
    if (start.closest(TEXT_SKIP)) return
    const walker = document.createTreeWalker(start, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        if (n.nodeType !== Node.ELEMENT_NODE) return NodeFilter.FILTER_ACCEPT
        const el = n as Element
        if (el.matches(NO_TRANSLIT)) return NodeFilter.FILTER_REJECT
        convertAttrs(el)
        // textarea / muharrir ichidagi matn — foydalanuvchiniki, tegilmaydi
        return el.matches(TEXT_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_SKIP
      },
    })
    let n: Node | null
    while ((n = walker.nextNode())) convertText(n as Text)
  }

  function prune() {
    for (const node of textMemo.keys()) if (!node.isConnected) textMemo.delete(node)
    for (const el of attrMemo.keys()) if (!el.isConnected) attrMemo.delete(el)
  }

  const observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === "childList") r.addedNodes.forEach(walk)
      else if (r.type === "characterData") walk(r.target)
      else if (r.type === "attributes") {
        const el = r.target as Element
        if (!el.closest(NO_TRANSLIT)) convertAttrs(el)
      }
    }
    convertTitle()
    if (textMemo.size > 20000 || attrMemo.size > 5000) prune()
  })

  walk(document.body)
  convertTitle()
  observer.observe(document.body, {
    subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: [...ATTRS],
  })

  return () => {
    observer.disconnect()
    // Asl matn qaytadi (til almashsa yoki admin o'chirsa — sahifa yangilanmasdan)
    for (const [node, m] of textMemo) if (node.nodeValue === m.conv) node.nodeValue = m.orig
    for (const [el, memo] of attrMemo) {
      for (const [name, m] of memo) if (el.getAttribute(name) === m.conv) el.setAttribute(name, m.orig)
    }
    if (titleMemo && document.title === titleMemo.conv) document.title = titleMemo.orig
    textMemo.clear()
    attrMemo.clear()
  }
}

/* ── 2) Yozish ────────────────────────────────────────────────────── */
type Field = HTMLInputElement | HTMLTextAreaElement

/** Qidiruv, login, parol, pochta, havola, telefon maydonlari o'zgartirilmaydi
    (qidiruv bazadagi eski yozuv bilan solishtiradi) */
const EXCLUDE_HINT = /qidir|izla|search|filtr|filter|login|parol|password|e-?mail|pochta|url|havola|link|username|telefon|phone/i

function isField(el: EventTarget | null): el is Field {
  if (el instanceof HTMLTextAreaElement) {
    return !el.readOnly && !el.disabled && !el.closest(NO_TRANSLIT)
  }
  if (!(el instanceof HTMLInputElement)) return false
  const type = (el.getAttribute("type") || "text").toLowerCase()
  if (type !== "text") return false
  if (el.readOnly || el.disabled || el.closest(NO_TRANSLIT)) return false
  const role = el.getAttribute("role")
  if (role === "combobox" || role === "searchbox") return false
  if (el.inputMode && el.inputMode !== "text") return false
  if (/user|mail|pass|url|tel|one-time/i.test(el.autocomplete || "")) return false
  const hint = `${el.name} ${el.id} ${el.getAttribute("placeholder") ?? ""} ${el.getAttribute("aria-label") ?? ""}`
  return !EXCLUDE_HINT.test(hint)
}

function isEditable(el: EventTarget | null): el is HTMLElement {
  return el instanceof HTMLElement && el.isContentEditable && !el.closest(NO_TRANSLIT)
}

const inputSetter = typeof window !== "undefined" ? Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set : undefined
const areaSetter = typeof window !== "undefined" ? Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set : undefined

/** React boshqaradigan maydonda ham ishlashi uchun brauzerning o'z setteri */
function setValue(el: Field, value: string) {
  const setter = el instanceof HTMLTextAreaElement ? areaSetter : inputSetter
  if (setter) setter.call(el, value)
  else el.value = value
}

function notify(el: HTMLElement) {
  el.dispatchEvent(new Event("input", { bubbles: true }))
}

const isSpace = (ch: string | undefined) => ch !== undefined && /\s/.test(ch)

function startTypingConversion(): () => void {
  // Oxirgi almashtirish (Backspace bilan qaytarish uchun) va qaytarilgan so'z
  let last: { el: Field; start: number; orig: string; conv: string; caret: number } | null = null
  let kept: { el: Field; start: number; text: string } | null = null

  /** [start, end) dagi so'zni almashtiradi; o'zgarsa true */
  function replaceToken(el: Field, start: number, end: number, caret: number, fire: boolean): boolean {
    const value = el.value
    const token = value.slice(start, end)
    if (!token || (kept && kept.el === el && kept.start === start && kept.text === token)) return false
    const conv = toNewLatinToken(token)
    if (conv === token) return false
    setValue(el, value.slice(0, start) + conv + value.slice(end))
    const nextCaret = caret + conv.length - token.length
    try { el.setSelectionRange(nextCaret, nextCaret) } catch { /* ba'zi turlarda yo'q */ }
    last = { el, start, orig: token, conv, caret: nextCaret }
    if (fire) notify(el)
    return true
  }

  /** Kursor oldida bo'shliq bo'lsa — undan oldingi so'z tugagan */
  function convertBeforeCaret(el: Field, fire: boolean) {
    const caret = el.selectionStart
    if (caret == null || caret !== el.selectionEnd) return
    const value = el.value
    let end = caret
    while (end > 0 && isSpace(value[end - 1])) end--
    if (end === caret) return
    let start = end
    while (start > 0 && !isSpace(value[start - 1])) start--
    replaceToken(el, start, end, caret, fire)
  }

  /** Kursor turgan joydagi so'z (Enter / maydondan chiqish) */
  function convertWordAt(el: Field, end: number, fire: boolean) {
    const value = el.value
    if (end === 0 || isSpace(value[end - 1])) return
    let start = end
    while (start > 0 && !isSpace(value[start - 1])) start--
    replaceToken(el, start, end, el.selectionStart ?? end, fire)
  }

  /** Muharrir (contentEditable): joriy matn tugunidagi so'z */
  function convertInEditable(root: HTMLElement, fire: boolean) {
    const sel = window.getSelection()
    if (!sel || !sel.isCollapsed || !sel.anchorNode || sel.anchorNode.nodeType !== Node.TEXT_NODE) return
    if (!root.contains(sel.anchorNode)) return
    const node = sel.anchorNode as Text
    const offset = sel.anchorOffset
    const data = node.data
    let end = offset
    while (end > 0 && isSpace(data[end - 1])) end--
    if (end === offset) return
    let start = end
    while (start > 0 && !isSpace(data[start - 1])) start--
    const token = data.slice(start, end)
    const conv = toNewLatinToken(token)
    if (conv === token) return
    node.data = data.slice(0, start) + conv + data.slice(end)
    const caret = offset + conv.length - token.length
    const range = document.createRange()
    range.setStart(node, caret)
    range.collapse(true)
    sel.removeAllRanges()
    sel.addRange(range)
    if (fire) notify(root)
  }

  function onInput(e: Event) {
    const ev = e as InputEvent
    const type = ev.inputType
    // O'zimiz yuborgan "input" (inputType'siz) — e'tiborsiz
    if (!type) return
    if (ev.isComposing) return
    if (!type.startsWith("insert") || type === "insertFromPaste" || type === "insertFromDrop") {
      last = null
      return
    }
    // React onChange'dan oldin (capture) — u allaqachon yangi qiymatni o'qiydi
    if (isField(e.target)) convertBeforeCaret(e.target, false)
    else {
      const host = (e.target as HTMLElement | null)?.closest?.("[contenteditable]") as HTMLElement | null
      if (host && isEditable(host)) convertInEditable(host, false)
    }
  }

  // Telefon klaviaturalari (kompozitsiya) — so'z tugagach
  function onCompositionEnd(e: Event) {
    const target = e.target
    setTimeout(() => {
      if (isField(target)) convertBeforeCaret(target, true)
      else if (target instanceof HTMLElement) {
        const host = target.closest("[contenteditable]") as HTMLElement | null
        if (host && isEditable(host)) convertInEditable(host, true)
      }
    }, 0)
  }

  function onKeyDown(e: KeyboardEvent) {
    const target = e.target
    if (!isField(target)) return
    if (e.key === "Backspace" && last && last.el === target &&
        target.selectionStart === last.caret && target.selectionEnd === last.caret) {
      // Darhol Backspace — so'z eski holiga qaytadi (inglizcha so'z va h.k.)
      e.preventDefault()
      const { start, orig, conv, caret } = last
      const value = target.value
      setValue(target, value.slice(0, start) + orig + value.slice(start + conv.length))
      const back = caret + orig.length - conv.length
      try { target.setSelectionRange(back, back) } catch { /* yo'q */ }
      kept = { el: target, start, text: orig }
      last = null
      notify(target)
      return
    }
    // Bir qatorli maydonda Enter — forma yuborilishidan oldin oxirgi so'z
    if (e.key === "Enter" && target instanceof HTMLInputElement && !e.isComposing) {
      const caret = target.selectionStart
      if (caret != null && caret === target.selectionEnd) convertWordAt(target, caret, true)
    }
  }

  function onFocusOut(e: FocusEvent) {
    const target = e.target
    if (isField(target)) {
      convertWordAt(target, target.value.length, true)
      last = null
      return
    }
    if (isEditable(target)) {
      // Muharrirdagi oxirgi so'z
      const walker = document.createTreeWalker(target, NodeFilter.SHOW_TEXT)
      let lastText: Text | null = null
      let n: Node | null
      while ((n = walker.nextNode())) if ((n as Text).data.trim()) lastText = n as Text
      if (!lastText) return
      const data = lastText.data
      if (isSpace(data[data.length - 1])) return
      let start = data.length
      while (start > 0 && !isSpace(data[start - 1])) start--
      const token = data.slice(start)
      const conv = toNewLatinToken(token)
      if (conv === token) return
      lastText.data = data.slice(0, start) + conv
      notify(target)
    }
  }

  window.addEventListener("input", onInput, true)
  window.addEventListener("compositionend", onCompositionEnd, true)
  window.addEventListener("keydown", onKeyDown, true)
  window.addEventListener("focusout", onFocusOut, true)
  return () => {
    window.removeEventListener("input", onInput, true)
    window.removeEventListener("compositionend", onCompositionEnd, true)
    window.removeEventListener("keydown", onKeyDown, true)
    window.removeEventListener("focusout", onFocusOut, true)
  }
}
