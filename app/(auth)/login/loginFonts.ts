import { Marck_Script } from "next/font/google"

// Shior ("Bilim – kelajak kalitidir!") uchun qo'lyozma shrift. Kirill harflari
// ham bor — uz-Cyrillic va rus tilida ham shu ko'rinishda chiqadi.
export const sloganFont = Marck_Script({
  subsets: ["latin", "latin-ext", "cyrillic"],
  weight: "400",
  display: "swap",
})
