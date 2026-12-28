import { tr } from "@/lib/i18n/translations"

const BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000"
const PUBLIC_BASE = process.env.NEXT_PUBLIC_PUBLIC_API_URL || BASE
const MEETING_BASE =
  process.env.NEXT_PUBLIC_MEETING_API_URL || "/api/meeting"

function getToken() {
  if (typeof window === "undefined") return null
  return localStorage.getItem("lms_token")
}

/** Platforma sessiyasi: "heartbeat" — hali tizimda (oxirgi faollik), "logout" —
    chiqish (sessiya yopiladi). Sahifa yopilayotganda ham yetib borsin deb
    keepalive; javob kutilmaydi, xato bo'lsa ham ish to'xtamaydi. */
export function pingSession(kind: "heartbeat" | "logout"): void {
  const token = getToken()
  if (!token) return
  void fetch(`${BASE}/api/auth/${kind}`, {
    method: "POST", headers: { Authorization: `Bearer ${token}` }, keepalive: true,
  }).catch(() => undefined)
}

/** Backend authMiddleware/login javobidagi kod — bloklangan "Bekor qilingan" talaba */
export const STUDENT_CANCELLED_CODE = "student_cancelled"

// Bir nechta so'rov bir vaqtda 401 olsa ham, HEMIS'ga faqat bitta refresh
// so'rovi yuborilishi uchun (parallel chaqiruvlar shu promise'ni bo'lishadi).
let refreshPromise: Promise<string | null> | null = null

function refreshHemisToken(expiredToken: string): Promise<string | null> {
  if (!refreshPromise) {
    refreshPromise = fetch(`${BASE}/api/hemis/refresh`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "ngrok-skip-browser-warning": "true" },
      body: JSON.stringify({ token: expiredToken }),
    })
      .then(async (res) => {
        if (!res.ok) return null
        const data = await res.json()
        return typeof data?.token === "string" ? data.token : null
      })
      .catch(() => null)
      .finally(() => {
        refreshPromise = null
      })
  }
  return refreshPromise
}

async function request<T>(path: string, options: RequestInit = {}, isRetry = false): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "ngrok-skip-browser-warning": "true",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })

  // Only attempt recovery on 401 if a session token already exists
  // (prevents this path from firing when wrong credentials are entered on the login page)
  if (res.status === 401 && typeof window !== "undefined" && localStorage.getItem("lms_token")) {
    // Token muddati tugagan bo'lishi mumkin — bazadagi saqlangan HEMIS
    // login-paroli bilan fon rejimida yangi token olishga urinamiz, shu
    // orqali foydalanuvchi qayta login-parol kiritmaydi.
    if (!isRetry && token) {
      const newToken = await refreshHemisToken(token)
      if (newToken) {
        localStorage.setItem("lms_token", newToken)
        return request<T>(path, options, true)
      }
    }
    localStorage.removeItem("lms_token")
    localStorage.removeItem("lms_role")
    window.location.href = "/login"
    throw new Error(tr("api.sessionExpired"))
  }

  const data = await res.json()
  // HEMIS'da "Bekor qilingan" va LMS'da bloklangan talaba — sessiya yopiladi,
  // "talabalar safidan chetlatilgansiz" oynasi ko'rsatiladi
  if (res.status === 403 && (data as { code?: string })?.code === STUDENT_CANCELLED_CODE && typeof window !== "undefined") {
    localStorage.removeItem("lms_token")
    localStorage.removeItem("lms_role")
    window.location.href = `/login/oauth/callback?error=${STUDENT_CANCELLED_CODE}`
    throw new Error(readApiMessage(data) || tr("common.error"))
  }
  if (!res.ok) {
    const error = new Error(readApiMessage(data) || tr("common.error")) as Error & {
      status?: number
      data?: unknown
    }
    error.status = res.status
    error.data = data
    throw error
  }
  return data
}

// HEMIS API — Express backend orqali (localhost:5000)
const hemisGet  = <T>(path: string) => get<T>(path)
const hemisPost = <T>(path: string, body: unknown) => post<T>(path, body)

const get = <T>(path: string) => request<T>(path)
const post = <T>(path: string, body: unknown) =>
  request<T>(path, { method: "POST", body: JSON.stringify(body) })
const put = <T>(path: string, body: unknown) =>
  request<T>(path, { method: "PUT", body: JSON.stringify(body) })
const patch = <T>(path: string, body?: unknown) =>
  request<T>(path, {
    method: "PATCH",
    body: body ? JSON.stringify(body) : undefined,
  })
const del = <T>(path: string) => request<T>(path, { method: "DELETE" })

/** Faylni Blob sifatida olish (token bilan) — 404 bo'lsa null */
async function getBlob(path: string): Promise<Blob | null> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    headers: {
      "ngrok-skip-browser-warning": "true",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  if (res.status === 404) return null
  if (!res.ok) throw new Error(tr("common.error"))
  return res.blob()
}

async function rawUpload<T>(path: string, file: File): Promise<T> {
  const token = getToken()
  const res = await fetch(`${BASE}${path}`, {
    method: "POST",
    body: file,
    headers: {
      "Content-Type": file.type || "application/octet-stream",
      "ngrok-skip-browser-warning": "true",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  const data = await res.json()
  if (!res.ok) throw new Error(readApiMessage(data) || tr("api.uploadError"))
  return data
}

/** Fayl yuklash, foiz progress bilan (XMLHttpRequest orqali — fetch upload progressni qo'llamaydi) */
function rawUploadWithProgress<T>(path: string, file: File, onProgress: (percent: number) => void): Promise<T> {
  const token = getToken()
  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open("POST", `${BASE}${path}`)
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream")
    xhr.setRequestHeader("ngrok-skip-browser-warning", "true")
    if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`)

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100))
    }

    xhr.onload = () => {
      let data: unknown = null
      try { data = JSON.parse(xhr.responseText) } catch {}
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(data as T)
      } else {
        reject(new Error(readApiMessage(data) || tr("api.uploadError")))
      }
    }
    xhr.onerror = () => reject(new Error(tr("api.uploadError")))
    xhr.send(file)
  })
}

async function meetingRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getToken()
  const res = await fetch(`${MEETING_BASE}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      "ngrok-skip-browser-warning": "true",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  })
  const text = await res.text()
  let data: unknown = null

  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }

  if (!res.ok) throw new Error(readApiMessage(data) || tr("api.meetingError"))
  return data as T
}

const meetingGet = <T>(path: string) => meetingRequest<T>(path)
const meetingPost = <T>(path: string, body?: unknown) =>
  meetingRequest<T>(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  })

async function meetingUpload<T>(path: string, blob: Blob, filename: string): Promise<T> {
  const token = getToken()
  const url = `${MEETING_BASE}${path}${path.includes("?") ? "&" : "?"}filename=${encodeURIComponent(filename)}`
  const res = await fetch(url, {
    method: "POST",
    body: blob,
    headers: {
      "Content-Type": blob.type || "application/octet-stream",
      "ngrok-skip-browser-warning": "true",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  })
  const text = await res.text()
  let data: unknown = null
  if (text) {
    try {
      data = JSON.parse(text)
    } catch {
      data = text
    }
  }
  if (!res.ok) throw new Error(readApiMessage(data) || tr("api.recordingUploadError"))
  return data as T
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {}
}

function asArray(value: unknown): unknown[] | null {
  return Array.isArray(value) ? value : null
}

function textValue(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value === "string" && value.trim()) return value.trim()
    if (typeof value === "number" && Number.isFinite(value)) return String(value)
    if (!value || typeof value !== "object" || Array.isArray(value)) continue

    const record = asRecord(value)
    const nested = textValue(
      record.fullName,
      record.full_name,
      record.name,
      record.title,
      record.username
    )
    if (nested) return nested
  }
  return undefined
}

function numberValue(...values: unknown[]): number | undefined {
  for (const value of values) {
    if (typeof value === "number" && Number.isFinite(value)) return value
    if (typeof value === "string") {
      const parsed = Number(value)
      if (Number.isFinite(parsed)) return parsed
    }
  }
  return undefined
}

function readApiMessage(value: unknown): string | undefined {
  const record = asRecord(value)
  const message = textValue(record.message, record.error, record.detail)
  const details = asArray(record.details)
    ?.map((item) => textValue(item))
    .filter(Boolean)
    .slice(0, 3)
    .join("; ")
  return details ? `${message || "Xatolik yuz berdi"}: ${details}` : message
}

function unwrapData(value: unknown): unknown {
  const record = asRecord(value)
  return "data" in record ? record.data : value
}

function formatDateValue(...values: unknown[]): string {
  const rawNumber = numberValue(...values)
  const rawText = textValue(...values)
  const raw = rawNumber ?? rawText
  if (!raw) return "-"

  const date =
    typeof raw === "number"
      ? new Date(raw < 1_000_000_000_000 ? raw * 1000 : raw)
      : new Date(raw)

  if (Number.isNaN(date.getTime())) return String(raw)
  return date.toISOString().slice(0, 10)
}

function formatTimeValue(...values: unknown[]): string {
  const rawNumber = numberValue(...values)
  const rawText = textValue(...values)
  const raw = rawNumber ?? rawText
  if (!raw) return "-"

  const date =
    typeof raw === "number"
      ? new Date(raw < 1_000_000_000_000 ? raw * 1000 : raw)
      : new Date(raw)

  if (Number.isNaN(date.getTime())) return String(raw)
  return date.toLocaleTimeString("uz-UZ", {
    hour: "2-digit",
    minute: "2-digit",
  })
}

function normalizeDuration(...values: unknown[]): string {
  const rawNumber = numberValue(...values)
  const rawText = textValue(...values)
  if (rawNumber !== undefined) return `${rawNumber} daqiqa`
  return rawText || "60 daqiqa"
}

function normalizeDurationFromRange(startValue: unknown, endValue: unknown) {
  const startRaw = textValue(startValue)
  const endRaw = textValue(endValue)
  if (!startRaw || !endRaw) return undefined

  const start = new Date(startRaw)
  const end = new Date(endRaw)
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return undefined
  }

  const minutes = Math.max(0, Math.round((end.getTime() - start.getTime()) / 60000))
  return `${minutes} daqiqa`
}

function combineArrays(...values: unknown[]) {
  const items = values.flatMap((value) => asArray(value) ?? [])
  return items.length ? items : null
}

function normalizeMeeting(value: unknown, index = 0): Meeting {
  const raw = asRecord(value)
  const settings = asRecord(raw.settings)
  const permissions = asRecord(raw.permissions)
  const groupIds = asArray(raw.groupIds)
  const groupNames = asArray(raw.groupNames)?.map(n => textValue(n)).filter(Boolean) as string[] | undefined
  const startsAt =
    raw.startTime ?? raw.startsAt ?? raw.startAt ?? raw.scheduledAt ?? raw.start_time
  const endsAt = raw.endTime ?? raw.endsAt ?? raw.endAt ?? raw.end_time
  const participantArray = asArray(raw.participants)
  const participantCount =
    numberValue(
      raw.participants,
      raw.participantsCount,
      raw.participantCount,
      raw.attendeesCount,
      raw.membersCount
    ) ??
    participantArray?.length ??
    0
  const rawStatus = (textValue(raw.status, raw.state) || "scheduled").toLowerCase()
  const doneStatuses = new Set([
    "done",
    "ended",
    "completed",
    "finished",
    "cancelled",
  ])
  const normalizedDuration =
    normalizeDurationFromRange(startsAt, endsAt) ??
    normalizeDuration(
      raw.duration,
      raw.durationMinutes,
      settings.duration,
      settings.durationMinutes
    )

  return {
    id: textValue(raw.id, raw._id, raw.meetingId, raw.uuid) || `meeting-${index}`,
    title: textValue(raw.title, raw.name, raw.topic) || "Meeting",
    subject:
      textValue(raw.subject, raw.course, raw.lesson, raw.description) || "",
    subjectName: textValue(raw.subjectName, raw.subject_name) || "",
    host:
      textValue(
        raw.host,
        raw.hostName,
        raw.teacher,
        raw.teacherName,
        raw.createdBy,
        raw.createdByUserId,
        raw.owner,
        raw.user
      ) || "",
    date: formatDateValue(raw.date, raw.meetingDate, startsAt),
    time: formatTimeValue(raw.time, raw.startTime, startsAt),
    duration: normalizedDuration,
    participants: participantCount,
    // externalUrl — mavzudagi "Havola qo'shish" bilan sana belgilab qo'shilgan Zoom/Meet havolasi
    link: textValue(raw.link, raw.url, raw.joinUrl, raw.meetingUrl, raw.externalUrl) || "#",
    status: doneStatuses.has(rawStatus) ? "done" : "upcoming",
    description: textValue(raw.description),
    startTime: textValue(raw.startTime, startsAt),
    endTime: textValue(raw.endTime, endsAt),
    groupIds: groupIds?.map((item) => numberValue(item) ?? item) ?? [],
    groupNames: groupNames ?? [],
    settings,
    permissions,
    canJoinNow: Boolean(raw.canJoinNow),
    rawStatus,
    contentId: numberValue(raw.contentId) ?? null,
    zoom: raw.zoom && typeof raw.zoom === "object" ? (() => {
      const z = asRecord(raw.zoom)
      return {
        status: (textValue(z.status) || "pending") as ZoomMeetingInfo["status"],
        meetingId: textValue(z.meetingId) || null,
        joinUrl: textValue(z.joinUrl) || null,
        startUrl: textValue(z.startUrl) || null,
        password: textValue(z.password) || null,
        errorMessage: textValue(z.errorMessage) || null,
      }
    })() : null,
    googleMeet: raw.googleMeet && typeof raw.googleMeet === "object" ? (() => {
      const g = asRecord(raw.googleMeet)
      return {
        status: (textValue(g.status) || "pending") as GoogleMeetInfo["status"],
        meetingUri: textValue(g.meetingUri) || null,
        meetingCode: textValue(g.meetingCode) || null,
        errorMessage: textValue(g.errorMessage) || null,
      }
    })() : null,
  }
}

function normalizeMeetingGroups(payload: unknown): {
  upcoming: Meeting[]
  past: Meeting[]
} {
  const body = unwrapData(payload)
  const record = asRecord(body)
  const upcomingRaw = combineArrays(record.upcoming, record.scheduled, record.live)
  const pastRaw = combineArrays(
    record.past,
    record.done,
    record.completed,
    record.ended,
    record.cancelled
  )

  if (upcomingRaw || pastRaw) {
    return {
      upcoming: (upcomingRaw || []).map((item, index) =>
        normalizeMeeting(item, index)
      ),
      past: (pastRaw || []).map((item, index) => normalizeMeeting(item, index)),
    }
  }

  const items =
    asArray(body) ||
    asArray(record.items) ||
    asArray(record.meetings) ||
    asArray(record.rows) ||
    []
  const meetings = items.map((item, index) => normalizeMeeting(item, index))

  return {
    upcoming: meetings.filter((meeting) => meeting.status !== "done"),
    past: meetings.filter((meeting) => meeting.status === "done"),
  }
}

function meetingItemResponse(payload: unknown): ItemRes<Meeting> {
  return { success: true, data: normalizeMeeting(unwrapData(payload)) }
}

function recordingFileUrl(id: string): string {
  const token = getToken()
  return `${MEETING_BASE}/api/meetings/recordings/${id}/file${token ? `?token=${encodeURIComponent(token)}` : ""}`
}

function normalizeRecording(value: unknown): MeetingRecording {
  const raw = asRecord(value)
  const groupIds = asArray(raw.groupIds)
  const groupNames = asArray(raw.groupNames)?.map(n => textValue(n)).filter(Boolean) as string[] | undefined
  const id = textValue(raw.id) || ""

  return {
    id,
    meetingId: textValue(raw.meetingId) || "",
    title: textValue(raw.title) || "Dars",
    subjectName: textValue(raw.subjectName, raw.subject_name) || "",
    groupIds: groupIds?.map((item) => numberValue(item) ?? 0) ?? [],
    groupNames: groupNames ?? [],
    date: formatDateValue(raw.startTime, raw.createdAt),
    time: formatTimeValue(raw.startTime, raw.createdAt),
    fileUrl: id ? recordingFileUrl(id) : "",
    createdAt: textValue(raw.createdAt) || "",
  }
}

function recordingsResponse(payload: unknown): ListRes<MeetingRecording> {
  const body = unwrapData(payload)
  const items = asArray(body) || []
  return { success: true, data: items.map(normalizeRecording) }
}

function joinTokenResponse(payload: unknown): ItemRes<JoinTokenResponse> {
  const body = unwrapData(payload)
  const record = asRecord(body)
  const meeting = "meeting" in record ? normalizeMeeting(record.meeting) : undefined
  const permissions = asRecord(record.permissions)

  return {
    success: true,
    data: {
      token: textValue(record.token, record.joinToken, record.accessToken) || "",
      meeting,
      permissions,
      meetingId: textValue(record.meetingId, record.id, meeting?.id),
      expiresIn: textValue(record.expiresIn),
      expiresAt: textValue(record.expiresAt, record.expireAt, record.expires_at),
      socketUrl: textValue(record.socketUrl, record.wsUrl, record.realtimeUrl),
      raw: body,
    },
  }
}

/* ── Auth ───────────────────────────────────────────────────────── */
export const authApi = {
  login: (username: string, password: string) =>
    post<{ success: boolean; token: string; user: User }>("/api/auth/login", {
      username,
      password,
    }),
  me: () => get<{ success: boolean; user: User }>("/api/auth/me"),
  /** Joriy foydalanuvchining so'nggi 50 ta kirishi ("Kirish tarixi") */
  loginHistory: () =>
    get<{ success: boolean; data: { loginAt: string; ip: string | null; userAgent: string | null }[] }>("/api/auth/login-history"),
}

/* ── Users ──────────────────────────────────────────────────────── */
export const usersApi = {
  getAdmins: () => get<ListRes<User>>("/api/users/admins"),
  createAdmin: (body: Partial<User>) =>
    post<ItemRes<User>>("/api/users/admins", body),
  updateAdmin: (id: string, body: Partial<User>) =>
    put<ItemRes<User>>(`/api/users/admins/${id}`, body),
  deleteAdmin: (id: string) => del<MsgRes>(`/api/users/admins/${id}`),

  getModerators: () => get<ListRes<User>>("/api/users/moderators"),
  createModerator: (body: Partial<User>) =>
    post<ItemRes<User>>("/api/users/moderators", body),
  updateModerator: (id: string, body: Partial<User>) =>
    put<ItemRes<User>>(`/api/users/moderators/${id}`, body),
  deleteModerator: (id: string) => del<MsgRes>(`/api/users/moderators/${id}`),

  getSellers: () => get<ListRes<User>>("/api/users/sellers"),
  createSeller: (body: Partial<User>) =>
    post<ItemRes<User>>("/api/users/sellers", body),
  updateSeller: (id: string, body: Partial<User>) =>
    put<ItemRes<User>>(`/api/users/sellers/${id}`, body),
  deleteSeller: (id: string) => del<MsgRes>(`/api/users/sellers/${id}`),

  getMasters: () => get<ListRes<User>>("/api/users/masters"),
  createMaster: (body: Partial<User>) =>
    post<ItemRes<User>>("/api/users/masters", body),
  updateMaster: (id: string, body: Partial<User>) =>
    put<ItemRes<User>>(`/api/users/masters/${id}`, body),
  deleteMaster: (id: string) => del<MsgRes>(`/api/users/masters/${id}`),
}

