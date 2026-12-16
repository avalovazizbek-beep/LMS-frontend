import { SignJWT, jwtVerify, type JWTPayload } from "jose"

// Kalit faqat .env (JWT_SECRET) dan olinadi. Avval kalit bo'lmasa kodda yozilgan
// umumiy qiymat ishlatilardi — repo ochiq bo'lgani uchun uni har kim ko'ra olardi
// va o'zi token yasay olardi. Endi production'da kalit yo'q yoki oddiy bo'lsa
// so'rov xato bilan to'xtaydi; faqat lokal ishlab chiqishda vaqtinchalik kalit
// har ishga tushganda tasodifiy yaratiladi (hech qayerda yozilmaydi).
const WEAK_VALUES = new Set(["secret", "changeme", "jwt_secret", "lms_super_secret_key_2024"])
const MIN_LENGTH = 16

let cachedSecret: Uint8Array | null = null

function getSecret(): Uint8Array {
  if (cachedSecret) return cachedSecret
  const value = (process.env.JWT_SECRET || "").trim()
  const weak = value.length < MIN_LENGTH || WEAK_VALUES.has(value.toLowerCase())
  if (weak) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("[hemis-jwt] JWT_SECRET .env faylida yo'q yoki juda oddiy — token yaratilmaydi")
    }
    const random = new Uint8Array(32)
    crypto.getRandomValues(random)
    cachedSecret = random
    return cachedSecret
  }
  cachedSecret = new TextEncoder().encode(value)
  return cachedSecret
}

export interface HemisTokenPayload extends JWTPayload {
  userId: string
  role: "student" | "employee"
  username?: string
  fullName?: string
  groupId?: string | number | null
  teacherGroupIds?: Array<string | number>
}

export async function signHemisToken(payload: Omit<HemisTokenPayload, keyof JWTPayload>) {
  return new SignJWT(payload as JWTPayload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecret())
}

export async function verifyHemisToken(token: string): Promise<HemisTokenPayload> {
  const { payload } = await jwtVerify(token, getSecret())
  return payload as HemisTokenPayload
}
