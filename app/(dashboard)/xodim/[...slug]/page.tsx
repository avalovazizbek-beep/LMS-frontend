"use client"

import { useMemo, useState } from "react"
import Link from "next/link"
import { useParams, useRouter } from "next/navigation"
import { ChevronLeft, ChevronRight, FileVideo, Filter, Plus, Search, Upload } from "lucide-react"
import { hemisApi, teachingApi, type LocalResourceKind, type HemisSchedule } from "@/lib/api"
import { useApi } from "@/hooks/useApi"
import { Loading, ApiError } from "@/components/ui/ApiState"
import { useLanguage } from "@/lib/i18n/LanguageContext"

type TFunc = (key: string, params?: Record<string, string | number>) => string

type Field = { label: string; keys: string[] }
type PageConfig = {
  titleKey: string
  descriptionKey: string
  resource: string
  actionKey?: string
  actionHref?: string
  filters: string[]
  fields: Field[]
}

// Field label (uz canonical text, used for lookups/comparisons) -> translation key
const FIELD_LABEL_KEYS: Record<string, string> = {
  "Fanlar": "xodimSlug.field.subjects",
  "O'quv reja": "xodimSlug.field.curriculum",
  "Guruh": "xodimSlug.field.group",
  "Mashg'ulot": "xodimSlug.field.trainingType",
  "Semestr": "xodimSlug.field.semester",
  "Hujjat nomi": "xodimSlug.field.documentName",
  "Hujjat holati": "xodimSlug.field.documentStatus",
  "Toifa": "xodimSlug.field.category",
  "Imzo": "xodimSlug.field.signature",
  "Imzo sanasi": "xodimSlug.field.signatureDate",
  "Xodim": "xodimSlug.field.employee",
  "Kafedra": "xodimSlug.field.department",
  "O'quv yili": "xodimSlug.field.educationYear",
  "Lavozim": "xodimSlug.field.position",
  "Stavka": "xodimSlug.field.rate",
  "Umumiy yuklama": "xodimSlug.field.totalLoad",
  "Ilmiy / Uslubiy": "xodimSlug.field.scientificMethodic",
  "Shaxsiy reja": "xodimSlug.field.personalPlanFile",
  "Ta'lim turi": "xodimSlug.field.educationType",
  "Kafedra / Bo'lim": "xodimSlug.field.departmentUnit",
  "Mashg'ulotlar": "xodimSlug.field.trainings",
  "Sarlavha": "xodimSlug.field.headline",
  "Fanlar ro'yxati": "xodimSlug.field.subjectsList",
  "Files": "xodimSlug.field.files",
  "Yaratilgan": "xodimSlug.field.created",
  "Faol": "xodimSlug.field.active",
  "Topshiriqlar": "xodimSlug.field.tasks",
  "Ta'lim tili": "xodimSlug.field.educationLanguage",
  "Nazorat turi": "xodimSlug.field.controlType",
  "Fayl nomi": "xodimSlug.field.fileName",
  "Nomi": "xodimSlug.field.name",
  "Guruhlar": "xodimSlug.field.groups",
  "Savollar soni": "xodimSlug.field.questionCount",
  "Boshlanish": "xodimSlug.field.startTime",
  "Tugash": "xodimSlug.field.endTime",
  "Vaqti (daqiqa)": "xodimSlug.field.durationMinutes",
  "FaceID": "xodimSlug.field.faceId",
  "Talaba": "xodimSlug.field.student",
  "Fan": "xodimSlug.field.subject",
  "Dars sanasi": "xodimSlug.field.lessonDate",
  "Auditoriya": "xodimSlug.field.classroom",
  "Juftlik": "xodimSlug.field.pair",
  "Qoldirdi (S/SZ)": "xodimSlug.field.absence",
  "Ball": "xodimSlug.field.score",
  "Holat": "xodimSlug.field.status",
  "Sana": "xodimSlug.field.date",
  "Turi": "xodimSlug.field.type",
  "Ko'rsatkich": "xodimSlug.field.metric",
  "Qiymat": "xodimSlug.field.value",
  "Hisobot": "xodimSlug.field.report",
  "Fayl": "xodimSlug.field.file",
  "Mavzu": "xodimSlug.field.subjectTitle",
  "Xabar": "xodimSlug.field.message",
  "Vaqt": "xodimSlug.field.time",
  "Parametr": "xodimSlug.field.parameter",
}

// Filter label (uz canonical text, used for filterParam() matching) -> translation key
const FILTER_LABEL_KEYS: Record<string, string> = {
  "Hujjat turini tanlang": "xodimSlug.filter.documentTypeSelect",
  "Holatini tanlang": "xodimSlug.filter.statusSelect",
  "Nom va Raqam bo'yicha qidirish": "xodimSlug.filter.nameNumberSearch",
  "Mehnat shaklini tanlang": "xodimSlug.filter.employmentTypeSelect",
  "Stavkani tanlang": "xodimSlug.filter.rateSelect",
  "O'quv reja": "xodimSlug.filter.curriculum",
  "O'quv yili": "xodimSlug.filter.educationYear",
  "Semestr": "xodimSlug.filter.semester",
  "Fakultet": "xodimSlug.filter.faculty",
  "Fanlar ro'yxati": "xodimSlug.filter.subjectsList",
  "Mashg'ulot": "xodimSlug.filter.trainingType",
  "Xodim": "xodimSlug.filter.employee",
  "Til": "xodimSlug.filter.language",
  "Qidirish": "xodimSlug.filter.search",
  "Guruh": "xodimSlug.filter.group",
  "Fan": "xodimSlug.filter.subject",
  "O'quv yilini tanlang": "xodimSlug.filter.educationYearSelect",
  "Guruhni tanlang": "xodimSlug.filter.groupSelect",
  "Nom bo'yicha qidirish": "xodimSlug.filter.nameSearch",
  "Talaba": "xodimSlug.filter.student",
  "Turi": "xodimSlug.filter.type",
  "Holat": "xodimSlug.filter.status",
}

const commonSubjectFields: Field[] = [
  { label: "Fanlar", keys: ["subject.name", "subject_name", "name", "fan"] },
  { label: "O'quv reja", keys: ["curriculum.name", "curriculumSubject.curriculum.name", "curriculumSubjectDetail.curriculum.name", "educationPlan.name", "curriculum", "plan"] },
  { label: "Guruh", keys: ["group.name", "groups", "group"] },
  { label: "Mashg'ulot", keys: ["trainingType.name", "lessonType.name", "training_type", "lesson_type"] },
  { label: "Semestr", keys: ["semester.name", "_semester", "semester"] },
]

