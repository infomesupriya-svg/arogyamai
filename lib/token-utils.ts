import { createClient } from "@/lib/supabase/client"

/**
 * Atomically fetches the next sequential token number for a specific
 * doctor on a specific date. Safe under concurrent writes.
 */
export const getNextSequentialToken = async (
  clinicId: string,
  doctorId: string,
  date: string // YYYY-MM-DD
): Promise<number> => {
  const supabase = createClient()
  const { data, error } = await supabase.rpc("get_next_token", {
    p_clinic_id: clinicId,
    p_doctor_id: doctorId,
    p_date: date,
  })

  if (error || typeof data !== "number") {
    console.error("Token generation failed:", error)
    throw new Error("Failed to generate token number")
  }

  return data
}

/**
 * Formats the token with optional prefix (e.g., "A-1", "B-12")
 */
export const formatToken = (number: number, prefix: string = ""): string => {
  return prefix ? `${prefix}-${number}` : `${number}`
}

/**
 * Returns today's date as YYYY-MM-DD (local timezone)
 */
export const getTodayDateString = (): string => {
  const d = new Date()
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, "0")
  const day = String(d.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}