/* ── Groups ─────────────────────────────────────────────────────── */
export const groupsApi = {
  getAll: () => get<ListRes<Group>>("/api/groups"),
  create: (body: Partial<Group>) => post<ItemRes<Group>>("/api/groups", body),
  update: (id: string, body: Partial<Group>) =>
    put<ItemRes<Group>>(`/api/groups/${id}`, body),
  remove: (id: string) => del<MsgRes>(`/api/groups/${id}`),
}

/* ── Exams ──────────────────────────────────────────────────────── */
export const examsApi = {
  getAll: () => get<ListRes<Exam>>("/api/exams"),
  create: (body: Partial<Exam>) => post<ItemRes<Exam>>("/api/exams", body),
  update: (id: string, body: Partial<Exam>) =>
    put<ItemRes<Exam>>(`/api/exams/${id}`, body),
  remove: (id: string) => del<MsgRes>(`/api/exams/${id}`),
}

/* ── Finance ────────────────────────────────────────────────────── */
export const financeApi = {
  getAll: () =>
    get<
      ListRes<Payment> & {
        stats: { total: number; paid: number; debt: number }
      }
    >("/api/finance"),
  create: (body: Partial<Payment>) =>
    post<ItemRes<Payment>>("/api/finance", body),
  pay: (id: string, amount: number) =>
    patch<ItemRes<Payment>>(`/api/finance/${id}/pay`, { amount }),
  update: (id: string, body: Partial<Payment>) =>
    put<ItemRes<Payment>>(`/api/finance/${id}`, body),
  remove: (id: string) => del<MsgRes>(`/api/finance/${id}`),
}

/* ── Documents ──────────────────────────────────────────────────── */
export const documentsApi = {
  getAll: () => get<ListRes<Doc>>("/api/documents"),
  create: (body: Partial<Doc>) => post<ItemRes<Doc>>("/api/documents", body),
  download: (id: string) =>
    patch<ItemRes<Doc>>(`/api/documents/${id}/download`),
  update: (id: string, body: Partial<Doc>) =>
    put<ItemRes<Doc>>(`/api/documents/${id}`, body),
  remove: (id: string) => del<MsgRes>(`/api/documents/${id}`),
}

/* ── Meetings ───────────────────────────────────────────────────── */
async function getStudentMeetings() {
  const res = await meetingGet<unknown>("/api/meetings/my")
  return { success: true, data: normalizeMeetingGroups(res) }
}

async function getMeetingJoinToken(id: string) {
  const res = await meetingPost<unknown>(`/api/meetings/${id}/join-token`)
  return joinTokenResponse(res)
}

export const meetingsApi = {
  health: () => meetingGet<SuccessEnvelope<{ status?: string }>>("/health"),
  getStudentMeetings,
  getAll: getStudentMeetings,
  getOne: async (id: string) => {
    const res = await meetingGet<unknown>(`/api/meetings/${id}`)
    return meetingItemResponse(res)
  },
  create: async (body: CreateMeetingRequest | Partial<Meeting>) => {
    const res = await meetingPost<unknown>("/api/meetings", body)
    return meetingItemResponse(res)
  },
  start: async (id: string) => {
    const res = await meetingPost<unknown>(`/api/meetings/${id}/start`)
    return meetingItemResponse(res)
  },
  end: async (id: string) => {
    const res = await meetingPost<unknown>(`/api/meetings/${id}/end`)
    return meetingItemResponse(res)
  },
  retryZoom: (id: string) =>
    meetingPost<{ success: boolean; message: string; data: ZoomMeetingInfo }>(`/api/meetings/${id}/zoom/retry`),
  retryGoogleMeet: (id: string) =>
    meetingPost<{ success: boolean; message: string; data: GoogleMeetInfo }>(`/api/meetings/${id}/google-meet/retry`),
  studentJoinToken: getMeetingJoinToken,
  joinToken: getMeetingJoinToken,
  facePing: (id: string, body: { visible: boolean; intervalSeconds: number }) =>
    meetingPost<{ success: boolean }>(`/api/meetings/${id}/face-ping`, body),
  attendance: (id: string) =>
    meetingGet<SuccessEnvelope<AttendanceSummary[] | AttendanceSummary>>(
      `/api/meetings/${id}/attendance`
    ),
  remove: (id: string) =>
    meetingRequest<{ success: boolean; message: string }>(`/api/meetings/${id}`, { method: "DELETE" }),

  syncAttendance: () =>
    meetingPost<SuccessEnvelope<{ queued?: number }>>(
      "/api/internal/attendance/sync"
    ),
  devUsers: () => meetingGet<SuccessEnvelope<unknown[]>>("/api/dev/users"),
  devToken: (body: { userId?: string; role?: string; username?: string }) =>
    meetingPost<SuccessEnvelope<{ token: string }>>("/api/dev/token", body),

  recordings: async (meetingId: string) => {
    const res = await meetingGet<unknown>(`/api/meetings/${meetingId}/recordings`)
    return recordingsResponse(res)
  },
  myRecordings: async () => {
    const res = await meetingGet<unknown>("/api/meetings/recordings/mine")
    return recordingsResponse(res)
  },
  recordingsBySubject: (subject: string) =>
    meetingGet<{ success: boolean; data: SubjectRecording[] }>(
      `/api/meetings/recordings/by-subject?subject=${encodeURIComponent(subject)}`
    ),
  uploadRecording: (meetingId: string, blob: Blob, filename: string) =>
    meetingUpload<SuccessEnvelope<unknown>>(`/api/meetings/${meetingId}/recordings`, blob, filename),
  recordingFileUrl,
}

/* ── Notifications ──────────────────────────────────────────────── */
export const notificationsApi = {
  getAll: () => get<ListRes<Notif> & { unread: number }>("/api/notifications"),
  markRead: (id: string) =>
    patch<ItemRes<Notif>>(`/api/notifications/${id}/read`),
  markAllRead: () => patch<MsgRes>("/api/notifications/read-all"),
  remove: (id: string) => del<MsgRes>(`/api/notifications/${id}`),
}

/* ── Board ──────────────────────────────────────────────────────── */
export const boardApi = {
  getAll: () => get<ListRes<BoardPost>>("/api/board"),
  create: (body: Partial<BoardPost>) =>
    post<ItemRes<BoardPost>>("/api/board", body),
  pin: (id: string) => patch<ItemRes<BoardPost>>(`/api/board/${id}/pin`),
  update: (id: string, body: Partial<BoardPost>) =>
    put<ItemRes<BoardPost>>(`/api/board/${id}`, body),
  remove: (id: string) => del<MsgRes>(`/api/board/${id}`),
}

/* ── Shared Types ───────────────────────────────────────────────── */
export type ListRes<T> = { success: boolean; data: T[] }
export type ItemRes<T> = { success: boolean; data: T }
export type MsgRes = { success: boolean; message: string }
export type SuccessEnvelope<T = unknown> = {
  success: boolean
  data: T
  message?: string
}
export type ErrorEnvelope = {
  success: false
  message: string
  error?: string
}

export interface User {
  id: string
  fullName: string
  username: string
  phone: string
  role: string
  status: "active" | "inactive"
  createdAt: string
}
export interface Group {
  id: string
  name: string
  course: number
  direction: string
  students: number
  tutor: string
  status: "active" | "inactive"
  createdAt: string
}
export interface Exam {
  id: string
  subject: string
  group: string
  date: string
  time: string
  duration: string
  room: string
  teacher: string
  type: "Yozma" | "Og'zaki" | "Test"
  status: "scheduled" | "ongoing" | "completed" | "cancelled"
  createdAt: string
}
export interface Payment {
  id: string
  student: string
  group: string
  semester: number
  total: number
  paid: number
  dueDate: string
  status: "paid" | "pending" | "overdue" | "partial"
  createdAt: string
}
export interface Doc {
  id: string
  title: string
  category: string
  type: "pdf" | "word" | "excel" | "image" | "other"
  size: string
  author: string
  date: string
  downloads: number
}
export interface ZoomMeetingInfo {
  status: "pending" | "created" | "failed"
  meetingId: string | null
  joinUrl: string | null
  startUrl: string | null
  password: string | null
  errorMessage: string | null
}
export interface GoogleMeetInfo {
  status: "pending" | "created" | "failed"
  meetingUri: string | null
  meetingCode: string | null
  errorMessage: string | null
}
export interface Meeting {
  id: string
  title: string
  subject: string
  subjectName?: string
  host: string
  date: string
  time: string
  duration: string
  participants: number
  link: string
  status: "upcoming" | "done"
  description?: string
  startTime?: string
  endTime?: string
  groupIds?: unknown[]
  groupNames?: string[]
  settings?: Record<string, unknown>
  permissions?: Record<string, unknown>
  canJoinNow?: boolean
  rawStatus?: string
  zoom?: ZoomMeetingInfo | null
  googleMeet?: GoogleMeetInfo | null
  /** Mavzudagi havola qatori (sana bilan qo'shilgan Zoom/Meet havolasi) */
  contentId?: number | null
}
export interface MeetingSettings {
  allowCamera?: boolean
  allowMicrophone?: boolean
  allowScreenShare?: boolean
  allowChat?: boolean
  [key: string]: unknown
}
export interface CreateMeetingRequest {
  title: string
  description?: string
  subjectName?: string
  startTime: string
  endTime: string
  groupIds: Array<number | string>
  settings?: MeetingSettings
  createZoomMeeting?: boolean
  createGoogleMeetMeeting?: boolean
  /** Dars tashqi havola orqali o'tadi (Zoom/Meet) — talabalar shu havoladan kiradi */
  externalUrl?: string
  /** Havolani yaratgan mavzu qatori — havola o'chirilsa dars ham o'chadi */
  contentId?: number
  [key: string]: unknown
}
export interface MeetingRecording {
  id: string
  meetingId: string
  title: string
  subjectName: string
  groupIds: number[]
  groupNames: string[]
  date: string
  time: string
  fileUrl: string
  createdAt: string
}

export interface SubjectRecording {
  id: string
  meetingId: string
  title: string
  subjectName: string
  groupIds: number[]
  groupNames: string[]
  startTime: string
  fileUrl: string
  originalName: string
  mimeType: string
  createdAt: string
}
export interface MeetingPermissions extends MeetingSettings {
  canManageMeeting?: boolean
}
export interface AttendanceSession {
  id?: string
  sessionId?: number
  joinedAt?: string
  leftAt?: string | null
  totalSeconds?: number
  totalMinutes?: number
  totalDurationLabel?: string
  status?: string
  durationSeconds?: number
  durationMinutes?: number
  [key: string]: unknown
}
export interface AttendanceSummary {
  attendanceId?: number
  meetingId?: number
  userId?: number
  groupId?: number | null
  studentId?: string
  fullName?: string
  firstName?: string
  lastName?: string
  firstJoinedAt?: string | null
  lastLeftAt?: string | null
  totalSeconds?: number
  totalMinutes?: number
  totalDurationLabel?: string
  sessionCount?: number
  currentlyInMeeting?: boolean
  isPresent?: boolean
  syncedToMainBackend?: boolean
  totalDurationSeconds?: number
  totalDurationMinutes?: number
  sessions?: AttendanceSession[]
  [key: string]: unknown
}
export interface JoinTokenResponse {
  token: string
  meeting?: Meeting
  permissions?: MeetingPermissions | Record<string, unknown>
  meetingId?: string
  expiresIn?: string
  expiresAt?: string
  socketUrl?: string
  raw?: unknown
  [key: string]: unknown
}
export interface Notif {
  id: string
  type: "system" | "teacher" | "schedule" | "reminder" | "support"
  /** O'zbekcha matn — i18nKey tarjimasi bo'lmasa shu ko'rsatiladi */
  title: string
  body: string
  /** ISO vaqt */
  time: string
  read: boolean
  /** Bosilganda o'tiladigan sahifa */
  link?: string | null
  /** Lug'at kaliti: notif.<key>.title / notif.<key>.body */
  i18nKey?: string | null
  i18nParams?: Record<string, string | number> | null
}
export interface BoardPost {
  id: string
  title: string
  body: string
  tag: string
  date: string
  pinned: boolean
  author: string
}
/* ── Face ID API ─────────────────────────────────────────────────── */
export interface FaceStatus {
  registered: boolean
  confirmed?: boolean
  registeredAt?: number
  hasPendingRequest?: boolean
  hasApprovedRequest?: boolean
  adminRequestedReregister?: boolean
}
export type FacePracticeIssue = "camera" | "not_registered" | "not_verified" | "mismatch" | "multi_face" | "no_face" | "fullscreen" | "tab_blur"
export interface FacePracticeStatus {
  passed: boolean
  lastPassedAt: number | null
  lastAt: number | null
  runs: number
}
export interface StudentFaceRow {
  hemisId: number
  fullName: string
  studentIdNumber: string | null
  faceRegistered: boolean
  faceRegisteredAt: string | null
  adminRequestPending: boolean
}
/** HEMIS'da "Bekor qilingan" masofaviy talaba va uning LMS'dagi bloki */
/** O'qituvchi yordamchisi (AI agent) javobi */
export interface AssistantAnswer {
  reply: string
  /** Tegishli sahifa manzili (tugma bilan ochiladi) yoki null */
  page: string | null
  pageTitle: string | null
  /** true — o'qituvchi ochishni so'ragan: sahifa darhol ochiladi */
  openNow: boolean
  /** Yuklab olinadigan fayl (tuzilgan test .txt, topshiriq .pdf) */
  file?: { name: string; mime: string; base64: string } | null
}

export const assistantApi = {
  status: () =>
    get<{ success: boolean; enabled: boolean; ready?: boolean; reason?: string | null; model?: string }>("/api/assistant/status"),
  chat: (body: { messages: { role: "user" | "assistant"; content: string }[]; page: string; lastPage: string | null; lang: string }) =>
    post<{ success: boolean; data: AssistantAnswer }>("/api/assistant/chat", body),
}