const pageConfigs: Record<string, PageConfig> = {
  "hujjat-imzolash": {
    titleKey: "xodimSlug.hujjatImzolash.title",
    descriptionKey: "xodimSlug.hujjatImzolash.description",
    resource: "document-signing",
    filters: ["Hujjat turini tanlang", "Holatini tanlang", "Nom va Raqam bo'yicha qidirish"],
    fields: [
      { label: "Hujjat nomi", keys: ["name", "title", "document.name"] },
      { label: "Hujjat holati", keys: ["status.name", "status"] },
      { label: "Toifa", keys: ["category.name", "category", "type.name"] },
      { label: "Imzo", keys: ["signature", "sign", "signed"] },
      { label: "Imzo sanasi", keys: ["signed_at", "signedAt", "signature_date"] },
    ],
  },
  "shaxsiy-ish-reja": {
    titleKey: "xodimSlug.shaxsiyIshReja.title",
    descriptionKey: "xodimSlug.shaxsiyIshReja.description",
    resource: "personal-plan",
    filters: ["Mehnat shaklini tanlang", "Stavkani tanlang"],
    fields: [
      { label: "Xodim", keys: ["employee.name", "employee", "full_name"] },
      { label: "Kafedra", keys: ["department.name", "department"] },
      { label: "O'quv yili", keys: ["educationYear.name", "education_year"] },
      { label: "Lavozim", keys: ["staffPosition.name", "position"] },
      { label: "Stavka", keys: ["rate", "stavka"] },
      { label: "Umumiy yuklama", keys: ["total_load", "load"] },
      { label: "Ilmiy / Uslubiy", keys: ["scientific_methodic", "methodic"] },
      { label: "Shaxsiy reja", keys: ["plan", "file"] },
    ],
  },
  "fan-mavzulari": {
    titleKey: "xodimSlug.fanMavzulari.title",
    descriptionKey: "xodimSlug.fanMavzulari.description",
    resource: "subject-topics",
    filters: ["O'quv reja", "O'quv yili", "Semestr"],
    fields: [
      { label: "Fanlar", keys: ["subject.name", "subject"] },
      { label: "O'quv reja", keys: ["curriculum.name", "_curriculum"] },
      { label: "O'quv yili", keys: ["educationYear.name", "educationYear.code"] },
      { label: "Ta'lim turi", keys: ["educationType.name", "educationForm.name"] },
      { label: "Kafedra / Bo'lim", keys: ["department.name", "department"] },
      { label: "Mashg'ulotlar", keys: ["trainings_label", "subjectDetails"] },
    ],
  },
  "fan-resurslari": {
    titleKey: "xodimSlug.fanResurslari.title",
    descriptionKey: "xodimSlug.fanResurslari.description",
    resource: "subject-resources",
    actionKey: "xodimSlug.fanResurslari.action",
    // Resurs mavzu ichida yaratiladi — talaba faqat mavzuga bog'langan
    // resurslarni ko'radi (eski "yaratish" formasi mavzusiz yozuv qilardi)
    actionHref: "/oqituvchi-kabineti/fan-resurslari",
    filters: ["Fakultet", "O'quv reja", "Fanlar ro'yxati", "Mashg'ulot", "Xodim", "Til", "Qidirish"],
    fields: [
      { label: "Sarlavha", keys: ["title", "name", "comment"] },
      { label: "Fanlar ro'yxati", keys: ["subject.name", "subjects", "subject"] },
      { label: "Files", keys: ["file_count", "files", "subjectFileResourceItems", "file"] },
      { label: "Yaratilgan", keys: ["created_label", "created_at", "updated_at", "createdAt"] },
      { label: "Faol", keys: ["active", "status"] },
    ],
  },
  "fan-topshiriqlari": {
    titleKey: "xodimSlug.fanTopshiriqlari.title",
    descriptionKey: "xodimSlug.fanTopshiriqlari.description",
    resource: "subject-tasks",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Topshiriqlar", keys: ["task_count", "tasks_count", "task.name", "name", "title"] },
      { label: "Ta'lim tili", keys: ["educationLang.name", "group.educationLang.name", "language"] },
    ],
  },
  "kurs-topshiriqlari": {
    titleKey: "xodimSlug.kursTopshiriqlari.title",
    descriptionKey: "xodimSlug.kursTopshiriqlari.description",
    resource: "course-tasks",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields.slice(0, 3),
      { label: "Nazorat turi", keys: ["controlType.name", "examType.name", "control_type"] },
      { label: "Topshiriqlar", keys: ["task_count", "tasks_count", "task.name", "name", "title"] },
      { label: "Semestr", keys: ["semester.name", "_semester", "semester"] },
      { label: "Ta'lim tili", keys: ["educationLang.name", "group.educationLang.name", "language"] },
    ],
  },
  "kalendar-reja": {
    titleKey: "xodimSlug.kalendarReja.title",
    descriptionKey: "xodimSlug.kalendarReja.description",
    resource: "calendar-plan",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      { label: "Fanlar", keys: ["subject.name", "subject_name", "name", "fan"] },
      { label: "O'quv reja", keys: ["curriculum.name", "curriculumSubject.curriculum.name", "curriculumSubjectDetail.curriculum.name", "_curriculum", "curriculum"] },
      { label: "Guruh", keys: ["group.name", "groups", "group"] },
      { label: "Mashg'ulot", keys: ["trainingType.name", "_training_type", "lessonType.name"] },
      { label: "Semestr", keys: ["semester.name", "_semester", "semester"] },
      { label: "Fayl nomi", keys: ["file.name", "filename", "file"] },
    ],
  },
  "fan-malumotlari": {
    titleKey: "xodimSlug.fanMalumotlari.title",
    descriptionKey: "xodimSlug.fanMalumotlari.description",
    resource: "subject-info",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      { label: "Fanlar", keys: ["subject.name", "name", "subject"] },
      { label: "O'quv reja", keys: ["curriculum.name", "curriculumSubject.curriculum.name", "curriculumSubjectDetail.curriculum.name", "educationPlan.name", "curriculum"] },
      { label: "Ta'lim turi", keys: ["educationType.name", "curriculum.educationType.name", "education_type"] },
      { label: "Semestr", keys: ["semester.name", "_semester", "semester"] },
    ],
  },
  imtihonlar: {
    titleKey: "xodimSlug.imtihonlar.title",
    descriptionKey: "xodimSlug.imtihonlar.description",
    resource: "exams",
    actionKey: "xodimSlug.imtihonlar.action",
    filters: ["O'quv yilini tanlang", "Guruhni tanlang", "Nom bo'yicha qidirish"],
    fields: [
      { label: "Nomi", keys: ["name", "title", "subject.name"] },
      { label: "O'quv yili", keys: ["educationYear.name", "education_year"] },
      { label: "Guruhlar", keys: ["groups", "group.name", "group"] },
      { label: "Savollar soni", keys: ["question_count", "questions_count"] },
      { label: "Boshlanish", keys: ["start_at", "startTime", "begin_at"] },
      { label: "Tugash", keys: ["end_at", "endTime"] },
      { label: "Vaqti (daqiqa)", keys: ["duration", "duration_minutes"] },
      { label: "FaceID", keys: ["face_id", "faceId"] },
      { label: "Faol", keys: ["active", "status"] },
    ],
  },
  "fan-talabalari": {
    titleKey: "xodimSlug.fanTalabalari.title",
    descriptionKey: "xodimSlug.fanTalabalari.description",
    resource: "single-students",
    filters: ["O'quv yili", "Semestr", "Fan", "Talaba"],
    fields: [
      { label: "Talaba", keys: ["student.name", "student.full_name", "student"] },
      { label: "Guruh", keys: ["group.name", "group"] },
      { label: "Fan", keys: ["subject.name", "subject"] },
      { label: "Semestr", keys: ["semester.name", "semester"] },
    ],
  },
  "yakka-dars-jadvali": {
    titleKey: "xodimSlug.yakkaDarsJadvali.title",
    descriptionKey: "xodimSlug.yakkaDarsJadvali.description",
    resource: "single-schedule",
    filters: ["O'quv yili", "Semestr", "Fan", "Mashg'ulot"],
    fields: [
      ...commonSubjectFields,
      { label: "Dars sanasi", keys: ["lesson_date", "date"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
    ],
  },
  "yakka-dars-davomat": {
    titleKey: "xodimSlug.yakkaDarsDavomat.title",
    descriptionKey: "xodimSlug.yakkaDarsDavomat.description",
    resource: "single-attendance",
    filters: ["O'quv yili", "Semestr", "Fan", "Mashg'ulot", "Talaba"],
    fields: [
      { label: "O'quv yili", keys: ["educationYear.name", "education_year"] },
      { label: "Semestr", keys: ["semester.name", "semester"] },
      { label: "Dars sanasi", keys: ["lesson_date", "date"] },
      { label: "Fanlar", keys: ["subject.name", "subject"] },
      { label: "Mashg'ulot", keys: ["trainingType.name", "training_type"] },
      { label: "Juftlik", keys: ["lessonPair.name", "pair"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
      { label: "Xodim", keys: ["employee.name", "employee"] },
      { label: "Talaba", keys: ["student.name", "student"] },
      { label: "Qoldirdi (S/SZ)", keys: ["absent", "absent_off", "absent_on"] },
    ],
  },
  "qayta-oqish": {
    titleKey: "xodimSlug.qaytaOqish.title",
    descriptionKey: "xodimSlug.qaytaOqish.description",
    resource: "retraining",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: commonSubjectFields,
  },
  "shaxsiy-qaydnoma-kiritish": {
    titleKey: "xodimSlug.shaxsiyQaydnomaKiritish.title",
    descriptionKey: "xodimSlug.shaxsiyQaydnomaKiritish.description",
    resource: "personal-records",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Talaba", keys: ["student.name", "student"] },
      { label: "Ball", keys: ["score", "mark", "grade"] },
    ],
  },
  "baholash-sorovlari": {
    titleKey: "xodimSlug.baholashSorovlari.title",
    descriptionKey: "xodimSlug.baholashSorovlari.description",
    resource: "grading-surveys",
    filters: ["O'quv yili", "Semestr", "Fan"],
    fields: [
      { label: "Fan", keys: ["subject.name", "subject"] },
      { label: "Talaba", keys: ["student.name", "student"] },
      { label: "Holat", keys: ["status.name", "status"] },
    ],
  },
  mashgulotlar: {
    titleKey: "xodimSlug.mashgulotlar.title",
    descriptionKey: "xodimSlug.mashgulotlar.description",
    resource: "lesson-list",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Dars sanasi", keys: ["lesson_date", "date"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
    ],
  },
  "dars-jadvali": {
    titleKey: "xodimSlug.darsJadvaliCfg.title",
    descriptionKey: "xodimSlug.darsJadvaliCfg.description",
    resource: "lesson-schedule",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Dars sanasi", keys: ["lesson_date", "date"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
    ],
  },
  "dars-otish": {
    titleKey: "xodimSlug.darsOtish.title",
    descriptionKey: "xodimSlug.darsOtish.description",
    resource: "lesson-list",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Dars sanasi", keys: ["lesson_date", "date"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
    ],
  },
  "davomat-jurnali": {
    titleKey: "xodimSlug.davomatJurnaliCfg.title",
    descriptionKey: "xodimSlug.davomatJurnaliCfg.description",
    resource: "attendance-journal",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      { label: "Guruh", keys: ["group.name", "group"] },
      { label: "Fanlar", keys: ["subject.name", "subject"] },
      { label: "Mashg'ulot", keys: ["trainingType.name", "training_type"] },
      { label: "O'quv yili", keys: ["educationYear.name", "education_year"] },
      { label: "Semestr", keys: ["semester.name", "semester"] },
    ],
  },
  "baholash-jurnali": {
    titleKey: "xodimSlug.baholashJurnali.title",
    descriptionKey: "xodimSlug.baholashJurnali.description",
    resource: "grade-journal",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      { label: "Guruh", keys: ["group.name", "group"] },
      { label: "Fanlar", keys: ["subject.name", "subject"] },
      { label: "Mashg'ulot", keys: ["trainingType.name", "training_type"] },
      { label: "O'quv yili", keys: ["educationYear.name", "education_year"] },
      { label: "Semestr", keys: ["semester.name", "semester"] },
    ],
  },
  nazoratlar: {
    titleKey: "xodimSlug.nazoratlar.title",
    descriptionKey: "xodimSlug.nazoratlar.description",
    resource: "controls",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Nazorat turi", keys: ["controlType.name", "examType.name", "control_type"] },
      { label: "Holat", keys: ["status.name", "status"] },
    ],
  },
  "oraliq-nazorat": {
    titleKey: "xodimSlug.oraliqNazorat.title",
    descriptionKey: "xodimSlug.oraliqNazorat.description",
    resource: "midterm-controls",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Nazorat turi", keys: ["examType.name", "finalExamType.name"] },
      { label: "Sana", keys: ["examDate", "exam_date", "date"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
    ],
  },
  "yakuniy-nazorat": {
    titleKey: "xodimSlug.yakuniyNazorat.title",
    descriptionKey: "xodimSlug.yakuniyNazorat.description",
    resource: "final-controls",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Nazorat turi", keys: ["examType.name", "finalExamType.name"] },
      { label: "Sana", keys: ["examDate", "exam_date", "date"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
    ],
  },
  "boshqa-nazoratlar": {
    titleKey: "xodimSlug.boshqaNazoratlar.title",
    descriptionKey: "xodimSlug.boshqaNazoratlar.description",
    resource: "other-controls",
    filters: ["O'quv yili", "Semestr", "Guruh", "Fan"],
    fields: [
      ...commonSubjectFields,
      { label: "Nazorat turi", keys: ["examType.name", "finalExamType.name"] },
      { label: "Sana", keys: ["examDate", "exam_date", "date"] },
      { label: "Auditoriya", keys: ["auditorium.name", "room"] },
    ],
  },
  "ilmiy-faoliyat": {
    titleKey: "xodimSlug.ilmiyFaoliyat.title",
    descriptionKey: "xodimSlug.ilmiyFaoliyat.description",
    resource: "scientific-activity",
    filters: ["O'quv yili", "Turi", "Qidirish"],
    fields: [
      { label: "Nomi", keys: ["name", "title"] },
      { label: "Turi", keys: ["type.name", "type"] },
      { label: "Yaratilgan", keys: ["created_at", "date"] },
      { label: "Holat", keys: ["status.name", "status"] },
    ],
  },
  statistika: {
    titleKey: "xodimSlug.statistika.title",
    descriptionKey: "xodimSlug.statistika.description",
    resource: "statistics",
    filters: ["O'quv yili", "Semestr"],
    fields: [
      { label: "Ko'rsatkich", keys: ["name", "title", "metric"] },
      { label: "Qiymat", keys: ["value", "count"] },
    ],
  },
  hisobotlar: {
    titleKey: "xodimSlug.hisobotlar.title",
    descriptionKey: "xodimSlug.hisobotlar.description",
    resource: "reports",
    filters: ["O'quv yili", "Turi", "Qidirish"],
    fields: [
      { label: "Hisobot", keys: ["name", "title"] },
      { label: "Turi", keys: ["type.name", "type"] },
      { label: "Yaratilgan", keys: ["created_at", "date"] },
      { label: "Fayl", keys: ["file.name", "file"] },
    ],
  },
  xabarlar: {
    titleKey: "xodimSlug.xabarlar.title",
    descriptionKey: "xodimSlug.xabarlar.description",
    resource: "messages",
    filters: ["Holat", "Qidirish"],
    fields: [
      { label: "Mavzu", keys: ["title", "subject"] },
      { label: "Xabar", keys: ["message", "body", "text"] },
      { label: "Vaqt", keys: ["created_at", "date"] },
      { label: "Holat", keys: ["status.name", "status"] },
    ],
  },
  tizim: {
    titleKey: "xodimSlug.tizim.title",
    descriptionKey: "xodimSlug.tizim.description",
    resource: "settings",
    filters: ["Qidirish"],
    fields: [
      { label: "Parametr", keys: ["name", "title", "full_name"] },
      { label: "Qiymat", keys: ["value", "employee_id_number"] },
    ],
  },
}

function recordId(value: unknown): string {
  const id = asRecord(value).id
  return typeof id === "string" || typeof id === "number" ? String(id) : ""
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

/* HEMIS sanani unix vaqt (soniya) bilan beradi — jadvalda 1793836800 emas, 05.11.2026 chiqsin */
function formatTimestamp(key: string, value: unknown): string | null {
  const field = key.split(".").pop() ?? ""
  if (!/date|_at$|At$/i.test(field)) return null
  const n = typeof value === "number" ? value : typeof value === "string" && /^\d{9,13}$/.test(value) ? Number(value) : NaN
  if (!Number.isFinite(n) || n <= 0) return null
  const d = new Date(n < 1e11 ? n * 1000 : n)
  return `${String(d.getDate()).padStart(2, "0")}.${String(d.getMonth() + 1).padStart(2, "0")}.${d.getFullYear()}`
}

function itemValue(item: unknown, keys: string[], t: TFunc): string {
  const read = (source: unknown, path: string): unknown => {
    return path.split(".").reduce<unknown>((current, key) => {
      const record = asRecord(current)
      return record[key]
    }, source)
  }

  for (const key of keys) {
    const value = read(item, key)
    if (value === null || value === undefined || value === "") continue
    if (Array.isArray(value)) {
      const text: string = value
        .map((entry) => {
          if (typeof entry === "string" || typeof entry === "number") return String(entry)
          return itemValue(entry, ["name", "title", "full_name", "file.name", "files"], t)
        })
        .filter((entry) => entry && entry !== "-")
        .join(", ")
      if (text) return text
      if (value.length) return String(value.length)
      continue
    }
    if (typeof value === "object") {
      const nested: string = itemValue(value, ["name", "title", "full_name", "label", "url"], t)
      if (nested && nested !== "-") return nested
      continue
    }
    if (typeof value === "boolean") return value ? t("xodimSlug.common.yes") : t("xodimSlug.common.no")
    const date = formatTimestamp(key, value)
    if (date) return date
    return String(value)
  }
  return "-"
}

function normalizeItems(data: unknown) {
  if (Array.isArray(data)) return data
  const record = asRecord(data)
  if (Array.isArray(record.items)) return record.items
  if (Array.isArray(record.rows)) return record.rows
  if (Array.isArray(record.data)) return record.data
  if (Object.keys(record).length) return [record]
  return []
}

function filterOptions(data: unknown, param: string, t: TFunc) {
  const options = asRecord(asRecord(data).options)[param]
  if (!Array.isArray(options)) return []
  return options
    .map((item) => {
      const record = asRecord(item)
      const value = typeof item === "string" || typeof item === "number" ? String(item) : itemValue(record, ["value", "id", "code"], t)
      const label = typeof item === "string" || typeof item === "number" ? String(item) : itemValue(record, ["label", "name", "title"], t)
      return value && label && value !== "-" && label !== "-" ? { value, label } : undefined
    })
    .filter((item): item is { value: string; label: string } => Boolean(item))
}

function academicYearStart() {
  const now = new Date()
  const year = now.getFullYear()
  return now.getMonth() >= 8 ? year : year - 1
}

function filterParam(label: string) {
  const normalized = label.toLowerCase()
  if (normalized.includes("o'quv reja") || normalized.includes("o‘quv reja")) return "_curriculum"
  if (normalized.includes("o'quv yil") || normalized.includes("o‘quv yil")) return "_education_year"
  if (normalized.includes("semestr")) return "_semester"
  if (normalized.includes("guruh")) return "_group"
  if (normalized.includes("fan")) return "_subject"
  if (normalized.includes("mashg'ulot") || normalized.includes("mashg‘ulot")) return "_training_type"
  return null
}

const resourceKindOptions: Array<{ value: LocalResourceKind; labelKey: string; trainingType: string }> = [
  { value: "lecture", labelKey: "xodimSlug.upload.kind.lecture", trainingType: "Ma'ruza" },
  { value: "presentation", labelKey: "xodimSlug.upload.kind.presentation", trainingType: "Taqdimot" },
  { value: "laboratory", labelKey: "xodimSlug.upload.kind.laboratory", trainingType: "Laboratoriya" },
  { value: "video_lesson", labelKey: "xodimSlug.upload.kind.videoLesson", trainingType: "Video dars" },
  { value: "meeting_video", labelKey: "xodimSlug.upload.kind.meetingVideo", trainingType: "Meeting video" },
]

function LocalResourceUploadCard({ onUploaded }: { onUploaded: () => void }) {
  const { t } = useLanguage()
  const [subjectName, setSubjectName] = useState("")
  const [title, setTitle] = useState("")
  const [kind, setKind] = useState<LocalResourceKind>("video_lesson")
  const [file, setFile] = useState<File | null>(null)
  const [uploading, setUploading] = useState(false)
  const [message, setMessage] = useState("")

  const selectedKind = resourceKindOptions.find((item) => item.value === kind) ?? resourceKindOptions[3]

  async function handleUpload() {
    setMessage("")
    if (!subjectName.trim()) {
      setMessage(t("xodimSlug.upload.errorSubjectRequired"))
      return
    }
    if (!file) {
      setMessage(t("xodimSlug.upload.errorFileRequired"))
      return
    }
    if (file.size > 2 * 1024 * 1024 * 1024) {
      setMessage(t("xodimSlug.upload.errorSizeLimit"))
      return
    }

    try {
      setUploading(true)
      await hemisApi.uploadResourceVideo({
        file,
        subjectName: subjectName.trim(),
        title: title.trim() || file.name,
        kind,
        trainingType: selectedKind.trainingType,
      })
      setFile(null)
      setTitle("")
      setMessage(t("xodimSlug.upload.success"))
      onUploaded()
    } catch (err) {
      setMessage(err instanceof Error ? err.message : t("xodimSlug.upload.errorUploadFailed"))
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="rounded-[10px] bg-white p-4" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 items-center justify-center rounded-[8px] bg-[#eef4ff]">
          <FileVideo className="h-5 w-5 text-[#0e58a8]" />
        </div>
        <div>
          <h2 className="text-base font-semibold text-[#012970]" style={{ fontFamily: "var(--font-poppins)" }}>
            {t("xodimSlug.upload.title")}
          </h2>
          <p className="text-xs text-[#7293b9]" style={{ fontFamily: "var(--font-poppins)" }}>
            {t("xodimSlug.upload.description")}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 lg:grid-cols-4">
        <input
          value={subjectName}
          onChange={(event) => setSubjectName(event.target.value)}
          placeholder={t("xodimSlug.upload.subjectPlaceholder")}
          className="rounded-[5px] border border-[#d8e6f7] px-3 py-2 text-sm text-[#104475] outline-none"
          style={{ fontFamily: "var(--font-poppins)" }}
        />
        <input
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder={t("xodimSlug.upload.titlePlaceholder")}
          className="rounded-[5px] border border-[#d8e6f7] px-3 py-2 text-sm text-[#104475] outline-none"
          style={{ fontFamily: "var(--font-poppins)" }}
        />
        <select
          value={kind}
          onChange={(event) => setKind(event.target.value as LocalResourceKind)}
          className="rounded-[5px] border border-[#d8e6f7] bg-white px-3 py-2 text-sm text-[#104475] outline-none"
          style={{ fontFamily: "var(--font-poppins)" }}
        >
          {resourceKindOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {t(option.labelKey)}
            </option>
          ))}
        </select>
        <label className="flex cursor-pointer items-center gap-2 rounded-[5px] border border-[#d8e6f7] px-3 py-2 text-sm text-[#104475]">
          <Upload className="h-4 w-4" />
          <span className="min-w-0 truncate">{file?.name || t("xodimSlug.upload.chooseVideo")}</span>
          <input
            type="file"
            accept="video/mp4,video/webm,video/quicktime,video/x-matroska,video/x-msvideo"
            className="hidden"
            onChange={(event) => setFile(event.target.files?.[0] ?? null)}
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs text-[#7293b9]" style={{ fontFamily: "var(--font-poppins)" }}>
          {message || t("xodimSlug.upload.hint")}
        </p>
        <button
          type="button"
          onClick={handleUpload}
          disabled={uploading}
          className="inline-flex items-center gap-2 rounded-[5px] bg-[#0e58a8] px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
          style={{ fontFamily: "var(--font-poppins)" }}
        >
          <Upload className="h-4 w-4" />
          {uploading ? t("xodimSlug.upload.uploading") : t("xodimSlug.upload.uploadBtn")}
        </button>
      </div>
    </div>
  )
}

const MONTH_SHORT_KEYS = [
  "xodimSlug.month.jan", "xodimSlug.month.feb", "xodimSlug.month.mar", "xodimSlug.month.apr",
  "xodimSlug.month.may", "xodimSlug.month.jun", "xodimSlug.month.jul", "xodimSlug.month.aug",
  "xodimSlug.month.sep", "xodimSlug.month.oct", "xodimSlug.month.nov", "xodimSlug.month.dec",
]
const DAY_KEYS = [
  "xodimSlug.day.mon", "xodimSlug.day.tue", "xodimSlug.day.wed",
  "xodimSlug.day.thu", "xodimSlug.day.fri", "xodimSlug.day.sat",
]

function getMonday(date: Date): Date {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

// LMS faqat Masofaviy ta'lim uchun — guruh nomida "-M-" yoki "(M)" bo'lsa
// masofaviy (IK-M-124, MI(M)-125), bo'lmasa oddiy (IK-223, MI-225) hisoblanadi.
function isMasofaviyGroupName(name: string): boolean {
  return /-M-|\(M\)/i.test(name)
}

function lessonTypeColors(name: string) {
  const n = (name ?? "").toLowerCase()
  if (n.includes("ma'ruza") || n.includes("maruza") || n.includes("lecture"))
    return { bg: "#e3f2fd", border: "#2196f3", text: "#0d47a1", badge: "#bbdefb" }
  if (n.includes("seminar") || n.includes("amaliy") || n.includes("prakt"))
    return { bg: "#e8f5e9", border: "#4caf50", text: "#1b5e20", badge: "#c8e6c9" }
  if (n.includes("lab"))
    return { bg: "#fff3e0", border: "#ff9800", text: "#e65100", badge: "#ffe0b2" }
  return { bg: "#f3e5f5", border: "#9c27b0", text: "#4a148c", badge: "#e1bee7" }
}

function DarsJadvaliCalendar() {
  const { t } = useLanguage()
  const today = new Date()
  const [weekOffset, setWeekOffset] = useState(0)
  const [edYear, setEdYear] = useState(String(academicYearStart()))
  const [semesterVal, setSemesterVal] = useState("")

  const weekStart = useMemo(() => {
    const mon = getMonday(today)
    mon.setDate(mon.getDate() + weekOffset * 7)
    return mon
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekOffset])

  const weekStartTs = useMemo(() => Math.floor(weekStart.getTime() / 1000), [weekStart])

  const weekEndTs = useMemo(() => {
    const end = new Date(weekStart)
    end.setDate(end.getDate() + 6)
    end.setHours(23, 59, 59)
    return Math.floor(end.getTime() / 1000)
  }, [weekStart])

  const queryParams = useMemo(() => {
    const p: Record<string, string> = { lesson_date_from: String(weekStartTs), lesson_date_to: String(weekEndTs), limit: "200" }
    if (edYear) p._education_year = edYear
    if (semesterVal) p._semester = semesterVal
    return p
  }, [weekStartTs, weekEndTs, edYear, semesterVal])

  const { data, loading, error, refetch } = useApi(
    () => hemisApi.employeeData("lesson-schedule", queryParams),
    [weekStartTs, weekEndTs, edYear, semesterVal]
  )

  const allItems = useMemo(() => normalizeItems(data?.data) as HemisSchedule[], [data?.data])
  const items = useMemo(
    () => allItems.filter((item) => isMasofaviyGroupName(item.group?.name ?? "")),
    [allItems]
  )

  const weekDates = useMemo(() =>
    Array.from({ length: 6 }, (_, i) => {
      const d = new Date(weekStart)
      d.setDate(d.getDate() + i)
      return d
    }), [weekStart]
  )

  // HEMIS'ning o'zidagi "Dars jadvali" ko'rinishi bilan bir xil: qatorlar
  // (juftlik "II"/"III"...) emas, kunlar ustun bo'lib, har bir kun ichida
  // darslar vaqt bo'yicha tartiblangan holda pastga qarab joylashadi.
  function pairMinutes(p?: { start_time?: string; id?: string | number }) {
    const [h, m] = (p?.start_time ?? "").split(":").map(Number)
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null
  }

  const dayItems = useMemo(() => {
    const map = new Map<number, HemisSchedule[]>()
    items.forEach(item => {
      const d = new Date(item.lesson_date * 1000)
      const dayIdx = d.getDay() === 0 ? 6 : d.getDay() - 1
      if (!map.has(dayIdx)) map.set(dayIdx, [])
      map.get(dayIdx)!.push(item)
    })
    map.forEach(list => list.sort((a, b) => (pairMinutes(a.lessonPair) ?? 0) - (pairMinutes(b.lessonPair) ?? 0)))
    return map
  }, [items])

  const weekEnd = useMemo(() => {
    const d = new Date(weekStart)
    d.setDate(d.getDate() + 5)
    return d
  }, [weekStart])

  const startYear = academicYearStart()

  return (
    <div className="flex flex-col gap-5 p-[30px]">
      <div>
        <h1 className="text-[28px] font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
          {t("xodimSlug.calendar.title")}
        </h1>
        <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
          {t("xodimSlug.calendar.subtitle")}
        </p>
      </div>

      <div className="rounded-[10px] bg-white p-3" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setWeekOffset(w => w - 1)}
              className="flex h-8 w-8 items-center justify-center rounded-[5px] border border-[#d8e6f7] bg-white text-[#104475] hover:bg-[#f0f7ff]"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <span className="text-sm font-medium text-[#012970]" style={{ fontFamily: "var(--font-poppins)", minWidth: 190, textAlign: "center" }}>
              {weekStart.getDate()} {t(MONTH_SHORT_KEYS[weekStart.getMonth()])} — {weekEnd.getDate()} {t(MONTH_SHORT_KEYS[weekEnd.getMonth()])} {weekEnd.getFullYear()}
            </span>
            <button
              onClick={() => setWeekOffset(w => w + 1)}
              className="flex h-8 w-8 items-center justify-center rounded-[5px] border border-[#d8e6f7] bg-white text-[#104475] hover:bg-[#f0f7ff]"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
            <button
              onClick={() => setWeekOffset(0)}
              className="rounded-[5px] border border-[#d8e6f7] bg-white px-3 py-1.5 text-xs text-[#104475] hover:bg-[#f0f7ff]"
              style={{ fontFamily: "var(--font-poppins)" }}
            >
              {t("xodimSlug.calendar.today")}
            </button>
          </div>
          <div className="flex flex-1 flex-wrap gap-2">
            <select
              value={edYear}
              onChange={e => setEdYear(e.target.value)}
              className="rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
              style={{ fontFamily: "var(--font-poppins)" }}
            >
              {[startYear, startYear - 1, startYear - 2, startYear - 3].map(y => (
                <option key={y} value={y}>{y}-{y + 1}</option>
              ))}
            </select>
            <select
              value={semesterVal}
              onChange={e => setSemesterVal(e.target.value)}
              className="rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
              style={{ fontFamily: "var(--font-poppins)" }}
            >
              <option value="">{t("xodimSlug.calendar.allSemesters")}</option>
              {Array.from({ length: 8 }, (_, i) => i + 1).map(s => (
                <option key={s} value={10 + s}>{t("xodimSlug.calendar.semesterOption", { n: s })}</option>
              ))}
            </select>
          </div>
        </div>
      </div>

      {loading ? (
        <Loading />
      ) : error ? (
        <ApiError message={error} onRetry={refetch} />
      ) : (
        <div className="rounded-[10px] bg-white overflow-x-auto" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
          <div className="flex" style={{ minWidth: 820 }}>
            {weekDates.map((d, dayIdx) => {
              const isToday = d.toDateString() === today.toDateString()
              const dayLessons = dayItems.get(dayIdx) ?? []
              return (
                <div key={dayIdx} className="flex-1" style={{ minWidth: 130, borderRight: dayIdx < weekDates.length - 1 ? "1px solid rgba(1,41,112,0.08)" : undefined }}>
                  <div
                    className="p-2 text-center text-xs font-semibold"
                    style={{ borderBottom: "1px solid rgba(1,41,112,0.1)", color: isToday ? "#0e58a8" : "#012970", fontFamily: "var(--font-poppins)", backgroundColor: isToday ? "#e8f4ff" : "#f6f9ff" }}
                  >
                    <div>{t(DAY_KEYS[dayIdx])}</div>
                    <div className="mt-0.5 font-normal" style={{ color: isToday ? "#0e58a8" : "#7293b9" }}>
                      {d.getDate()} {t(MONTH_SHORT_KEYS[d.getMonth()])}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1.5 p-1.5" style={{ backgroundColor: isToday ? "#f8fbff" : "transparent", minHeight: 80 }}>
                    {dayLessons.map((item, idx) => {
                      const colors = lessonTypeColors(item.trainingType?.name ?? "")
                      const p = item.lessonPair
                      return (
                        <div key={idx} style={{ backgroundColor: colors.bg, border: `1px solid ${colors.border}`, borderRadius: 5, padding: "5px 7px" }}>
                          {p?.start_time && (
                            <div className="text-[10px] font-medium" style={{ color: colors.text, opacity: 0.85, fontFamily: "var(--font-poppins)" }}>
                              {p.start_time}{p.end_time ? ` — ${p.end_time}` : ""}
                            </div>
                          )}
                          <div className="text-xs font-semibold leading-tight" style={{ color: colors.text, fontFamily: "var(--font-poppins)" }}>
                            {item.subject?.name ?? "—"}
                          </div>
                          <div className="mt-0.5 text-[10px]" style={{ color: colors.text, opacity: 0.85, fontFamily: "var(--font-poppins)" }}>
                            {item.group?.name ?? ""}
                          </div>
                          {item.trainingType?.name && (
                            <span className="mt-0.5 inline-block rounded px-1 py-0.5 text-[9px] font-medium" style={{ backgroundColor: colors.badge, color: colors.text, fontFamily: "var(--font-poppins)" }}>
                              {item.trainingType.name}
                            </span>
                          )}
                          {item.auditorium?.name && (
                            <div className="mt-0.5 text-[9px]" style={{ color: colors.text, opacity: 0.7, fontFamily: "var(--font-poppins)" }}>
                              {item.auditorium.name}
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
          {items.length === 0 && (
            <div className="p-10 text-center text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
              {t("xodimSlug.calendar.noLessons")}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function DavomatJurnaliSelector() {
  const { t } = useLanguage()
  const [groupId, setGroupId] = useState<number | "">("")
  const { data: groupsRes, loading: lGroups } = useApi(() => teachingApi.groups(), [])
  const groups = groupsRes?.data ?? []

  const { data: subjectsRes, loading: lSubjects } = useApi(
    () => groupId !== "" ? teachingApi.mySubjects(groupId as number) : Promise.resolve(null),
    [groupId]
  )
  const subjects = useMemo(() => {
    const list = subjectsRes?.data?.map(s => s.subjectName) ?? []
    return [...new Set(list)].sort()
  }, [subjectsRes])

  const selectedGroup = groups.find(g => g.id === groupId)

  const T = { color: "#012970", fontFamily: "var(--font-poppins)" } as const
  const L = { color: "#7293b9", fontFamily: "var(--font-poppins)" } as const
  const sel = "w-full px-3 py-2.5 rounded-[8px] text-sm border border-[#d8e6f7] focus:border-[#0e58a8] focus:outline-none bg-white"

  return (
    <div className="flex flex-col gap-5 p-[30px]">
      <div>
        <h1 className="text-[28px] font-medium" style={T}>{t("xodimSlug.davomatJurnaliCfg.title")}</h1>
        <p className="text-sm mt-1" style={L}>{t("xodimSlug.davomatSelector.subtitle")}</p>
      </div>

      <div className="rounded-[10px] bg-white p-4" style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
        <div className="flex flex-col gap-1 min-w-[200px] max-w-xs">
          <label className="text-xs font-medium" style={L}>{t("xodimSlug.davomatSelector.groupLabel")}</label>
          <select
            value={groupId}
            onChange={e => setGroupId(Number(e.target.value) || "")}
            className={sel}
            style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}
          >
            <option value="">{t("xodimSlug.davomatSelector.selectGroupOption")}</option>
            {groups.map(g => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
      </div>

      {lGroups && <div className="text-sm" style={L}>{t("xodimSlug.common.loading")}</div>}

      {groupId !== "" && (
        <div className="rounded-[10px] bg-white overflow-hidden" style={{ border: "1px solid rgba(1,41,112,0.1)" }}>
          <div className="px-4 py-3" style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
            <span className="text-sm font-semibold" style={T}>{t("xodimSlug.davomatSelector.subjectsHeader", { name: selectedGroup?.name ?? "" })}</span>
          </div>
          {lSubjects ? (
            <div className="p-6 text-center text-sm" style={L}>{t("xodimSlug.common.loading")}</div>
          ) : subjects.length === 0 ? (
            <div className="p-6 text-center text-sm" style={L}>{t("xodimSlug.davomatSelector.noSubjects")}</div>
          ) : (
            <div className="divide-y" style={{ borderColor: "rgba(1,41,112,0.06)" }}>
              {subjects.map(subject => (
                <Link
                  key={subject}
                  href={`/oqituvchi-kabineti/davomat-jurnali?group=${groupId}&subject=${encodeURIComponent(subject)}&groupName=${encodeURIComponent(selectedGroup?.name ?? "")}`}
                  className="flex items-center justify-between px-4 py-3 hover:bg-[#f6f9ff] transition-colors"
                >
                  <span className="text-sm font-medium" style={T}>{subject}</span>
                  <span className="text-xs px-2 py-0.5 rounded-full" style={{ backgroundColor: "#eef4ff", color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                    {t("xodimSlug.davomatSelector.open")}
                  </span>
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function EmployeeGenericPage({ slug }: { slug: string }) {
  const { t } = useLanguage()
  const router = useRouter()
  const config = pageConfigs[slug] ?? pageConfigs.tizim
  // Oraliq nazorat qatori → Imtihonlar ro'yxati, HEMIS'dagi shu nazorat tanlangan holda
  const oraliqHref = (item: unknown) => {
    const id = config.resource === "midterm-controls" ? recordId(item) : ""
    return id ? `/oqituvchi-kabineti/oraliq-nazorat?hemis=${encodeURIComponent(id)}` : null
  }
  const [search, setSearch] = useState("")
  const [filters, setFilters] = useState<Record<string, string>>({
    _education_year: String(academicYearStart()),
  })
  const queryParams = useMemo(() => {
    return Object.fromEntries(Object.entries(filters).filter(([, value]) => value.trim()))
  }, [filters])
  const { data, loading, error, refetch } = useApi(
    () => hemisApi.employeeData(config.resource, queryParams),
    [config.resource, queryParams._education_year, queryParams._semester, queryParams._group, queryParams._subject, queryParams._training_type, queryParams._curriculum]
  )

  const rows = useMemo(() => {
    let items = normalizeItems(data?.data)
    // LMS faqat Masofaviy ta'lim uchun — dars jadvali/ro'yxati resurslarida
    // o'qituvchining boshqa (kunduzgi/sirtqi) yuklamasidagi darslari
    // chiqmasligi kerak (xuddi Dars jadvali kalendarida qilingani kabi).
    if (config.resource === "lesson-schedule" || config.resource === "lesson-list") {
      items = items.filter((item) => isMasofaviyGroupName(String(asRecord(asRecord(item).group).name ?? "")))
    }
    const query = search.trim().toLowerCase()
    if (!query) return items
    return items.filter((item) =>
      config.fields.some((field) => itemValue(item, field.keys, t).toLowerCase().includes(query))
    )
  }, [config.fields, config.resource, data?.data, search, t])

  if (loading) return <Loading />
  if (error) return <ApiError message={error} onRetry={refetch} />

  return (
    <div className="flex flex-col gap-5 p-[30px]">
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <h1 className="text-[28px] font-medium" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
            {t(config.titleKey)}
          </h1>
          <p className="text-sm mt-1" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
            {t(config.descriptionKey)}
          </p>
        </div>
      </div>

      <div className="rounded-[10px] bg-white" style={{ border: "1px solid rgba(1,41,112,0.1)", boxShadow: "0px 0px 5px rgba(1,41,112,0.08)" }}>
        <div className="flex flex-nowrap items-center gap-1.5 p-3 overflow-x-auto" style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
          <div className="flex flex-nowrap shrink-0 gap-1.5">
            {config.actionKey && config.actionHref && (
              <Link href={config.actionHref} className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#0e58a8] px-2.5 py-1.5 text-xs font-medium text-white"
                style={{ fontFamily: "var(--font-poppins)" }}>
                <Plus className="h-3.5 w-3.5" />
                {t(config.actionKey)}
              </Link>
            )}
            {config.actionKey && !config.actionHref && (
              <button className="inline-flex items-center gap-1.5 rounded-[5px] bg-[#0e58a8] px-2.5 py-1.5 text-xs font-medium text-white"
                style={{ fontFamily: "var(--font-poppins)" }}>
                <Plus className="h-3.5 w-3.5" />
                {t(config.actionKey)}
              </button>
            )}
            <button className="inline-flex items-center gap-1.5 rounded-[5px] border border-[#d8e6f7] bg-white px-2.5 py-1.5 text-xs text-[#104475]"
              style={{ fontFamily: "var(--font-poppins)" }}>
              <Filter className="h-3.5 w-3.5" />
              {t("xodimSlug.page.filtersBtn")}
            </button>
          </div>
          <div className="flex flex-1 flex-nowrap gap-1.5 min-w-0">
            {config.filters.map((filter) => {
              const param = filterParam(filter)
              const filterLabel = t(FILTER_LABEL_KEYS[filter] ?? "") || filter
              if (param === "_education_year") {
                const start = academicYearStart()
                return (
                  <select
                    key={filter}
                    value={filters[param] ?? ""}
                    onChange={(event) => setFilters((current) => ({ ...current, [param]: event.target.value }))}
                    className="w-0 min-w-[90px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
                    style={{ fontFamily: "var(--font-poppins)" }}
                  >
                    <option value="">{t("xodimSlug.filter.educationYear")}</option>
                    {[start, start - 1, start - 2, start - 3].map((year) => (
                      <option key={year} value={year}>{year}-{year + 1}</option>
                    ))}
                  </select>
                )
              }
              if (param === "_semester") {
                return (
                  <select
                    key={filter}
                    value={filters[param] ?? ""}
                    onChange={(event) => setFilters((current) => ({ ...current, [param]: event.target.value }))}
                    className="w-0 min-w-[80px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
                    style={{ fontFamily: "var(--font-poppins)" }}
                  >
                    <option value="">{t("xodimSlug.filter.semester")}</option>
                    {Array.from({ length: 8 }, (_, index) => {
                      const semester = index + 1
                      return <option key={semester} value={10 + semester}>{t("xodimSlug.calendar.semesterOption", { n: semester })}</option>
                    })}
                  </select>
                )
              }
              if (param === "_curriculum") {
                const options = filterOptions(data, param, t)
                return (
                  <select
                    key={filter}
                    value={filters[param] ?? ""}
                    onChange={(event) => setFilters((current) => ({ ...current, [param]: event.target.value }))}
                    className="w-0 min-w-[100px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none"
                    style={{ fontFamily: "var(--font-poppins)" }}
                  >
                    <option value="">{t("xodimSlug.filter.curriculum")}</option>
                    {options.map((option) => (
                      <option key={option.value} value={option.value}>{option.label}</option>
                    ))}
                  </select>
                )
              }
              if (param) {
                return (
                  <input
                    key={filter}
                    value={filters[param] ?? ""}
                    onChange={(event) => setFilters((current) => ({ ...current, [param]: event.target.value }))}
                    placeholder={filterLabel}
                    className="w-0 min-w-[80px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#104475] outline-none placeholder:text-[#7293b9]"
                    style={{ fontFamily: "var(--font-poppins)" }}
                  />
                )
              }
              return (
                <div key={filter} className="w-0 min-w-[80px] flex-1 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-xs text-[#7293b9]"
                  style={{ fontFamily: "var(--font-poppins)" }}>
                  {filterLabel}
                </div>
              )
            })}
            <label className="flex w-0 min-w-[100px] flex-1 items-center gap-1.5 rounded-[5px] border border-[#d8e6f7] bg-white px-2 py-1.5 text-[#7293b9]">
              <Search className="h-3.5 w-3.5 shrink-0" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("xodimSlug.filter.search")}
                className="min-w-0 flex-1 bg-transparent text-xs text-[#104475] outline-none placeholder:text-[#7293b9]"
                style={{ fontFamily: "var(--font-poppins)" }}
              />
            </label>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr style={{ borderBottom: "1px solid rgba(1,41,112,0.08)" }}>
                <th className="px-4 py-2.5 text-left text-xs font-semibold whitespace-nowrap" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>#</th>
                {config.fields.map((field) => (
                  <th key={field.label} className="px-4 py-2.5 text-left text-xs font-semibold whitespace-nowrap" style={{ color: "#012970", fontFamily: "var(--font-poppins)" }}>
                    {t(FIELD_LABEL_KEYS[field.label] ?? "") || field.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.length ? (
                rows.map((item, index) => (
                  <tr key={index} className={`hover:bg-[#f6f9ff]${oraliqHref(item) ? " cursor-pointer" : ""}`}
                    onClick={oraliqHref(item) ? () => router.push(oraliqHref(item)!) : undefined}
                    style={{ borderBottom: "1px solid rgba(1,41,112,0.06)" }}>
                    <td className="px-4 py-2.5 text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>{index + 1}</td>
                    {config.fields.map((field) => {
                      const value = itemValue(item, field.keys, t)
                      if (config.resource === "subject-topics" && field.label === "Fanlar" && value !== "-") {
                        const record = asRecord(item)
                        const subjectName = itemValue(record.subject, ["name"], t)
                        const curriculumName = itemValue(record.curriculum, ["name", "code"], t)
                        const semesterName = itemValue(record.semester, ["name", "code"], t)
                        const href = `/oqituvchi-kabineti/fan-resurslari?subject=${encodeURIComponent(subjectName !== "-" ? subjectName : value)}&curriculum=${encodeURIComponent(curriculumName !== "-" ? curriculumName : "")}&semester=${encodeURIComponent(semesterName !== "-" ? semesterName : "")}`
                        return (
                          <td key={field.label} className="px-4 py-2.5 text-sm">
                            <Link href={href} className="font-medium hover:underline" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                              {value}
                            </Link>
                          </td>
                        )
                      }
                      if (oraliqHref(item) && field.label === "Fanlar" && value !== "-") {
                        return (
                          <td key={field.label} className="px-4 py-2.5 text-sm">
                            <Link href={oraliqHref(item)!} onClick={(e) => e.stopPropagation()}
                              className="font-medium hover:underline" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                              {value}
                            </Link>
                          </td>
                        )
                      }
                      if (config.resource === "attendance-journal" && field.label === "Fanlar" && value !== "-") {
                        const record = asRecord(item)
                        const groupId = recordId(record.group)
                        const groupName = itemValue(record.group, ["name"], t)
                        const subjectName = itemValue(record.subject, ["name"], t)
                        const trainingName = itemValue(record.trainingType, ["name"], t)
                        const query = new URLSearchParams()
                        if (groupId) query.set("group", groupId)
                        if (groupName !== "-") query.set("groupName", groupName)
                        if (subjectName !== "-") query.set("subject", subjectName)
                        if (trainingName !== "-") query.set("training", trainingName)
                        const href = `/oqituvchi-kabineti/davomat-jurnali?${query.toString()}`
                        return (
                          <td key={field.label} className="px-4 py-2.5 text-sm">
                            <Link href={href} className="font-medium hover:underline" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                              {value}
                            </Link>
                          </td>
                        )
                      }
                      if (config.resource === "grade-journal" && field.label === "Fanlar" && value !== "-") {
                        const record = asRecord(item)
                        const groupId = recordId(record.group)
                        const groupName = itemValue(record.group, ["name"], t)
                        const subjectName = itemValue(record.subject, ["name"], t)
                        const trainingName = itemValue(record.trainingType, ["name"], t)
                        const query = new URLSearchParams()
                        if (groupId) query.set("group", groupId)
                        if (groupName !== "-") query.set("groupName", groupName)
                        if (subjectName !== "-") query.set("subject", subjectName)
                        if (trainingName !== "-") query.set("training", trainingName)
                        const href = `/oqituvchi-kabineti/baholash-jurnali?${query.toString()}`
                        return (
                          <td key={field.label} className="px-4 py-2.5 text-sm">
                            <Link href={href} className="font-medium hover:underline" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                              {value}
                            </Link>
                          </td>
                        )
                      }
                      if (config.resource === "subject-tasks" && field.label === "Fanlar" && value !== "-") {
                        const record = asRecord(item)
                        const subjectId = recordId(record.subject)
                        const groupId = recordId(record.group)
                        const curriculumId = recordId(record.curriculum) || recordId(asRecord(record.curriculumSubject).curriculum) || recordId(asRecord(record.curriculumSubjectDetail).curriculum)
                        const trainingCode = itemValue(record.trainingType, ["code"], t)
                        const semesterCode = itemValue(record.semester, ["code"], t)
                        const eduYearCode = itemValue(record.educationYear, ["code"], t)
                        const maxBall = itemValue(record, ["max_ball"], t)
                        const query = new URLSearchParams()
                        if (subjectId) query.set("subject", subjectId)
                        if (groupId) query.set("group", groupId)
                        if (curriculumId) query.set("curriculum", curriculumId)
                        if (trainingCode !== "-") query.set("training", trainingCode)
                        if (semesterCode !== "-") query.set("semester", semesterCode)
                        if (eduYearCode !== "-") query.set("eduYear", eduYearCode)
                        if (maxBall !== "-") query.set("maxBall", maxBall)
                        query.set("name", value)
                        const href = `/oqituvchi-kabineti/fan-topshiriqlari?${query.toString()}`
                        return (
                          <td key={field.label} className="px-4 py-2.5 text-sm">
                            <Link href={href} className="font-medium hover:underline" style={{ color: "#0e58a8", fontFamily: "var(--font-poppins)" }}>
                              {value}
                            </Link>
                          </td>
                        )
                      }
                      if (field.label === "Mashg'ulotlar" && value !== "-") {
                        return (
                          <td key={field.label} className="px-4 py-2.5 text-sm">
                            <div className="flex flex-wrap gap-1.5">
                              {value.split(",").map((part) => part.trim()).filter(Boolean).map((part, partIndex) => (
                                <span
                                  key={partIndex}
                                  className="rounded-[4px] bg-[#28a745] px-2 py-0.5 text-xs font-medium text-white whitespace-nowrap"
                                  style={{ fontFamily: "var(--font-poppins)" }}
                                >
                                  {part}
                                </span>
                              ))}
                            </div>
                          </td>
                        )
                      }
                      return (
                        <td key={field.label} className="px-4 py-2.5 text-sm" style={{ color: "#104475", fontFamily: "var(--font-poppins)" }}>
                          {value}
                        </td>
                      )
                    })}
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={config.fields.length + 1} className="px-4 py-12 text-center text-sm" style={{ color: "#7293b9", fontFamily: "var(--font-poppins)" }}>
                    {t("xodimSlug.page.notFound")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

export default function EmployeeWorkspacePage() {
  const params = useParams()
  const slug = Array.isArray(params.slug) ? params.slug.join("/") : String(params.slug ?? "")
  if (slug === "dars-jadvali") return <DarsJadvaliCalendar />
  if (slug === "davomat-jurnali") return <DavomatJurnaliSelector />
  return <EmployeeGenericPage slug={slug} />
}
