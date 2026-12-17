import { Inter, Kaushan_Script, Marck_Script } from "next/font/google"

// Kirish sahifasi dizaynidagi asosiy shrift (kirill harflari bilan)
export const inter = Inter({
  subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"],
  variable: "--font-login",
  display: "swap",
})

// Shior ("Bilim – kelajak kalitidir!") uchun mo'yqalam shrift. Kaushan'da
// kirill yo'q — rus va o'zbek-kirillda Marck Script ishlatiladi (.sloganCyr).
const kaushan = Kaushan_Script({
  subsets: ["latin", "latin-ext"],
  weight: "400",
  variable: "--font-slogan-latin",
  display: "swap",
})
const marck = Marck_Script({
  subsets: ["cyrillic"],
  weight: "400",
  variable: "--font-slogan-cyr",
  display: "swap",
})

export const loginFontClass = `${inter.variable} ${kaushan.variable} ${marck.variable}`
