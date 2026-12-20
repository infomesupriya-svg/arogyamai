"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { LogOut, LayoutDashboard, CalendarDays, Users, AlertTriangle, Activity, Clock, Shield, Stethoscope, GraduationCap, Briefcase, Edit, X, Save, Settings, Building2, Menu, XCircle, RotateCcw, Search, Phone, Info, CheckCircle2, DoorOpen, Loader2, Camera, Upload, Trash2, User, MapPin, Calendar, KeyRound, Eye, EyeOff, ChevronDown, ChevronRight, Mail, Palette, Check, UserCircle, MoreVertical } from "lucide-react"
import RosterManager from "@/components/roster-manager"
import { toast } from "sonner"
import { THEME_PRESETS, SIDEBAR_PRESETS, getPalette, applyTheme, applySidebarTheme, type ThemeKey, type SidebarKey } from "@/lib/theme"
import DarkModeToggle from "@/components/dark-mode-toggle"
import BrandLoader from "@/components/brand-loader"


const getDoc = (staff: any) => {
  if (!staff.doctors) return null
  return Array.isArray(staff.doctors) ? staff.doctors[0] : staff.doctors
}
const pad = (n: number) => String(n).padStart(2, "0")
const localDateKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
const normalizeDate = (val: any) => {
  if (!val) return ""
  const s = String(val)
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
  const d = new Date(s)
  if (isNaN(d.getTime())) return s
  return localDateKey(d)
}
const formatTime12 = (t: string) => {
  if (!t) return ""
  const [h, m] = t.split(":").map(Number)
  return `${h % 12 || 12}:${pad(m)} ${h >= 12 ? "PM" : "AM"}`
}