/** Mikrofondan yozilgan ovozni serverda matnga aylantiradi (nutq tanish ishlamaydigan qurilmalar uchun) */
export async function assistantTranscribe(audio: Blob, lang: string): Promise<string> {
  const token = getToken()
  const res = await fetch(`${BASE}/api/assistant/transcribe?lang=${encodeURIComponent(lang)}`, {
    method: "POST",
    headers: { "Content-Type": audio.type || "application/octet-stream", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: audio,
  })
  const data = await res.json().catch(() => null) as { success?: boolean; text?: string; message?: string } | null
  if (!res.ok || !data?.success) throw new Error(data?.message || tr("assistant.micFailed"))
  return (data.text ?? "").trim()
}

/**
 * Yordamchiga savol — javob oqim bilan (so'zma-so'z) keladi: model serverda
 * protsessorda sekin yozadi, o'qituvchi kutib o'tirmasin.
 * onDelta — model yozgan navbatdagi bo'lak; natija — yakuniy (tozalangan) javob.
 */
export async function assistantStream(
  body: { messages: { role: "user" | "assistant"; content: string }[]; page: string; lastPage: string | null; lang: string },
  onDelta: (text: string) => void,
): Promise<AssistantAnswer> {
  const token = getToken()
  const res = await fetch(`${BASE}/api/assistant/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ ...body, stream: true }),
  })
  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null) as { message?: string } | null
    throw new Error(data?.message || tr("assistant.error"))
  }
  const reader = res.body.getReader()
  const decoder = new TextDecoder()
  let buffer = ""
  let answer: AssistantAnswer | null = null
  for (;;) {
    const { value, done } = await reader.read()
    if (done) break
    buffer += decoder.decode(value, { stream: true })
    let nl: number
    while ((nl = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, nl).trim()
      buffer = buffer.slice(nl + 1)
      if (!line) continue
      let event: { type?: string; text?: string; message?: string } & Partial<AssistantAnswer>
      try { event = JSON.parse(line) } catch { continue }
      if (event.type === "delta" && event.text) onDelta(event.text)
      else if (event.type === "error") throw new Error(event.message || tr("assistant.error"))
      else if (event.type === "done") {
        answer = { reply: event.reply ?? "", page: event.page ?? null, pageTitle: event.pageTitle ?? null, openNow: event.openNow === true, file: event.file ?? null }
      }
    }
  }
  if (!answer) throw new Error(tr("assistant.error"))
  return answer
}

/** Maxsus ehtiyojli talaba uchun test moslamalari (admin belgilaydi) */
export interface AssistantAccessRow {
  teacherUserId: number
  fullName: string
  department: string | null
  createdByName: string | null
  createdAt: string
}

export interface AssistantAccessCandidate {
  teacherUserId: number
  fullName: string
  department: string | null
  position: string | null
  granted: boolean
}

export interface AccessibilityProfile {
  enabled: boolean
  /** Test vaqti foizi: 200 = ikki barobar */
  timePercent: number
  skipFace: boolean
  noTabLimit: boolean
}

export interface AccessibilityStudentRow {
  studentUserId: number
  fullName: string
  studentIdNumber: string | null
  groupName: string | null
  timePercent: number
  skipFace: boolean
  noTabLimit: boolean
  note: string | null
  createdByName: string | null
  createdAt: string
}

export interface AccessibilityCandidate {
  studentUserId: number
  fullName: string
  studentIdNumber: string | null
  groupName: string | null
  marked: boolean
}

export interface CancelledStudentRow {
  studentIdNumber: string
  hemisId: number | null
  fullName: string
  groupName: string | null
  department: string | null
  specialty: string | null
  levelName: string | null
  educationFormName: string | null
  paymentForm: string | null
  statusName: string | null
  hemisUpdatedAt: string | null
  blocked: boolean
  blockSource: "auto" | "admin"
  blockChangedByName: string | null
  blockChangedAt: string | null
  decreeNumber: string | null
  decreeDate: string | null
  note: string | null
  firstSeenAt: string
}
export interface CancelledStudentsResponse {
  success: boolean
  students: CancelledStudentRow[]
  total: number
  blocked: number
  lastSyncedAt: string | null
}
export interface ReRegRequest {
  id: string
  username: string
  reason: string
  status: "pending" | "approved" | "rejected"
  adminNote: string
  createdAt: number
  reviewedAt?: number
}

export const faceApi = {
  status: () =>
    get<{ success: boolean } & FaceStatus>("/api/face/status"),
  register: (descriptors: number[][]) =>
    post<{ success: boolean; message: string }>("/api/face/register", { descriptors }),
  verify: (descriptor: number[]) =>
    post<{ success: boolean; verified: boolean; confidence?: number; distance?: number; reason?: string; message?: string }>("/api/face/verify", { descriptor }),
  requestReRegister: (reason: string) =>
    post<{ success: boolean; message: string }>("/api/face/re-register-request", { reason }),
  getRequests: () =>
    get<{ success: boolean; data: ReRegRequest[] }>("/api/face/requests"),
  reviewRequest: (id: string, action: "approve" | "reject", adminNote?: string) =>
    put<{ success: boolean; message: string }>(`/api/face/requests/${id}`, { action, adminNote }),
  /** "Yuzni sinab ko'rish" (oraliqdan oldingi demo test) holati */
  practiceStatus: () =>
    get<{ success: boolean; data: FacePracticeStatus }>("/api/face/practice"),
  savePractice: (result: { passed: boolean; violations: number; maxViolations: number; confidence: number | null; issues: FacePracticeIssue[] }) =>
    post<{ success: boolean; data: FacePracticeStatus & { passedNow: boolean } }>("/api/face/practice", result),
}

// Builds an authenticated download URL by passing the JWT token as a query param
// (browser <a href> can't set Authorization headers, so we use ?token=)
export function hemisDownloadUrl(fileUrl?: string, filename?: string): string {
  if (!fileUrl) return "#"
  const token = getToken() ?? ""
  const params = new URLSearchParams({ url: fileUrl, token })
  if (filename) params.set("filename", filename)
  return `${BASE}/api/hemis/download?${params.toString()}`
}

// Bir nechta faylni bitta zip arxiv qilib yuklab olish uchun link yaratadi
export function hemisDownloadZipUrl(files: Array<{ file?: string; name?: string }>, zipName?: string): string {
  const validFiles = files.filter((f): f is { file: string; name?: string } => Boolean(f.file))
  if (!validFiles.length) return "#"
  const token = getToken() ?? ""
  const params = new URLSearchParams({
    files: JSON.stringify(validFiles.map((f) => ({ url: f.file, name: f.name }))),
    token,
  })
  if (zipName) params.set("filename", zipName)
  return `${BASE}/api/hemis/download-zip?${params.toString()}`
}

// HEMIS "Kalendar reja" sahifasidagi Calendar_plan-<Fan>.pdf faylini yuklab olish uchun link yaratadi
export function hemisCalendarPlanPdfUrl(params: {
  curriculum?: string | null
  semester?: string | null
  educationYear?: string | null
  subject?: string | null
  group?: string | null
  trainingType?: string | null
  educationLang?: string | null
  filename?: string
}): string {
  if (!params.curriculum || !params.subject) return "#"
  const token = getToken() ?? ""
  const qp = new URLSearchParams({ token })
  if (params.curriculum) qp.set("curriculum", params.curriculum)
  if (params.semester) qp.set("semester", params.semester)
  if (params.educationYear) qp.set("educationYear", params.educationYear)
  if (params.subject) qp.set("subject", params.subject)
  if (params.group) qp.set("group", params.group)
  if (params.trainingType) qp.set("training_type", params.trainingType)
  if (params.educationLang) qp.set("education_lang", params.educationLang)
  if (params.filename) qp.set("filename", params.filename)
  return `${BASE}/api/hemis/calendar-plan-pdf?${qp.toString()}`
}

/* ── HEMIS Proxy API ────────────────────────────────────────────────
 *  Frontend → bizning backend → HEMIS API (CORS yo'q)
 *  Token: HEMIS tokeni bizning JWT ichida saqlanadi
 * ─────────────────────────────────────────────────────────────────── */
export const hemisApi = {
  autoLogin: (login: string, password: string) =>
    hemisPost<{ success: boolean; token: string; role: "student" | "employee"; source?: string }>("/api/hemis/auto-login", { login, password }),

  login: (login: string, password: string) =>
    hemisPost<{ success: boolean; token: string }>("/api/hemis/login", { login, password }),

  employeeLogin: (login: string, password: string) =>
    hemisPost<{ success: boolean; token: string }>("/api/hemis/employee-login", { login, password }),

  oauthUrl: (role: "student" | "employee" | "tutor" | "auto") => {
    const q = new URLSearchParams({ role }).toString()
    return hemisGet<{ success: boolean; url: string; state: string; redirectUri: string }>(`/api/hemis/oauth/url?${q}`)
  },

  oauthStartUrl: (role: "student" | "employee" | "tutor" | "auto", login?: string) => {
    const q = login ? `?${new URLSearchParams({ login }).toString()}` : ""
    return `${BASE}/api/hemis/oauth/start/${role}${q}`
  },

  oauthCallback: (role: "student" | "employee" | "tutor" | "auto", code: string, redirectUri: string, state: string) =>
    hemisPost<{ success: boolean; token: string; role: "student" | "employee"; appRedirect?: string }>("/api/hemis/oauth/callback", {
      role,
      code,
      redirectUri,
      state,
    }),

  me: () =>
    hemisGet<{ success: boolean; data: HemisStudent }>("/api/hemis/me"),

  employeeMe: () =>
    hemisGet<{ success: boolean; data: HemisEmployee }>("/api/hemis/employee-me"),

  employeeData: (resource: string, params?: Record<string, string>) => {
    const q = new URLSearchParams(params ?? {}).toString()
    return hemisGet<{ success: boolean; data: unknown; source?: string }>(
      `/api/hemis/employee/${resource}${q ? `?${q}` : ""}`
    )
  },

  schedule: (params?: { _week?: string; _group?: string; _semester?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisSchedule[] }>(`/api/hemis/schedule${q ? `?${q}` : ""}`)
  },

  attendance: (params?: { _semester?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisAttendance[] }>(`/api/hemis/attendance${q ? `?${q}` : ""}`)
  },

  grades: (params?: { _semester?: string; _education_year?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisGrade[] }>(`/api/hemis/grades${q ? `?${q}` : ""}`)
  },

  performance: (params?: { _semester?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisPerformance[] }>(`/api/hemis/performance${q ? `?${q}` : ""}`)
  },

  gpa: () =>
    hemisGet<{ success: boolean; data: HemisGpa[] }>("/api/hemis/gpa"),

  billing: (params?: { eduYear?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisBilling }>(`/api/hemis/billing${q ? `?${q}` : ""}`)
  },

  exams: (params?: { _semester?: string; _group?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisExam[] }>(`/api/hemis/exams${q ? `?${q}` : ""}`)
  },

  absence: (params?: { semester?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisAbsence }>(`/api/hemis/absence${q ? `?${q}` : ""}`)
  },

  semesters: () =>
    hemisGet<{ success: boolean; data: HemisSemester[] }>("/api/hemis/semesters"),

  resources: (params?: { _semester?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisResource[] }>(`/api/hemis/resources${q ? `?${q}` : ""}`)
  },

  localResources: (params?: { subject?: string; kind?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: LocalResource[] }>(`/api/local-resources${q ? `?${q}` : ""}`)
  },

  uploadResourceVideo: (input: {
    file: File
    subjectName: string
    subjectId?: string
    title?: string
    comment?: string
    kind: LocalResourceKind
    trainingType?: string
    meetingId?: string
    url?: string
  }) => {
    const q = new URLSearchParams({
      subjectName: input.subjectName,
      filename: input.file.name,
      kind: input.kind,
      ...(input.subjectId ? { subjectId: input.subjectId } : {}),
      ...(input.title ? { title: input.title } : {}),
      ...(input.comment ? { comment: input.comment } : {}),
      ...(input.trainingType ? { trainingType: input.trainingType } : {}),
      ...(input.meetingId ? { meetingId: input.meetingId } : {}),
      ...(input.url ? { url: input.url } : {}),
    }).toString()
    return rawUpload<{ success: boolean; data: LocalResource }>(`/api/local-resources/upload?${q}`, input.file)
  },

  createResourceLink: (input: {
    subjectName: string
    url: string
    subjectId?: string
    title?: string
    comment?: string
    kind?: LocalResourceKind
    trainingType?: string
    meetingId?: string
  }) =>
    post<{ success: boolean; data: LocalResource }>("/api/local-resources/url", input),

  toggleResource: (id: string) =>
    patch<{ success: boolean; data: LocalResource }>(`/api/local-resources/${id}/toggle`, {}),

  updateResource: (
    id: string,
    body: Partial<{ title: string; comment: string | null; externalUrl: string | null; isActive: boolean }>
  ) => put<{ success: boolean; data: LocalResource }>(`/api/local-resources/${id}`, body),

  deleteResource: (id: string) => del<MsgRes>(`/api/local-resources/${id}`),

  tasks: (params?: { _semester?: string }) => {
    const q = new URLSearchParams(params as Record<string, string>).toString()
    return hemisGet<{ success: boolean; data: HemisTask[] }>(`/api/hemis/tasks${q ? `?${q}` : ""}`)
  },

  submitTask: async (taskId: number | string, file: File, comment?: string) => {
    const fileData = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload  = () => resolve((reader.result as string).split(",")[1])
      reader.onerror = reject
      reader.readAsDataURL(file)
    })
    return hemisPost<{ success: boolean; data: unknown }>("/api/hemis/task-submit", {
      task_id:   taskId,
      comment:   comment ?? "",
      filename:  file.name,
      file_type: file.type || "application/octet-stream",
      file_data: fileData,
    })
  },

  taskSubmissions: (params?: { taskId?: string; groupId?: number }) => {
    const q = new URLSearchParams()
    if (params?.taskId)  q.set("taskId",  String(params.taskId))
    if (params?.groupId) q.set("groupId", String(params.groupId))
    return get<{ success: boolean; data: HemisTaskSubmission[] }>(`/api/hemis/task-submissions${q.toString() ? "?" + q : ""}`)
  },

  taskSubmissionFileUrl: (fileName: string) => {
    const token = getToken()
    return `${BASE}/api/hemis/task-submission-file/${encodeURIComponent(fileName)}${token ? "?token=" + encodeURIComponent(token) : ""}`
  },

  contractList: () =>
    hemisGet<{ success: boolean; data: { items: HemisContractItem[]; attributes: Record<string, string> } }>("/api/hemis/contract-list"),

  decree: () =>
    hemisGet<{ success: boolean; data: HemisDecree[] }>("/api/hemis/decree"),

  documents: () =>
    hemisGet<{ success: boolean; data: HemisStudentDoc[] }>("/api/hemis/documents"),

  reference: () =>
    hemisGet<{ success: boolean; data: HemisReference[] }>("/api/hemis/reference"),

  certificate: () =>
    hemisGet<{ success: boolean; data: HemisCertificate[] }>("/api/hemis/certificate"),
}

/* ── Teaching (LMS'ning o'z bazasi: darslar/topshiriqlar/imtihonlar) ──
   HEMIS bilan aloqa faqat guruh + dars jadvali uchun (login paytida bir
   marta sinxronlanadi + qo'lda "yangilash"). Qolgan hamma narsa — darslik,
   topshiriq, imtihon, baholash, topshirish — shu yerda, LMS'ning o'z
   bazasida saqlanadi va dedline (availableFrom/deadline) bilan boshqariladi. */
export type ContentStatus = "locked" | "open" | "closed"
export type TeachingContentType =
  | "lesson"           // Fan resurslari (darslar)
  | "assignment"       // Fan topshiriqlari
  | "exam"             // Fan imtihonlari
  | "mavzu"            // Fan mavzulari
  | "kurs-topshiriq"   // Kurs topshiriqlari
  | "kalendar"         // Kalendar reja
  | "malumot"          // Fan ma'lumotlari

export interface TeachingFile {
  name: string
  originalName: string
  mimeType: string
  size: number
  relativePath: string
  url: string
}

export interface TeacherGroup {
  id: number
  name: string
  direction?: string | null
  course?: number | null
  /** groupsByYear orqali kelganda — HEMIS'da shu guruhga o'qitilgan fanlar */
  subjects?: string[]
}


export interface TeacherScheduleItem {
  id: number
  groupId: number | null
  subjectName: string
  weekDay: string | null
  lessonDate: string | null
  startTime: string | null
  endTime: string | null
  room: string | null
  syncedAt: string
}

/** To'liq mavzu qismlari: video/audio, taqdimot, qo'llanma, test/topshiriq */
export type CertificateTopicPart = "media" | "presentation" | "guide" | "check"

export interface TeacherCertificate {
  fullName: string
  completedTopics: number
  issuedAt: string
  /** O'qituvchi ko'rganmi — yo'q bo'lsa saytga kirganda o'zi ochiladi */
  seen: boolean
}

export interface CertificateConfig {
  auto: boolean
  goal: number
  parts: CertificateTopicPart[]
  hasCustomTemplate: boolean
}

export interface AdminCertificateItem {
  teacherUserId: number
  fullName: string
  completedTopics: number
  /** Kamida bitta materiali bor mavzular va har bir qism nechta mavzuda borligi */
  totalTopics: number
  partCounts: Record<CertificateTopicPart, number>
  certificate: { issuedAt: string; issuedBy: string | null; revoked: boolean } | null
}

export interface TeacherContent {
  id: number
  uuid: string
  type: TeachingContentType
  teacherUserId: number
  groupId: number
  subjectName: string
  /** Talabaga qaytariladi — kartada "qaysi fan, kimniki" */
  teacherName?: string | null
  topicKey: string | null
  title: string
  description: string | null
  kind: string | null
  trainingType: string | null      // Mashg'ulot turi (Ma'ruza / Amaliyot / Mustaqil ish)
  controlType: string | null       // Nazorat turi (kurs-topshiriq uchun)
  resourceType: string | null      // Resurs turi (Video material, Hujjat, Audio meeting...)
  file: TeachingFile | null        // backward compat: docFile ?? videoFile
  files: TeachingFile[]            // qo'shimcha biriktirilgan fayllar
  docFile: TeachingFile | null     // hujjat (PDF, Word, PPT...)
  videoFile: TeachingFile | null   // video darslik
  meetingLink: string | null       // online meeting havolasi
  meetingId: string | null
  availableFrom: string
  deadline: string | null
  maxScore: number | null
  attemptsCount: number | null     // Urinishlar soni
  questionDisplayCount: number | null  // Ko'rsatiladigan savollar soni
  language: string | null
  isAdaptive: boolean               // Moslashuvchan test — qiyinlik javobga qarab moslashadi
  completionPoints: number | null  // Resurs uchun ball (ketma-ket qulflash uchun)
  gradePoints: number | null       // Oraliq / mustaqil ish: jurnaldagi ball (ma'ruza yoki amaliyot 35 balidan)
  gradePart: string | null         // Mustaqil ish qaysi qismdan: "Ma'ruza" / "Amaliyot"
  durationMinutes: number | null
  trainingLoad: number | null      // Yuklama (soat)
  lessonDate: string | null        // Dars sanasi (kalendar reja)
  delivered: boolean               // O'tildi
  isActive: boolean                // Faol
  isReopened: boolean              // Mavzu qayta ochilganmi (deadline/urinish chegarasini vaqtincha bypass qiladi)
  reopenedBy: string | null
  reopenedAt: string | null
  status: ContentStatus
  questionCount: number
  createdAt: string
  updatedAt: string
  /** Faqat talabaga: admin shu imtihonga unga qayta urinish bergan (topshirmagan bo'lsa ham) */
  retakeGranted?: boolean
  /** Faqat talabaga: 2 — 2-qayta topshirish ruxsati */
  retakeRound?: number
  /** Faqat talabaga: ruxsat shu paytgacha amal qiladi (2-qayta topshirishda) */
  retakeUntil?: string | null
}

/** GET /teaching/submissions/mine — talabaning o'z ishi bo'yicha qisqa holat */
export interface MySubmissionLite {
  contentId: number
  grade: number | null
  submittedAt: string
  gradedAt: string | null
  attemptsUsed: number
  retakeGranted: boolean
}

export interface PendingGradingItem {
  contentId: number
  title: string
  groupId: number | null
  groupName: string | null
  subjectName: string
  /** Baholanmagan ishlar soni */
  count: number
  lastStudent: string | null
  lastAt: string | null
}

export interface TeachingSubmission {
  id: number
  contentId: number
  studentUserId: number
  studentFullName: string
  groupId: number | null
  file: TeachingFile | null
  comment: string | null
  submittedAt: string
  grade: number | null
  feedback: string | null
  gradedAt: string | null
  gradedByUserId: number | null
  answers: number[] | null
  autoGraded: boolean
  attemptsUsed: number
  questionIds: number[] | null
  optionPerms: Record<number, number[]> | null
  retakeGranted: boolean
  retakeGrantedAt: string | null
  /** Topshiriq yuborilgan paytdagi guruh ro'yxatidagi raqami (davomat jurnali tartibi) */
  rosterNumber?: number | null
  /** Faqat talabaning o'z natijasida (submissions/me): imtihon paytidagi qoidabuzarliklar soni, tur bo'yicha */
  violationCounts?: Record<string, number> | null
}

export interface AdminExamListItem {
  id: number
  /** Oraliq test (exam) yoki topshiriq (assignment) bo'ladi */
  type?: TeachingContentType
  title: string
  subjectName: string
  groupId: number
  groupName: string
  controlType: string | null
  teacherName: string
  /** Oraliqning jurnaldagi o'rni */
  slot: "ON1" | "ON2" | null
  maxScore: number | null
  /** Jurnaldagi ball (ma'ruza 35 balidan); eski oraliqlarda null — 17 / 18 */
  gradePoints?: number | null
  /** Mustaqil ish qaysi qism hisobidan (Ma'ruza / Amaliyot); boshqalarda null */
  gradePart?: string | null
  availableFrom: string
  deadline: string | null
  submissionCount: number
  /** Faol qayta urinish ruxsatlari soni */
  grantCount: number
  /** O'qituvchining javobsiz qayta ochish so'rovlari (oraliq / mustaqil ish) */
  pendingRequests?: number
  /** O'qituvchi o'chirgan yoki "Baholashni yakunlash" bosilgan — talaba baribir
      ko'radi, jurnal hisoblaydi; eski backendda yo'q (= faol) */
  isActive?: boolean
}

export type PeriodSource = "exam" | "manual" | "absent"

export interface AdminOraliqStudent {
  userId: number
  fullName: string
  grade: number | null
  attemptsUsed: number
  submittedAt: string | null
  passed: boolean
  retakeGranted: boolean
  /** Ruxsat qachongacha (null — muddatsiz) */
  retakeUntil?: string | null
  /** O'qituvchi so'rovida, admin tasdiqlashini kutmoqda */
  reopenPending?: boolean
  /** Jurnaldagi qiymat (0-100 foiz) va manbasi */
  journalPct: number | null
  journalSource: PeriodSource | null
  violations: Record<string, number> | null
}

export interface AdminOraliqDetail {
  exam: {
    id: number
    title: string
    subjectName: string
    groupId: number
    groupName: string
    type?: TeachingContentType
    controlType: string | null
    slot: "ON1" | "ON2" | "YN" | "MI" | null
    maxScore: number | null
    gradePoints?: number | null
    attemptsCount: number | null
    availableFrom: string
    deadline: string | null
    status: ContentStatus
    questionCount: number
    isActive: boolean
  }
  /** Oraliq / mustaqil ish: o'qituvchi so'rovi orqali ochiladi */
  reopenByRequest?: boolean
  /** Muddati tugagan oraliq / mustaqil ish: admin o'zi ham ochadi (ruxsat muddati bilan) */
  directReopen?: boolean
  reopenMaxOpenDays?: number
  reopenWindow?: ReopenWindow
  requests?: ReopenRequest[]
  students: AdminOraliqStudent[]
}

/* ── Oraliq / mustaqil ishni qayta ochish so'rovlari (2026-11-27) ──
   Muddatdan keyin 5 kun ichida o'qituvchi so'raydi, admin tasdiqlaydi;
   5 kundan keyin — 2-qayta topshirish (istalgan vaqtda, Arxivdan ham);
   10 kundan keyin — Arxivda. */
export const REOPEN_WINDOW_DAYS = 5
export const ARCHIVE_AFTER_DAYS = 10

export interface ReopenWindow {
  deadline: string | null
  /** Shu paytgacha qayta ochish mumkin (muddat + 5 kun) */
  closesAt: string | null
  /** Shu paytdan keyin Arxivda (muddat + 10 kun) */
  archiveAt: string | null
  ended: boolean
  open: boolean
  /** 5 kunlik oyna yopilgan — 2-qayta topshirish mumkin (muddat cheklovisiz) */
  secondOpen?: boolean
  /** Hozir so'rash mumkin bo'lgan bosqich: 1, 2 yoki null */
  round?: 1 | 2 | null
  archived: boolean
}

/** Backenddagi reopenWindow bilan bir xil hisob (kartalar uchun) */
export function reopenWindowOf(deadline: string | null, now = Date.now()): ReopenWindow {
  const d = deadline ? new Date(deadline).getTime() : NaN
  if (!Number.isFinite(d)) {
    return { deadline: null, closesAt: null, archiveAt: null, ended: false, open: true, secondOpen: false, round: 1, archived: false }
  }
  const DAY = 24 * 60 * 60 * 1000
  const closes = d + REOPEN_WINDOW_DAYS * DAY
  const archive = d + ARCHIVE_AFTER_DAYS * DAY
  const open = now <= closes
  return {
    deadline: new Date(d).toISOString(),
    closesAt: new Date(closes).toISOString(),
    archiveAt: new Date(archive).toISOString(),
    ended: now > d,
    open,
    secondOpen: !open,
    round: open ? 1 : 2,
    archived: now > archive,
  }
}

export type ReopenStatus = "pending" | "approved" | "rejected" | "cancelled" | "expired"

export interface ReopenRequest {
  id: number
  contentId: number
  teacherUserId: number
  teacherName: string
  students: { userId: number; fullName: string }[]
  reason: string
  status: ReopenStatus
  adminNote: string | null
  reviewedByName: string | null
  reviewedAt: string | null
  grantedCount: number
  createdAt: string
  /** 1 — oddiy qayta ochish, 2 — 2-qayta topshirish; eski backendda yo'q (= 1) */
  round?: 1 | 2
  /** 2-qayta topshirish tasdiqlanganda: ruxsat shu paytgacha */
  retakeUntil?: string | null
  content: {
    title: string
    type: string
    controlType: string | null
    kind: string | null
    gradePoints: number | null
    gradePart: string | null
    subjectName: string
    groupId: number
    groupName: string
    deadline: string | null
  }
  window: ReopenWindow
}

export interface ReopenStudentRow {
  userId: number
  fullName: string
  grade: number | null
  attemptsUsed: number
  submittedAt: string | null
  passed: boolean
  retakeGranted: boolean
  pending: boolean
  /** 2-qayta topshirish imkoniyatini olgan (har talabaga bir marta) */
  secondRetakeUsed?: boolean
  /** O'tmagan, ruxsati yo'q, so'rovda emas — belgilash mumkin */
  eligible: boolean
}

export interface ReopenInfo {
  window: ReopenWindow
  windowDays: number
  students: ReopenStudentRow[]
  requests: ReopenRequest[]
}

export interface ExamResultsTopic {
  id: number
  title: string
  topicKey: string | null
  maxScore: number | null
  availableFrom: string
  totalSubmitted: number
}

export interface ExamResultsStudent {
  userId: number
  fullName: string
  studentIdNumber: string | null
  scores: Record<number, number | null>
  total: number
}

export interface ExamResultsData {
  topics: ExamResultsTopic[]
  students: ExamResultsStudent[]
}

/* ── Jurnal (mavzular + JN + ON + YN + davomat) ─────────────────────── */
export interface JournalTopic {
  key: string
  idx: number
  title: string
  maxScore: number
  /** JN'dagi ulushi: (35 − amaliyot mustaqil ishi) ÷ amaliy topshiriqlar soni */
  points?: number
  types?: TeachingContentType[]
}

export interface JournalStudent {
  userId: number
  fullName: string
  studentIdNumber: string | null
  topicScores: Record<string, number | null>
  /** Topshiriqning JN'ga qo'shgan bali (ulush × foiz, 0.1 aniqlikda) */
  topicPoints?: Record<string, number | null>
  /** Ballar — har biri o'z maksimaliga (JournalData.scale) nisbatan butun son */
  jn: number | null
  on1: number | null
  on2: number | null
  /** Mustaqil ishlardan to'plangan ball */
  mi?: number | null
  /** Har bir mustaqil ishdan olingan ball — JournalData.miColumns id'si bo'yicha */
  miScores?: Record<string, number | null>
  yn: number | null
  /** ON1/ON2/YN qayerdan: test / qo'lda / topshirmagan (0) */
  periodSource?: { on1: PeriodSource | null; on2: PeriodSource | null; yn: PeriodSource | null }
  attendancePct: number | null
}

export interface JournalScale { jn: number; on1: number; on2: number; mi?: number; lecture?: number; practice?: number; yn: number }

/** Jurnaldagi mustaqil ish ustuni (ma'ruza / amaliyot qismi ichida MI-1, MI-2...) */
export interface JournalMiColumn { id: number; label: string; title: string; part: string; points: number; type?: TeachingContentType }

/** ON1 / ON2 / YN qaysi nazoratdan */
export interface JournalPeriodItem { id: number; title: string; type: TeachingContentType; questionCount: number; points: number }

/* ── Ball taqsimoti: ma'ruza 35 (ON1 + ON2 + ma'ruza MI), amaliyot 35 (JN + amaliyot MI) ── */
export interface GradeBudgetItem { id: number; label: string; title: string; type: TeachingContentType; points: number }
export interface GradeBudgetPart { total: number; used: number; items: GradeBudgetItem[] }
export interface GradeBudget { lecture: GradeBudgetPart; practice: GradeBudgetPart }

export interface JournalData {
  /** Faqat amaliyot mavzulari (test/topshirig'i borlari) */
  topics: JournalTopic[]
  students: JournalStudent[]
  scale: JournalScale
  miColumns?: JournalMiColumn[]
  periodItems?: Partial<Record<"ON1" | "ON2" | "YN", JournalPeriodItem | null>>
  /** Test/topshirig'i bor, lekin mashg'ulot turi belgilanmagan mavzular — JN'ga kirmaydi */
  untypedTopicCount: number
}

export interface PptxRun { t: string; b: boolean; i: boolean; sz: number; c: string | null }
export interface PptxPara { r: PptxRun[]; a: string; ls: number | null }
export interface PptxShape { x: number; y: number; w: number; h: number; fill: string | null; p: PptxPara[] }
export interface PptxSlide { bg: string; shapes: PptxShape[] }

export interface ContentProgress {
  contentId: number
  studentUserId: number
  maxPositionSeconds: number
  durationSeconds: number | null
  pagesRead: number[]
  totalPages: number | null
  completed: boolean
  completedAt: string | null
}

export interface StudentTopicSection extends TeacherContent {
  progress?: ContentProgress | null
  submission?: TeachingSubmission | null
}

export interface StudentTopicSectionWithLock extends StudentTopicSection {
  sectionLocked?: boolean
}

/** Backend'dagi NO_TRAINING_TYPE bilan bir xil — mashg'ulot turi
    belgilanmagan (eski) mavzu/resurslarni ajratib olish uchun. */
export const NO_TRAINING_TYPE = "__none__"

export interface StudentTopic {
  topicKey: string
  title: string
  locked: boolean
  completed: boolean
  /** Talaba bajaradigan material hali yuklanmagan — hisobga va zanjirga kirmaydi */
  empty?: boolean
  trainingType: string | null
  sections: {
    video: StudentTopicSectionWithLock | null
    audio: StudentTopicSectionWithLock | null
    theory: StudentTopicSectionWithLock | null
    qollanma: StudentTopicSectionWithLock | null
    test: StudentTopicSectionWithLock | null
    assignment: StudentTopicSectionWithLock | null
    youtube: StudentTopicSectionWithLock | null
  }
}

/* ── Imtihon savollari (MCQ) ─────────────────────────────────────────── */
export type QuestionDifficulty = "oson" | "orta" | "qiyin"

export interface ExamQuestion {
  id?: number
  questionText: string
  imageUrl?: string | null
  optionImages?: (string | null)[] | null
  options: string[]
  correctIndex: number
  correctIndexes?: number[]
  points: number
  difficulty?: QuestionDifficulty
}

export interface ExamQuestionPublic {
  id: number
  questionText: string
  imageUrl: string | null
  optionImages: (string | null)[] | null
  options: string[]
  optionPerm: number[]   // shuffled indices: optionPerm[shuffledPos] = originalIdx
  points: number
  difficulty?: QuestionDifficulty
}

/* ── Adaptiv (moslashuvchan) test ────────────────────────────────────── */
export interface AdaptiveProgress { answered: number; total: number }
export interface AdaptiveNextResult {
  done: boolean
  question?: ExamQuestionPublic
  progress?: AdaptiveProgress
}
export interface AdaptiveAnswerResult extends AdaptiveNextResult {
  correct?: boolean
  submission?: TeachingSubmission
  maxScore?: number | null
  score?: number
}

export type ViolationType = "fullscreen_exit" | "tab_blur" | "screenshot_attempt" | "face_mismatch" | "no_face" | "multi_face" | "liveness" | "proctor_terminated" | "tab_limit"
export interface ViolationSummaryRow {
  studentUserId: number
  studentFullName: string
  counts: Record<string, number>
  total: number
  lastAt: string
  /** Saqlangan Face ID rasmlari soni */
  snapshots?: number
}

/** Bitta talabaning bitta buzilishi (Face ID rasmi bilan, agar saqlangan bo'lsa) */
export interface ViolationDetailRow {
  id: number
  violationType: string
  detail: string | null
  snapshot: string | null
  createdAt: string
}

/* ── Antiplagiat ──────────────────────────────────────────────────────── */
export interface PlagiarismInternetMatch { sentence: string; title: string; link: string; snippet: string }
export interface PlagiarismResult {
  submissionId: number
  studentUserId: number
  studentFullName: string
  maxSimilarityPct: number
  matchedSubmissionId: number | null
  matchedStudentName: string | null
  /** Eng o'xshash ish boshqa guruhda bo'lsa — o'sha guruh nomi */
  matchedGroupName?: string | null
  /** Matn qayerdan olindi: fayldan / rasm-skanerdan o'qildi (OCR) / o'qib bo'lmadi */
  textSource?: "text" | "ocr" | "none"
  wordCount?: number
  internetEnabled: boolean
  internetMatches: PlagiarismInternetMatch[]
  checkedAt: string
  /** AI tavsiya: mavzuga moslik va 100 ballik tavsiya baho (fonda tayyorlanadi) */
  ai?: {
    status: "pending" | "done" | "no_text" | "no_topic" | "failed"
    relevance: number | null
    grade: number | null
    comment: string | null
  } | null
}

function buildParams(input: Record<string, string | number | null | undefined>): Record<string, string> {
  const params: Record<string, string> = {}
  for (const [key, value] of Object.entries(input)) {
    if (value === null || value === undefined || value === "") continue
    params[key] = String(value)
  }
  return params
}

export const teachingApi = {
  groups: () => get<ListRes<TeacherGroup>>("/api/teaching/groups"),

  /** O'qituvchining berilgan o'quv yildagi guruhlari (o'tgan yillar ham, HEMIS'dan) */
  groupsByYear: (year: string) => get<ListRes<TeacherGroup>>(`/api/teaching/groups-by-year?year=${encodeURIComponent(year)}`),

  examSettings: () =>
    get<{ success: boolean; data: { faceBlockThreshold: number; testMaxAttempts: number | null; attendanceMode: "auto" | "manual"; facePracticeRequired?: boolean; faceTerminate?: boolean; tabLeaveLimit?: number; accessibility?: AccessibilityProfile } }>("/api/teaching/exam-settings"),

  sync: () =>
    post<{ success: boolean; message: string; data: { groups: TeacherGroup[]; schedule: TeacherScheduleItem[] } }>(
      "/api/teaching/sync",
      {}
    ),

  schedule: () => get<ListRes<TeacherScheduleItem>>("/api/teaching/schedule"),

  content: (params?: { type?: TeachingContentType; group?: number | string; subject?: string }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<ListRes<TeacherContent>>(`/api/teaching/content${q ? `?${q}` : ""}`)
  },

  contentItem: (id: number | string) => get<ItemRes<TeacherContent>>(`/api/teaching/content/${id}`),

  /** Bitta mavzuga (topicKey) tegishli barcha qismlarni (video/audio/nazariy/test/topshiriq) olish */
  contentByTopic: (params: { topicKey: string; groupId: number | string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<ListRes<TeacherContent>>(`/api/teaching/content/by-topic?${q}`)
  },

  /** O'qituvchi: berilgan tashakkurnoma (yoki null) — progress ataylab ko'rsatilmaydi */
  certificate: () => get<ItemRes<{ certificate: TeacherCertificate | null }>>("/api/teaching/certificate"),
  /** O'qituvchi tashakkurnomani ko'rdi — keyin o'zi ochilmaydi */
  markCertificateSeen: () => post<{ success: boolean }>("/api/teaching/certificate/seen", {}),
  /** Admin yuklagan tashakkurnoma shabloni (yo'q bo'lsa null — standart shablon ishlatiladi) */
  certificateTemplate: () => getBlob("/api/teaching/certificate/template"),

  /** O'qituvchi: mavzuni qayta ochish (muddat o'tgan bo'lsa ham) */
  reopenTopic: (topicKey: string) => post<MsgRes>(`/api/teaching/topics/${encodeURIComponent(topicKey)}/reopen`, {}),
  /** O'qituvchi: mavzuni qayta yopish */
  closeTopic: (topicKey: string) => post<MsgRes>(`/api/teaching/topics/${encodeURIComponent(topicKey)}/close`, {}),
  /** O'qituvchi: mavzu nomi/deadline/turini o'zgartirish — deadline va tur
      mavzuning barcha qismlariga (test, topshiriq, ...) birdan qo'llanadi */
  updateTopic: (topicKey: string, body: { title?: string; deadline?: string | null; trainingType?: string | null }) =>
    patch<ListRes<TeacherContent>>(`/api/teaching/topics/${encodeURIComponent(topicKey)}`, body),
  /** O'qituvchi: mavzuni barcha qismlari bilan o'chirish (serverda bir yo'la) */
  /** everywhere — o'z mavzusi barcha guruhlaridan; othersInMyGroup — boshqa
      o'qituvchining mavzusi (faqat o'zi dars beradigan guruhda) */
  deleteTopic: (topicKey: string, opts?: { othersInMyGroup?: boolean; everywhere?: boolean }) =>
    del<{ success: boolean; message: string; data?: { deleted: number; groups?: number } }>(
      `/api/teaching/topics/${encodeURIComponent(topicKey)}${opts?.othersInMyGroup ? "?scope=group" : opts?.everywhere ? "?everywhere=1" : ""}`
    ),
  /** O'qituvchi: bir guruhda takrorlangan shu mavzularni bittaga birlashtirish */
  mergeDuplicateTopics: (topicKey: string) =>
    post<{ success: boolean; data: { removedTopics: number; movedItems: number; removedItems: number } }>(
      `/api/teaching/topics/${encodeURIComponent(topicKey)}/merge-duplicates`, {}
    ),
  /** O'qituvchi: tanlangan guruhlardagi shu fanning barcha kontenti (boshqa
      o'qituvchilarniki ham — `owners` ularning ismi, `me` o'zining ID'si) */
  groupContent: (groupIds: number[], subject: string) =>
    get<{ success: boolean; data: TeacherContent[]; owners: Record<number, string>; me: number }>(
      `/api/teaching/group-content?groups=${groupIds.join(",")}&subject=${encodeURIComponent(subject)}`
    ),
  /** O'qituvchi: mavzuni (fayllari, test savollari bilan) boshqa guruhlarga moslash */
  syncTopic: (topicKey: string, groupIds: number[]) =>
    post<{ success: boolean; data: { topicsCreated: number; itemsCopied: number } }>(
      `/api/teaching/topics/${encodeURIComponent(topicKey)}/sync`, { groupIds }
    ),

  createContent: (input: {
    type: TeachingContentType
    groupId: number | string
    subjectName: string
    topicKey?: string
    title: string
    description?: string
    kind?: string
    trainingType?: string
    controlType?: string
    resourceType?: string
    availableFrom: string
    deadline?: string | null
    maxScore?: number | null
    attemptsCount?: number | null
    questionDisplayCount?: number | null
    language?: string
    isAdaptive?: boolean
    completionPoints?: number | null
    gradePoints?: number | null
    gradePart?: string | null
    durationMinutes?: number | null
    trainingLoad?: number | null
    lessonDate?: string | null
    delivered?: boolean
    /** Hujjat fayli (PDF, Word, PPT va h.k.) */
    docFile?: File | null
    /** Eski nom — docFile bilan bir xil, backward compat */
    file?: File | null
    meetingLink?: string | null
    /** Fayl yuklash foizini kuzatish (faqat docFile/file berilganda ishlaydi) */
    onUploadProgress?: (percent: number) => void
  }) => {
    const meta = buildParams({
      type: input.type,
      groupId: input.groupId,
      subjectName: input.subjectName,
      topicKey: input.topicKey,
      title: input.title,
      description: input.description,
      kind: input.kind,
      trainingType: input.trainingType,
      controlType: input.controlType,
      resourceType: input.resourceType,
      availableFrom: input.availableFrom,
      deadline: input.deadline,
      maxScore: input.maxScore,
      attemptsCount: input.attemptsCount,
      questionDisplayCount: input.questionDisplayCount,
      language: input.language,
      isAdaptive: input.isAdaptive === undefined ? undefined : String(input.isAdaptive),
      completionPoints: input.completionPoints,
      gradePoints: input.gradePoints,
      gradePart: input.gradePart,
      durationMinutes: input.durationMinutes,
      trainingLoad: input.trainingLoad,
      lessonDate: input.lessonDate,
      delivered: input.delivered === undefined ? undefined : String(input.delivered),
      meetingLink: input.meetingLink,
    })

    const docFile = input.docFile ?? input.file ?? null
    if (docFile) {
      const q = new URLSearchParams({ ...meta, filename: docFile.name, materialType: "document" }).toString()
      if (input.onUploadProgress) {
        return rawUploadWithProgress<ItemRes<TeacherContent>>(`/api/teaching/content?${q}`, docFile, input.onUploadProgress)
      }
      return rawUpload<ItemRes<TeacherContent>>(`/api/teaching/content?${q}`, docFile)
    }
    return post<ItemRes<TeacherContent>>("/api/teaching/content", meta)
  },

  /** Mavjud kontentga qo'shimcha fayl biriktirish (bir nechta chaqirilishi mumkin) */
  addContentFile: (id: number | string, file: File) => {
    const q = new URLSearchParams({ filename: file.name }).toString()
    return rawUpload<{ success: boolean; data: TeachingFile[] }>(`/api/teaching/content/${id}/files?${q}`, file)
  },

  removeContentFile: (id: number | string, fileId: number | string) =>
    del<MsgRes>(`/api/teaching/content/${id}/files/${fileId}`),

  uploadDocFile: (id: number | string, file: File) => {
    const q = new URLSearchParams({ filename: file.name }).toString()
    return rawUpload<ItemRes<TeacherContent>>(`/api/teaching/content/${id}/upload-doc?${q}`, file)
  },

  uploadVideoFile: (id: number | string, file: File) => {
    const q = new URLSearchParams({ filename: file.name }).toString()
    return rawUpload<ItemRes<TeacherContent>>(`/api/teaching/content/${id}/upload-video?${q}`, file)
  },

  updateContent: (
    id: number | string,
    body: Partial<{
      title: string
      description: string | null
      subjectName: string
      kind: string | null
      trainingType: string | null
      controlType: string | null
      availableFrom: string
      deadline: string | null
      maxScore: number | null
      attemptsCount: number | null
      questionDisplayCount: number | null
      language: string | null
      isAdaptive: boolean
      completionPoints: number | null
      gradePoints: number | null
      gradePart: string | null
      durationMinutes: number | null
      trainingLoad: number | null
      lessonDate: string | null
      delivered: boolean
      isActive: boolean
      meetingLink: string | null
    }>
  ) => put<ItemRes<TeacherContent>>(`/api/teaching/content/${id}`, body),

  toggleContent: (id: number | string) =>
    patch<ItemRes<TeacherContent>>(`/api/teaching/content/${id}/toggle`, {}),

  removeContent: (id: number | string) => del<MsgRes>(`/api/teaching/content/${id}`),
  /** Talaba: oraliq / mustaqil ish topshirig'iga yuklagan, baholanmagan ishini o'chiradi */
  deleteMySubmission: (id: number | string) => del<MsgRes>(`/api/teaching/content/${id}/my-submission`),

  submit: (contentId: number | string, input: { comment?: string; file?: File | null }) => {
    if (input.file) {
      const q = new URLSearchParams(buildParams({ filename: input.file.name, comment: input.comment })).toString()
      return rawUpload<ItemRes<TeachingSubmission>>(`/api/teaching/content/${contentId}/submit?${q}`, input.file)
    }
    return post<ItemRes<TeachingSubmission>>(`/api/teaching/content/${contentId}/submit`, {
      comment: input.comment ?? "",
    })
  },

  /** Talabaning berilgan ishlardagi o'z natijalari bir so'rovda (holat uchun) */
  mySubmissions: (contentIds: number[]) =>
    get<ListRes<MySubmissionLite>>(`/api/teaching/submissions/mine?ids=${contentIds.join(",")}`),

  mySubmission: (contentId: number | string) =>
    get<ItemRes<TeachingSubmission | null>>(`/api/teaching/content/${contentId}/submissions/me`),

  submissions: (contentId: number | string) =>
    get<ListRes<TeachingSubmission>>(`/api/teaching/content/${contentId}/submissions`),

  /** O'qituvchi: baholanmagan ishlar — guruh/fan/topshiriq bo'yicha */
  gradingPending: () =>
    get<ListRes<PendingGradingItem>>("/api/teaching/grading-pending"),

  /** O'qituvchi: o'z testida tanlangan talabalarga bittadan qo'shimcha urinish */
  grantRetake: (contentId: number | string, studentUserIds: number[], reason?: string) =>
    post<MsgRes>(`/api/teaching/content/${contentId}/retake-grants`, { studentUserIds, reason }),

  revokeRetake: (contentId: number | string, studentUserId: number | string) =>
    del<MsgRes>(`/api/teaching/content/${contentId}/retake-grants/${studentUserId}`),

  /** O'qituvchi: oraliq / mustaqil ishni qayta ochish — oyna, talabalar, so'rovlar tarixi */
  reopenInfo: (contentId: number | string) =>
    get<ItemRes<ReopenInfo>>(`/api/teaching/content/${contentId}/reopen`),

  /** O'qituvchi: barcha qayta ochish so'rovlari (kartalardagi holat uchun) */
  myReopenRequests: () =>
    get<ListRes<ReopenRequest>>("/api/teaching/reopen-requests"),

  /** O'qituvchi: belgilangan talabalarni qayta ochish uchun adminga so'rov */
  createReopenRequest: (contentId: number | string, studentUserIds: number[], reason: string) =>
    post<MsgRes>(`/api/teaching/content/${contentId}/reopen-requests`, { studentUserIds, reason }),

  cancelReopenRequest: (requestId: number) =>
    del<MsgRes>(`/api/teaching/reopen-requests/${requestId}`),

  /** O'qituvchi: oraliq/yakuniy nazoratni savollari bilan boshqa guruhlariga tarqatish */
  copyToGroups: (contentId: number | string, groupIds: number[]) =>
    post<{ success: boolean; message: string; data: { created: number; updated: number; skipped: { groupId: number; reason: string }[] } }>(
      `/api/teaching/content/${contentId}/copy-to-groups`, { groupIds }
    ),

  grade: (submissionId: number | string, body: { grade: number; feedback?: string }) =>
    put<ItemRes<TeachingSubmission>>(`/api/teaching/submissions/${submissionId}/grade`, body),

  examResults: (groupId: number | string, subject: string) => {
    const q = new URLSearchParams({ groupId: String(groupId), subject }).toString()
    return get<{ success: boolean; data: ExamResultsData }>(`/api/teaching/exam-results?${q}`)
  },

  mySubjects: (groupId?: number) => {
    const q = groupId !== undefined ? `?groupId=${groupId}` : ""
    return get<{ success: boolean; data: { groupId: number; subjectName: string }[] }>(`/api/teaching/my-subjects${q}`)
  },

  /** Guruh+fanda ma'ruza / amaliyot 35 balining taqsimoti (oraliqlar, mustaqil ishlar) */
  gradeBudget: (groupId: number | string, subject: string) => {
    const q = new URLSearchParams({ groupId: String(groupId), subject }).toString()
    return get<{ success: boolean; data: GradeBudget }>(`/api/teaching/grade-budget?${q}`)
  },

  gradeJournal: (groupId: number | string, subject: string) => {
    const q = new URLSearchParams({ groupId: String(groupId), subject }).toString()
    return get<{ success: boolean; data: JournalData }>(`/api/teaching/grade-journal?${q}`)
  },

  /** Talaba: o'z baholari jurnaldagi ko'rinishda (bitta qator) */
  myJournal: (subject: string) => {
    const q = new URLSearchParams({ subject }).toString()
    return get<{ success: boolean; data: JournalData }>(`/api/teaching/my-journal?${q}`)
  },

  /** Talabaning shu fan bo'yicha guruh ro'yxatidagi tartib raqami (o'qituvchi jurnalidagi tartib) */
  myRosterNumber: (subject: string) =>
    get<{ success: boolean; data: { number: number; total: number } | null }>(`/api/teaching/my-roster-number?${new URLSearchParams({ subject }).toString()}`),

  myTopicScores: (subject: string) => {
    const q = new URLSearchParams({ subject }).toString()
    return get<{ success: boolean; data: { topics: Array<{ key: string; idx: number; title: string; maxScore: number; score: number | null }>; on1: number | null; on2: number | null; yn: number | null; mi?: number | null; scale?: JournalScale } }>(`/api/teaching/my-topic-scores?${q}`)
  },

  savePeriodGrade: (body: {
    groupId: number
    subjectName: string
    studentUserId: number
    gradeType: "ON1" | "ON2" | "YN"
    grade: number | null
  }) => post<{ success: boolean }>("/api/teaching/period-grade", body),

  /** O'qituvchi: to'liq (correctIndex bilan) | Talaba: javobsiz (faqat status="open" bo'lsa) */
  questions: (contentId: number | string) =>
    get<ListRes<ExamQuestion | ExamQuestionPublic>>(`/api/teaching/content/${contentId}/questions`),

  saveQuestions: (contentId: number | string, questions: ExamQuestion[]) =>
    put<ListRes<ExamQuestion>>(`/api/teaching/content/${contentId}/questions`, { questions }),

  submitExam: (contentId: number | string, answers: number[]) =>
    // submission.grade — hisobga olinadigan (eng yuqori) baho, attemptScore — shu urinishniki
    post<ItemRes<{ submission: TeachingSubmission; maxScore: number | null; attemptScore?: number }>>(
      `/api/teaching/content/${contentId}/exam-submit`,
      { answers }
    ),

  /** Moslashuvchan test: joriy (yoki keyingi) savolni olish */
  adaptiveNext: (contentId: number | string) =>
    get<ItemRes<AdaptiveNextResult>>(`/api/teaching/content/${contentId}/adaptive/next`),

  /** Moslashuvchan test: savolga javob yuborish — natija + keyingi savol (yoki yakun) qaytadi */
  adaptiveAnswer: (contentId: number | string, questionId: number, selectedIndex: number) =>
    post<ItemRes<AdaptiveAnswerResult>>(`/api/teaching/content/${contentId}/adaptive/answer`, { questionId, selectedIndex }),

  /** Imtihon paytida fullscreen/tab/Face ID buzilishini xabar qilish */
  reportViolation: (contentId: number | string, violationType: ViolationType, detail?: string, snapshot?: string | null) =>
    post<MsgRes>(`/api/teaching/content/${contentId}/violation`, { violationType, detail, ...(snapshot ? { snapshot } : {}) }),

  /** Savollar ochiq paytda oynadan chiqish: server shu urinishda sanaydi,
      chegaraga yetganda blocked = true (test yakunlanadi) */
  reportTabLeave: (contentId: number | string) =>
    post<{ success: boolean; data?: { tabLeaves: number; tabLeaveLimit: number; blocked: boolean } }>(
      `/api/teaching/content/${contentId}/violation`, { violationType: "tab_blur", counted: true }),

  /** O'qituvchi/admin: bitta imtihon bo'yicha buzilishlar xulosasi (talaba bo'yicha) */
  violations: (contentId: number | string) =>
    get<ListRes<ViolationSummaryRow>>(`/api/teaching/content/${contentId}/violations`),

  /** O'qituvchi/admin: bitta talabaning buzilishlari, Face ID rasmlari bilan */
  studentViolations: (contentId: number | string, studentUserId: number | string) =>
    get<ListRes<ViolationDetailRow>>(`/api/teaching/content/${contentId}/violations/${studentUserId}`),

  /** Antiplagiat: keshlangan natijalarni olish (qayta hisoblamaydi) */
  plagiarismResults: (contentId: number | string) =>
    get<ListRes<PlagiarismResult>>(`/api/plagiarism/content/${contentId}/results`),

  /** Antiplagiat: talaba-talaba + (sozlangan bo'lsa) internetdan qayta tekshirish */
  runPlagiarismCheck: (contentId: number | string) =>
    post<ListRes<PlagiarismResult>>(`/api/plagiarism/content/${contentId}/check`, {}),

  /** Talaba: bitta fan bo'yicha mavzular ro'yxati (ketma-ket qulflash holati bilan).
      trainingType berilsa, faqat o'sha mashg'ulot turidagi (ma'ruza/amaliyot/
      mustaqil ish) mavzular qaytadi — aralashib ketmaydi. NO_TRAINING_TYPE
      qiymati esa faqat turi belgilanmagan (eski) mavzularni qaytaradi. */
  studentTopics: (subject: string, trainingType?: string) => {
    const q = new URLSearchParams(buildParams({ subject, trainingType })).toString()
    return get<ListRes<StudentTopic>>(`/api/teaching/content/topics?${q}`)
  },

  /** Talaba: fan bo'yicha mavjud mashg'ulot turlari va har birida nechta
      mavzu bor — "Ma'ruza / Amaliyot / Mustaqil ish" tanlash ekrani uchun. */
  studentTopicSummary: (subject: string) => {
    const q = new URLSearchParams(buildParams({ subject })).toString()
    return get<ListRes<{ trainingType: string | null; topicCount: number }>>(`/api/teaching/content/topic-summary?${q}`)
  },

  /** Talaba: video/audio/hujjat ko'rish progresini olish */
  getProgress: (contentId: number | string) =>
    get<ItemRes<ContentProgress>>(`/api/teaching/content/${contentId}/progress`),

  /** Talaba: video/audio/hujjat ko'rish progresini saqlash */
  saveProgress: (
    contentId: number | string,
    patch: { positionSeconds?: number; durationSeconds?: number; pagesRead?: number[]; totalPages?: number; completed?: boolean }
  ) => put<ItemRes<ContentProgress>>(`/api/teaching/content/${contentId}/progress`, patch),

  /** Talaba: qo'llanmani "Ko'rib chiqdim" deb belgilash (completed = true) */
  markProgress: (contentId: number | string, completed: boolean) =>
    put<ItemRes<ContentProgress>>(`/api/teaching/content/${contentId}/progress`, { completed }),

  /** Qulflanmagan fayllarni token bilan ochish uchun to'liq URL (video/pdf src, <a href> uchun). */
  fileUrl: (relativeUrl: string) => {
    if (!relativeUrl) return ""
    const token = getToken()
    const sep = relativeUrl.includes("?") ? "&" : "?"
    return `${BASE}${relativeUrl}${token ? `${sep}token=${encodeURIComponent(token)}` : ""}`
  },

  pptxSlides: (contentId: number | string) =>
    get<{ count: number; slides: string[] }>(`/api/teaching/content/${contentId}/pptx-slides`),

  pptxRichSlides: (contentId: number | string) =>
    get<{ count: number; slides: PptxSlide[] }>(`/api/teaching/content/${contentId}/pptx-rich-slides`),

  pptxAsPdfUrl: (contentId: number | string) => {
    const token = getToken()
    return `${BASE}/api/teaching/content/${contentId}/pptx-as-pdf${token ? `?token=${encodeURIComponent(token)}` : ""}`
  },

  /** Tashqi ko'ruvchilar (Office Online) uchun ommaviy URL — ngrok orqali. */
  publicFileUrl: (relativeUrl: string) => {
    if (!relativeUrl) return ""
    const token = getToken()
    const sep = relativeUrl.includes("?") ? "&" : "?"
    return `${PUBLIC_BASE}${relativeUrl}${token ? `${sep}token=${encodeURIComponent(token)}` : ""}`
  },

  /** Savol rasmi yuklash — /api/teaching/question-image */
  uploadQuestionImage: (file: File) => {
    const q = new URLSearchParams({ filename: file.name }).toString()
    return rawUpload<{ success: boolean; data: { url: string } }>(`/api/teaching/question-image?${q}`, file)
  },

  notifyStudent: (body: {
    studentName: string
    message: string
    /** Berilsa, xabar platforma ichida ("Xabarnomalar") shu talabaga ham ko'rinadi */
    studentUserId?: number
    stats?: {
      subject?: string
      jn?: number | null
      topics?: string
      on1?: number | null
      on2?: number | null
      mi?: number | null
      yn?: number | null
      attendance?: number | null
      /** Jurnal maksimallari (guruh+fanga qarab o'zgaradi) */
      scale?: JournalScale
    }
  }) => post<{ success: boolean; message: string }>("/api/teaching/notify-student", body),
}

/* ── Davomat (qo'lda) ───────────────────────────────────────────────── */
export type AttendanceStatus = "present" | "absent" | "excused" | "late"

export interface AttendanceRosterItem {
  studentUserId: number
  fullName: string
  studentIdNumber: string | null
  status: AttendanceStatus | null
  comment: string | null
}

export interface AttendanceHistoryEntry {
  lessonDate: string
  subjectName: string
  trainingType: string | null
  records: {
    studentUserId: number
    studentFullName: string
    status: AttendanceStatus
    comment: string | null
  }[]
}

export interface StudentAttendanceEntry {
  lessonDate: string
  subjectName: string
  trainingType?: string | null
  status: AttendanceStatus
  comment: string | null
}

export type AttendanceEditStatus = "pending" | "approved" | "rejected" | "used"

/** Saqlangan (qulflangan) davomatni o'zgartirish uchun o'qituvchi → admin so'rovi */
export interface AttendanceEditRequest {
  id: number
  groupId: number
  groupName: string | null
  subjectName: string
  lessonDate: string
  /** Mashg'ulot turi (ma'ruza/amaliy...) — bir kunda har biri alohida varaq */
  trainingType?: string | null
  teacherUserId: number
  teacherName: string
  reason: string
  status: AttendanceEditStatus
  adminNote: string | null
  reviewedByName: string | null
  reviewedAt: string | null
  usedAt: string | null
  createdAt: string
}

export type AttendanceRosterRes = ListRes<AttendanceRosterItem> & {
  trainingType: string | null
  /** Shu kunda o'qituvchi saqlagan mashg'ulot turlari (masalan ["Amaliy"]) */
  savedTypes?: string[]
  /** O'qituvchi bu kunni saqlagan */
  saved?: boolean
  /** Saqlangan va admin ruxsati yo'q — o'zgartirib bo'lmaydi */
  locked?: boolean
  editRequest?: AttendanceEditRequest | null
}

/* ── Oylik davomat jurnali: oyning barcha kunlari, belgilash faqat dars kunlarida ── */
export interface AttendanceJournalCell {
  status: AttendanceStatus
  comment: string | null
  /** Meeting'dan avtomatik (Face ID) — hali saqlanmagan */
  auto: boolean
}

export interface AttendanceJournalDay {
  date: string
  /** Akademik soat: juftliklar soni × 2 */
  hours: number
  /** HEMIS dars jadvalida dars bor — faqat shunda belgilanadi */
  lesson: boolean
  future: boolean
  saved: boolean
  locked: boolean
  editRequest: AttendanceEditRequest | null
  cells: Record<number, AttendanceJournalCell>
}

export interface AttendanceJournalStudent {
  studentUserId: number
  fullName: string
  studentIdNumber: string | null
  totalAbsentHours: number
  totalExcusedHours: number
}

export interface AttendanceMonth {
  /** YYYY-MM */
  month: string
  from: string
  to: string
  today: string
  scheduleFound: boolean
  days: AttendanceJournalDay[]
  students: AttendanceJournalStudent[]
}

export const attendanceApi = {
  /** Oylik jurnal: oyning kunlari (dars bor-yo'qligi bilan) va belgilar. month — YYYY-MM */
  month: (groupId: number | string, subject: string, month: string, trainingType?: string) => {
    const q = new URLSearchParams(buildParams({ groupId, subject, month, trainingType })).toString()
    return get<ItemRes<AttendanceMonth>>(`/api/teaching/attendance/month?${q}`)
  },

  /** trainingType bo'sh — turi belgilanmagan (eski) varaq */
  roster: (groupId: number | string, subject: string, date: string, trainingType?: string) => {
    const q = new URLSearchParams(buildParams({ groupId, subject, date, trainingType })).toString()
    return get<AttendanceRosterRes>(`/api/teaching/attendance/roster?${q}`)
  },

  requestEdit: (body: { groupId: number | string; subjectName: string; date: string; trainingType?: string; reason: string }) =>
    post<MsgRes & { data: AttendanceEditRequest }>("/api/teaching/attendance/edit-requests", body),

  save: (body: {
    groupId: number | string
    subjectName: string
    date: string
    trainingType?: string | null
    records: { studentUserId: number; fullName: string; status: AttendanceStatus; comment?: string }[]
  }) => post<MsgRes>("/api/teaching/attendance", body),

  history: (params: { groupId: number | string; subject?: string; from?: string; to?: string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<ListRes<AttendanceHistoryEntry>>(`/api/teaching/attendance?${q}`)
  },

  me: (params?: { subject?: string; from?: string; to?: string }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<ListRes<StudentAttendanceEntry>>(`/api/teaching/attendance/me${q ? `?${q}` : ""}`)
  },

  sessionsMe: (params?: { from?: string; to?: string }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<ListRes<PlatformSessionEntry>>(`/api/teaching/attendance/sessions/me${q ? `?${q}` : ""}`)
  },
}

export interface PlatformSessionEntry {
  sessionId: number
  userId: number
  fullName: string
  groupId: number | null
  role: string
  loginAt: string
  lastSeenAt: string
  logoutAt: string | null
  durationMinutes: number
}

/* ── Baholash (qo'lda) ──────────────────────────────────────────────── */
export interface GradeRosterItem {
  studentUserId: number
  fullName: string
  studentIdNumber: string | null
  grade: number | null
  comment: string | null
}

export interface GradeHistoryEntry {
  lessonDate: string
  subjectName: string
  records: {
    studentUserId: number
    studentFullName: string
    grade: number | null
    comment: string | null
  }[]
}

export const gradeApi = {
  roster: (groupId: number | string, subject: string, date: string) => {
    const q = new URLSearchParams(buildParams({ groupId, subject, date })).toString()
    return get<ListRes<GradeRosterItem>>(`/api/teaching/grades/roster?${q}`)
  },

  save: (body: {
    groupId: number | string
    subjectName: string
    date: string
    records: { studentUserId: number; fullName: string; grade: number | null; comment?: string }[]
  }) => post<MsgRes>("/api/teaching/grades", body),

  history: (params: { groupId: number | string; subject?: string; from?: string; to?: string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<ListRes<GradeHistoryEntry>>(`/api/teaching/grades?${q}`)
  },
}

/* ── HEMIS Types ─────────────────────────────────────────────────── */
export interface HemisStudent {
  id: number | string
  first_name: string
  second_name: string
  third_name: string
  full_name: string
  short_name?: string
  student_id_number?: string
  passport_pin?: string
  email?: string
  phone?: string
  image?: string
  birth_date?: number
  avg_gpa?: string | number
  gpa?: number
  gender?: { id: number | string; name: string; code?: string }
  group?: { id: number | string; name: string; code?: string }
  faculty?: { id: number | string; name: string; code?: string }
  specialty?: { id: number | string; name: string }
  department?: { id: number | string; name: string }
  educationType?: { id: number | string; name: string; code?: string }
  educationForm?: { id: number | string; name: string; code?: string }
  educationLang?: { id: number | string; name: string; code?: string }
  paymentForm?: { id: number | string; name: string; code?: string }
  level?: { id: number | string; name: string; code?: string }
  semester?: { id: number | string; name: string; code: number }
  country?: { code: string; name: string }
  accommodation?: { code: string; name: string }
}

export interface HemisSchedule {
  id: number | string
  subject: { id: number | string; code?: string; name: string }
  group: { id: number | string; name: string }
  employee: { id: number | string; name: string }
  auditorium?: { id: number | string; name: string }
  lessonPair: { id?: number | string; name: string; start_time?: string; end_time?: string }
  lesson_date: number  // Unix timestamp (seconds)
  trainingType: { id?: number | string; code?: string; name: string }
  semester?: { id: number | string; name: string; code?: number }
  faculty?: { id: number | string; name: string }
  educationYear?: { id: number | string; name: string }
  _week?: number | null
  weekStartTime?: number
  weekEndTime?: number
}

export interface HemisAttendance {
  id?: number | string
  subject: { id: number | string; code?: string; name: string }
  semester?: { id: number | string; name: string; code?: number }
  trainingType?: { id: number | string; name: string; code?: string }
  employee?: { id: number | string; name: string }
  lessonPair?: { name: string; start_time: string; end_time: string }
  lesson_date: number  // Unix timestamp (seconds)
  absent_on: number   // 0 or 1 — absent with reason
  absent_off: number  // 0 or 1 — absent without reason
  explicable?: boolean
  hours?: number
  academic_hours?: number
}

export interface HemisGrade {
  id: number | string
  subject_name: string
  subject_code: string
  subject_type?: string
  employee_name: string
  semester_name: string
  total_acload: number
  credit: number
  total_point: number  // 0–100 score
  grade: number | null
  finish_credit_status: boolean
  retraining_status?: boolean
  _semester: string
  _education_year: string
}

export interface HemisPerformance {
  id: string
  student: { id: string; name: string }
  subject: { id: string; name: string }
  examDate: string
  score: number
  examType: { id: string; name: string }
  employee: { id: string; name: string }
}

export interface HemisGpa {
  id: string
  student: { id: string; name: string }
  gpa: number
  educationYear: { id: string; name: string }
  level: { id: string; name: string }
}

export interface HemisBilling {
  subsidy_rent?: { amount: number; paid: number; debt: number }
  credit_module?: { amount: number; paid: number; debt: number }
  residence?: { amount: number; paid: number; debt: number }
}

export interface HemisExam {
  id: number | string
  subject: { id: number | string; name: string; code?: string }
  group?: { id: number | string; name: string }
  examType: { id: number | string; name: string }
  finalExamType?: { id: number | string; name: string }
  auditorium?: { id: number | string; name: string }
  employee: { id: number | string; name: string }
  semester?: { id: number | string; name: string }
  lessonPair?: { name: string; start_time: string; end_time: string }
  examDate?: number  // Unix timestamp (seconds)
  faculty?: { id: number | string; name: string }
  educationYear?: { id: number | string; name: string }
}

export interface HemisAbsence {
  student_id: string
  full_name: string
  absent_without_reason: number
  absent_with_reason: number
  total_absent: number
}

export interface HemisSemester {
  id: number | string
  name: string
  code: number
  educationYear?: { id: number | string; name: string }
  current?: boolean
  curriculumWeeks?: {
    id: number | string
    start_date: number
    end_date: number
    current?: boolean
  }[]
}

export interface HemisResourceFile {
  name: string
  size: string | number
  url: string
}

export type LocalResourceKind =
  | "lecture"
  | "presentation"
  | "laboratory"
  | "video_lesson"
  | "meeting_video"
  | "other"

export interface LocalResource {
  id: string
  subjectId?: string
  subjectName: string
  title: string
  comment?: string
  kind: LocalResourceKind
  trainingTypeName: string
  employeeName?: string
  meetingId?: string
  externalUrl?: string
  isActive: boolean
  file: {
    name: string
    originalName: string
    mimeType: string
    size: number
    relativePath: string
    url: string
  }
  createdAt: string
  updatedAt: string
}

export interface HemisResourceItem {
  id: number | string
  comment?: string
  resourceType?: { code: string; name: string }
  url?: string
  files?: HemisResourceFile[]
  updated_at?: number
}

export interface HemisResource {
  id: number | string
  title?: string
  comment?: string
  subject?: { id: number | string; name: string; code?: string }
  trainingType?: { code: string; name: string }
  employee?: { id: number | string; name: string }
  subjectFileResourceItems?: HemisResourceItem[]
  active?: boolean
  updated_at?: number
}

export interface HemisTask {
  id: number | string
  _student?: number | string
  subject?: { id: number | string; name: string; code?: string }
  name?: string
  comment?: string
  max_ball?: number
  deadline?: number
  trainingType?: { code: string; name: string }
  attempt_limit?: number
  attempt_count?: number | null
  files?: HemisResourceFile[]
  taskType?: { code: string; name: string }
  taskStatus?: { code: string; name: string }
  employee?: { id: number | string; name: string }
  updated_at?: number
  studentTaskActivity?: {
    id: number | string
    comment?: string
    send_date?: number
    files?: HemisResourceFile[]
    mark?: number | null
    marked_comment?: string
    marked_date?: number
  } | null
}

export interface HemisContractData {
  contractNumber?: string
  contractAmount?: string | number
  paidAmount?: string | number
  debitAmount?: string | number
  endRestDebetAmount?: string | number
  creditAmount?: string | number
  status?: string
  course?: string
  speciality?: string
  pdfLink?: string
  contractUrl?: string
  lastPaymentDate?: string
  eduYear?: string
  fullName?: string
}

export interface HemisTaskSubmission {
  id: number
  hemisTaskId: string
  studentUserId: number
  studentName: string
  groupId: number | null
  fileName: string | null
  originalName: string | null
  mimeType: string | null
  fileSize: number | null
  comment: string | null
  submittedAt: string
  downloadUrl: string | null
}

export interface HemisContractItem {
  id: number | string
  _data?: HemisContractData
  created_at?: number
  updated_at?: number
}

export interface HemisDecree {
  id: number | string
  number?: string
  name?: string
  department?: { id: number | string; name: string }
  decreeType?: { code: string; name: string }
  file?: string
  date?: number
}

export interface HemisStudentDoc {
  type?: string
  id: number | string
  name?: string
  attributes?: { label: string; value: string }[]
  file?: string
  link?: string
}

export interface HemisReference {
  id: number | string
  name?: string
  type?: string
  file?: string
  created_at?: number
}

export interface HemisCertificate {
  id: number | string
  name?: string
  certificateType?: { code: string; name: string }
  organization?: string
  score?: string | number
  file?: string
  date?: number
  created_at?: number
}

export interface HemisEmployee {
  id: number | string
  meta_id?: number | string
  first_name: string
  second_name: string
  third_name?: string
  full_name: string
  short_name?: string
  image?: string
  employee_id_number?: number | string
  gender?: { id: number | string; name: string; code?: string }
  department?: { id: number | string; name: string }
  academicDegree?: { id: number | string; name: string }
  academicRank?: { id: number | string; name: string }
  employmentForm?: { id: number | string; name: string }
  staffPosition?: { id: number | string; name: string }
  employeeStatus?: { id: number | string; name: string }
  employeeType?: { id: number | string; name: string }
  specialty?: string
  active?: boolean
  birth_date?: number
}

/* ── Admin Panel ─────────────────────────────────────────────────────── */
export interface AdminUser {
  hemisId: string
  fullName: string
  username: string
  hemisRole: string
  hemisRoleCodes: string[]
  lmsRole: string | null
  isAutoAdmin: boolean
  roleIsDefault: boolean
  groupName: string | null
  /** HEMIS surati (hemis.sies.uz/static/crop/...) — topilmasa null */
  photoUrl: string | null
  faceRegistered: boolean
  grantedBy: string | null
  grantedAt: string | null
  note: string | null
  contentCount: number
  sessionCount: number
  lastSeen: string
  createdAt: string
}

/** Bosh sahifa — faqat haqiqiy ma'lumot (sinov guruhi / Zoom test / demo'siz) */
export interface AdminStats {
  /** Tizimga kamida bir marta kirgan talabalar / xodimlar */
  totalStudents: number
  totalEmployees: number
  grantedAdmins: number
  /** content'dagi materiallar yig'indisi */
  totalContent: number
  totalVideos: number
  totalMeetings: number
  facePending: number
  /** Faqat topshiriqlar (testlar avtomatik baholanadi) */
  totalSubmissions: number
  gradedSubmissions: number
  /** Tugatilgan materiallar va imkoniyat: har material × uning guruhidagi talabalar */
  totalCompletions: number
  possibleCompletions: number
  /** Tizimga kirgan talabalardan Face ID'dan o'tganlari */
  faceRegistered: number
  activeStudents30d: number
  /** Takrorsiz foydalanuvchilar: bugun, so'nggi 7 kun va undan oldingi 7 kun */
  todayUsers: number
  activeUsers7d: number
  activeUsersPrev7d: number
  /** Talabalar kirishi qayd etila boshlangan kun (YYYY-MM-DD) */
  trackedSince: string | null
  /** Noyob mavzu bo'yicha (bir mavzu bir necha guruhda — bitta); bo'sh qism sanalmaydi */
  content: {
    videos: number
    audios: number
    presentations: number
    guides: number
    tests: number
    assignments: number
  }
}

export interface AdminTeacherStat {
  hemisId: string
  fullName: string
  lastSeen: string
  mavzular: number
  /** Mavzular mashg'ulot turi bo'yicha; turisiz = turi belgilanmaganlar */
  mavzuMaruza: number
  mavzuAmaliyot: number
  mavzuMustaqil: number
  mavzuTurisiz: number
  /** Material soni — fayli (YouTube: havolasi, test: savoli, topshiriq: fayli/matni) borlari */
  videolar: number
  audiolar: number
  taqdimotlar: number
  qollanmalar: number
  youtube: number
  testlar: number
  topshiriqlar: number
  guruhlar: number
  studentsCompleted: number
  studentsSubmitted: number
  meetingCount: number
}

export interface AdminTeacherTopic {
  topicKey: string
  title: string
  /** Ma'ruza / Amaliyot / Mustaqil ish (eski mavzularda null) */
  trainingType: string | null
  subjectName: string | null
  groupId: number | null
  groupName: string | null
  hasVideo: boolean
  hasAudio: boolean
  hasTheory: boolean
  hasQollanma: boolean
  hasYoutube: boolean
  hasTest: boolean
  hasAssignment: boolean
}

export interface AdminTeacherTopicContent {
  id: number
  kind: string | null
  type: string
  title: string
  fileName: string | null
  fileUrl: string | null
  meetingLink: string | null
  maxScore: number | null
  deadline: string | null
  /** Test savollari soni — 0 bo'lsa test talabaga ko'rsatilmaydi */
  questionCount?: number
}

export interface AdminExamQuestion {
  id: number
  questionText: string
  imageUrl: string | null
  options: string[]
  correctIndex: number
  correctIndexes: number[]
  points: number
}

export interface AdminAttendanceRow {
  groupId: number
  groupName: string
  subjectName: string
  /** Davomatni belgilagan o'qituvchi (marked_by_user_id) */
  teacherId?: number | null
  teacherName?: string | null
  lessonDate: string
  trainingType?: string | null
  total: number
  present: number
  absent: number
  excused: number
  late: number
  presentPct: number
}

/** Guruh+fan bo'yicha "talaba × varaq" jadvali. Varaq kaliti: "YYYY-MM-DD|tur" */
export interface AdminAttendanceMatrix {
  sheets: { key: string; lessonDate: string; trainingType: string | null }[]
  students: {
    studentId: number
    studentName: string
    studentIdNumber: string | null
    marks: Record<string, string>
    comments: Record<string, string>
  }[]
}

export interface AdminAttendanceDetailRow {
  studentId: number
  studentName: string
  status: string
  comment: string | null
}

export interface AdminAttendanceStudentRow {
  studentId: number
  studentName: string
  total: number
  present: number
  absent: number
  excused: number
  late: number
  presentPct: number
}

export interface AdminAttendanceStudentDetailRow {
  lessonDate: string
  trainingType?: string | null
  status: string
  comment: string | null
}

export interface PlatformAttendanceStudent {
  studentId: number
  studentName: string
  status: "present" | "absent"
}

export interface PlatformAttendanceDay {
  lessonDate: string
  subjectName: string
  total: number
  present: number
  absent: number
  presentPct: number
  isMeetingDay: boolean
  meetingMinutes: number
  students: PlatformAttendanceStudent[]
}

export interface AdminFaceRequest {
  id: string
  username: string
  reason: string | null
  status: "pending" | "approved" | "rejected"
  admin_note: string
  created_at: number
  reviewed_at: number | null
}

export type AdminModule =
  | "users" | "students" | "teachers" | "results" | "attendance"
  | "grading" | "retake" | "reedu" | "faceid" | "announcements" | "surveys" | "settings" | "permissions"

/** Admin paneliga kiradigan rollar (2026-11-27: prorektor, ta'lim sifati, o'quv-uslubiy bo'lim qo'shildi) */
export const MANAGED_ADMIN_ROLES = ["dean", "prorector", "quality", "methodist"] as const
export type ManagedAdminRole = typeof MANAGED_ADMIN_ROLES[number]
export type AdminPanelRole = "admin" | ManagedAdminRole

export interface AdminRoleMember {
  hemisId: string
  fullName: string
  position: string | null
  department: string | null
  grantedBy: string | null
  grantedAt: string | null
}

export interface AdminRoleSuggestion {
  /** LMS'ga kirgan bo'lsa — kirish ID'si; aks holda null (rol berib bo'lmaydi) */
  hemisId: string | null
  fullName: string
  position: string | null
  department: string | null
  loggedIn: boolean
  currentRole: string | null
}

export interface AdminRoleCandidate {
  hemisId: string
  fullName: string
  position: string | null
  department: string | null
  currentRole: string | null
}

export interface ModulePermission {
  module: AdminModule
  canView: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
}


/** Yakunlangan (qulflangan) amaliy topshiriq — guruh va o'qituvchi nomi bilan */
export type AdminLockedAssignment = TeacherContent & { groupName?: string | null; teacherName?: string | null }

export interface AdminTopicRow {
  topicKey: string
  title: string
  deadline: string | null
  deadlinePassed: boolean
  isReopened: boolean
  reopenedBy: string | null
  hasTest: boolean
  testId: number | null
  testMaxScore: number | null
  testAttemptsCount: number | null
  hasAssignment: boolean
  assignmentId: number | null
}

/** Telegram botda /start bosgan odam */
export interface TelegramPerson { id: string; name: string; username: string | null; isAdmin: boolean; lastSeenAt: string | null }

export const adminApi = {
  check: () => get<{ isAdmin: boolean; name: string; role: string; hemisRoles: string[]; lmsRole: string; viewableModules?: AdminModule[] }>("/api/admin/check"),

  users: (params?: { search?: string; lms_role?: string; face_id?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<{ data: AdminUser[]; total: number; roleCounts: Record<string, number> }>(`/api/admin/users${q ? `?${q}` : ""}`)
  },

  setRole: (hemisId: string, lmsRole: string, note?: string) =>
    patch<MsgRes>(`/api/admin/users/${encodeURIComponent(hemisId)}/role`, { lmsRole, note }),

  stats: () => get<{ data: AdminStats }>("/api/admin/stats"),

  teacherStats: () => get<{ data: AdminTeacherStat[] }>("/api/admin/teacher-stats"),

  teacherTopics: (teacherId: number | string) =>
    get<{ data: AdminTeacherTopic[] }>(`/api/admin/teacher-stats/${teacherId}/topics`),

  teacherTopicContent: (teacherId: number | string, topicKey: string) =>
    get<{ data: AdminTeacherTopicContent[] }>(`/api/admin/teacher-stats/${teacherId}/topics/${encodeURIComponent(topicKey)}`),

  contentFileUrl: (contentId: number) => `${BASE}/api/admin/content/${contentId}/file?token=${encodeURIComponent(getToken() ?? "")}`,

  contentQuestions: (contentId: number) =>
    get<{ data: AdminExamQuestion[] }>(`/api/admin/content/${contentId}/questions`),

  sendReportTelegram: (body: { filename: string; caption?: string; pdfBase64: string }) =>
    post<{ success: boolean; message: string }>("/api/admin/send-report-telegram", body),

  getSettings: () => get<{ data: Record<string, string> }>("/api/admin/settings"),
  saveSettings: (settings: Record<string, unknown>) => put<MsgRes>("/api/admin/settings", settings),
  testTelegram: (body: { botToken?: string; chatId?: string }) => post<MsgRes>("/api/admin/settings/telegram-test", body),
  telegramPeople: () =>
    get<{ success: boolean; data: { running: boolean; botUsername: string | null; people: TelegramPerson[] } }>("/api/admin/settings/telegram-people"),
  setTelegramAdmin: (chatId: string, isAdmin: boolean) => put<MsgRes>(`/api/admin/settings/telegram-people/${encodeURIComponent(chatId)}`, { isAdmin }),
  findTelegramChats: (body: { botToken?: string }) =>
    post<{ success: boolean; data: { botUsername: string | null; chats: { id: string; title: string; type: string }[] } }>("/api/admin/settings/telegram-chats", body),

  faceRequests: (status?: string) => {
    const q = status ? `?status=${encodeURIComponent(status)}` : ""
    return get<{ data: AdminFaceRequest[] }>(`/api/admin/face-requests${q}`)
  },

  reviewFaceRequest: (id: string, action: "approve" | "reject", note?: string) =>
    patch<MsgRes>(`/api/admin/face-requests/${id}`, { action, note }),

  /** Tashakkurnomalar: o'qituvchilar (to'liq mavzular soni, holat) va joriy sozlamalar */
  certificates: (q?: string) =>
    get<ItemRes<{ items: AdminCertificateItem[]; config: CertificateConfig }>>(
      `/api/admin/certificates${q?.trim() ? `?q=${encodeURIComponent(q.trim())}` : ""}`
    ),
  issueCertificate: (teacherUserId: number) => post<MsgRes>(`/api/admin/certificates/${teacherUserId}`, {}),
  revokeCertificate: (teacherUserId: number) => del<MsgRes>(`/api/admin/certificates/${teacherUserId}`),
  uploadCertificateTemplate: (file: File) => rawUpload<MsgRes>("/api/admin/certificates/template", file),
  resetCertificateTemplate: () => del<MsgRes>("/api/admin/certificates/template"),

  attendanceEditRequests: (status: AttendanceEditStatus) =>
    get<{ success: boolean; data: AttendanceEditRequest[]; pendingCount: number }>(
      `/api/admin/attendance-edit-requests?status=${encodeURIComponent(status)}`
    ),

  reviewAttendanceEditRequest: (id: number, action: "approve" | "reject", note?: string) =>
    patch<MsgRes>(`/api/admin/attendance-edit-requests/${id}`, { action, note }),

  sessions: (limit?: number) => {
    const q = limit ? `?limit=${limit}` : ""
    return get<{ data: unknown[] }>(`/api/admin/sessions${q}`)
  },

  /** So'nggi N kunlik kirishlar soni, kun bo'yicha (YYYY-MM-DD -> son) — bazadagi hamma sessiyaga qaraydi */
  loginTrend: (days = 7) => get<{ data: Record<string, number> }>(`/api/admin/login-trend?days=${days}`),

  /** So'nggi N oylik kirishlar soni, oy bo'yicha (YYYY-MM -> son) */
  loginTrendMonthly: (months = 6) => get<{ data: Record<string, number> }>(`/api/admin/login-trend?unit=month&months=${months}`),

  /** Masofaviy ta'lim guruhlari (bakalavr+magistr) + talaba soni, ixtiyoriy kurs/daraja filtri va sahifalash bilan */
  hemisStudents: (params?: { course?: string; degree?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<{
      success: boolean
      totalGroups: number
      totalStudents: number
      courses: { code: string; name: string }[]
      degrees: { code: string; name: string }[]
      groups: { groupId: number; groupName: string; studentCount: number }[]
    }>(`/api/admin/hemis-students${q ? `?${q}` : ""}`)
  },

  /** Bitta guruhdagi talabalar, har birining Face ID holati bilan */
  studentFaceRoster: (groupId: number) =>
    get<{ success: boolean; students: StudentFaceRow[] }>(`/api/admin/hemis-students/${groupId}/roster`),

  /** Talabaga "Face ID'ingiz eskirgan/noto'g'ri bo'lishi mumkin, qayta ro'yxatdan o'ting" so'rovini yuboradi */
  requestFaceReregister: (hemisId: number) =>
    post<{ success: boolean; message: string }>(`/api/admin/hemis-students/${hemisId}/request-face-reregister`, {}),

  /** HEMIS'da "Bekor qilingan" masofaviy talabalar (bloklash holati, buyruq bilan) */
  cancelledStudents: () => get<CancelledStudentsResponse>("/api/admin/cancelled-students"),

  /** Bekor qilinganlar ro'yxatini HEMIS'dan hozir qayta olish */
  syncCancelledStudents: () =>
    post<CancelledStudentsResponse & { sync: { total: number; added: number; removed: number } }>("/api/admin/cancelled-students/sync", {}),

  /** Bloklash / blokdan chiqarish, buyruq raqami-sanasi, izoh */
  updateCancelledStudent: (studentIdNumber: string, body: { blocked?: boolean; decreeNumber?: string | null; decreeDate?: string | null; note?: string | null }) =>
    put<{ success: boolean; student: CancelledStudentRow }>(`/api/admin/cancelled-students/${encodeURIComponent(studentIdNumber)}`, body),

  /** Maxsus ehtiyojli (ko'zi ojiz / zaif ko'ruvchi) deb belgilangan talabalar */
  accessibilityStudents: () =>
    get<{ success: boolean; students: AccessibilityStudentRow[] }>("/api/admin/accessibility-students"),

  /** Belgilash uchun talaba qidirish (ism yoki ID raqam, kamida 3 belgi) */
  searchAccessibilityCandidates: (q: string) =>
    get<{ success: boolean; students: AccessibilityCandidate[] }>(`/api/admin/accessibility-students/search?${new URLSearchParams({ q }).toString()}`),

  /** Belgilash yoki sozlamani o'zgartirish */
  saveAccessibilityStudent: (studentUserId: number, body: { timePercent?: number; skipFace?: boolean; noTabLimit?: boolean; note?: string | null }) =>
    put<{ success: boolean; student: AccessibilityStudentRow }>(`/api/admin/accessibility-students/${studentUserId}`, body),

  removeAccessibilityStudent: (studentUserId: number) =>
    del<{ success: boolean }>(`/api/admin/accessibility-students/${studentUserId}`),

  /** O'qituvchi yordamchisi (AI): kimga ko'rinadi — faqat to'liq admin */
  assistantAccessList: () =>
    get<{ success: boolean; teachers: AssistantAccessRow[] }>("/api/admin/assistant-access"),
  assistantAccessSearch: (q: string) =>
    get<{ success: boolean; teachers: AssistantAccessCandidate[] }>(`/api/admin/assistant-access/search?${new URLSearchParams({ q }).toString()}`),
  assistantAccessGrant: (teacherUserId: number) =>
    put<{ success: boolean; teacher: AssistantAccessRow }>(`/api/admin/assistant-access/${teacherUserId}`, {}),
  assistantAccessRevoke: (teacherUserId: number) =>
    del<{ success: boolean }>(`/api/admin/assistant-access/${teacherUserId}`),

  /** Face ID'dan hali o'tmagan masofaviy talabalar, guruhi bilan, 20 talik sahifalash */
  notRegisteredFace: (params?: { limit?: number; offset?: number }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<{
      success: boolean
      total: number
      students: { hemisId: number; fullName: string; groupName: string | null; studentIdNumber: string | null; adminRequestPending: boolean }[]
    }>(`/api/admin/face-id/not-registered${q ? `?${q}` : ""}`)
  },

  attendance: (params?: { groupId?: number; subject?: string; date?: string }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<{ data: AdminAttendanceRow[] }>(`/api/admin/attendance${q ? `?${q}` : ""}`)
  },

  attendanceDetail: (params: { groupId: number; subject: string; date: string; trainingType?: string | null }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<{ data: AdminAttendanceDetailRow[] }>(`/api/admin/attendance/detail?${q}`)
  },

  attendanceMatrix: (params: { groupId: number; subject: string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<{ data: AdminAttendanceMatrix }>(`/api/admin/attendance/matrix?${q}`)
  },

  attendanceStudents: (params: { groupId: number; subject: string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<{ data: AdminAttendanceStudentRow[] }>(`/api/admin/attendance/students?${q}`)
  },

  attendanceStudentDetail: (params: { groupId: number; subject: string; studentId: number }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<{ data: AdminAttendanceStudentDetailRow[] }>(`/api/admin/attendance/student-detail?${q}`)
  },

  teacherJournal: (params: { teacherId: number; groupId: number; subject: string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<{ data: JournalData }>(`/api/admin/teacher-journal?${q}`)
  },

  hemisSync: () => post<{ success: boolean; message: string; data: Record<string, unknown> }>("/api/admin/hemis-sync", {}),

  teacherInfo: (teacherId: number | string) =>
    get<{ data: { groups: { id: number; name: string }[]; subjects: string[] } }>(`/api/admin/teacher-info?teacherId=${teacherId}`),

  /** Bitta o'qituvchi+fan+guruh bo'yicha mavzular ro'yxati — deadline, qayta ochish holati */
  teacherTopicsList: (params: { teacherId: number | string; subject: string; groupId: number | string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<{ data: AdminTopicRow[] }>(`/api/admin/teacher-topics-list?${q}`)
  },
  reopenTopic: (topicKey: string) => post<MsgRes>(`/api/admin/topics/${encodeURIComponent(topicKey)}/reopen`, {}),
  closeTopic: (topicKey: string) => post<MsgRes>(`/api/admin/topics/${encodeURIComponent(topicKey)}/close`, {}),
  /** Mavzu muddatini o'zgartirish/uzaytirish; null — muddatsiz. Test, topshiriq va boshqa qismlarga birdan qo'llanadi */
  setTopicDeadline: (topicKey: string, deadline: string | null, allGroups = false) =>
    patch<MsgRes>(`/api/admin/topics/${encodeURIComponent(topicKey)}/deadline`, { deadline, allGroups }),

  platformAttendance: (params: { groupId: number; subject?: string; from?: string; to?: string }) => {
    const q = new URLSearchParams(buildParams(params)).toString()
    return get<{ data: PlatformAttendanceDay[] }>(`/api/admin/platform-attendance?${q}`)
  },

  lockedAssignments: () =>
    get<ListRes<AdminLockedAssignment>>("/api/admin/locked-assignments"),

  unlockContent: (id: number | string) =>
    patch<ItemRes<TeacherContent>>(`/api/admin/content/${id}/toggle`, {}),

  examsList: (params?: { groupId?: number; subject?: string; controlType?: string }) => {
    const q = new URLSearchParams(buildParams(params ?? {})).toString()
    return get<ListRes<AdminExamListItem>>(`/api/admin/exams${q ? `?${q}` : ""}`)
  },

  contentSubmissions: (contentId: number | string) =>
    get<ListRes<TeachingSubmission & { passed: boolean }>>(`/api/admin/content/${contentId}/submissions`),

  /** Oraliq/yakuniy nazorat bo'yicha guruhning to'liq ro'yxati (topshirmaganlar ham) */
  oraliqStudents: (contentId: number | string) =>
    get<{ success: boolean; data: AdminOraliqDetail }>(`/api/admin/oraliq/${contentId}/students`),

  /** retakeUntil (ISO) — oraliq / mustaqil ishda majburiy: ruxsat shu paytgacha */
  grantRetake: (contentId: number | string, studentUserIds: number[], reason?: string, retakeUntil?: string) =>
    post<MsgRes>(`/api/admin/content/${contentId}/retake-grants`, { studentUserIds, reason, retakeUntil }),

  revokeRetake: (contentId: number | string, studentUserId: number | string) =>
    del<MsgRes>(`/api/admin/content/${contentId}/retake-grants/${studentUserId}`),

  /** O'qituvchilarning oraliq / mustaqil ishni qayta ochish so'rovlari */
  reopenRequests: (status: ReopenStatus | "all" = "pending") =>
    get<{ success: boolean; data: ReopenRequest[]; pendingCount: number; windowDays: number; secondMaxOpenDays?: number }>(
      `/api/admin/reopen-requests?status=${encodeURIComponent(status)}`
    ),

  /** retakeUntil (ISO) — tasdiqlashda: ruxsat shu paytgacha amal qiladi */
  reviewReopenRequest: (id: number, action: "approve" | "reject", note?: string, retakeUntil?: string) =>
    patch<MsgRes & { data?: { granted: number } }>(`/api/admin/reopen-requests/${id}`, { action, note, retakeUntil }),

  announcements: () => get<ListRes<AdminAnnouncement>>("/api/admin/announcements"),

  createAnnouncement: (body: AnnouncementInput) => post<ItemRes<AdminAnnouncement>>("/api/admin/announcements", body),

  uploadAnnouncement: (file: File, meta: AnnouncementInput, onProgress: (percent: number) => void) => {
    const q = new URLSearchParams({ filename: file.name })
    for (const [key, value] of Object.entries(meta)) {
      if (value == null || value === false) continue
      q.set(key, value === true ? "1" : String(value))
    }
    return rawUploadWithProgress<ItemRes<AdminAnnouncement>>(`/api/admin/announcements/upload?${q}`, file, onProgress)
  },

  /** Yuborilgan maydonlargina o'zgaradi. removeFile — fayl olib tashlanadi;
      resurface — avval yopganlarga ham yana ko'rsatiladi (bildirishnoma ham qayta ketadi) */
  updateAnnouncement: (id: number, body: Partial<AnnouncementInput> & { removeFile?: boolean; resurface?: boolean }) =>
    put<ItemRes<AdminAnnouncement>>(`/api/admin/announcements/${id}`, body),

  /** E'lonning biriktirilgan faylini almashtirish */
  replaceAnnouncementFile: (id: number, file: File, onProgress: (percent: number) => void) =>
    rawUploadWithProgress<ItemRes<AdminAnnouncement>>(`/api/admin/announcements/${id}/file?${new URLSearchParams({ filename: file.name })}`, file, onProgress),

  /** "Javob talab qilinsin" e'loniga xodimlar yozgan javoblar */
  announcementReplies: (id: number) => get<ListRes<AnnouncementReply>>(`/api/admin/announcements/${id}/replies`),

  toggleAnnouncement: (id: number) => patch<MsgRes>(`/api/admin/announcements/${id}/toggle`, {}),

  deleteAnnouncement: (id: number) => del<MsgRes>(`/api/admin/announcements/${id}`),

  announcementFileUrl: (id: number) =>
    `${BASE}/api/announcements/${id}/file?token=${encodeURIComponent(getToken() ?? "")}`,

  /** Kengaytirilgan boshqaruv: rol x modul (Ko'rish/Yaratish/Tahrirlash/O'chirish) ruxsatlari */
  permissions: () => get<{ data: { modules: AdminModule[]; roles: Record<AdminPanelRole, ModulePermission[]> } }>("/api/admin/permissions"),

  /** Ruxsatlar sahifasi: shu roldagi xodimlar va HEMIS lavozimi/bo'limi bo'yicha tavsiyalar */
  roleMembers: (role: ManagedAdminRole) =>
    get<ItemRes<{ members: AdminRoleMember[]; suggestions: AdminRoleSuggestion[] }>>(`/api/admin/role-members?role=${role}`),

  /** Rol berish uchun LMS'ga kirgan xodimni qidirish */
  roleCandidates: (q: string) =>
    get<ListRes<AdminRoleCandidate>>(`/api/admin/role-candidates?q=${encodeURIComponent(q)}`),

  setPermission: (role: AdminPanelRole, module: AdminModule, perm: { canView: boolean; canCreate: boolean; canEdit: boolean; canDelete: boolean }) =>
    put<MsgRes>("/api/admin/permissions", { role, module, ...perm }),

  /** Audit log: kim (IP bilan) qaysi amalni bajargani */
}

/* ── E'lonlar (foydalanuvchi tomonidan ko'riladigan) ───────────────────── */
export type AnnouncementAudience = "student" | "employee" | "all"
export type AnnouncementMediaKind = "image" | "video" | "file"

export interface AnnouncementFileInfo {
  url: string
  originalName: string
  mimeType: string
  size: number
  mediaKind: AnnouncementMediaKind
}

export interface Announcement {
  id: number
  title: string | null
  message: string | null
  audience: AnnouncementAudience
  /** Javob yozmaguncha e'lon yopilmaydi (faqat xodimlarga e'lon) */
  requireReply?: boolean
  /** Javob yozish mumkin, lekin ixtiyoriy (talabalar / hammaga e'lon) */
  allowReply?: boolean
  /** Joriy foydalanuvchi javob yozib bo'lganmi */
  replied?: boolean
  file: AnnouncementFileInfo | null
  /** Muhim — boshqalaridan oldin, qizil belgi bilan */
  isImportant?: boolean
  /** "Havolani ochish" tugmasi */
  linkUrl?: string | null
  createdAt: string
}

/** Yaratish / tahrirlash. startsAt/endsAt (ISO): null — cheklovsiz */
export interface AnnouncementInput {
  title: string | null
  message: string | null
  audience: AnnouncementAudience
  requireReply?: boolean
  /** Javob yozish mumkin, lekin ixtiyoriy (talabalar / hammaga e'lon) */
  allowReply?: boolean
  startsAt?: string | null
  endsAt?: string | null
  isImportant?: boolean
  /** Qoralama — saqlanadi, lekin hech kimga ko'rinmaydi */
  isDraft?: boolean
  linkUrl?: string | null
  /** Ochilganda qo'ng'iroqcha va telefonga bildirishnoma */
  notify?: boolean
}

export interface AdminAnnouncement extends Announcement {
  isActive: boolean
  /** Rejalashtirish: ochilish / tugash vaqti (ISO), null — cheklovsiz */
  startsAt: string | null
  endsAt: string | null
  isDraft: boolean
  notify: boolean
  notifiedAt: string | null
  viewCount?: number
  createdByName: string | null
  updatedAt: string
  replyCount?: number
}

export interface AnnouncementReply {
  id: number
  userRole: string
  userId: number
  fullName: string | null
  body: string
  createdAt: string
}

/* ── Sayt bezaklari (qor yog'ishi) — tokensiz, kirish sahifasi ham o'qiydi ── */
export interface WinterConfig {
  enabled: boolean
  /** 1 (juda sekin) — 10 (juda tez) */
  speed: number
}

export const siteApi = {
  /** alphabet.newLatin — admin yangi o'zbek alifbosini yoqqan (lib/newAlphabet.ts) */
  effects: async (): Promise<{ data?: { winter?: WinterConfig; alphabet?: { newLatin: boolean } } } | null> => {
    const res = await fetch(`${BASE}/api/site/effects`, { headers: { "ngrok-skip-browser-warning": "true" } })
    return res.ok ? res.json() : null
  },
}

/* ── «Qo'llanma» bo'limi — sayt bo'yicha video va matnli qo'llanma (backend /api/guide) ── */
export type GuideRole = "oqituvchi" | "talaba"
export interface GuideSection {
  h: string
  step: number | null
  p: string[]
  steps: string[]
  p2: string | null
  table: { head: string[]; rows: string[][] } | null
  code: string | null
  figs: { img: string; cap: string }[]
  bullets: string[]
  tip: string | null
  warn: string | null
}
export interface GuideItem {
  no: number
  title: string
  name: string
  summary: string
  learn: string[]
  intro: string
  duration: number
  video: string
  vtt: string
  poster: string
  pdf: string
  pdfName: string
  sections: GuideSection[]
  faq: { q: string; a: string }[]
}
export const guideApi = {
  manifest: (role: GuideRole) => get<{ success: boolean; data: { title?: string; updated?: string; items: GuideItem[] } }>(`/api/guide/${role}`),
  mediaUrl: (role: GuideRole, file: string) => `${BASE}/api/guide/media/${role}/${encodeURIComponent(file)}`,
}

export const announcementsApi = {
  mine: () => get<ListRes<Announcement>>("/api/announcements/mine"),
  // Yo'riqnoma sahifasi uchun — popup'da "X" bosib yopilgan bo'lsa ham
  // ko'rinadigan, auditoriyaga mos barcha faol e'lonlar.
  guide: () => get<ListRes<Announcement>>("/api/announcements/guide"),
  /** "Ko'rildi" hisobi — e'lon ekranda ochilganda */
  seen: (ids: number[]) => post<MsgRes>("/api/announcements/seen", { ids }),
  dismiss: (ids: number[]) => post<MsgRes>("/api/announcements/dismiss", { ids }),
  reply: (id: number, body: string) => post<MsgRes>(`/api/announcements/${id}/reply`, { body }),
  fileUrl: (id: number) => `${BASE}/api/announcements/${id}/file?token=${encodeURIComponent(getToken() ?? "")}`,
}

/* ── Qayta o'qish (reedu) — akademik qarzdorlarni aniqlash va guruhga
   biriktirib, jarayonni oxirigacha yuritish ────────────────────────── */
export interface ReeduDebtor {
  studentUserId: number
  studentFullName: string
  studentIdNumber: string | null
  subjectName: string
  groupId: number
  groupName: string
  semester: string
  totalPoint: number
  grade: number | null
  alreadyEnrolled: boolean
}

export interface ReeduGroup {
  id: number
  name: string
  subjectName: string
  teacherUserId: number | null
  teacherFullName: string | null
  semester: string | null
  status: "active" | "closed"
  createdBy: string | null
  createdAt: string
  studentCount: number
}

export interface ReeduEnrollment {
  id: number
  reeduGroupId: number
  studentUserId: number
  studentFullName: string
  studentIdNumber: string | null
  subjectName: string
  originalGroupId: number
  originalGroupName: string | null
  semester: string | null
  debtorTotalPoint: number | null
  status: "active" | "completed" | "failed"
  finalScore: number | null
  createdAt: string
}

export interface ReeduScheduleSlot {
  id: number
  reeduGroupId: number
  weekDay: number
  startTime: string
  endTime: string
  room: string | null
}

export type ReeduGradeType = "JN" | "ON1" | "ON2" | "YN"
export interface ReeduGradeRow {
  reeduGroupId: number
  studentUserId: number
  gradeType: ReeduGradeType
  grade: number | null
}

export interface ReeduGroupDetail {
  group: ReeduGroup
  enrollments: ReeduEnrollment[]
  schedule: ReeduScheduleSlot[]
  attendance: { studentUserId: number; present: number; total: number }[]
  grades: ReeduGradeRow[]
}

export const reeduApi = {
  debtors: (semester?: string) => {
    const q = semester ? `?semester=${encodeURIComponent(semester)}` : ""
    return get<{ data: { debtors: ReeduDebtor[]; departmentId: string | null; message?: string } }>(`/api/reedu/admin/debtors${q}`)
  },

  groups: () => get<{ data: ReeduGroup[] }>("/api/reedu/admin/groups"),

  createGroup: (body: { name: string; subjectName: string; teacherUserId?: number; teacherFullName?: string; semester?: string }) =>
    post<{ data: { id: number } }>("/api/reedu/admin/groups", body),

  groupDetail: (id: number) => get<{ data: ReeduGroupDetail }>(`/api/reedu/admin/groups/${id}`),

  closeGroup: (id: number) => post<MsgRes>(`/api/reedu/admin/groups/${id}/close`, {}),

  enroll: (id: number, debtors: ReeduDebtor[]) =>
    post<{ data: { inserted: number } }>(`/api/reedu/admin/groups/${id}/enroll`, { debtors }),

  setSchedule: (id: number, slots: { weekDay: number; startTime: string; endTime: string; room?: string }[]) =>
    put<MsgRes>(`/api/reedu/admin/groups/${id}/schedule`, { slots }),

  markAttendance: (id: number, lessonDate: string, records: { studentUserId: number; status: string }[]) =>
    post<MsgRes>(`/api/reedu/admin/groups/${id}/attendance`, { lessonDate, records }),

  attendance: (id: number) => get<{ data: { studentUserId: number; lessonDate: string; status: string }[] }>(`/api/reedu/admin/groups/${id}/attendance`),

  setGrade: (id: number, studentUserId: number, gradeType: ReeduGradeType, grade: number | null) =>
    put<MsgRes>(`/api/reedu/admin/groups/${id}/grade`, { studentUserId, gradeType, grade }),

  finalize: (id: number, studentUserId: number) =>
    post<{ data: { finalScore: number; status: string } }>(`/api/reedu/admin/groups/${id}/finalize`, { studentUserId }),

  exportRecord: (id: number) =>
    get<{ data: { studentFullName: string; studentIdNumber: string | null; subjectName: string; originalGroupName: string | null; debtorTotalPoint: number | null; finalScore: number | null; status: string; readyForHemis: boolean }[] }>(`/api/reedu/admin/groups/${id}/export`),

  me: () => get<{ data: (ReeduEnrollment & { groupName: string; teacherFullName: string | null; schedule: ReeduScheduleSlot[]; grades: ReeduGradeRow[] })[] }>("/api/reedu/me"),
}

/* ── Murojaatlar (talaba -> o'qituvchi/dekanat/admin, 1:1 suhbat) ────── */
export type SupportRecipientType = "teacher" | "dean" | "admin"

export interface SupportTeacherOption {
  userId: number
  fullName: string
}

export interface ConversationListItem {
  id: number
  subject: string
  recipientType: SupportRecipientType
  recipientName: string | null
  studentName: string
  studentGroupName: string | null
  status: "open" | "closed"
  createdAt: string
  lastMessageAt: string
  closedByName: string | null
  hasUnread: boolean
}

export interface ConversationMessage {
  id: number
  senderRole: "student" | SupportRecipientType
  senderName: string
  body: string | null
  attachment: { url: string; name: string; mime: string; size: number } | null
  createdAt: string
  isStudent: boolean
}

export interface ConversationDetail {
  id: number
  subject: string
  recipientType: SupportRecipientType
  recipientName: string | null
  status: "open" | "closed"
  createdAt: string
  closedAt: string | null
  closedByName: string | null
  canClose: boolean
  canReply: boolean
  student: { fullName: string; groupName: string | null; phone: string | null; studentIdNumber: string | null }
  messages: ConversationMessage[]
}

export const supportApi = {
  teachers: () => get<ListRes<SupportTeacherOption>>("/api/support/teachers"),

  create: (body: { recipientType: SupportRecipientType; recipientUserId?: number; subject: string; message: string }) =>
    post<ItemRes<{ id: number }>>("/api/support/conversations", body),

  list: () => get<ListRes<ConversationListItem>>("/api/support/conversations"),

  detail: (id: number) => get<ItemRes<ConversationDetail>>(`/api/support/conversations/${id}`),

  sendMessage: (id: number, body: string) =>
    post<MsgRes>(`/api/support/conversations/${id}/messages`, { body }),

  sendAttachment: (id: number, file: File, caption?: string) => {
    const q = new URLSearchParams({ filename: file.name, ...(caption ? { body: caption } : {}) }).toString()
    return rawUpload<MsgRes>(`/api/support/conversations/${id}/attachment?${q}`, file)
  },

  close: (id: number) => post<MsgRes>(`/api/support/conversations/${id}/close`, {}),

  attachmentUrl: (relativeUrl: string) => {
    const token = getToken()
    return `${BASE}${relativeUrl}${token ? `?token=${encodeURIComponent(token)}` : ""}`
  },
}

/* ── Zoom integratsiyasi (har bir o'qituvchi o'z hisobini ulaydi) ────── */
export interface ZoomConnectionStatus {
  connected: boolean
  email: string | null
  status: "active" | "needs_reconnect" | "not_connected"
  configured: boolean
}

export const zoomApi = {
  status: () => get<ItemRes<ZoomConnectionStatus>>("/api/integrations/zoom/status"),
  /** Profil sahifasi uchun: ulangan hisob Zoom'dan (GET /users/me) jonli tekshiriladi */
  liveStatus: () => get<ItemRes<ZoomConnectionStatus>>("/api/integrations/zoom/status?live=1"),

  connect: () => get<ItemRes<{ url: string }>>("/api/integrations/zoom/connect?ageConfirmed=1"),

  disconnect: () => post<MsgRes>("/api/integrations/zoom/disconnect", {}),

  /** Zoom Marketplace tekshiruvchilari uchun test hisobi (/zoom/review-login) */
  reviewLogin: (login: string, password: string) =>
    post<{ success: boolean; token: string; role: "employee" }>("/api/integrations/zoom/review-login", { login, password }),
}

/* ── Sinov (demo) talabasi — talaba tomonini ko'rish uchun (backend services/sinovSandbox.ts) ── */
export const sinovApi = {
  login: (login: string, password: string) =>
    post<{ success: boolean; token: string; role: "student" }>("/api/sinov/login", { login, password }),
}

/* ── Google Meet integratsiyasi (har bir o'qituvchi o'z hisobini ulaydi) ── */
export interface GoogleMeetConnectionStatus {
  connected: boolean
  email: string | null
  status: "active" | "needs_reconnect" | "not_connected"
  configured: boolean
}

export const googleMeetApi = {
  status: () => get<ItemRes<GoogleMeetConnectionStatus>>("/api/integrations/google/status"),

  connect: () => get<ItemRes<{ url: string }>>("/api/integrations/google/connect"),

  disconnect: () => post<MsgRes>("/api/integrations/google/disconnect", {}),
}

/* ── HEMIS suratlari — /api/photos (PersonAvatar orqali ishlatiladi) ── */
export interface PhotoLookupResponse {
  students?: Record<string, string | null>
  employees?: Record<string, string | null>
  logins?: Record<string, string | null>
}

export const photosApi = {
  lookup: (ids: { students?: string[]; employees?: string[]; logins?: string[] }) => {
    const q = new URLSearchParams()
    if (ids.students?.length) q.set("students", ids.students.join(","))
    if (ids.employees?.length) q.set("employees", ids.employees.join(","))
    if (ids.logins?.length) q.set("logins", ids.logins.join(","))
    return get<PhotoLookupResponse>(`/api/photos?${q.toString()}`)
  },
  me: () => get<{ url: string | null }>("/api/photos/me"),
}

/* ── So'rovnomalar — /api/surveys (backend: services/surveyStore.ts) ──
   Talaba/o'qituvchi: /my, /:id, /:id/submit. Admin va dekanat: /manage/... */
export type SurveyQuestionType = "single" | "multiple" | "text" | "scale" | "yesno" | "rating"
export type SurveyState = "draft" | "scheduled" | "active" | "paused" | "finished" | "archived"
export type SurveyAudience = "student" | "teacher"

export interface SurveyTargetRule {
  audience: SurveyAudience
  faculties: string[]
  specialties: string[]
  courses: string[]
  groupIds: number[]
}

export interface SurveyOption { id?: number; text: string }
/** Savol qachon ko'rinadi: oldingi savolga (question — 0 dan tartib raqami) berilgan
 *  javobga qarab. value: ha/yo'q — 1/0, bitta tanlovli — variant tartib raqami. */
export interface SurveyShowIf { question: number; value: number }
export interface SurveyQuestion {
  id?: number
  type: SurveyQuestionType
  text: string
  required: boolean
  scaleMax: number | null
  allowOther: boolean
  options: SurveyOption[]
  showIf?: SurveyShowIf | null
}

export interface SurveyBase {
  id: number
  title: string
  description: string | null
  surveyType: string
  surveyTypeLabel: string
  isAnonymous: boolean
  status: "draft" | "published"
  isActive: boolean
  state: SurveyState
  startAt: string
  endAt: string
  estimatedMinutes: number | null
  reminderIntervalDays: number
  scopeFaculties: string[] | null
  createdById: string
  createdByName: string | null
  createdByRole: string
  publishedAt: string | null
  archivedAt: string | null
  createdAt: string
  updatedAt: string
}

export interface SurveyListItem extends SurveyBase {
  targetTotal: number
  completedTotal: number
  questionCount: number
  audiences: string[]
}

export interface SurveySummary {
  total: number
  active: number
  scheduled: number
  drafts: number
  archive: number
  activeRate: number
  activeCompleted: number
  activeTarget: number
}

export type StoredSurveyQuestion = Omit<SurveyQuestion, "id" | "options"> & {
  id: number
  options: { id: number; text: string }[]
  /** Shartli savol ko'ringanda majburiymi (`required` unda eski ilova uchun false keladi) */
  requiredWhenShown?: boolean
}

export interface SurveyDetail extends SurveyBase {
  targets: SurveyTargetRule[]
  questions: StoredSurveyQuestion[]
  responseCount: number
}

export interface SurveyManagerInfo {
  role: "admin" | "dean"
  faculties: string[] | null
  canView: boolean
  canCreate: boolean
  canEdit: boolean
  canDelete: boolean
  surveyTypes: Record<string, string>
}

export interface SurveyAudienceOptions {
  faculties: { name: string; count: number }[]
  specialties: { name: string; faculty: string | null; count: number }[]
  courses: { name: string; count: number }[]
  groups: { id: number; name: string; faculty: string | null; specialty: string | null; course: string | null; count: number }[]
  totalStudents: number
  surveyTypes: Record<string, string>
}

export interface SurveyPayload {
  title: string
  description: string
  surveyType: string
  isAnonymous: boolean
  isActive: boolean
  startAt: string
  endAt: string
  estimatedMinutes: number | null
  reminderIntervalDays: number
  targets: SurveyTargetRule[]
  questions: SurveyQuestion[]
  publish?: boolean
}

export interface SurveyBreakdownRow { key: string; total: number; completed: number }

export interface SurveyQuestionResult {
  id: number
  type: SurveyQuestionType
  text: string
  required: boolean
  showIfText?: string | null
  answered: number
  skipped: number
  options?: { id: number; text: string; count: number; percent: number }[]
  otherCount?: number
  otherTexts?: string[]
  texts?: string[]
  textTotal?: number
  scaleMax?: number
  distribution?: { value: number; count: number; percent: number }[]
  average?: number | null
}

export interface SurveySegment { role?: string; faculty?: string; specialty?: string; course?: string; group?: string }

export interface SurveyResults {
  survey: SurveyBase & { questionCount: number }
  participation: {
    total: number
    completed: number
    pending: number
    openedNotCompleted: number
    rate: number
    byRole: SurveyBreakdownRow[]
    byFaculty: SurveyBreakdownRow[]
    bySpecialty: SurveyBreakdownRow[]
    byCourse: SurveyBreakdownRow[]
    byGroup: SurveyBreakdownRow[]
    byDepartment: SurveyBreakdownRow[]
    trend: { date: string; count: number }[]
  }
  answers: {
    responseTotal: number
    suppressed: boolean
    minGroup: number
    segment: SurveySegment
    segmentChoices: Record<"faculty" | "specialty" | "course" | "group", { key: string; responses: number }[]>
    questions: SurveyQuestionResult[]
  }
}

export interface SurveyParticipant {
  role: string
  userId: number
  idNumber: string | null
  fullName: string
  faculty: string | null
  specialty: string | null
  course: string | null
  groupName: string | null
  department: string | null
  status: "pending" | "completed"
  openedAt: string | null
  completedAt: string | null
}

export interface SurveyExport {
  survey: SurveyBase
  questions: { id: number; type: SurveyQuestionType; text: string; scaleMax: number | null; options: { id: number; text: string }[] }[]
  responses: {
    index: number
    role: string
    fullName: string | null
    faculty: string | null
    course: string | null
    specialty: string | null
    groupName: string | null
    department: string | null
    submittedAt: string | null
    answers: Record<string, string | number>
  }[]
  participants: Omit<SurveyParticipant, "userId" | "openedAt">[]
}

export interface DeanFacultyRow { hemisId: string; fullName: string; department: string | null; faculties: string[] }

export interface MySurvey {
  id: number
  title: string
  description: string | null
  surveyTypeLabel: string
  isAnonymous: boolean
  startAt: string
  endAt: string
  estimatedMinutes: number
  questionCount: number
  state: SurveyState
  myStatus: "pending" | "completed"
  completedAt: string | null
}

export interface SurveyForm extends Omit<MySurvey, "questionCount"> {
  questions: StoredSurveyQuestion[]
}

export type SurveyAnswerValue = { optionIds?: number[]; value?: number; text?: string }

/** So'rovnoma nishoni (yon menyu, dashboard) yangilanishi uchun hodisa */
export const SURVEYS_CHANGED_EVENT = "lms:surveys-changed"

export const surveysApi = {
  // Talaba / o'qituvchi
  mine: () => get<{ success: boolean; data: MySurvey[] }>("/api/surveys/my"),
  pendingCount: () => get<{ success: boolean; count: number }>("/api/surveys/my/pending-count"),
  form: (id: number) => get<{ success: boolean; data: SurveyForm }>(`/api/surveys/${id}`),
  submit: (id: number, answers: Record<number, SurveyAnswerValue>) =>
    post<MsgRes>(`/api/surveys/${id}/submit`, { answers }),

  // Admin / dekanat
  managerInfo: () => get<{ success: boolean; data: SurveyManagerInfo }>("/api/surveys/manage/me"),
  list: () => get<{ success: boolean; data: SurveyListItem[]; summary: SurveySummary }>("/api/surveys/manage"),
  options: () => get<{ success: boolean; data: SurveyAudienceOptions }>("/api/surveys/manage/options"),
  preview: (targets: SurveyTargetRule[]) =>
    post<{ success: boolean; data: { total: number; students: number; teachers: number } }>("/api/surveys/manage/preview", { targets }),
  detail: (id: number) => get<{ success: boolean; data: SurveyDetail }>(`/api/surveys/manage/${id}`),
  create: (payload: SurveyPayload) =>
    post<{ success: boolean; message?: string; data: { id: number; published: boolean; participants?: number | null } }>("/api/surveys/manage", payload),
  update: (id: number, payload: SurveyPayload) =>
    put<{ success: boolean; data: { id: number; published: boolean; participants?: number | null } }>(`/api/surveys/manage/${id}`, payload),
  publish: (id: number) => post<{ success: boolean; data: { participants: number } }>(`/api/surveys/manage/${id}/publish`, {}),
  setActive: (id: number, active: boolean) => patch<MsgRes>(`/api/surveys/manage/${id}/active`, { active }),
  setArchived: (id: number, archived: boolean) => patch<MsgRes>(`/api/surveys/manage/${id}/archive`, { archived }),
  duplicate: (id: number) => post<{ success: boolean; data: { id: number } }>(`/api/surveys/manage/${id}/duplicate`, {}),
  remove: (id: number, force = false) => del<MsgRes>(`/api/surveys/manage/${id}${force ? "?force=1" : ""}`),
  results: (id: number, segment: SurveySegment = {}) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(segment)) if (v) q.set(k, v)
    const qs = q.toString()
    return get<{ success: boolean; data: SurveyResults }>(`/api/surveys/manage/${id}/results${qs ? `?${qs}` : ""}`)
  },
  participants: (id: number, params: { status?: string; q?: string; faculty?: string; course?: string; group?: string; role?: string; limit?: number; offset?: number }) => {
    const q = new URLSearchParams()
    for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "") q.set(k, String(v))
    return get<{ success: boolean; total: number; items: SurveyParticipant[] }>(`/api/surveys/manage/${id}/participants?${q.toString()}`)
  },
  exportData: (id: number) => get<{ success: boolean; data: SurveyExport }>(`/api/surveys/manage/${id}/export`),
  deans: () => get<{ success: boolean; data: { deans: DeanFacultyRow[]; faculties: string[] } }>("/api/surveys/manage/deans"),
  setDeanFaculties: (hemisId: string, faculties: string[]) =>
    put<MsgRes>(`/api/surveys/manage/deans/${encodeURIComponent(hemisId)}/faculties`, { faculties }),
}
