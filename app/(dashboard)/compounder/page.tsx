"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  LogOut, Users, Activity, Clock, Menu, Loader2, Camera,
  KeyRound, Eye, EyeOff, ChevronDown, ChevronRight, Mail, Palette, Check,
  UserCircle, MoreVertical, Plus, Search, AlertTriangle, User, Phone,
  Calendar, FileText, Stethoscope, CalendarDays, Filter, Megaphone,
  XCircle, RotateCcw, CheckCircle2, SkipForward, UserX
} from "lucide-react"
import { toast } from "sonner"
import { THEME_PRESETS, SIDEBAR_PRESETS, getPalette, applyTheme, applySidebarTheme, type ThemeKey, type SidebarKey } from "@/lib/theme"
import DarkModeToggle from "@/components/dark-mode-toggle"
import BrandLoader from "@/components/brand-loader"
import { getNextSequentialToken, formatToken, getTodayDateString } from "@/lib/token-utils"

const pad = (n: number) => String(n).padStart(2, "0")
const localDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const formatTime12 = (t: string) => {
  if (!t) return ""
  const [h, m] = t.split(":").map(Number)
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`
}
const formatDateDisplay = (d: Date) =>
  d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })

export default function CompounderDashboard() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<"dashboard" | "bookings" | "profile" | "password" | "theme">("dashboard")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [userMenu, setUserMenu] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [currentEmail, setCurrentEmail] = useState("")
  const [brandLogo, setBrandLogo] = useState("")
  const [loading, setLoading] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [emergency, setEmergency] = useState(false)

  const [clinicData, setClinicData] = useState({
    name: "", address: "", token_prefix: "A", logo_url: "",
    require_booking_fee: true, is_transactional: true,
    compounder_theme: "purple", compounder_sidebar_theme: "slate",
  })
  const [themeCompounder, setThemeCompounder] = useState<ThemeKey>("purple")
  const [sidebarCompounder, setSidebarCompounder] = useState<SidebarKey>("slate")
  const [savingTheme, setSavingTheme] = useState(false)

  const [myProfile, setMyProfile] = useState({ full_name: "", phone: "", avatar_url: "" })
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingPic, setUploadingPic] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [passwordForm, setPasswordForm] = useState({ newPassword: "", confirmPassword: "" })
  const [changingPassword, setChangingPassword] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)

  const [doctors, setDoctors] = useState<any[]>([])
  const [doctorStatus, setDoctorStatus] = useState<Record<string, { status: string; expected?: string }>>({})
  const [doctorNextSchedule, setDoctorNextSchedule] = useState<Record<string, { date: string; time: string } | null>>({})
  const [rosters, setRosters] = useState<any[]>([])
  const [allAppointments, setAllAppointments] = useState<any[]>([])
  const [todayAppointments, setTodayAppointments] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedDoctor, setSelectedDoctor] = useState<string>("")
  const [queueDoctorFilter, setQueueDoctorFilter] = useState<string>("all")
  const [addingPatient, setAddingPatient] = useState(false)
  const [patientForm, setPatientForm] = useState({
    name: "", phone: "", alt_phone: "", age: "", gender: "Male", complaint: "",
  })
  const [bookingDate, setBookingDate] = useState<string>("")
  const [appointmentDate, setAppointmentDate] = useState<string>("")
  const [availableDoctors, setAvailableDoctors] = useState<any[]>([])
  const [offDutyDoctors, setOffDutyDoctors] = useState<any[]>([])
  const [bookingDoctorFilter, setBookingDoctorFilter] = useState<string>("all")
  const [actionLoading, setActionLoading] = useState<string | null>(null)

  const loadData = async (supabase: any, cId: string) => {
    try {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const todayStr = localDateKey(today)

      const results = await Promise.allSettled([
        // Get today's appointments only (not future bookings)
const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0)
const tomorrowStart = new Date(todayStart); tomorrowStart.setDate(tomorrowStart.getDate() + 1)

        supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId)
          .gte("created_at", todayStart.toISOString())
          .lt("created_at", tomorrowStart.toISOString())
          .order("created_at", { ascending: true }),
        supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).order("created_at", { ascending: false }).limit(500),
        supabase.from("clinics").select("*").eq("id", cId).single(),
        supabase.from("doctors").select("id, name, specialty, consultation_fee, profile_picture, user_id").eq("clinic_id", cId).eq("is_active", true).order("name"),
        supabase.from("doctor_daily_status").select("doctor_id, status").eq("clinic_id", cId).eq("date", todayStr),
        supabase.from("roster").select("doctor_id, date, start_time").eq("clinic_id", cId).gte("date", todayStr).order("date", { ascending: true }),
      ])
      const todayAppts = results[0].status === 'fulfilled' ? results[0].value.data : []
      const allAppts = results[1].status === 'fulfilled' ? results[1].value.data : []
      const clinic = results[2].status === 'fulfilled' ? results[2].value.data : null
      const docs = results[3].status === 'fulfilled' ? results[3].value.data : []
      const statusData = results[4].status === 'fulfilled' ? results[4].value.data : []
      const rosterData = results[5].status === 'fulfilled' ? results[5].value.data : []

      setTodayAppointments(todayAppts || [])
      setAllAppointments(allAppts || [])
      setDoctors(docs || [])
      setRosters(rosterData || [])

      const nowMins = new Date().getHours() * 60 + new Date().getMinutes()
      const statusMap: Record<string, { status: string; expected?: string }> = {}
      const nextScheduleMap: Record<string, { date: string; time: string } | null> = {}

      docs.forEach((doc: any) => {
        const manual = statusData?.find((s: any) => s.doctor_id === doc.id)?.status
        const todayRoster = rosterData?.find((r: any) => r.doctor_id === doc.id && r.date === todayStr)

        if (manual === 'arrived') statusMap[doc.id] = { status: 'arrived' }
        else if (manual === 'left') statusMap[doc.id] = { status: 'left' }
        else if (todayRoster) {
          const [sh, sm] = todayRoster.start_time.split(':').map(Number)
          const startMins = sh * 60 + sm
          if (nowMins < startMins) statusMap[doc.id] = { status: 'expected', expected: todayRoster.start_time }
          else statusMap[doc.id] = { status: 'late' }
        } else {
          statusMap[doc.id] = { status: 'off-duty' }
        }

        const upcoming = rosterData?.filter((r: any) => r.doctor_id === doc.id && r.date > todayStr)
          .sort((a: any, b: any) => a.date.localeCompare(b.date))
        nextScheduleMap[doc.id] = upcoming && upcoming.length > 0
          ? { date: upcoming[0].date, time: upcoming[0].start_time }
          : null
      })
      setDoctorStatus(statusMap)
      setDoctorNextSchedule(nextScheduleMap)

      if (clinic) {
        setEmergency(!!clinic.emergency_mode)
        const cTheme = clinic.compounder_theme || "purple"
        const cSide = clinic.compounder_sidebar_theme || "slate"
        setClinicData({
          name: clinic.name || "", address: clinic.address || "",
          token_prefix: clinic.token_prefix || "A", logo_url: clinic.logo_url || "",
          require_booking_fee: clinic.require_booking_fee !== false,
          is_transactional: clinic.is_transactional !== false,
          compounder_theme: cTheme, compounder_sidebar_theme: cSide,
        })
        setThemeCompounder(cTheme as ThemeKey)
        setSidebarCompounder(cSide as SidebarKey)
        applyTheme(getPalette(cTheme))
        applySidebarTheme(cSide as SidebarKey)
      }
    } catch (error) {
      console.error("❌ loadData error:", error)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let ch1: any = null, ch2: any = null, ch3: any = null, ch4: any = null, clockInterval: any = null

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("clinic_id, role, platform_admin, full_name, phone, avatar_url, email")
        .eq("id", user.id)
        .single()

      if (error || !profile) { setLoading(false); return }
      if (profile.platform_admin) { router.replace("/super"); return }
      if (profile.role !== "compounder") { setLoading(false); return }
      if (!profile.clinic_id) { setLoading(false); return }

      setCurrentUserId(user.id)
      setCurrentEmail(profile.email || "")
      setMyProfile({ full_name: profile.full_name || "", phone: profile.phone || "", avatar_url: profile.avatar_url || "" })
      setClinicId(profile.clinic_id)
      setBookingDate(getTodayDateString())
      setAppointmentDate(getTodayDateString())
      // Initial availability check for today
      setTimeout(() => checkDoctorAvailability(getTodayDateString()), 100)

      const { data: platform } = await supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
      if (platform?.brand_logo_url) setBrandLogo(platform.brand_logo_url)

      await loadData(supabase, profile.clinic_id)
      if (cancelled) return

      ch1 = supabase.channel(`appts-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id))
        .subscribe()
      ch2 = supabase.channel(`clinic-live-comp-${user.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "clinics", filter: `id=eq.${profile.clinic_id}` }, (payload: any) => {
          const cTheme = payload.new.compounder_theme || "purple"
          const cSide = payload.new.compounder_sidebar_theme || "slate"
          setEmergency(!!payload.new.emergency_mode)
          setClinicData(prev => ({ ...prev, name: payload.new.name, address: payload.new.address, token_prefix: payload.new.token_prefix, logo_url: payload.new.logo_url || "", require_booking_fee: payload.new.require_booking_fee !== false, is_transactional: payload.new.is_transactional !== false, compounder_theme: cTheme, compounder_sidebar_theme: cSide }))
          setThemeCompounder(cTheme as ThemeKey)
          setSidebarCompounder(cSide as SidebarKey)
          applyTheme(getPalette(cTheme)); applySidebarTheme(cSide as SidebarKey)
        }).subscribe()
      ch3 = supabase.channel(`status-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "doctor_daily_status", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id))
        .subscribe()
      ch4 = supabase.channel(`roster-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "roster", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id))
        .subscribe()

      clockInterval = setInterval(() => loadData(supabase, profile.clinic_id), 60000)
    }
    setup()
    return () => {
      cancelled = true
      if (ch1) supabase.removeChannel(ch1)
      if (ch2) supabase.removeChannel(ch2)
      if (ch3) supabase.removeChannel(ch3)
      if (ch4) supabase.removeChannel(ch4)
      if (clockInterval) clearInterval(clockInterval)
    }
  }, [router])

  // ═══════════════════════════════════════════════════════
  // QUEUE CONTROL ACTIONS
  // ═══════════════════════════════════════════════════════

  const updateAppointmentStatus = async (apptId: string, newStatus: string, actionName: string) => {
    if (!clinicId) return
    setActionLoading(apptId)
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ status: newStatus }).eq("id", apptId)
    if (error) {
      toast.error(`${actionName} failed: ${error.message}`)
    } else {
      toast.success(`${actionName} successful`)
      await loadData(supabase, clinicId)
    }
    setActionLoading(null)
  }

  const callNextPatient = async () => {
    // Find first waiting patient (ordered by token_number) for selected doctor filter
    const supabase = createClient()
    let query = supabase.from("appointments")
      .select("id, token_number, patient_name")
      .eq("clinic_id", clinicId)
      .eq("status", "waiting")
      .gte("created_at", new Date().toISOString().split('T')[0] + "T00:00:00")
      .order("token_number", { ascending: true })
      .limit(1)

    if (queueDoctorFilter !== "all") {
      query = query.eq("doctor_id", queueDoctorFilter)
    }

    const { data, error } = await query
    if (error || !data || data.length === 0) {
      toast.error("No waiting patients to call")
      return
    }
    const next = data[0]
    await updateAppointmentStatus(next.id, "in_consultation", `Called ${next.patient_name}`)
  }

  const skipPatient = async (appt: any) => {
    if (!confirm(`Mark ${appt.patient_name} as absent? They will move to the bottom of the queue.`)) return
    await updateAppointmentStatus(appt.id, "skipped", `${appt.patient_name} marked absent`)
  }

  const cancelPatient = async (appt: any) => {
    if (!confirm(`Cancel booking for ${appt.patient_name}? This cannot be undone.`)) return
    await updateAppointmentStatus(appt.id, "cancelled", `${appt.patient_name} cancelled`)
  }

  const restorePatient = async (appt: any) => {
    await updateAppointmentStatus(appt.id, "waiting", `${appt.patient_name} restored to queue`)
  }

  const completePatient = async (appt: any) => {
    await updateAppointmentStatus(appt.id, "completed", `${appt.patient_name} consultation completed`)
  }

  // ═══════════════════════════════════════════════════════
  // ADD PATIENT
  // ═══════════════════════════════════════════════════════
    const checkDoctorAvailability = async (selectedDate: string) => {
    if (!clinicId || !selectedDate) return
    
    const supabase = createClient()
    
    // Fetch roster for the selected date
    const { data: rosterData, error } = await supabase
      .from("roster")
      .select("doctor_id, date, start_time")
      .eq("clinic_id", clinicId)
      .eq("date", selectedDate)
    
    if (error) {
      console.error("Failed to fetch roster:", error)
      return
    }
    
    // Get doctor IDs who have roster on this date
    const scheduledDoctorIds = new Set(rosterData?.map((r: any) => r.doctor_id) || [])
    
    // Split doctors into available and off-duty
    const available = doctors.filter((doc: any) => scheduledDoctorIds.has(doc.id))
    const offDuty = doctors.filter((doc: any) => !scheduledDoctorIds.has(doc.id))
    
    setAvailableDoctors(available)
    setOffDutyDoctors(offDuty)
    
    // If currently selected doctor is off-duty, clear selection
    if (selectedDoctor && !scheduledDoctorIds.has(selectedDoctor)) {
      setSelectedDoctor("")
      toast.warning("Selected doctor is off-duty on this date. Please choose another.")
    }
  }
  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clinicId || !selectedDoctor) { toast.error("Please select a doctor first"); return }
    if (!patientForm.name || !patientForm.phone) { toast.error("Name and phone are required"); return }
    if (emergency) { toast.error("🚨 Queue is paused in emergency mode"); return }

    setAddingPatient(true)
    const supabase = createClient()
    try {
      const tokenNumber = await getNextSequentialToken(clinicId, selectedDoctor, appointmentDate)

      const insertData: any = {
        clinic_id: clinicId, doctor_id: selectedDoctor,
        patient_name: patientForm.name.trim(), patient_phone: patientForm.phone.trim(),
        token_number: tokenNumber, status: "waiting", booking_fee_paid: false,
        created_at: new Date(appointmentDate + "T00:00:00").toISOString(),
      }
      if (patientForm.alt_phone?.trim()) insertData.patient_phone_alt = patientForm.alt_phone.trim()
      if (patientForm.complaint?.trim()) insertData.complaint = patientForm.complaint.trim()

      const { error } = await supabase.from("appointments").insert(insertData)
      if (error && error.message.includes("column")) {
        const { error: retryErr } = await supabase.from("appointments").insert({
          clinic_id: clinicId, doctor_id: selectedDoctor,
          patient_name: patientForm.name.trim(), patient_phone: patientForm.phone.trim(),
          token_number: tokenNumber, status: "waiting", booking_fee_paid: false,
          created_at: new Date().toISOString(),
        })
        if (retryErr) throw retryErr
      } else if (error) throw error

      const isToday = appointmentDate === getTodayDateString()
      toast.success(`✅ Patient added for ${isToday ? "today" : formatDateDisplay(new Date(appointmentDate))} — Token: ${formatToken(tokenNumber, clinicData.token_prefix)}`)
      setPatientForm({ name: "", phone: "", alt_phone: "", age: "", gender: "Male", complaint: "" })
      await loadData(supabase, clinicId)
    } catch (err: any) {
      toast.error("Failed to add patient: " + (err?.message || "Unknown error"))
    } finally {
      setAddingPatient(false)
    }
  }

  // ═══════════════════════════════════════════════════════
  // PROFILE / PASSWORD / THEME
  // ═══════════════════════════════════════════════════════

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !currentUserId) return
    if (!file.type.startsWith('image/')) { toast.error("Select an image"); return }
    if (file.size > 5 * 1024 * 1024) { toast.error("Max 5MB"); return }
    setUploadingPic(true)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const path = `compounder-avatars/${currentUserId}.${ext}`
      const { error: upErr } = await supabase.storage.from('doctor-profiles').upload(path, file, { upsert: true })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(path)
      const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", currentUserId)
      if (dbErr) throw dbErr
      setMyProfile(prev => ({ ...prev, avatar_url: publicUrl }))
      toast.success("Profile picture updated")
    } catch (err: any) { toast.error("Upload failed: " + (err?.message || "Unknown error")) } finally {
      setUploadingPic(false); if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const saveProfile = async () => {
    if (!currentUserId) return
    setSavingProfile(true)
    const supabase = createClient()
    const { error } = await supabase.from("profiles").update({ full_name: myProfile.full_name, phone: myProfile.phone }).eq("id", currentUserId)
    if (error) toast.error("Save failed: " + error.message)
    else toast.success("Profile saved")
    setSavingProfile(false)
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (passwordForm.newPassword !== passwordForm.confirmPassword) { toast.error("Passwords do not match"); return }
    if (passwordForm.newPassword.length < 6) { toast.error("Min 6 characters"); return }
    setChangingPassword(true)
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword })
    if (error) toast.error("Failed: " + error.message)
    else { toast.success("✅ Password changed"); setPasswordForm({ newPassword: "", confirmPassword: "" }) }
    setChangingPassword(false)
  }

  const handleSaveTheme = async () => {
    if (!clinicId) return
    setSavingTheme(true)
    const supabase = createClient()
    const { error } = await supabase.from("clinics").update({ compounder_theme: themeCompounder, compounder_sidebar_theme: sidebarCompounder }).eq("id", clinicId)
    if (error) toast.error("Failed to save theme")
    else { toast.success("🎨 Theme updated"); applyTheme(getPalette(themeCompounder)); applySidebarTheme(sidebarCompounder) }
    setSavingTheme(false)
  }

  const handleLogout = async () => { setUserMenu(false); const supabase = createClient(); await supabase.auth.signOut(); router.push("/login") }

  // ═══════════════════════════════════════════════════════
  // HELPERS & DERIVED DATA
  // ═══════════════════════════════════════════════════════

  const getDoctorStatusInfo = (docId: string) => {
    const s = doctorStatus[docId]
    if (!s) return { label: "—", color: "text-slate-400", bg: "bg-slate-100", icon: "⚪" }
    if (s.status === 'arrived') return { label: "Present", color: "text-green-700", bg: "bg-green-100", icon: "🟢" }
    if (s.status === 'left') return { label: "Left", color: "text-red-700", bg: "bg-red-100", icon: "🔴" }
    if (s.status === 'expected') return { label: `Expected ${formatTime12(s.expected || "")}`, color: "text-amber-700", bg: "bg-amber-100", icon: "🟡" }
    if (s.status === 'late') return { label: "Late", color: "text-red-700", bg: "bg-red-100", icon: "🔴" }
    return { label: "Off Duty", color: "text-slate-500", bg: "bg-slate-100", icon: "⚪" }
  }

  // Sort appointments: waiting/in_consultation first (by token), then skipped, then others
  const sortedTodayAppointments = useMemo(() => {
    const statusOrder: Record<string, number> = {
      'in_consultation': 0,
      'waiting': 1,
      'skipped': 2,
      'booked': 3,
      'completed': 4,
      'cancelled': 5,
    }
    return [...todayAppointments].sort((a: any, b: any) => {
      const ao = statusOrder[a.status] ?? 99
      const bo = statusOrder[b.status] ?? 99
      if (ao !== bo) return ao - bo
      return (a.token_number || 0) - (b.token_number || 0)
    })
  }, [todayAppointments])

  const filteredDashboardQueue = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    let filtered = sortedTodayAppointments
    if (queueDoctorFilter !== "all") filtered = filtered.filter((a: any) => a.doctor_id === queueDoctorFilter)
    if (q) filtered = filtered.filter((a: any) =>
      (a.patient_name || "").toLowerCase().includes(q) ||
      (a.patient_phone || "").includes(q) ||
      (String(a.token_number) || "").toLowerCase().includes(q)
    )
    return filtered
  }, [sortedTodayAppointments, searchQuery, queueDoctorFilter])

  const activeQueue = filteredDashboardQueue.filter((a: any) =>
    a.status === "waiting" || a.status === "in_consultation" || a.status === "booked"
  )
  const skippedQueue = filteredDashboardQueue.filter((a: any) => a.status === "skipped")

  // Next patient to call (first waiting for selected doctor filter)
  const nextPatient = useMemo(() => {
    const waiting = activeQueue.filter((a: any) => a.status === "waiting" || a.status === "booked")
    return waiting.length > 0 ? waiting[0] : null
  }, [activeQueue])

  // Currently in consultation
  const currentPatient = useMemo(() => {
    return activeQueue.find((a: any) => a.status === "in_consultation") || null
  }, [activeQueue])

  const filteredBookings = useMemo(() => {
    let filtered = allAppointments
    if (bookingDate) {
      filtered = filtered.filter((a: any) => {
        const d = new Date(a.created_at)
        const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
        return key === bookingDate
      })
    }
    if (bookingDoctorFilter !== "all") filtered = filtered.filter((a: any) => a.doctor_id === bookingDoctorFilter)
    return filtered
  }, [allAppointments, bookingDate, bookingDoctorFilter])

  const dashboardStats = useMemo(() => ({
    total: todayAppointments.length,
    waiting: todayAppointments.filter((a: any) => a.status === "waiting" || a.status === "booked").length,
    inConsult: todayAppointments.filter((a: any) => a.status === "in_consultation").length,
    completed: todayAppointments.filter((a: any) => a.status === "completed").length,
    skipped: todayAppointments.filter((a: any) => a.status === "skipped").length,
  }), [todayAppointments])

  const compounderPalette = getPalette(clinicData.compounder_theme as ThemeKey)
  const primaryBg = compounderPalette.primary
  const primaryHover = compounderPalette.primaryHover
  const primaryText = compounderPalette.primaryText
  const primaryLight = compounderPalette.primaryLight

  const navItems = [
    { id: "dashboard", label: "Dashboard", icon: Activity },
    { id: "bookings", label: "Booking Details", icon: FileText },
  ] as const

  const settingsChildren = [
    { id: "profile", label: "Profile", icon: User },
    { id: "password", label: "Change Password", icon: KeyRound },
    { id: "theme", label: "Theme Colors", icon: Palette },
  ] as const
  const isSettingsActive = activeTab === "profile" || activeTab === "password" || activeTab === "theme"

  if (loading) return <BrandLoader message="Opening patient queue" />

  return (
    <div className="flex h-screen bg-[var(--bg-page)]">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}
      {userMenu && <div className="fixed inset-0 z-40" onClick={() => setUserMenu(false)} />}

      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 flex flex-col transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 ${!sidebarVisible ? "md:hidden" : ""}`}
        style={{ backgroundColor: 'var(--theme-sidebar-bg)', color: '#e2e8f0' }}>

        <div className="px-4 py-4 flex items-center justify-center" style={{ borderBottom: '1px solid var(--theme-sidebar-border)' }}>
          {brandLogo ? (
            <div className="bg-white rounded-lg px-4 py-3 flex items-center justify-center w-full">
              <img src={brandLogo} alt="ArogyaMai" className="h-12 w-auto max-w-full object-contain" />
            </div>
          ) : (
            <div className="h-12 w-12 rounded-lg bg-purple-600 flex items-center justify-center text-white font-bold text-xl">A</div>
          )}
        </div>

        <div className="px-5 py-4 flex items-center gap-3" style={{ borderBottom: '1px solid var(--theme-sidebar-border)' }}>
          {clinicData.logo_url ? (
            <img src={clinicData.logo_url} alt="Clinic" className="h-10 w-10 rounded-xl object-contain bg-white p-1 shadow-sm" />
          ) : (
            <div className="h-10 w-10 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-sm" style={{ backgroundColor: primaryBg }}>{(clinicData.name || "C").charAt(0).toUpperCase()}</div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-bold text-sm text-white truncate leading-tight">{clinicData.name || "Clinic"}</h1>
            <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--theme-sidebar-muted)' }}>Compounder Panel</p>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map(item => (
            <button key={item.id} onClick={() => { setActiveTab(item.id as any); setSidebarOpen(false) }}
              className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeTab === item.id ? "text-white" : "hover:text-white"}`}
              style={activeTab === item.id ? { backgroundColor: primaryBg } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
              onMouseEnter={(e) => { if (activeTab !== item.id) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
              onMouseLeave={(e) => { if (activeTab !== item.id) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
              <item.icon className="h-5 w-5" /> {item.label}
            </button>
          ))}
          <div className="pt-2">
            <button onClick={() => setSettingsOpen(!settingsOpen)} className="w-full flex items-center justify-between px-4 py-2.5 rounded-lg text-sm font-medium transition-colors hover:text-white"
              style={{ color: isSettingsActive ? '#e2e8f0' : 'var(--theme-sidebar-muted)', backgroundColor: isSettingsActive ? primaryBg : 'transparent' }}
              onMouseEnter={(e) => { if (!isSettingsActive) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
              onMouseLeave={(e) => { if (!isSettingsActive) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
              <span className="flex items-center gap-3">⚙️ Settings</span>
              {settingsOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            {settingsOpen && (
              <div className="mt-1 space-y-1 pl-3">
                {settingsChildren.map(child => (
                  <button key={child.id} onClick={() => { setActiveTab(child.id as any); setSidebarOpen(false) }}
                    className="w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm font-medium transition-colors hover:text-white"
                    style={activeTab === child.id ? { backgroundColor: primaryBg, color: '#fff' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}>
                    <child.icon className="h-4 w-4" /> {child.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        <div className="p-3 relative" style={{ borderTop: '1px solid var(--theme-sidebar-border)' }}>
          {userMenu && (
            <div className="absolute bottom-full left-3 right-3 mb-2 rounded-xl overflow-hidden shadow-2xl border" style={{ backgroundColor: 'var(--theme-sidebar-bg)', borderColor: 'var(--theme-sidebar-border)' }}>
              {[
                { label: "My Profile", icon: UserCircle, action: () => { setActiveTab("profile"); setUserMenu(false) } },
                { label: "Change Password", icon: KeyRound, action: () => { setActiveTab("password"); setUserMenu(false) } },
                { label: "Logout", icon: LogOut, action: handleLogout, danger: true },
              ].map((item, i) => (
                <button key={i} onClick={item.action} className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${item.danger ? 'text-red-400 hover:bg-red-500/10' : 'text-slate-200 hover:text-white'}`}>
                  <item.icon className="h-4 w-4" /> {item.label}
                </button>
              ))}
            </div>
          )}
          <button onClick={() => setUserMenu(!userMenu)} className="w-full flex items-center gap-3 p-2 rounded-lg transition-colors hover:bg-white/5">
            <div className="relative flex-shrink-0">
              {myProfile.avatar_url ? (
                <img src={myProfile.avatar_url} alt="Profile" className="h-9 w-9 rounded-full object-cover border-2" style={{ borderColor: primaryBg }} />
              ) : (
                <div className="h-9 w-9 rounded-full flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: primaryBg }}>{(myProfile.full_name || currentEmail || "U").charAt(0).toUpperCase()}</div>
              )}
              {uploadingPic && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-3 w-3 animate-spin text-white" /></div>}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-sm font-semibold text-white truncate leading-tight">{myProfile.full_name || currentEmail || "User"}</p>
              <p className="text-[11px] truncate" style={{ color: 'var(--theme-sidebar-muted)' }}>Compounder</p>
            </div>
            <MoreVertical className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--theme-sidebar-muted)' }} />
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <header className="bg-[var(--bg-surface)] border-b border-[var(--border-default)] px-4 md:px-8 py-3 md:py-4 flex justify-between items-center sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-3">
            <button onClick={() => { if (window.innerWidth < 768) setSidebarOpen(!sidebarOpen); else setSidebarVisible(!sidebarVisible) }}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] transition-all" style={{ color: primaryText }}>
              <Menu className="h-5 w-5" /><span className="text-xs font-semibold hidden sm:inline">{sidebarVisible ? "Hide Menu" : "Show Menu"}</span>
            </button>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-[var(--text-primary)]">
                {activeTab === "dashboard" ? "Dashboard" : activeTab === "bookings" ? "Booking Details" : activeTab === "profile" ? "My Profile" : activeTab === "password" ? "Change Password" : "Theme Colors"}
              </h2>
              {clinicData.name && <p className="text-xs md:text-sm font-semibold flex items-center gap-1 mt-0.5" style={{ color: primaryText }}>{clinicData.name}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 md:gap-3">
            {emergency && <Badge className="bg-red-100 text-red-700 border border-red-200 px-2 md:px-3 py-1 animate-pulse text-xs md:text-sm">🚨 EMERGENCY</Badge>}
            <DarkModeToggle />
          </div>
        </header>

        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 md:space-y-8">

          {/* ═══════════════════════════════════════════════════════
              DASHBOARD TAB
          ═══════════════════════════════════════════════════════ */}
          {activeTab === "dashboard" && (
            <>
              {/* Stats */}
              <div className="grid grid-cols-2 md:grid-cols-5 gap-3 md:gap-4">
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-[var(--text-primary)]">{dashboardStats.total}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Total Today</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-blue-600">{dashboardStats.waiting}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Waiting</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-orange-600">{dashboardStats.inConsult}</div><p className="text-xs text-[var(--text-secondary)] mt-1">In Consult</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-amber-600">{dashboardStats.skipped}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Absent</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-green-600">{dashboardStats.completed}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Completed</p></CardContent></Card>
              </div>

              {/* Doctor Status Strip */}
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base"><Stethoscope className="h-4 w-4" style={{ color: primaryText }} /> Doctor Status Today</CardTitle>
                  <CardDescription className="text-xs">Live status + next scheduled date</CardDescription>
                </CardHeader>
                <CardContent>
                  {doctors.length === 0 ? (
                    <p className="text-center text-[var(--text-secondary)] py-4">No doctors configured.</p>
                  ) : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2">
                      {doctors.map((doc: any) => {
                        const st = getDoctorStatusInfo(doc.id)
                        const next = doctorNextSchedule[doc.id]
                        return (
                          <div key={doc.id} className="flex items-center gap-3 p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] hover:shadow-sm transition-shadow">
                            <div className={`h-10 w-10 rounded-full flex items-center justify-center text-lg flex-shrink-0 ${st.bg}`}>{st.icon}</div>
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-sm text-[var(--text-primary)] truncate">{doc.name}</p>
                              <p className="text-[11px] text-[var(--text-secondary)] truncate">{doc.specialty || "General"}</p>
                              <div className="flex items-center gap-1 mt-1">
                                <Badge className={`${st.bg} ${st.color} text-[10px] px-1.5 py-0`}>{st.label}</Badge>
                              </div>
                              {next && (
                                <p className="text-[10px] text-[var(--text-tertiary)] mt-1 flex items-center gap-1">
                                  <CalendarDays className="h-2.5 w-2.5" />
                                  Next: {formatDateDisplay(new Date(next.date))} · {formatTime12(next.time)}
                                </p>
                              )}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              {/* ═══════════════════════════════════════════════════════
                  QUEUE CONTROL PANEL
              ═══════════════════════════════════════════════════════ */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Next Up Card */}
                <Card className={`bg-[var(--bg-surface)] border-2 ${nextPatient ? 'border-blue-400' : 'border-[var(--border-default)] border-dashed'}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Megaphone className="h-5 w-5 text-blue-600" /> Next Up
                    </CardTitle>
                    <CardDescription className="text-xs">First patient in queue — click to call</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {nextPatient ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-4 p-3 bg-blue-50 dark:bg-blue-950/30 rounded-lg border border-blue-200 dark:border-blue-900">
                          <div className="h-14 w-14 rounded-full flex items-center justify-center font-bold text-xl flex-shrink-0" style={{ backgroundColor: primaryBg, color: '#fff' }}>
                            {clinicData.token_prefix ? `${clinicData.token_prefix}-${nextPatient.token_number}` : nextPatient.token_number}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-lg text-[var(--text-primary)] truncate">{nextPatient.patient_name}</p>
                            <p className="text-sm text-[var(--text-secondary)] flex items-center gap-2">
                              <Phone className="h-3 w-3" /> {nextPatient.patient_phone}
                            </p>
                            <p className="text-xs text-[var(--text-tertiary)] mt-1">
                              🩺 {nextPatient.doctors?.name || "—"} {nextPatient.complaint && `• ${nextPatient.complaint}`}
                            </p>
                          </div>
                        </div>
                        <Button onClick={callNextPatient} disabled={!!actionLoading || emergency}
                          className="w-full h-12 text-white font-semibold text-base"
                          style={{ backgroundColor: primaryBg }}>
                          {actionLoading === nextPatient.id ? (
                            <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Calling...</>
                          ) : (
                            <><Megaphone className="mr-2 h-5 w-5" /> 📢 Call This Patient</>
                          )}
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-[var(--text-secondary)]">
                        <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p className="font-medium">No patients waiting</p>
                        <p className="text-xs mt-1">Add a patient or wait for new bookings</p>
                      </div>
                    )}
                  </CardContent>
                </Card>

                {/* Currently with Doctor Card */}
                <Card className={`bg-[var(--bg-surface)] border-2 ${currentPatient ? 'border-orange-400' : 'border-[var(--border-default)] border-dashed'}`}>
                  <CardHeader className="pb-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Stethoscope className="h-5 w-5 text-orange-600" /> Currently with Doctor
                    </CardTitle>
                    <CardDescription className="text-xs">Patient in consultation right now</CardDescription>
                  </CardHeader>
                  <CardContent>
                    {currentPatient ? (
                      <div className="space-y-3">
                        <div className="flex items-center gap-4 p-3 bg-orange-50 dark:bg-orange-950/30 rounded-lg border border-orange-200 dark:border-orange-900">
                          <div className="h-14 w-14 rounded-full flex items-center justify-center font-bold text-xl flex-shrink-0 animate-pulse" style={{ backgroundColor: '#ea580c', color: '#fff' }}>
                            {clinicData.token_prefix ? `${clinicData.token_prefix}-${currentPatient.token_number}` : currentPatient.token_number}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-lg text-[var(--text-primary)] truncate">{currentPatient.patient_name}</p>
                            <p className="text-sm text-[var(--text-secondary)] flex items-center gap-2">
                              <Phone className="h-3 w-3" /> {currentPatient.patient_phone}
                            </p>
                            <p className="text-xs text-[var(--text-tertiary)] mt-1">
                              🩺 {currentPatient.doctors?.name || "—"}
                            </p>
                          </div>
                        </div>
                        <Button onClick={() => completePatient(currentPatient)} disabled={!!actionLoading}
                          className="w-full h-12 text-white font-semibold text-base bg-green-600 hover:bg-green-700">
                          {actionLoading === currentPatient.id ? (
                            <><Loader2 className="mr-2 h-5 w-5 animate-spin" /> Completing...</>
                          ) : (
                            <><CheckCircle2 className="mr-2 h-5 w-5" /> ✅ Mark Consultation Complete</>
                          )}
                        </Button>
                      </div>
                    ) : (
                      <div className="text-center py-8 text-[var(--text-secondary)]">
                        <Stethoscope className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p className="font-medium">No patient in consultation</p>
                        <p className="text-xs mt-1">Call the next patient to start</p>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {/* Add Patient + Queue */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-1 h-fit bg-[var(--bg-surface)] border-[var(--border-default)]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><Plus className="h-5 w-5" style={{ color: primaryText }} /> Add New Patient</CardTitle>
                    {emergency && <p className="text-xs text-red-600 flex items-center gap-1 mt-1"><AlertTriangle className="h-3 w-3" /> Queue is paused</p>}
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddPatient} className="space-y-3">
                      <div>
  <label className="text-xs font-medium text-[var(--text-secondary)]">Appointment Date *</label>
  <Input 
    type="date" 
    value={appointmentDate} 
    onChange={e => {
      setAppointmentDate(e.target.value)
      checkDoctorAvailability(e.target.value)
    }}
    min={getTodayDateString()}
    max={(() => { const d = new Date(); d.setDate(d.getDate() + 90); return localDateKey(d) })()}
    disabled={emergency}
    className="h-9"
  />
</div>

    <div>
      <label className="text-xs font-medium text-[var(--text-secondary)]">Select Doctor *</label>
      <select value={selectedDoctor} onChange={e => setSelectedDoctor(e.target.value)} required disabled={emergency || availableDoctors.length === 0}
        className="w-full border border-[var(--border-default)] rounded-md px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:bg-[var(--bg-subtle)]">
        <option value="">-- Choose Doctor --</option>
        {availableDoctors.map((doc: any) => {
          const st = getDoctorStatusInfo(doc.id)
          return (
            <option key={doc.id} value={doc.id}>
              {st.icon} {doc.name} {doc.specialty ? `(${doc.specialty})` : ""} — {st.label}
            </option>
          )
        })}
        {offDutyDoctors.map((doc: any) => (
          <option key={doc.id} value={doc.id} disabled className="text-gray-400 opacity-50">
            ⚪ {doc.name} {doc.specialty ? `(${doc.specialty})` : ""} — Off Duty
          </option>
        ))}
      </select>
      {offDutyDoctors.length > 0 && (
        <p className="text-xs text-amber-600 mt-1">
          ⚠️ {offDutyDoctors.length} doctor(s) off-duty on {formatDateDisplay(new Date(appointmentDate))}
        </p>
      )}
    </div>
                      <div>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">Patient Name *</label>
                        <Input value={patientForm.name} onChange={e => setPatientForm({ ...patientForm, name: e.target.value })} placeholder="Full name" required disabled={emergency} />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">Phone Number *</label>
                        <Input value={patientForm.phone} onChange={e => setPatientForm({ ...patientForm, phone: e.target.value })} placeholder="+91 98765 43210" required disabled={emergency} />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">Alternative Phone</label>
                        <Input value={patientForm.alt_phone} onChange={e => setPatientForm({ ...patientForm, alt_phone: e.target.value })} placeholder="+91 98765 00000 (optional)" disabled={emergency} />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs font-medium text-[var(--text-secondary)]">Age</label>
                          <Input type="number" value={patientForm.age} onChange={e => setPatientForm({ ...patientForm, age: e.target.value })} placeholder="25" disabled={emergency} />
                        </div>
                        <div>
                          <label className="text-xs font-medium text-[var(--text-secondary)]">Gender</label>
                          <select value={patientForm.gender} onChange={e => setPatientForm({ ...patientForm, gender: e.target.value })} disabled={emergency}
                            className="w-full border border-[var(--border-default)] rounded-md px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)]">
                            <option>Male</option><option>Female</option><option>Other</option>
                          </select>
                        </div>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">Complaint / Reason</label>
                        <Textarea value={patientForm.complaint} onChange={e => setPatientForm({ ...patientForm, complaint: e.target.value })} placeholder="e.g., Fever, headache" rows={2} disabled={emergency} />
                      </div>
                      <Button type="submit" disabled={addingPatient || emergency || !selectedDoctor} className="w-full text-white" style={{ backgroundColor: primaryBg }}>
                        {addingPatient ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Adding...</> : <><Plus className="mr-2 h-4 w-4" /> Add to Queue</>}
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2 bg-[var(--bg-surface)] border-[var(--border-default)]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base"><Users className="h-5 w-5" style={{ color: primaryText }} /> Today's Patient Queue</CardTitle>
                    <div className="flex gap-2 mt-3 overflow-x-auto pb-1">
                      <button onClick={() => setQueueDoctorFilter("all")}
                        className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${queueDoctorFilter === "all" ? "text-white shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"}`}
                        style={queueDoctorFilter === "all" ? { backgroundColor: primaryBg } : undefined}>
                        All Doctors ({todayAppointments.length})
                      </button>
                      {doctors.map((doc: any) => {
                        const count = todayAppointments.filter((a: any) => a.doctor_id === doc.id).length
                        if (count === 0 && queueDoctorFilter !== doc.id) return null
                        const isActive = queueDoctorFilter === doc.id
                        const st = getDoctorStatusInfo(doc.id)
                        return (
                          <button key={doc.id} onClick={() => setQueueDoctorFilter(doc.id)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition-all ${isActive ? "text-white shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"}`}
                            style={isActive ? { backgroundColor: primaryBg } : undefined}>
                            {st.icon} {doc.name.split(' ').slice(0, 2).join(' ')} ({count})
                          </button>
                        )
                      })}
                    </div>
                    <div className="relative mt-2">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
                      <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search by name, phone, or token..." className="pl-9 h-9 text-sm" />
                    </div>
                  </CardHeader>
                  <CardContent>
                    {filteredDashboardQueue.length === 0 ? (
                      <div className="text-center py-12 text-[var(--text-secondary)]">
                        <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p className="font-medium">{searchQuery ? "No patients match your search" : "No patients in queue yet"}</p>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        {/* Active Queue (waiting + in_consultation) */}
                        {activeQueue.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-[var(--text-secondary)] mb-2 uppercase tracking-wide">Active Queue ({activeQueue.length})</p>
                            <div className="space-y-2">
                              {activeQueue.map((a: any) => {
                                const isInConsult = a.status === "in_consultation"
                                const isNext = nextPatient?.id === a.id
                                return (
                                  <div key={a.id} className={`p-3 rounded-lg border gap-2 flex items-center justify-between ${
                                    isInConsult ? "bg-orange-50 border-orange-300 dark:bg-orange-950/30" :
                                    isNext ? "bg-blue-50 border-blue-300 dark:bg-blue-950/30 ring-2 ring-blue-400" :
                                    "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"
                                  }`}>
                                    <div className="flex items-center gap-3 flex-1 min-w-0">
                                      <div className={`h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 ${
                                        isInConsult ? "bg-orange-500 text-white animate-pulse" :
                                        isNext ? "bg-blue-600 text-white" :
                                        ""
                                      }`} style={!isInConsult && !isNext ? { backgroundColor: primaryLight, color: primaryText } : undefined}>
                                        {clinicData.token_prefix ? `${clinicData.token_prefix}-${a.token_number}` : a.token_number}
                                      </div>
                                      <div className="flex-1 min-w-0">
                                        <p className="font-medium text-[var(--text-primary)] text-sm truncate">{a.patient_name}</p>
                                        <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5 flex-wrap">
                                          <span className="flex items-center gap-1">📞 {a.patient_phone}</span>
                                          {a.patient_phone_alt && <span className="flex items-center gap-1">📱 {a.patient_phone_alt}</span>}
                                          {a.doctors?.name && <span style={{ color: primaryText }}>• 🩺 {a.doctors.name}</span>}
                                        </div>
                                      </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 flex-shrink-0">
                                      <Badge className={
                                        a.status === "in_consultation" ? "bg-orange-100 text-orange-700" :
                                        a.status === "booked" ? "bg-blue-100 text-blue-700" :
                                        "bg-blue-100 text-blue-700"
                                      }>{a.status.replace('_', ' ')}</Badge>
                                      {!isInConsult && (
                                        <>
                                          <Button size="sm" variant="outline" onClick={() => updateAppointmentStatus(a.id, "in_consultation", `Called ${a.patient_name}`)}
                                            disabled={!!actionLoading} className="h-8 text-xs bg-orange-600 hover:bg-orange-700 text-white border-orange-600">
                                            {actionLoading === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><Phone className="h-3 w-3 mr-1" /> Call</>}
                                          </Button>
                                          <Button size="sm" variant="outline" onClick={() => skipPatient(a)}
                                            disabled={!!actionLoading} className="h-8 text-xs text-amber-700 border-amber-300 hover:bg-amber-50">
                                            {actionLoading === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><SkipForward className="h-3 w-3 mr-1" /> Absent</>}
                                          </Button>
                                          <Button size="sm" variant="outline" onClick={() => cancelPatient(a)}
                                            disabled={!!actionLoading} className="h-8 text-xs text-red-700 border-red-300 hover:bg-red-50">
                                            {actionLoading === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><XCircle className="h-3 w-3 mr-1" /> Cancel</>}
                                          </Button>
                                        </>
                                      )}
                                      {isInConsult && (
                                        <Button size="sm" onClick={() => completePatient(a)}
                                          disabled={!!actionLoading} className="h-8 text-xs bg-green-600 hover:bg-green-700 text-white">
                                          {actionLoading === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><CheckCircle2 className="h-3 w-3 mr-1" /> Complete</>}
                                        </Button>
                                      )}
                                    </div>
                                  </div>
                                )
                              })}
                            </div>
                          </div>
                        )}

                        {/* Skipped/Absent Queue */}
                        {skippedQueue.length > 0 && (
                          <div>
                            <p className="text-xs font-semibold text-amber-700 mb-2 uppercase tracking-wide flex items-center gap-1">
                              <UserX className="h-3 w-3" /> Absent / Skipped ({skippedQueue.length}) — Click Restore to rejoin queue
                            </p>
                            <div className="space-y-2">
                              {skippedQueue.map((a: any) => (
                                <div key={a.id} className="p-3 rounded-lg border border-dashed border-amber-300 bg-amber-50/50 dark:bg-amber-950/20 gap-2 flex items-center justify-between opacity-80">
                                  <div className="flex items-center gap-3 flex-1 min-w-0">
                                    <div className="h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0 bg-amber-200 text-amber-800">
                                      {clinicData.token_prefix ? `${clinicData.token_prefix}-${a.token_number}` : a.token_number}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                      <p className="font-medium text-[var(--text-primary)] text-sm truncate line-through">{a.patient_name}</p>
                                      <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5 flex-wrap">
                                        <span>📞 {a.patient_phone}</span>
                                        {a.doctors?.name && <span>• 🩺 {a.doctors.name}</span>}
                                      </div>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1.5 flex-shrink-0">
                                    <Badge className="bg-amber-100 text-amber-700">Absent</Badge>
                                    <Button size="sm" variant="outline" onClick={() => restorePatient(a)}
                                      disabled={!!actionLoading} className="h-8 text-xs text-green-700 border-green-300 hover:bg-green-50">
                                      {actionLoading === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><RotateCcw className="h-3 w-3 mr-1" /> Restore</>}
                                    </Button>
                                    <Button size="sm" variant="outline" onClick={() => cancelPatient(a)}
                                      disabled={!!actionLoading} className="h-8 text-xs text-red-700 border-red-300 hover:bg-red-50">
                                      {actionLoading === a.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><XCircle className="h-3 w-3 mr-1" /> Cancel</>}
                                    </Button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}

          {/* ═══════════════════════════════════════════════════════
              BOOKING DETAILS TAB
          ═══════════════════════════════════════════════════════ */}
          {activeTab === "bookings" && (
            <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-base"><FileText className="h-5 w-5" style={{ color: primaryText }} /> Booking Details</CardTitle>
                <CardDescription className="text-[var(--text-secondary)]">Filter bookings by date and doctor</CardDescription>
                <div className="flex flex-col sm:flex-row gap-3 mt-4 p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-subtle)]">
                  <div className="flex-1">
                    <label className="text-xs font-medium text-[var(--text-secondary)] mb-1 flex items-center gap-1"><Calendar className="h-3 w-3" /> Date</label>
                    <Input type="date" value={bookingDate} onChange={e => setBookingDate(e.target.value)} className="h-9" />
                  </div>
                  <div className="flex-1">
                    <label className="text-xs font-medium text-[var(--text-secondary)] mb-1 flex items-center gap-1"><Filter className="h-3 w-3" /> Doctor</label>
                    <select value={bookingDoctorFilter} onChange={e => setBookingDoctorFilter(e.target.value)}
                      className="w-full h-9 border border-[var(--border-default)] rounded-md px-3 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)]">
                      <option value="all">All Doctors ({filteredBookings.length})</option>
                      {doctors.map((doc: any) => {
                        const count = allAppointments.filter((a: any) => {
                          const d = new Date(a.created_at)
                          const key = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
                          return key === bookingDate && a.doctor_id === doc.id
                        }).length
                        return (
                          <option key={doc.id} value={doc.id}>{doc.name} ({count})</option>
                        )
                      })}
                    </select>
                  </div>
                  <div className="flex-1">
                    <label className="text-xs font-medium text-[var(--text-secondary)] mb-1 flex items-center gap-1"><Search className="h-3 w-3" /> Search</label>
                    <div className="relative">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
                      <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Name, phone, token..." className="pl-9 h-9 text-sm" />
                    </div>
                  </div>
                </div>
              </CardHeader>
              <CardContent>
                {filteredBookings.length === 0 ? (
                  <div className="text-center py-12 text-[var(--text-secondary)]">
                    <FileText className="h-12 w-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">No bookings found</p>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-[var(--border-default)] text-left text-xs text-[var(--text-secondary)]">
                          <th className="py-2 px-3">Token</th>
                          <th className="py-2 px-3">Patient</th>
                          <th className="py-2 px-3">Phone</th>
                          <th className="py-2 px-3">Alt Phone</th>
                          <th className="py-2 px-3">Doctor</th>
                          <th className="py-2 px-3">Status</th>
                          <th className="py-2 px-3">Date</th>
                          <th className="py-2 px-3">Time</th>
                        </tr>
                      </thead>
                      <tbody>
                        {filteredBookings
                          .filter((a: any) => {
                            const q = searchQuery.trim().toLowerCase()
                            if (!q) return true
                            return (a.patient_name || "").toLowerCase().includes(q) ||
                              (a.patient_phone || "").includes(q) ||
                              (String(a.token_number) || "").toLowerCase().includes(q)
                          })
                          .map((a: any) => (
                            <tr key={a.id} className="border-b border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]">
                              <td className="py-2 px-3 font-bold" style={{ color: primaryText }}>
                                {clinicData.token_prefix ? `${clinicData.token_prefix}-${a.token_number}` : a.token_number}
                              </td>
                              <td className="py-2 px-3 font-medium text-[var(--text-primary)]">{a.patient_name}</td>
                              <td className="py-2 px-3 text-[var(--text-secondary)]">📞 {a.patient_phone || "—"}</td>
                              <td className="py-2 px-3 text-[var(--text-secondary)]">{a.patient_phone_alt ? `📱 ${a.patient_phone_alt}` : "—"}</td>
                              <td className="py-2 px-3 text-[var(--text-secondary)]">🩺 {a.doctors?.name || "—"}</td>
                              <td className="py-2 px-3">
                                <Badge className={
                                  a.status === "completed" ? "bg-green-100 text-green-700" :
                                  a.status === "in_consultation" ? "bg-orange-100 text-orange-700" :
                                  a.status === "skipped" ? "bg-amber-100 text-amber-700" :
                                  a.status === "cancelled" ? "bg-red-100 text-red-700" :
                                  "bg-blue-100 text-blue-700"
                                }>{a.status.replace('_', ' ')}</Badge>
                              </td>
                              <td className="py-2 px-3 text-xs text-[var(--text-tertiary)]">
                                {new Date(a.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })}
                              </td>
                              <td className="py-2 px-3 text-xs text-[var(--text-tertiary)]">
                                {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {/* ═══════════════════════════════════════════════════════
              SETTINGS TABS
          ═══════════════════════════════════════════════════════ */}
          {activeTab === "profile" && (
            <div className="max-w-2xl mx-auto">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><User className="h-5 w-5" style={{ color: primaryText }} /> My Profile</CardTitle></CardHeader>
                <CardContent className="space-y-5">
                  <div className="flex items-center gap-5 p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
                    <div className="relative">
                      {myProfile.avatar_url ? <img src={myProfile.avatar_url} alt="Profile" className="h-20 w-20 rounded-full object-cover border-4 border-white shadow-md" /> : <div className="h-20 w-20 rounded-full flex items-center justify-center text-white font-bold text-2xl border-4 border-white shadow-md" style={{ background: `linear-gradient(to bottom right, ${primaryBg}, ${primaryHover})` }}>{(myProfile.full_name || "C").charAt(0).toUpperCase()}</div>}
                      {uploadingPic && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-white" /></div>}
                      <button onClick={() => fileInputRef.current?.click()} className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full text-white flex items-center justify-center shadow-md" style={{ backgroundColor: primaryBg }}><Camera className="h-3.5 w-3.5" /></button>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold text-[var(--text-primary)]">Profile Picture</h4>
                      <p className="text-xs text-[var(--text-secondary)] mb-2">Max 5MB</p>
                      <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingPic}>{uploadingPic ? "Uploading..." : "Upload"}</Button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Full Name</label><Input value={myProfile.full_name} onChange={e => setMyProfile({ ...myProfile, full_name: e.target.value })} className="mt-1" /></div>
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Phone</label><Input value={myProfile.phone} onChange={e => setMyProfile({ ...myProfile, phone: e.target.value })} className="mt-1" /></div>
                  </div>
                  <Button onClick={saveProfile} disabled={savingProfile} className="text-white" style={{ backgroundColor: primaryBg }}>{savingProfile ? "Saving..." : "Save Profile"}</Button>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === "password" && (
            <div className="max-w-2xl mx-auto">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" style={{ color: primaryText }} /> Change Password</CardTitle></CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3 p-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg text-sm text-[var(--text-secondary)] mb-5"><Mail className="h-4 w-4" /><span>Account: <strong className="text-[var(--text-primary)]">{currentEmail || "—"}</strong></span></div>
                  <form onSubmit={handleChangePassword} className="space-y-5 max-w-md">
                    <div>
                      <label className="text-sm font-medium text-[var(--text-primary)]">New Password *</label>
                      <div className="relative mt-1">
                        <Input type={showNewPass ? "text" : "password"} value={passwordForm.newPassword} onChange={e => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} placeholder="Min 6 chars" minLength={6} required className="pr-10" />
                        <button type="button" onClick={() => setShowNewPass(!showNewPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]">{showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                      </div>
                    </div>
                    <div>
                      <label className="text-sm font-medium text-[var(--text-primary)]">Confirm Password *</label>
                      <div className="relative mt-1">
                        <Input type={showConfirmPass ? "text" : "password"} value={passwordForm.confirmPassword} onChange={e => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} placeholder="Re-enter" minLength={6} required className="pr-10" />
                        <button type="button" onClick={() => setShowConfirmPass(!showConfirmPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)]">{showConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button>
                      </div>
                      {passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword && <p className="text-xs text-red-600 mt-1.5">Passwords do not match</p>}
                    </div>
                    <Button type="submit" disabled={changingPassword || passwordForm.newPassword !== passwordForm.confirmPassword || passwordForm.newPassword.length < 6} className="text-white" style={{ backgroundColor: primaryBg }}>{changingPassword ? "Changing..." : "Change Password"}</Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === "theme" && (
            <div className="max-w-3xl mx-auto space-y-6">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><Palette className="h-5 w-5" style={{ color: primaryText }} /> Dashboard Theme</CardTitle></CardHeader>
                <CardContent className="space-y-5">
                  <div className="p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-3">💊 Compounder Dashboard Color</h4>
                    <div className="grid grid-cols-4 gap-2">
                      {(Object.keys(THEME_PRESETS) as Array<keyof typeof THEME_PRESETS>).map((key) => {
                        const preset = THEME_PRESETS[key]; const isActive = themeCompounder === key
                        return (
                          <button key={key} type="button" onClick={() => setThemeCompounder(key as ThemeKey)} className={`relative flex flex-col items-center gap-1 p-2 rounded-lg border-2 transition-all ${isActive ? 'border-slate-900 shadow-sm' : 'border-transparent hover:border-[var(--border-default)]'}`} style={{ backgroundColor: 'var(--bg-surface)' }}>
                            <div className="h-8 w-8 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: preset.primary }} />
                            <span className="text-[10px] font-medium text-[var(--text-secondary)] capitalize">{key}</span>
                            {isActive && <Check className="absolute top-1 right-1 h-3 w-3 text-[var(--text-primary)]" />}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
                    <p className="text-xs text-[var(--text-secondary)]">Changes apply instantly.</p>
                    <Button onClick={handleSaveTheme} disabled={savingTheme} className="text-white" style={{ backgroundColor: primaryBg }}>{savingTheme ? "Saving..." : "Save Theme"}</Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAvatarUpload} className="hidden" />
    </div>
  )
}