export default function AdminDashboard() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<"overview" | "roster" | "staff" | "refund" | "profile" | "clinic" | "emergency" | "password" | "theme">("overview")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [userMenu, setUserMenu] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [emergency, setEmergency] = useState(false)
  const [stats, setStats] = useState({ total: 0, completed: 0, waiting: 0, withDoctor: 0 })
  const [activity, setActivity] = useState<any[]>([])
  const [staffList, setStaffList] = useState<any[]>([])
  const [staffFilter, setStaffFilter] = useState<"all" | "doctor" | "compounder" | "admin">("all")
  const [editingId, setEditingId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [currentEmail, setCurrentEmail] = useState("")
  const [brandLogo, setBrandLogo] = useState("")

  const [clinicData, setClinicData] = useState({
    name: "", address: "", token_prefix: "A", logo_url: "",
    require_booking_fee: true, is_transactional: true,
    admin_theme: "purple", doctor_theme: "blue", compounder_theme: "purple",
    admin_sidebar_theme: "slate", doctor_sidebar_theme: "slate", compounder_sidebar_theme: "slate",
  })
  const [savingSettings, setSavingSettings] = useState(false)

  const [themeAdmin, setThemeAdmin] = useState<ThemeKey>("purple")
  const [themeDoctor, setThemeDoctor] = useState<ThemeKey>("blue")
  const [themeCompounder, setThemeCompounder] = useState<ThemeKey>("purple")
  const [sidebarAdmin, setSidebarAdmin] = useState<SidebarKey>("slate")
  const [sidebarDoctor, setSidebarDoctor] = useState<SidebarKey>("slate")
  const [sidebarCompounder, setSidebarCompounder] = useState<SidebarKey>("slate")
  const [customAdminHex, setCustomAdminHex] = useState("#7c3aed")
  const [customDoctorHex, setCustomDoctorHex] = useState("#2563eb")
  const [customCompounderHex, setCustomCompounderHex] = useState("#7c3aed")
  const [savingTheme, setSavingTheme] = useState(false)

  const [myProfile, setMyProfile] = useState({ full_name: "", phone: "", avatar_url: "" })
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingPic, setUploadingPic] = useState(false)
  const [uploadingStaffId, setUploadingStaffId] = useState<string | null>(null)
  const [suspendingStaffId, setSuspendingStaffId] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const staffFileInputRef = useRef<HTMLInputElement>(null)
  const clinicLogoInputRef = useRef<HTMLInputElement>(null)
  const [staffUploadTarget, setStaffUploadTarget] = useState<string | null>(null)

  const [passwordForm, setPasswordForm] = useState({ newPassword: "", confirmPassword: "" })
  const [changingPassword, setChangingPassword] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)

  const [doctors, setDoctors] = useState<any[]>([])
  const [rosters, setRosters] = useState<any[]>([])
  const [nowTime, setNowTime] = useState<Date | null>(null)
  const [dailyStatus, setDailyStatus] = useState<Record<string, string>>({})
  const [togglingDoctorId, setTogglingDoctorId] = useState<string | null>(null)
  const [refundList, setRefundList] = useState<any[]>([])
  const [refundSearch, setRefundSearch] = useState("")
  const [form, setForm] = useState({
    email: "", password: "", role: "doctor", fullName: "", phone: "",
    specialty: "", degree: "", designation: "", fee: 300, assignedDoctorIds: [] as string[]
  })

  const getDoctorStatus = (doctorId: string) => {
    if (!nowTime) return { status: 'loading', label: 'Loading...', color: 'slate', icon: '⚪' }
    const manual = dailyStatus[doctorId]
    if (manual === 'arrived') return { status: 'present', label: 'In Chamber (Present)', color: 'green', icon: '🟢' }
    if (manual === 'left') return { status: 'left', label: 'Left for Day', color: 'red', icon: '🔴' }
    const todayStr = localDateKey(nowTime)
    const todayRoster = rosters.find((r: any) => r.doctor_id === doctorId && normalizeDate(r.date) === todayStr)
    if (!todayRoster) return { status: 'off-duty', label: 'Off Duty Today', color: 'slate', icon: '⚪' }
    const nowMins = nowTime.getHours() * 60 + nowTime.getMinutes()
    const [sh, sm] = todayRoster.start_time.split(':').map(Number)
    const startMins = sh * 60 + sm
    if (nowMins < startMins) return { status: 'expected', label: `Expected ${todayRoster.start_time.slice(0, 5)}`, color: 'amber', icon: '🟡' }
    return { status: 'late', label: 'Late — Not Arrived', color: 'red', icon: '🔴' }
  }

  const getNextSchedule = (doctorId: string) => {
    if (!nowTime) return null
    const todayKey = localDateKey(nowTime)
    const upcoming = rosters.filter((r: any) => r.doctor_id === doctorId)
      .map((r: any) => ({ key: normalizeDate(r.date), time: r.start_time }))
      .filter((e: any) => e.key && e.key > todayKey)
      .sort((a: any, b: any) => a.key.localeCompare(b.key))
    if (upcoming.length === 0) return null
    const next = upcoming[0]
    const d = new Date(next.key + "T00:00:00")
    return { dayName: d.toLocaleDateString("en-US", { weekday: "long" }), dateLabel: d.toLocaleDateString("en-US", { day: "numeric", month: "short" }), time: formatTime12(next.time) }
  }

  const loadData = async (supabase: any, cId: string) => {
    try {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`
      const results = await Promise.allSettled([
        supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).gte("created_at", today.toISOString()).order("created_at", { ascending: false }),
        supabase.from("clinics").select("*").eq("id", cId).single(),
        supabase.from("profiles").select("id, email, role, full_name, phone, avatar_url, is_active, doctors(id, name, specialty, degree, designation, consultation_fee, profile_picture)").eq("clinic_id", cId).order("role"),
        supabase.from("doctors").select("id, name, specialty, consultation_fee, profile_picture, user_id").eq("clinic_id", cId).eq("is_active", true).order("name"),
        supabase.from("roster").select("doctor_id, date, start_time").eq("clinic_id", cId),
        supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).eq("booking_fee_paid", true).order("created_at", { ascending: false }).limit(300),
        supabase.from("doctor_daily_status").select("doctor_id, status").eq("clinic_id", cId).eq("date", todayStr)
      ])
      const appts = results[0].status === 'fulfilled' ? results[0].value.data : []
      const clinic = results[1].status === 'fulfilled' ? results[1].value.data : null
      const staff = results[2].status === 'fulfilled' ? results[2].value.data : []
      const docs = results[3].status === 'fulfilled' ? results[3].value.data : []
      const ros = results[4].status === 'fulfilled' ? results[4].value.data : []
      const refunds = results[5].status === 'fulfilled' ? results[5].value.data : []
      const statusData = results[6].status === 'fulfilled' ? results[6].value.data : []

      if (appts) {
        setActivity(appts)
        setStats({ total: appts.length, completed: appts.filter((a: any) => a.status === "completed").length, waiting: appts.filter((a: any) => a.status === "checked_in" || a.status === "booked" || a.status === "waiting").length, withDoctor: appts.filter((a: any) => a.status === "in_consultation").length })
      }
      if (staff) setStaffList(staff)
      if (docs) {
        const userIds = docs.map((d: any) => d.user_id).filter(Boolean)
        let profileMap: Record<string, string> = {}
        if (userIds.length > 0) {
          const { data: profs } = await supabase.from("profiles").select("id, avatar_url").in("id", userIds)
          ;(profs || []).forEach((p: any) => { profileMap[p.id] = p.avatar_url })
        }
        setDoctors(docs.map((d: any) => ({ ...d, avatar: d.profile_picture || profileMap[d.user_id] || null })))
      }
      if (ros) setRosters(ros)
      if (refunds) setRefundList(refunds)
      if (statusData) { const map: Record<string, string> = {}; statusData.forEach((s: any) => { map[s.doctor_id] = s.status }); setDailyStatus(map) } else setDailyStatus({})

      if (clinic) {
        setEmergency(!!clinic.emergency_mode)
        const aTheme = clinic.admin_theme || "purple", dTheme = clinic.doctor_theme || "blue", cTheme = clinic.compounder_theme || "purple"
        const aSide = clinic.admin_sidebar_theme || "slate", dSide = clinic.doctor_sidebar_theme || "slate", cSide = clinic.compounder_sidebar_theme || "slate"
        setClinicData({ name: clinic.name || "", address: clinic.address || "", token_prefix: clinic.token_prefix || "A", logo_url: clinic.logo_url || "", require_booking_fee: clinic.require_booking_fee !== false, is_transactional: clinic.is_transactional !== false, admin_theme: aTheme, doctor_theme: dTheme, compounder_theme: cTheme, admin_sidebar_theme: aSide, doctor_sidebar_theme: dSide, compounder_sidebar_theme: cSide })
        setThemeAdmin(aTheme as ThemeKey); setThemeDoctor(dTheme as ThemeKey); setThemeCompounder(cTheme as ThemeKey)
        setSidebarAdmin(aSide as SidebarKey); setSidebarDoctor(dSide as SidebarKey); setSidebarCompounder(cSide as SidebarKey)
        applyTheme(getPalette(aTheme)); applySidebarTheme(aSide as SidebarKey)
      }
    } catch (error) { console.error("❌ loadData error:", error) } finally { setLoading(false) }
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let ch1: any = null, ch2: any = null, ch3: any = null, ch4: any = null, ch5: any = null, clockInterval: any = null
    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data: profile, error } = await supabase.from("profiles").select("clinic_id, role, platform_admin, full_name, phone, avatar_url, email").eq("id", user.id).single()
      if (error || !profile) { setLoading(false); return }
      if (profile.platform_admin) { router.replace("/super"); return }
      if (profile.role !== "admin") { setLoading(false); return }
      if (!profile.clinic_id) { setLoading(false); return }
      setCurrentUserId(user.id)
      setCurrentEmail(profile.email || "")
      setMyProfile({ full_name: profile.full_name || "", phone: profile.phone || "", avatar_url: profile.avatar_url || "" })
      setClinicId(profile.clinic_id)
      setNowTime(new Date())
      const { data: platform } = await supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
      if (platform?.brand_logo_url) setBrandLogo(platform.brand_logo_url)
      await loadData(supabase, profile.clinic_id)
      if (cancelled) return
      ch1 = supabase.channel(`appts-live-admin-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id)).subscribe()
      ch2 = supabase.channel(`clinic-live-admin-${user.id}`).on("postgres_changes", { event: "UPDATE", schema: "public", table: "clinics", filter: `id=eq.${profile.clinic_id}` }, (payload: any) => {
        const aTheme = payload.new.admin_theme || "purple", dTheme = payload.new.doctor_theme || "blue", cTheme = payload.new.compounder_theme || "purple"
        const aSide = payload.new.admin_sidebar_theme || "slate", dSide = payload.new.doctor_sidebar_theme || "slate", cSide = payload.new.compounder_sidebar_theme || "slate"
        setEmergency(!!payload.new.emergency_mode)
        setClinicData(prev => ({ ...prev, name: payload.new.name, address: payload.new.address, token_prefix: payload.new.token_prefix, logo_url: payload.new.logo_url || "", require_booking_fee: payload.new.require_booking_fee !== false, is_transactional: payload.new.is_transactional !== false, admin_theme: aTheme, doctor_theme: dTheme, compounder_theme: cTheme, admin_sidebar_theme: aSide, doctor_sidebar_theme: dSide, compounder_sidebar_theme: cSide }))
        setThemeAdmin(aTheme as ThemeKey); setThemeDoctor(dTheme as ThemeKey); setThemeCompounder(cTheme as ThemeKey)
        setSidebarAdmin(aSide as SidebarKey); setSidebarDoctor(dSide as SidebarKey); setSidebarCompounder(cSide as SidebarKey)
        applyTheme(getPalette(aTheme)); applySidebarTheme(aSide as SidebarKey)
      }).subscribe()
      ch3 = supabase.channel(`roster-live-admin-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "roster", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id)).subscribe()
      ch4 = supabase.channel(`status-live-admin-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "doctor_daily_status", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id)).subscribe()
      ch5 = supabase.channel(`profiles-live-admin-${user.id}`).on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id)).subscribe()
      clockInterval = setInterval(() => setNowTime(new Date()), 30000)
    }
    setup()
    return () => { cancelled = true; if (ch1) supabase.removeChannel(ch1); if (ch2) supabase.removeChannel(ch2); if (ch3) supabase.removeChannel(ch3); if (ch4) supabase.removeChannel(ch4); if (ch5) supabase.removeChannel(ch5); if (clockInterval) clearInterval(clockInterval) }
  }, [])

  const toggleStaffSuspension = async (staffId: string, currentStatus: boolean) => {
    if (staffId === currentUserId) { toast.error("You cannot suspend your own account"); return }
    setSuspendingStaffId(staffId)
    const supabase = createClient()
    const { error } = await supabase.from("profiles").update({ is_active: !currentStatus }).eq("id", staffId)
    if (error) { toast.error("Failed to update status: " + error.message) }
    else { const staff = staffList.find((s: any) => s.id === staffId); toast.success(`${staff?.full_name || 'Staff member'} has been ${!currentStatus ? "suspended" : "activated"}`); loadData(supabase, clinicId!) }
    setSuspendingStaffId(null)
  }

  const handleSaveTheme = async () => {
    if (!clinicId) return
    setSavingTheme(true)
    const supabase = createClient()
    const { error } = await supabase.from("clinics").update({ admin_theme: themeAdmin, doctor_theme: themeDoctor, compounder_theme: themeCompounder, admin_sidebar_theme: sidebarAdmin, doctor_sidebar_theme: sidebarDoctor, compounder_sidebar_theme: sidebarCompounder }).eq("id", clinicId)
    if (error) toast.error("Failed to save theme: " + error.message)
    else { toast.success("🎨 Theme colors updated"); applyTheme(getPalette(themeAdmin)); applySidebarTheme(sidebarAdmin) }
    setSavingTheme(false)
  }

  const handleAdminAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!currentUserId) { toast.error("Session expired. Please log in again."); return }
    if (!file.type.startsWith('image/')) { toast.error("Please select an image file"); return }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image must be less than 5MB"); return }
    setUploadingPic(true)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const path = `admin-avatars/${currentUserId}.${ext}`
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

  const removeAvatar = async () => {
    const supabase = createClient()
    const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", currentUserId)
    if (error) toast.error("Failed to remove")
    else { setMyProfile(prev => ({ ...prev, avatar_url: "" })); toast.success("Picture removed") }
  }

  const handleStaffAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !staffUploadTarget) return
    if (!file.type.startsWith('image/')) { toast.error("Please select an image file"); return }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image must be less than 5MB"); return }
    setUploadingStaffId(staffUploadTarget)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const path = `staff-avatars/${staffUploadTarget}.${ext}`
      const { error: upErr } = await supabase.storage.from('doctor-profiles').upload(path, file, { upsert: true })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(path)
      const staff = staffList.find((s: any) => s.id === staffUploadTarget)
      const doc = getDoc(staff)
      if (staff?.role === 'doctor' && doc?.id) {
        const { error: dbErr } = await supabase.from("doctors").update({ profile_picture: publicUrl }).eq("id", doc.id)
        if (dbErr) throw dbErr
        setStaffList(prev => prev.map(s => s.id === staffUploadTarget ? { ...s, doctors: { ...(s.doctors || {}), profile_picture: publicUrl } } : s))
      } else {
        const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", staffUploadTarget)
        if (dbErr) throw dbErr
        setStaffList(prev => prev.map(s => s.id === staffUploadTarget ? { ...s, avatar_url: publicUrl } : s))
      }
      toast.success("Staff picture updated")
    } catch (err: any) { toast.error("Upload failed: " + (err?.message || "Unknown error")) } finally {
      setUploadingStaffId(null); setStaffUploadTarget(null)
      if (staffFileInputRef.current) staffFileInputRef.current.value = ""
    }
  }

  const removeStaffAvatar = async (staffId: string) => {
    const supabase = createClient()
    const staff = staffList.find((s: any) => s.id === staffId)
    const doc = getDoc(staff)
    if (staff?.role === 'doctor' && doc?.id) {
      const { error } = await supabase.from("doctors").update({ profile_picture: null }).eq("id", doc.id)
      if (error) { toast.error("Failed to remove"); return }
      setStaffList(prev => prev.map(s => s.id === staffId ? { ...s, doctors: { ...(s.doctors || {}), profile_picture: null } } : s))
    } else {
      const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", staffId)
      if (error) { toast.error("Failed to remove"); return }
      setStaffList(prev => prev.map(s => s.id === staffId ? { ...s, avatar_url: null } : s))
    }
    toast.success("Picture removed")
  }

  const handleClinicLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !clinicId) return
    if (!file.type.startsWith('image/')) { toast.error("Select an image"); return }
    if (file.size > 2 * 1024 * 1024) { toast.error("Max 2MB"); return }
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const path = `clinic-logos/${clinicId}-logo.${ext}`
      const { error: upErr } = await supabase.storage.from('doctor-profiles').upload(path, file, { upsert: true })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(path)
      const { error } = await supabase.from("clinics").update({ logo_url: publicUrl }).eq("id", clinicId)
      if (error) throw error
      setClinicData(prev => ({ ...prev, logo_url: publicUrl }))
      toast.success("Clinic logo updated")
    } catch (err: any) { toast.error("Upload failed: " + (err?.message || "Unknown error")) } finally {
      if (clinicLogoInputRef.current) clinicLogoInputRef.current.value = ""
    }
  }

  const saveMyProfile = async () => {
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
    if (passwordForm.newPassword.length < 6) { toast.error("Password must be at least 6 characters"); return }
    setChangingPassword(true)
    const supabase = createClient()
    const { error } = await supabase.auth.updateUser({ password: passwordForm.newPassword })
    if (error) toast.error("Failed to change password: " + (error.message || "Unknown error"))
    else { toast.success("✅ Password changed successfully"); setPasswordForm({ newPassword: "", confirmPassword: "" }) }
    setChangingPassword(false)
  }

  const toggleDoctorAttendance = async (doctorId: string) => {
    if (!clinicId) return
    setTogglingDoctorId(doctorId)
    const supabase = createClient()
    const currentStatus = dailyStatus[doctorId]
    const todayStr = localDateKey(new Date())
    const newStatus = currentStatus === 'arrived' ? 'left' : 'arrived'
    const { error } = await supabase.from("doctor_daily_status").upsert({ clinic_id: clinicId, doctor_id: doctorId, date: todayStr, status: newStatus }, { onConflict: 'clinic_id,doctor_id,date' })
    if (error) toast.error("Failed to update status: " + error.message)
    else { const doctor = doctors.find((d: any) => d.id === doctorId); toast.success(`${doctor?.name || 'Doctor'} marked ${newStatus === 'arrived' ? '✅ Arrived' : '🚪 Left'}`); loadData(supabase, clinicId) }
    setTogglingDoctorId(null)
  }

  const toggleEmergency = async () => {
    if (!clinicId) return
    const supabase = createClient()
    const next = !emergency
    const { data, error } = await supabase.from("clinics").update({ emergency_mode: next }).eq("id", clinicId).select()
    if (error) toast.error("Failed to toggle emergency")
    else if (data && data.length > 0) { setEmergency(!!data[0].emergency_mode); toast.success(next ? "🚨 Emergency Mode Activated" : "✅ Emergency Resolved") }
  }

  const refundBookingFee = async (appt: any) => {
    const amount = appt.booking_fee_amount || 100
    if (!confirm(`Refund ₹${amount} booking fee to ${appt.patient_name}?`)) return
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ booking_fee_refunded: true, refunded_at: new Date().toISOString() }).eq("id", appt.id)
    if (error) toast.error("Refund failed: " + (error?.message || "Unknown error"))
    else { toast.success(`✅ ₹${amount} booking fee refunded to ${appt.patient_name}`); if (clinicId) loadData(supabase, clinicId) }
  }

  const filteredRefunds = useMemo(() => {
    const q = refundSearch.trim().toLowerCase()
    if (!q) return refundList
    return refundList.filter((a: any) => (a.patient_name || "").toLowerCase().includes(q) || (a.patient_phone || "").includes(q))
  }, [refundList, refundSearch])

  const pendingRefundCount = refundList.filter((a: any) => a.booking_fee_paid && !a.booking_fee_refunded).length
  const refundedCount = refundList.filter((a: any) => a.booking_fee_refunded).length

  const handleUpdateSettings = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clinicId) return
    setSavingSettings(true)
    const supabase = createClient()
    const { error } = await supabase.from("clinics").update({ name: clinicData.name, address: clinicData.address, token_prefix: clinicData.token_prefix, require_booking_fee: clinicData.require_booking_fee }).eq("id", clinicId)
    if (error) toast.error("Failed to save settings")
    else toast.success("Clinic settings updated successfully")
    setSavingSettings(false)
  }

  const toggleBookingMode = () => setClinicData({ ...clinicData, require_booking_fee: !clinicData.require_booking_fee })

  const handleEditClick = async (staff: any) => {
    const doc = getDoc(staff)
    let assignedIds: string[] = []
    if (staff.role === 'compounder') {
      const supabase = createClient()
      const { data } = await supabase.from('compounder_assignments').select('doctor_id').eq('compounder_id', staff.id)
      assignedIds = data?.map((a: any) => a.doctor_id) || []
    }
    setEditingId(staff.id)
    setForm({ email: staff.email, password: "", role: staff.role, fullName: staff.full_name || doc?.name || "", phone: staff.phone || "", specialty: doc?.specialty || "", degree: doc?.degree || "", designation: doc?.designation || "", fee: doc?.consultation_fee || 300, assignedDoctorIds: assignedIds })
  }

  const handleCancelEdit = () => { setEditingId(null); setForm({ email: "", password: "", role: "doctor", fullName: "", phone: "", specialty: "", degree: "", designation: "", fee: 300, assignedDoctorIds: [] }) }

  const saveCompounderAssignments = async (compounderId: string, doctorIds: string[]) => {
    const supabase = createClient()
    const { error: deleteError } = await supabase.from('compounder_assignments').delete().eq('compounder_id', compounderId)
    if (deleteError) throw new Error("Failed to clear old assignments: " + deleteError.message)
    if (doctorIds.length > 0) {
      const inserts = doctorIds.map(docId => ({ clinic_id: clinicId, compounder_id: compounderId, doctor_id: docId }))
      const { error: insertError } = await supabase.from('compounder_assignments').insert(inserts)
      if (insertError) throw new Error("Failed to save new assignments: " + insertError.message)
    }
    return true
  }

  const handleSaveStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clinicId || !form.email || !form.fullName) return
    const supabase = createClient()
    if (editingId) {
      const { error: profileError } = await supabase.from("profiles").update({ full_name: form.fullName, phone: form.phone }).eq("id", editingId)
      if (profileError) { toast.error("Profile Update Error: " + profileError.message); return }
      if (form.role === "doctor") {
        const staffMember = staffList.find((s: any) => s.id === editingId)
        const doctorRecord = getDoc(staffMember)
        if (doctorRecord?.id) {
          const { error: docError } = await supabase.from("doctors").update({ name: form.fullName, specialty: form.specialty, degree: form.degree, designation: form.designation, consultation_fee: form.fee }).eq("id", doctorRecord.id)
          if (docError) { toast.error("Doctor Update Error: " + docError.message); return }
        } else {
          const { error: docError } = await supabase.from("doctors").insert({ clinic_id: clinicId, user_id: editingId, name: form.fullName, specialty: form.specialty, degree: form.degree, designation: form.designation, consultation_fee: form.fee, is_active: true })
          if (docError) { toast.error("Doctor Create Error: " + docError.message); return }
        }
      }
      if (form.role === "compounder") {
        try { await saveCompounderAssignments(editingId, form.assignedDoctorIds); toast.success("Assignments saved") }
        catch (err: any) { toast.error(err.message || "Failed to save assignments"); return }
      }
      toast.success("Staff updated successfully")
      handleCancelEdit()
      await loadData(supabase, clinicId)
      return
    }
    if (!form.password) { toast.error("Password is required"); return }
    const { data: authData, error: authError } = await supabase.auth.signUp({ email: form.email, password: form.password })
    if (authError) { toast.error("Auth Error: " + authError.message); return }
    if (!authData.user) { toast.error("Failed to create user"); return }
    const userId = authData.user.id
    const { error: profileError } = await supabase.rpc('create_staff_profile', { p_id: userId, p_email: form.email, p_role: form.role, p_clinic_id: clinicId, p_full_name: form.fullName, p_phone: form.phone })
    if (profileError) { toast.error("Profile Error: " + profileError.message); return }
    if (form.role === "doctor") {
      const { error: docError } = await supabase.from("doctors").insert({ clinic_id: clinicId, user_id: userId, name: form.fullName, specialty: form.specialty, degree: form.degree, designation: form.designation, consultation_fee: form.fee, is_active: true })
      if (docError) { toast.error("Doctor Record Error: " + docError.message); return }
    }
    if (form.role === "compounder" && form.assignedDoctorIds.length > 0) {
      try { await saveCompounderAssignments(userId, form.assignedDoctorIds) }
      catch (err: any) { toast.error(err.message || "Failed to save assignments"); return }
    }
    toast.success(`${form.fullName} created successfully!`)
    handleCancelEdit()
    await loadData(supabase, clinicId)
  }

  const handleLogout = async () => { setUserMenu(false); const supabase = createClient(); await supabase.auth.signOut(); router.push("/login") }

  const getRoleBadge = (role: string) => {
    if (role === "admin") return <Badge className="bg-purple-100 text-purple-700">Admin</Badge>
    if (role === "doctor") return <Badge className="bg-blue-100 text-blue-700">Doctor</Badge>
    if (role === "compounder") return <Badge className="bg-emerald-100 text-emerald-700">Compounder</Badge>
    return <Badge>{role}</Badge>
  }

  const navItems = [
    { id: "overview", label: "Overview", icon: LayoutDashboard },
    { id: "roster", label: "Roster", icon: CalendarDays },
    { id: "staff", label: "Staff", icon: Users },
    ...(clinicData.is_transactional ? [{ id: "refund", label: "Refund Booking", icon: RotateCcw }] : []),
  ] as const

  const settingsChildren = [
    { id: "profile", label: "Profile", icon: User },
    { id: "clinic", label: "Clinic", icon: Building2 },
    { id: "emergency", label: "Emergency", icon: AlertTriangle },
    { id: "password", label: "Change Password", icon: KeyRound },
    { id: "theme", label: "Theme Colors", icon: Palette },
  ] as const
  const isSettingsActive = activeTab === "profile" || activeTab === "clinic" || activeTab === "emergency" || activeTab === "password" || activeTab === "theme"

  if (loading) return <BrandLoader message="Loading your workspace" />

  const ThemePicker = ({ label, value, onChange, customHex, onCustomHexChange }: { label: string; value: ThemeKey; onChange: (v: ThemeKey) => void; customHex: string; onCustomHexChange: (v: string) => void }) => {
    const preview = getPalette(value, customHex)
    return (
      <div className="p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
        <div className="flex items-center justify-between mb-3">
          <h4 className="text-sm font-semibold text-[var(--text-primary)]">{label}</h4>
          <div className="flex items-center gap-2"><div className="h-6 w-6 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: preview.primary }} /><span className="text-xs font-mono text-[var(--text-secondary)]">{preview.primary}</span></div>
        </div>
        <div className="grid grid-cols-4 gap-2">
          {(Object.keys(THEME_PRESETS) as Array<keyof typeof THEME_PRESETS>).map((key) => {
            const preset = THEME_PRESETS[key]; const isActive = value === key
            return (
              <button key={key} type="button" onClick={() => onChange(key as ThemeKey)} className={`relative flex flex-col items-center gap-1 p-2 rounded-lg border-2 transition-all ${isActive ? 'border-slate-900 bg-[var(--bg-surface)] shadow-sm' : 'border-transparent bg-[var(--bg-surface)] hover:border-[var(--border-default)]'}`}>
                <div className="h-8 w-8 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: preset.primary }} />
                <span className="text-[10px] font-medium text-[var(--text-secondary)] capitalize">{key}</span>
                {isActive && <Check className="absolute top-1 right-1 h-3 w-3 text-[var(--text-primary)]" />}
              </button>
            )
          })}
        </div>
        <div className="mt-3 pt-3 border-t border-[var(--border-subtle)]">
          <label className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold">Custom hex (optional)</label>
          <div className="flex items-center gap-2 mt-1">
            <input type="color" value={customHex} onChange={e => { onCustomHexChange(e.target.value); onChange("custom") }} className="h-8 w-12 rounded border border-[var(--border-default)] cursor-pointer" />
            <Input value={customHex} onChange={e => { onCustomHexChange(e.target.value); onChange("custom") }} placeholder="#7c3aed" className="h-8 font-mono text-xs" maxLength={7} />
          </div>
        </div>
      </div>
    )
  }

  const SidebarPicker = ({ label, value, onChange }: { label: string; value: SidebarKey; onChange: (v: SidebarKey) => void }) => (
    <div className="p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
      <div className="flex items-center justify-between mb-3">
        <h4 className="text-sm font-semibold text-[var(--text-primary)]">{label}</h4>
        <div className="flex items-center gap-2"><div className="h-6 w-6 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: SIDEBAR_PRESETS[value].bg }} /><span className="text-xs font-mono text-[var(--text-secondary)]">{SIDEBAR_PRESETS[value].label}</span></div>
      </div>
      <div className="grid grid-cols-4 gap-2">
        {(Object.keys(SIDEBAR_PRESETS) as SidebarKey[]).map((key) => {
          const preset = SIDEBAR_PRESETS[key]; const isActive = value === key
          return (
            <button key={key} type="button" onClick={() => onChange(key)} className={`relative flex flex-col items-center gap-1 p-2 rounded-lg border-2 transition-all ${isActive ? 'border-slate-900 bg-[var(--bg-surface)] shadow-sm' : 'border-transparent bg-[var(--bg-surface)] hover:border-[var(--border-default)]'}`}>
              <div className="h-8 w-8 rounded-full border-2 border-white shadow-sm" style={{ backgroundColor: preset.bg }} />
              <span className="text-[10px] font-medium text-[var(--text-secondary)]">{preset.label}</span>
              {isActive && <Check className="absolute top-1 right-1 h-3 w-3 text-[var(--text-primary)]" />}
            </button>
          )
        })}
      </div>
    </div>
  )

  const adminPalette = getPalette(clinicData.admin_theme as ThemeKey)
  const primaryBg = adminPalette.primary
  const primaryHover = adminPalette.primaryHover
  const primaryText = adminPalette.primaryText
  const primaryLight = adminPalette.primaryLight
  const primaryBorder = adminPalette.primaryBorder

  const userMenuItems = [
    { label: "My Profile", icon: UserCircle, action: () => { setActiveTab("profile"); setUserMenu(false) } },
    { label: "Change Password", icon: KeyRound, action: () => { setActiveTab("password"); setUserMenu(false) } },
    { label: "Logout", icon: LogOut, action: handleLogout, danger: true },
  ]

  return (
    <div className="flex h-screen bg-[var(--bg-page)]">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}
      {userMenu && <div className="fixed inset-0 z-40" onClick={() => setUserMenu(false)} />}

      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 flex flex-col transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0 ${!sidebarVisible ? "md:hidden" : ""}`}
        style={{ backgroundColor: 'var(--theme-sidebar-bg)', color: '#e2e8f0' }}>

        {/* Brand strip — natural aspect ratio, transparent-friendly */}
        {/* Brand strip — white container for full color visibility */}
        <div className="px-4 py-4 flex items-center justify-center" style={{ borderBottom: '1px solid var(--theme-sidebar-border)' }}>
          {brandLogo ? (
            <div className="bg-white rounded-lg px-4 py-3 flex items-center justify-center w-full">
              <img src={brandLogo} alt="ArogyaMai" className="h-12 w-auto max-w-full object-contain" />
            </div>
          ) : (
            <div className="h-12 w-12 rounded-lg bg-purple-600 flex items-center justify-center text-white font-bold text-xl">A</div>
          )}
        </div>  

        {/* Clinic workspace — hero */}
        <div className="px-5 py-4 flex items-center gap-3" style={{ borderBottom: '1px solid var(--theme-sidebar-border)' }}>
          <button onClick={() => clinicLogoInputRef.current?.click()} className="relative group flex-shrink-0" title="Change clinic logo">
            {clinicData.logo_url ? (
              <img src={clinicData.logo_url} alt="Clinic" className="h-10 w-10 rounded-xl object-contain bg-white p-1 shadow-sm" />
            ) : (
              <div className="h-10 w-10 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-sm" style={{ backgroundColor: primaryBg }}>{(clinicData.name || "C").charAt(0).toUpperCase()}</div>
            )}
          </button>
          <div className="min-w-0 flex-1">
            <h1 className="font-bold text-sm text-white truncate leading-tight">{clinicData.name || "Clinic"}</h1>
            <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--theme-sidebar-muted)' }}>Admin Control Room</p>
          </div>
        </div>

        {/* Navigation */}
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
              <span className="flex items-center gap-3"><Settings className="h-5 w-5" /> Settings</span>
              {settingsOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            {settingsOpen && (
              <div className="mt-1 space-y-1 pl-3">
                {settingsChildren.map(child => (
                  <button key={child.id} onClick={() => { setActiveTab(child.id as any); setSidebarOpen(false) }}
                    className="w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm font-medium transition-colors hover:text-white"
                    style={activeTab === child.id ? { backgroundColor: primaryBg, color: '#fff' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
                    onMouseEnter={(e) => { if (activeTab !== child.id) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
                    onMouseLeave={(e) => { if (activeTab !== child.id) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
                    <child.icon className="h-4 w-4" /> {child.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </nav>

        {/* User card with dropdown */}
        <div className="p-3 relative" style={{ borderTop: '1px solid var(--theme-sidebar-border)' }}>
          {userMenu && (
            <div className="absolute bottom-full left-3 right-3 mb-2 rounded-xl overflow-hidden shadow-2xl border" style={{ backgroundColor: 'var(--theme-sidebar-bg)', borderColor: 'var(--theme-sidebar-border)' }}>
              {userMenuItems.map((item, i) => (
                <button key={i} onClick={item.action} className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${item.danger ? 'text-red-400 hover:bg-red-500/10' : 'text-slate-200 hover:text-white'}`}
                  style={{ backgroundColor: 'transparent' }}
                  onMouseEnter={(e) => (e.currentTarget as HTMLButtonElement).style.backgroundColor = item.danger ? 'rgba(239,68,68,0.1)' : 'var(--theme-sidebar-hover)'}
                  onMouseLeave={(e) => (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent'}>
                  <item.icon className="h-4 w-4" /> {item.label}
                </button>
              ))}
            </div>
          )}
          <button onClick={() => setUserMenu(!userMenu)} className="w-full flex items-center gap-3 p-2 rounded-lg transition-colors hover:bg-white/5"
            style={{ backgroundColor: userMenu ? 'var(--theme-sidebar-hover)' : 'transparent' }}>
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
              <p className="text-[11px] truncate" style={{ color: 'var(--theme-sidebar-muted)' }}>Administrator</p>
            </div>
            <MoreVertical className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--theme-sidebar-muted)' }} />
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <header className="bg-[var(--bg-surface)] border-b border-[var(--border-default)] px-4 md:px-8 py-3 md:py-4 flex justify-between items-center sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-3">
            <button onClick={() => { if (window.innerWidth < 768) setSidebarOpen(!sidebarOpen); else setSidebarVisible(!sidebarVisible) }}
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] transition-all"
              style={{ color: primaryText }}
              onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = primaryLight; (e.currentTarget as HTMLButtonElement).style.borderColor = primaryBorder }}
              onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--bg-subtle)'; (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-default)' }}>
              <Menu className="h-5 w-5" /><span className="text-xs font-semibold hidden sm:inline">{sidebarVisible ? "Hide Menu" : "Show Menu"}</span>
            </button>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-[var(--text-primary)]">
                {activeTab === "overview" ? "Clinic Overview" : activeTab === "roster" ? "Roster Management" : activeTab === "staff" ? "Staff Management" : activeTab === "refund" ? "Refund Booking" : activeTab === "profile" ? "My Profile" : activeTab === "clinic" ? "Clinic Settings" : activeTab === "emergency" ? "Emergency Mode" : activeTab === "password" ? "Change Password" : "Theme Colors"}
              </h2>
              {clinicData.name && <p className="text-xs md:text-sm font-semibold flex items-center gap-1 mt-0.5" style={{ color: primaryText }}><Building2 className="h-3 w-3" /> {clinicData.name}</p>}
            </div>
          </div>
          <div className="flex items-center gap-2 md:gap-3">
            {emergency && <Badge className="bg-red-100 text-red-700 border border-red-200 px-2 md:px-3 py-1 animate-pulse text-xs md:text-sm">🚨 EMERGENCY</Badge>}
            <DarkModeToggle />
          </div>
        </header>

        {clinicData.name && (
          <div className="mx-4 md:mx-8 mt-4 md:mt-6">
            <div className="rounded-xl p-4 md:p-5 text-white shadow-lg" style={{ background: `linear-gradient(to right, ${primaryBg}, ${primaryHover})` }}>
              <div className="flex items-center justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="h-12 w-12 rounded-lg bg-white/20 flex items-center justify-center"><Building2 className="h-6 w-6" /></div>
                  <div><h3 className="text-lg md:text-xl font-bold">{clinicData.name}</h3>{clinicData.address && <p className="text-xs md:text-sm text-white/80 flex items-center gap-1 mt-0.5"><MapPin className="h-3 w-3" /> {clinicData.address}</p>}</div>
                </div>
                <div className="flex items-center gap-2">
                  <Badge className={clinicData.is_transactional ? "bg-green-500 text-white" : "bg-slate-500 text-white"}>{clinicData.is_transactional ? "💰 Transactions ON" : "🔒 Privacy Mode"}</Badge>
                  {clinicData.is_transactional && !clinicData.require_booking_fee && <Badge className="bg-blue-500 text-white">Doctor-Fee Only</Badge>}
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 md:space-y-8">
          {activeTab === "overview" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-[var(--text-primary)]">{stats.total}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Total Today</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-blue-600">{stats.waiting}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Waiting</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-orange-600">{stats.withDoctor}</div><p className="text-xs text-[var(--text-secondary)] mt-1">In Consult</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-green-600">{stats.completed}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Completed</p></CardContent></Card>
              </div>

              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><Stethoscope className="h-5 w-5" style={{ color: primaryText }} /> Doctor Attendance & Chamber</CardTitle><CardDescription className="text-[var(--text-secondary)]">Green = doctor physically present. Past scheduled time without arrival shows <strong className="text-red-600">Late — Not Arrived</strong>.</CardDescription></CardHeader>
                <CardContent>
                  {doctors.length === 0 ? <p className="text-center text-[var(--text-secondary)] py-8">No doctors in the clinic.</p> : (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                      {doctors.map((doc: any) => {
                        const st = getDoctorStatus(doc.id); const manualStatus = dailyStatus[doc.id]; const isPresent = manualStatus === 'arrived'; const isToggling = togglingDoctorId === doc.id
                        const showNext = st.status === 'off-duty' || st.status === 'left'; const next = showNext ? getNextSchedule(doc.id) : null; const canMarkArrived = st.status === 'late' || st.status === 'left'
                        const cardBg = st.status === 'present' ? 'bg-green-50 border-green-200' : st.status === 'late' ? 'bg-red-50 border-red-200' : st.status === 'left' ? 'bg-[var(--bg-subtle)] border-[var(--border-default)]' : st.status === 'expected' ? 'bg-amber-50 border-amber-200' : 'bg-[var(--bg-subtle)] border-[var(--border-default)]'
                        const labelColor = st.color === 'green' ? 'text-green-700' : st.color === 'amber' ? 'text-amber-700' : st.color === 'red' ? 'text-red-700' : 'text-[var(--text-secondary)]'
                        return (
                          <div key={doc.id} className={`p-4 rounded-lg border ${cardBg}`}>
                            <div className="flex items-start gap-3 mb-2">
                              <div className="relative flex-shrink-0">
                                {doc.avatar ? <img src={doc.avatar} alt={doc.name} className="h-12 w-12 rounded-full object-cover border-2 border-white shadow-sm" /> :
                                  <div className={`h-12 w-12 rounded-full flex items-center justify-center font-bold text-white text-lg border-2 border-white shadow-sm ${st.color === 'green' ? 'bg-green-500' : st.color === 'amber' ? 'bg-amber-500' : st.color === 'red' ? 'bg-red-500' : 'bg-slate-400'}`}>{(doc.name || "D").charAt(0).toUpperCase()}</div>}
                                <span className={`absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white ${st.color === 'green' ? 'bg-green-500' : st.color === 'amber' ? 'bg-amber-400' : st.color === 'red' ? 'bg-red-500' : 'bg-slate-400'}`} />
                              </div>
                              <div className="min-w-0 flex-1"><p className="font-bold text-[var(--text-primary)] truncate">{doc.name || "Doctor"}</p><p className="text-xs text-[var(--text-secondary)] truncate">{doc.specialty || 'General'}</p></div>
                            </div>
                            <div className="flex items-center justify-between gap-2 mb-2"><span className={`text-xs font-semibold ${labelColor}`}>{st.label}</span>{clinicData.is_transactional && <span className="text-xs text-[var(--text-tertiary)]">₹{doc.consultation_fee}</span>}</div>
                            {st.status === 'late' && <div className="flex items-center gap-1 text-[10px] text-red-600 mb-2"><AlertTriangle className="h-3 w-3" /> Doctor hasn't arrived yet</div>}
                            {showNext && <div className={`mb-2 flex items-center gap-1 text-[10px] font-medium ${next ? 'text-indigo-600' : 'text-[var(--text-tertiary)] italic'}`}><Calendar className="h-3 w-3 flex-shrink-0" />{next ? `Next: ${next.dayName}, ${next.dateLabel} · ${next.time}` : 'No upcoming schedule'}</div>}
                            <div className="pt-2 border-t border-[var(--border-subtle)] flex gap-1.5 items-center">
                              {isPresent ? (
                                <Button size="sm" onClick={() => toggleDoctorAttendance(doc.id)} disabled={isToggling} className="flex-1 h-7 text-xs bg-red-600 hover:bg-red-700 text-white">{isToggling ? <Loader2 className="h-3 w-3 animate-spin" /> : <><DoorOpen className="h-3 w-3 mr-1" /> Mark Left</>}</Button>
                              ) : canMarkArrived ? (
                                <Button size="sm" onClick={() => toggleDoctorAttendance(doc.id)} disabled={isToggling} className="flex-1 h-7 text-xs bg-green-600 hover:bg-green-700 text-white">{isToggling ? <Loader2 className="h-3 w-3 animate-spin" /> : <><CheckCircle2 className="h-3 w-3 mr-1" /> Mark Arrived</>}</Button>
                              ) : (
                                <div className="flex-1 h-7 text-[11px] font-medium text-[var(--text-tertiary)] bg-[var(--bg-subtle)] rounded border border-[var(--border-default)] flex items-center justify-center gap-1">
                                  {st.status === 'expected' ? <><Clock className="h-3 w-3" /> Awaits start time</> : st.status === 'off-duty' ? <><Calendar className="h-3 w-3" /> Not on duty today</> : <><Clock className="h-3 w-3" /> —</>}
                                </div>
                              )}
                              {manualStatus && <Badge className={`${manualStatus === 'arrived' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'} text-[10px]`}>{manualStatus === 'arrived' ? '✅ Present' : '🚪 Left'}</Badge>}
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" style={{ color: primaryText }} /> Live Activity Feed</CardTitle></CardHeader>
                <CardContent>
                  {activity.length === 0 ? <p className="text-center text-[var(--text-secondary)] py-8">No activity today.</p> : (
                    <div className="space-y-2 max-h-[400px] overflow-y-auto">
                      {activity.map((a: any) => (
                        <div key={a.id} className="flex items-center justify-between p-3 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-subtle)] gap-2">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="h-8 w-8 rounded-full flex items-center justify-center font-bold text-xs flex-shrink-0" style={{ backgroundColor: primaryLight, color: primaryText }}>{a.token_number || "-"}</div>
                            <div className="flex-1 min-w-0"><p className="font-medium text-[var(--text-primary)] text-sm truncate">{a.patient_name}</p><div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5 flex-wrap">{a.patient_phone && <span className="flex items-center gap-1">📞 {a.patient_phone}</span>}{a.doctors?.name && <span style={{ color: primaryText }}>• 🩺 {a.doctors.name}</span>}</div></div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0"><span className="text-xs text-[var(--text-tertiary)] hidden sm:flex items-center gap-1"><Clock className="h-3 w-3" /> {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span><Badge variant={a.status === 'completed' ? 'default' : 'secondary'} className={a.status === 'completed' ? 'bg-green-100 text-green-700' : ''}>{a.status}</Badge></div>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </>
          )}

          {activeTab === "roster" && clinicId && <RosterManager clinicId={clinicId} />}

          {activeTab === "refund" && clinicData.is_transactional && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 gap-3 md:gap-4 max-w-md">
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-amber-600">{pendingRefundCount}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Pending Refunds</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-green-600">{refundedCount}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Refunded</p></CardContent></Card>
              </div>
              {!clinicData.require_booking_fee && <div className="flex items-center gap-2 p-3 bg-blue-50 border border-blue-200 rounded-lg text-xs text-blue-700 max-w-md"><Info className="h-4 w-4 flex-shrink-0" /> Booking fee collection is currently OFF (doctor-fee-only mode).</div>}
              <div className="flex items-center gap-2 p-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg text-xs text-[var(--text-secondary)] max-w-md"><Info className="h-4 w-4 flex-shrink-0" /> Only the <strong>&nbsp;booking fee&nbsp;</strong> is refundable.</div>
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="p-4"><div className="relative max-w-md"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" /><Input value={refundSearch} onChange={e => setRefundSearch(e.target.value)} placeholder="Search by patient name or contact number..." className="pl-9 h-10 text-sm" /></div></CardContent></Card>
              {filteredRefunds.length === 0 ? (
                <Card className="border-dashed bg-[var(--bg-surface)]"><CardContent className="flex flex-col items-center justify-center py-16 text-center"><RotateCcw className="h-12 w-12 text-[var(--text-tertiary)] mb-3" /><h3 className="text-lg font-semibold text-[var(--text-primary)]">{refundSearch ? "No bookings match your search" : "No paid bookings found"}</h3><p className="text-[var(--text-secondary)] mt-1">{refundSearch ? "Try a different name or number." : "Bookings with a paid booking fee will appear here for refunds."}</p></CardContent></Card>
              ) : (
                <div className="space-y-3">
                  {filteredRefunds.map((appt: any) => {
                    const bookingRefunded = !!appt.booking_fee_refunded
                    return (
                      <Card key={appt.id} className={`bg-[var(--bg-surface)] border-[var(--border-default)] ${bookingRefunded ? "opacity-70 border-green-200" : ""}`}>
                        <CardContent className="p-4">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="flex items-center gap-4 flex-1 min-w-0">
                              <div className={`h-12 w-12 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0 ${bookingRefunded ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>{appt.token_number || "-"}</div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 flex-wrap"><p className="font-bold text-[var(--text-primary)] truncate">{appt.patient_name}</p>{bookingRefunded && <Badge className="bg-green-100 text-green-700">Refunded</Badge>}</div>
                                <div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] mt-1 flex-wrap"><span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {appt.patient_phone}</span>{appt.doctors?.name && <span>🩺 {appt.doctors.name}</span>}<span>{new Date(appt.created_at).toLocaleDateString()}</span></div>
                                <div className="mt-2"><Badge className={bookingRefunded ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}>Booking Fee ₹{appt.booking_fee_amount || 100}: {bookingRefunded ? "Refunded" : "Paid"}</Badge></div>
                              </div>
                            </div>
                            <div className="flex gap-2 flex-shrink-0 flex-wrap items-center">
                              {!bookingRefunded ? (
                                <Button size="sm" variant="outline" onClick={() => refundBookingFee(appt)} className="text-red-600 border-red-200 hover:bg-red-50"><RotateCcw className="mr-1 h-4 w-4" /> Refund ₹{appt.booking_fee_amount || 100}</Button>
                              ) : (
                                <span className="text-xs text-green-600 font-medium flex items-center gap-1"><Save className="h-3 w-3" /> {appt.refunded_at ? new Date(appt.refunded_at).toLocaleString() : "Refunded"}</span>
                              )}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    )
                  })}
                </div>
              )}
            </div>
          )}

          {activeTab === "staff" && (
            <div className="space-y-6">
              <div className="flex gap-2 bg-[var(--bg-surface)] p-1.5 rounded-xl border border-[var(--border-default)] overflow-x-auto">
                {([
                  { key: "all", label: "All Staff" }, { key: "doctor", label: "Doctors" }, { key: "compounder", label: "Compounders" }, { key: "admin", label: "Admins" },
                ] as const).map(tab => {
                  const count = tab.key === "all" ? staffList.length : staffList.filter((s: any) => s.role === tab.key).length
                  return (
                    <button key={tab.key} onClick={() => setStaffFilter(tab.key)} className={`px-3 md:px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 flex-shrink-0 ${staffFilter === tab.key ? "text-white shadow-sm" : "text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)]"}`} style={staffFilter === tab.key ? { backgroundColor: primaryBg } : undefined}>
                      {tab.label}<span className={`text-xs px-1.5 py-0.5 rounded-full ${staffFilter === tab.key ? "bg-white/20 text-white" : "bg-[var(--bg-subtle)] text-[var(--text-secondary)]"}`}>{count}</span>
                    </button>
                  )
                })}
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-1 h-fit bg-[var(--bg-surface)] border-[var(--border-default)]">
                  <CardHeader><CardTitle className="flex items-center gap-2">{editingId ? <><Edit className="h-5 w-5" style={{ color: primaryText }} /> Edit Staff</> : <><Shield className="h-5 w-5" style={{ color: primaryText }} /> Add New Staff</>}</CardTitle></CardHeader>
                  <CardContent>
                    <form onSubmit={handleSaveStaff} className="space-y-4">
                      <div><label className="text-xs font-medium text-[var(--text-secondary)]">Role {editingId && "(Locked)"}</label><select value={form.role} onChange={e => setForm({ ...form, role: e.target.value, assignedDoctorIds: [] })} disabled={!!editingId} className="w-full border border-[var(--border-default)] rounded-md px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:bg-[var(--bg-subtle)]"><option value="doctor">Doctor</option><option value="compounder">Compounder</option><option value="admin">Admin</option></select></div>
                      <div><label className="text-xs font-medium text-[var(--text-secondary)]">Full Name</label><Input value={form.fullName} onChange={e => setForm({ ...form, fullName: e.target.value })} placeholder={form.role === 'doctor' ? "Dr. John Doe" : "Jane Smith"} required /></div>
                      <div><label className="text-xs font-medium text-[var(--text-secondary)]">Email (Login)</label><Input type="email" value={form.email} onChange={e => setForm({ ...form, email: e.target.value })} placeholder="staff@arogyamai.in" required disabled={!!editingId} className="disabled:bg-[var(--bg-subtle)]" /></div>
                      <div><label className="text-xs font-medium text-[var(--text-secondary)]">Phone Number</label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+91 98765 43210" /></div>
                      {!editingId && <div><label className="text-xs font-medium text-[var(--text-secondary)]">Temporary Password</label><Input type="password" value={form.password} onChange={e => setForm({ ...form, password: e.target.value })} placeholder="Min 6 chars" minLength={6} required /></div>}
                      {form.role === "doctor" && (
                        <div className="space-y-4 pt-4 border-t border-[var(--border-subtle)]">
                          <p className="text-xs font-bold uppercase tracking-wide" style={{ color: primaryText }}>Medical Profile</p>
                          <div><label className="text-xs font-medium text-[var(--text-secondary)]">Specialty</label><Input value={form.specialty} onChange={e => setForm({ ...form, specialty: e.target.value })} placeholder="e.g. Cardiology" /></div>
                          <div className="grid grid-cols-2 gap-2"><div><label className="text-xs font-medium text-[var(--text-secondary)]">Degree</label><Input value={form.degree} onChange={e => setForm({ ...form, degree: e.target.value })} placeholder="MBBS, MD" /></div><div><label className="text-xs font-medium text-[var(--text-secondary)]">Designation</label><Input value={form.designation} onChange={e => setForm({ ...form, designation: e.target.value })} placeholder="Consultant" /></div></div>
                          {clinicData.is_transactional && <div><label className="text-xs font-medium text-[var(--text-secondary)]">Consultation Fee (₹)</label><Input type="number" value={form.fee} onChange={e => setForm({ ...form, fee: Number(e.target.value) })} /></div>}
                        </div>
                      )}
                      {form.role === "compounder" && (
                        <div className="space-y-2 pt-4 border-t border-[var(--border-subtle)]">
                          <p className="text-xs font-bold uppercase tracking-wide" style={{ color: primaryText }}>Assign to Doctors</p>
                          <p className="text-xs text-[var(--text-secondary)]">Leave empty to allow access to ALL doctors.</p>
                          <div className="max-h-40 overflow-y-auto border border-[var(--border-default)] rounded-md p-2 space-y-1 bg-[var(--bg-surface)]">
                            {doctors.map((doc: any) => (
                              <label key={doc.id} className="flex items-center gap-2 text-xs cursor-pointer hover:bg-[var(--bg-subtle)] p-1 rounded">
                                <input type="checkbox" checked={form.assignedDoctorIds.includes(doc.id)} onChange={(e) => { if (e.target.checked) setForm({ ...form, assignedDoctorIds: [...form.assignedDoctorIds, doc.id] }); else setForm({ ...form, assignedDoctorIds: form.assignedDoctorIds.filter(id => id !== doc.id) }) }} className="h-3 w-3" style={{ accentColor: primaryBg }} />
                                {doc.name || "Doctor"} {doc.specialty ? `(${doc.specialty})` : ""}
                              </label>
                            ))}
                            {doctors.length === 0 && <p className="text-xs text-[var(--text-tertiary)] p-1">No active doctors found.</p>}
                          </div>
                        </div>
                      )}
                      <div className="flex gap-2">{editingId && <Button type="button" variant="outline" onClick={handleCancelEdit} className="flex-1"><XCircle className="mr-2 h-4 w-4" /> Cancel</Button>}<Button type="submit" className="flex-1 text-white" style={{ backgroundColor: editingId ? '#2563eb' : primaryBg }}>{editingId ? <><XCircle className="mr-2 h-4 w-4" /> Update Staff</> : <><Save className="mr-2 h-4 w-4" /> Create Staff</>}</Button></div>
                    </form>
                  </CardContent>
                </Card>
                <Card className="lg:col-span-2 bg-[var(--bg-surface)] border-[var(--border-default)]">
                  <CardHeader><CardTitle className="flex items-center gap-2">{staffFilter === "doctor" ? <Stethoscope className="h-5 w-5 text-blue-600" /> : staffFilter === "compounder" ? <Users className="h-5 w-5 text-emerald-600" /> : staffFilter === "admin" ? <Shield className="h-5 w-5" style={{ color: primaryText }} /> : <Users className="h-5 w-5" style={{ color: primaryText }} />}{staffFilter === "all" ? "All Staff" : `${staffFilter.charAt(0).toUpperCase() + staffFilter.slice(1)}s`}</CardTitle></CardHeader>
                  <CardContent>
                    {(() => {
                      const filtered = staffFilter === "all" ? staffList : staffList.filter((s: any) => s.role === staffFilter)
                      if (filtered.length === 0) return <p className="text-[var(--text-secondary)] text-sm py-8 text-center">No {staffFilter === "all" ? "staff" : staffFilter + "s"} found.</p>
                      return (
                        <div className="space-y-3">
                          {filtered.map((s: any) => {
                            const doc = getDoc(s); const isUploading = uploadingStaffId === s.id; const isSuspending = suspendingStaffId === s.id; const isActive = s.is_active !== false; const staffPic = doc?.profile_picture || s.avatar_url
                            return (
                              <div key={s.id} className={`flex items-center justify-between p-4 rounded-lg border transition-shadow gap-3 ${isActive ? 'bg-[var(--bg-subtle)] border-[var(--border-subtle)] hover:shadow-sm' : 'bg-red-50/50 border-red-200 opacity-75'}`}>
                                <div className="flex items-center gap-3 flex-1 min-w-0">
                                  <div className="relative flex-shrink-0">
                                    {staffPic ? <img src={staffPic} alt={s.full_name} className="h-11 w-11 rounded-full object-cover border-2 border-white shadow-sm" /> : <div className={`h-11 w-11 rounded-full flex items-center justify-center font-bold text-white ${s.role === 'doctor' ? 'bg-blue-600' : s.role === 'compounder' ? 'bg-emerald-600' : ''}`} style={s.role === 'admin' ? { backgroundColor: primaryBg } : undefined}>{(s.full_name || doc?.name || s.email).charAt(0).toUpperCase()}</div>}
                                    {isUploading && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-white" /></div>}
                                    <button onClick={() => { setStaffUploadTarget(s.id); staffFileInputRef.current?.click() }} disabled={isUploading} className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full text-white flex items-center justify-center shadow-md disabled:opacity-50" style={{ backgroundColor: primaryBg }} title="Change photo"><Camera className="h-2.5 w-2.5" /></button>
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-1 flex-wrap"><p className="font-bold text-[var(--text-primary)] truncate">{s.full_name || doc?.name || s.email}</p>{staffFilter === "all" && getRoleBadge(s.role)}<Badge className={isActive ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}>{isActive ? 'Active' : 'Suspended'}</Badge></div>
                                    <p className="text-sm text-[var(--text-secondary)] truncate">{s.email} {s.phone && `• 📞 ${s.phone}`}</p>
                                    {s.role === 'doctor' && doc && (
                                      <div className="flex flex-wrap gap-2 mt-2 text-xs">
                                        {doc.specialty && <Badge variant="outline" className="text-blue-600 border-blue-200">{doc.specialty}</Badge>}
                                        {doc.degree && <Badge variant="outline" className="text-[var(--text-secondary)] border-[var(--border-default)] flex items-center gap-1"><GraduationCap className="h-3 w-3" /> {doc.degree}</Badge>}
                                        {doc.designation && <Badge variant="outline" className="text-[var(--text-secondary)] border-[var(--border-default)] flex items-center gap-1"><Briefcase className="h-3 w-3" /> {doc.designation}</Badge>}
                                        {clinicData.is_transactional && <span className="text-[var(--text-secondary)] self-center font-semibold">Fee: ₹{doc.consultation_fee}</span>}
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1 flex-shrink-0">
                                  {staffPic && <Button variant="ghost" size="sm" onClick={() => removeStaffAvatar(s.id)} className="text-red-500 hover:text-red-700 hover:bg-red-50" title="Remove photo"><Trash2 className="h-4 w-4" /></Button>}
                                  <Button variant="ghost" size="sm" onClick={() => handleEditClick(s)} className="hover:bg-[var(--bg-subtle)]" style={{ color: primaryText }}><Edit className="h-4 w-4" /></Button>
                                  {s.role === 'compounder' && (
                                    <Button variant="ghost" size="sm" onClick={() => toggleStaffSuspension(s.id, isActive)} disabled={isSuspending || s.id === currentUserId} className={isActive ? 'text-red-600 hover:text-red-700 hover:bg-red-50' : 'text-green-600 hover:text-green-700 hover:bg-green-50'} title={isActive ? 'Suspend this compounder' : 'Activate this compounder'}>
                                      {isSuspending ? <Loader2 className="h-4 w-4 animate-spin" /> : <User className="h-4 w-4" />}
                                    </Button>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )
                    })()}
                  </CardContent>
                </Card>
              </div>
            </div>
          )}

          {activeTab === "profile" && (
            <div className="max-w-2xl mx-auto">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><User className="h-5 w-5" style={{ color: primaryText }} /> My Profile</CardTitle><CardDescription className="text-[var(--text-secondary)]">Your personal details and profile picture.</CardDescription></CardHeader>
                <CardContent className="space-y-5">
                  <div className="flex items-center gap-5 p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
                    <div className="relative">
                      {myProfile.avatar_url ? <img src={myProfile.avatar_url} alt="Profile" className="h-20 w-20 rounded-full object-cover border-4 border-white shadow-md" /> : <div className="h-20 w-20 rounded-full flex items-center justify-center text-white font-bold text-2xl border-4 border-white shadow-md" style={{ background: `linear-gradient(to bottom right, ${primaryBg}, ${primaryHover})` }}>{(myProfile.full_name || "A").charAt(0).toUpperCase()}</div>}
                      {uploadingPic && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-white" /></div>}
                      <button onClick={() => fileInputRef.current?.click()} className="absolute -bottom-1 -right-1 h-7 w-7 rounded-full text-white flex items-center justify-center shadow-md" style={{ backgroundColor: primaryBg }} title="Change photo"><Camera className="h-3.5 w-3.5" /></button>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleAdminAvatarUpload} className="hidden" />
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold text-[var(--text-primary)]">Profile Picture</h4>
                      <p className="text-xs text-[var(--text-secondary)] mb-2">Upload a photo (max 5MB). Shown in the sidebar.</p>
                      <div className="flex gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingPic}><Upload className="mr-2 h-4 w-4" /> {uploadingPic ? "Uploading..." : "Upload"}</Button>
                        {myProfile.avatar_url && <Button type="button" variant="outline" size="sm" onClick={removeAvatar} disabled={uploadingPic}><Trash2 className="mr-2 h-4 w-4" /> Remove</Button>}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Full Name</label><Input value={myProfile.full_name} onChange={e => setMyProfile({ ...myProfile, full_name: e.target.value })} className="mt-1" /></div>
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Phone</label><Input value={myProfile.phone} onChange={e => setMyProfile({ ...myProfile, phone: e.target.value })} className="mt-1" /></div>
                  </div>
                  <Button onClick={saveMyProfile} disabled={savingProfile} className="text-white" style={{ backgroundColor: primaryBg }}>{savingProfile ? "Saving..." : "Save Profile"}</Button>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === "clinic" && (
            <div className="max-w-2xl mx-auto">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><Building2 className="h-5 w-5" style={{ color: primaryText }} /> Clinic Settings</CardTitle><CardDescription className="text-[var(--text-secondary)]">Manage your clinic details.</CardDescription></CardHeader>
                <CardContent>
                  <form onSubmit={handleUpdateSettings} className="space-y-6">
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Clinic Name</label><Input value={clinicData.name} onChange={e => setClinicData({ ...clinicData, name: e.target.value })} placeholder="e.g. Model Chamber, Bankura" required /></div>
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Address</label><Textarea value={clinicData.address} onChange={e => setClinicData({ ...clinicData, address: e.target.value })} placeholder="Full address for prescriptions and receipts" rows={3} /></div>
                    {clinicData.is_transactional && (
                      <div className="flex items-center justify-between p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
                        <div><p className="text-sm font-medium text-[var(--text-primary)]">Require Booking Fee (₹100)</p><p className="text-xs text-[var(--text-secondary)]">OFF = Doctor-fee-only mode.</p></div>
                        <button type="button" onClick={toggleBookingMode} className={`relative h-7 w-12 rounded-full transition-colors ${clinicData.require_booking_fee ? "" : "bg-slate-300"}`} style={clinicData.require_booking_fee ? { backgroundColor: primaryBg } : undefined}><span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${clinicData.require_booking_fee ? "left-6" : "left-1"}`} /></button>
                      </div>
                    )}
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Token Prefix</label><Input value={clinicData.token_prefix} onChange={e => setClinicData({ ...clinicData, token_prefix: e.target.value })} placeholder="A" maxLength={3} /><p className="text-xs text-[var(--text-secondary)] mt-1">The letter used before token numbers (e.g., 'A' makes tokens like A-1, A-2).</p></div>
                    <Button type="submit" disabled={savingSettings} className="text-white" style={{ backgroundColor: primaryBg }}>{savingSettings ? "Saving..." : "Save Settings"}</Button>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === "emergency" && (
            <div className="max-w-2xl mx-auto">
              <Card className={`border-2 ${emergency ? "border-red-300 bg-red-50/50" : "border-green-300 bg-green-50/50"}`}>
                <CardHeader><CardTitle className="flex items-center gap-2"><AlertTriangle className={emergency ? "text-red-600" : "text-green-600"} />Emergency Mode</CardTitle><CardDescription className={emergency ? "text-red-700" : "text-green-700"}>{emergency ? "Queue is PAUSED. Compounder cannot add or call patients." : "Clinic operating normally. You can pause the whole queue instantly."}</CardDescription></CardHeader>
                <CardContent className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className={`h-12 w-12 rounded-full flex items-center justify-center ${emergency ? "bg-red-100" : "bg-green-100"}`}><AlertTriangle className={`h-6 w-6 ${emergency ? "text-red-600" : "text-green-600"}`} /></div>
                    <div><p className={`font-bold text-lg ${emergency ? "text-red-700" : "text-green-700"}`}>{emergency ? "🚨 Emergency Active" : "✅ Normal Operations"}</p><p className="text-sm text-[var(--text-secondary)] mt-1">{emergency ? "All patient queue operations are frozen." : "Click the button to freeze the queue immediately."}</p></div>
                  </div>
                  <Button onClick={toggleEmergency} className={emergency ? "bg-green-600 hover:bg-green-700 text-white" : "bg-red-600 hover:bg-red-700 text-white"} size="lg">{emergency ? "Resolve Emergency" : "Activate Emergency"}</Button>
                </CardContent>
              </Card>
              {emergency && (
                <div className="mt-4 p-4 bg-amber-50 border border-amber-200 rounded-lg text-sm text-amber-800 flex items-start gap-2"><AlertTriangle className="h-5 w-5 flex-shrink-0 mt-0.5" /><div><p className="font-semibold">Queue is currently frozen.</p><p className="text-xs mt-1">Compounders cannot add new patients or call existing ones. Existing in-chamber consultations can still be completed.</p></div></div>
              )}
            </div>
          )}

          {activeTab === "password" && (
            <div className="max-w-2xl mx-auto">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><KeyRound className="h-5 w-5" style={{ color: primaryText }} /> Change Password</CardTitle><CardDescription className="text-[var(--text-secondary)]">Update your login password. Minimum 6 characters required.</CardDescription></CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3 p-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg text-sm text-[var(--text-secondary)] mb-5"><Mail className="h-4 w-4 text-[var(--text-tertiary)] flex-shrink-0" /><span>Account: <strong className="text-[var(--text-primary)]">{currentEmail || "—"}</strong></span></div>
                  <form onSubmit={handleChangePassword} className="space-y-5 max-w-md">
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">New Password *</label><div className="relative mt-1"><Input type={showNewPass ? "text" : "password"} value={passwordForm.newPassword} onChange={e => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} placeholder="Enter new password (min 6 chars)" minLength={6} required className="pr-10" /><button type="button" onClick={() => setShowNewPass(!showNewPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">{showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Confirm Password *</label><div className="relative mt-1"><Input type={showConfirmPass ? "text" : "password"} value={passwordForm.confirmPassword} onChange={e => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} placeholder="Re-enter new password" minLength={6} required className="pr-10" /><button type="button" onClick={() => setShowConfirmPass(!showConfirmPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">{showConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>{passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword && <p className="text-xs text-red-600 mt-1.5 flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Passwords do not match</p>}{passwordForm.confirmPassword && passwordForm.newPassword === passwordForm.confirmPassword && passwordForm.newPassword.length >= 6 && <p className="text-xs text-green-600 mt-1.5 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Passwords match</p>}</div>
                    <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700"><AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" /><span>After changing your password, you will remain logged in. Use the new password the next time you sign in.</span></div>
                    <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]"><Button type="submit" disabled={changingPassword || passwordForm.newPassword !== passwordForm.confirmPassword || passwordForm.newPassword.length < 6} className="text-white" style={{ backgroundColor: primaryBg }}>{changingPassword ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Changing...</> : <><KeyRound className="mr-2 h-4 w-4" /> Change Password</>}</Button></div>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}

          {activeTab === "theme" && (
            <div className="max-w-5xl mx-auto space-y-6">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><Palette className="h-5 w-5" style={{ color: primaryText }} /> Dashboard Theme Colors</CardTitle><CardDescription className="text-[var(--text-secondary)]">Each role has its own dashboard + sidebar theme. Saving updates your view instantly and pushes to doctor & compounder dashboards in realtime.</CardDescription></CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <ThemePicker label="👤 Admin Dashboard" value={themeAdmin} onChange={setThemeAdmin} customHex={customAdminHex} onCustomHexChange={setCustomAdminHex} />
                    <SidebarPicker label="🎨 Admin Sidebar" value={sidebarAdmin} onChange={setSidebarAdmin} />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <ThemePicker label="🩺 Doctor Dashboard" value={themeDoctor} onChange={setThemeDoctor} customHex={customDoctorHex} onCustomHexChange={setCustomDoctorHex} />
                    <SidebarPicker label="🎨 Doctor Sidebar" value={sidebarDoctor} onChange={setSidebarDoctor} />
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    <ThemePicker label="💊 Compounder Dashboard" value={themeCompounder} onChange={setThemeCompounder} customHex={customCompounderHex} onCustomHexChange={setCustomCompounderHex} />
                    <SidebarPicker label="🎨 Compounder Sidebar" value={sidebarCompounder} onChange={setSidebarCompounder} />
                  </div>
                  <div className="flex items-center justify-between pt-4 border-t border-[var(--border-subtle)]">
                    <p className="text-xs text-[var(--text-secondary)]"><Info className="h-3 w-3 inline mr-1" /> Changes apply to your dashboard instantly and to all others on save.</p>
                    <Button onClick={handleSaveTheme} disabled={savingTheme} className="text-white" style={{ backgroundColor: primaryBg }}>{savingTheme ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Saving...</> : <><Palette className="mr-2 h-4 w-4" /> Save Theme</>}</Button>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      <input ref={staffFileInputRef} type="file" accept="image/*" onChange={handleStaffAvatarUpload} className="hidden" />
      <input ref={clinicLogoInputRef} type="file" accept="image/*" onChange={handleClinicLogoUpload} className="hidden" />
    </div>
  )
}