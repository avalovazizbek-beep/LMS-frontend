import { redirect } from "next/navigation"

/* Eski "Fan resursi yaratish" formasi resursni mavzuga bog'lamasdan
   (type "lesson") saqlardi — talabalar uni ko'rmasdi. Endi resurslar faqat
   Fan resurslari → mavzu ichida yaratiladi; eski havola o'sha sahifaga olib
   boradi. */
export default function FanResurslariYaratishPage() {
  redirect("/oqituvchi-kabineti/fan-resurslari")
}
