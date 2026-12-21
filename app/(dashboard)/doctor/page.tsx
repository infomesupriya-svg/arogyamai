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
  LogOut, LayoutDashboard, Users, Activity, Clock, Menu, Loader2, Camera,
  KeyRound, Eye, EyeOff, ChevronDown, ChevronRight, Mail, Palette, Check,
  UserCircle, MoreVertical, Stethoscope, FileText, CheckCircle2, XCircle,
  User, AlertTriangle, Phone, Search
} from "lucide-react"
import { toast } from "sonner"
import { THEME_PRESETS, SIDEBAR_PRESETS, getPalette, applyTheme, applySidebarTheme, type ThemeKey, type SidebarKey } from "@/lib/theme"
import DarkModeToggle from "@/components/dark-mode-toggle"
import BrandLoader from "@/components/brand-loader"
import { getNextSequentialToken, formatToken, getTodayDateString } from "@/lib/token-utils"

export default function DoctorDashboard() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<"chamber" | "patients" | "profile" | "password" | "theme">("chamber")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [userMenu, setUserMenu] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [doctorId, setDoctorId] = useState<string | null>(null)
  const [currentUserId, setCurrentUserId] = useState<string | null>(null)
  const [currentEmail, setCurrentEmail] = useState("")
  const [brandLogo, setBrandLogo] = useState("")
  const [loading, setLoading] = useState(true)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [sidebarVisible, setSidebarVisible] = useState(true)
  const [emergency, setEmergency] = useState(false)
  const [attendance, setAttendance] = useState<string | null>(null)

  const [clinicData, setClinicData] = useState({
    name: "", address: "", token_prefix: "A", logo_url: "",
    require_booking_fee: true, is_transactional: true,
    doctor_theme: "blue", doctor_sidebar_theme: "slate",
  })
  const [themeDoctor, setThemeDoctor] = useState<ThemeKey>("blue")
  const [sidebarDoctor, setSidebarDoctor] = useState<SidebarKey>("slate")
  const [customDoctorHex, setCustomDoctorHex] = useState("#2563eb")
  const [savingTheme, setSavingTheme] = useState(false)

  const [myProfile, setMyProfile] = useState({ full_name: "", phone: "", avatar_url: "", specialty: "", degree: "", designation: "" })
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingPic, setUploadingPic] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [passwordForm, setPasswordForm] = useState({ newPassword: "", confirmPassword: "" })
  const [changingPassword, setChangingPassword] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)

  const [appointments, setAppointments] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [addingWalkIn, setAddingWalkIn] = useState(false)
  const [walkInForm, setWalkInForm] = useState({ name: "", phone: "", complaint: "" })
  const [prescriptionFor, setPrescriptionFor] = useState<any>(null)
  const [prescriptionText, setPrescriptionText] = useState("")
  const [savingRx, setSavingRx] = useState(false)

  const loadData = async (supabase: any, cId: string, dId: string) => {
    try {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`

      const results = await Promise.allSettled([
        supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).eq("doctor_id", dId).gte("created_at", today.toISOString()).order("created_at", { ascending: true }),
        supabase.from("clinics").select("*").eq("id", cId).single(),
        supabase.from("doctor_daily_status").select("status").eq("clinic_id", cId).eq("doctor_id", dId).eq("date", todayStr).single(),
      ])

      const appts = results[0].status === 'fulfilled' ? results[0].value.data : []
      const clinic = results[1].status === 'fulfilled' ? results[1].value.data : null
      const status = results[2].status === 'fulfilled' ? results[2].value.data : null

      setAppointments(appts || [])
      setAttendance(status?.status || null)

      if (clinic) {
        setEmergency(!!clinic.emergency_mode)
        const dTheme = clinic.doctor_theme || "blue"
        const dSide = clinic.doctor_sidebar_theme || "slate"
        setClinicData({
          name: clinic.name || "", address: clinic.address || "",
          token_prefix: clinic.token_prefix || "A", logo_url: clinic.logo_url || "",
          require_booking_fee: clinic.require_booking_fee !== false,
          is_transactional: clinic.is_transactional !== false,
          doctor_theme: dTheme, doctor_sidebar_theme: dSide,
        })
        setThemeDoctor(dTheme as ThemeKey)
        setSidebarDoctor(dSide as SidebarKey)
        applyTheme(getPalette(dTheme))
        applySidebarTheme(dSide as SidebarKey)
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
    let ch1: any = null, ch2: any = null, ch3: any = null, clockInterval: any = null

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return

      const { data: profile, error } = await supabase
        .from("profiles")
        .select("clinic_id, role, platform_admin, full_name, phone, avatar_url, email, doctors(id, name, specialty, degree, designation, profile_picture)")
        .eq("id", user.id)
        .single()

      if (error || !profile) { setLoading(false); return }
      if (profile.platform_admin) { router.replace("/super"); return }
      if (profile.role !== "doctor") { setLoading(false); return }
      if (!profile.clinic_id) { setLoading(false); return }

      const doc = Array.isArray(profile.doctors) ? profile.doctors[0] : profile.doctors
      if (!doc?.id) { setLoading(false); return }

      setCurrentUserId(user.id)
      setCurrentEmail(profile.email || "")
      setDoctorId(doc.id)
      setClinicId(profile.clinic_id)
      setMyProfile({
        full_name: profile.full_name || doc.name || "",
        phone: profile.phone || "",
        avatar_url: profile.avatar_url || doc.profile_picture || "",
        specialty: doc.specialty || "",
        degree: doc.degree || "",
        designation: doc.designation || "",
      })

      const { data: platform } = await supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
      if (platform?.brand_logo_url) setBrandLogo(platform.brand_logo_url)

      await loadData(supabase, profile.clinic_id, doc.id)
      if (cancelled) return

      ch1 = supabase.channel(`appts-live-doc-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id, doc.id))
        .subscribe()

      ch2 = supabase.channel(`clinic-live-doc-${user.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "clinics", filter: `id=eq.${profile.clinic_id}` }, (payload: any) => {
          const dTheme = payload.new.doctor_theme || "blue"
          const dSide = payload.new.doctor_sidebar_theme || "slate"
          setEmergency(!!payload.new.emergency_mode)
          setClinicData(prev => ({
            ...prev, name: payload.new.name, address: payload.new.address,
            token_prefix: payload.new.token_prefix, logo_url: payload.new.logo_url || "",
            require_booking_fee: payload.new.require_booking_fee !== false,
            is_transactional: payload.new.is_transactional !== false,
            doctor_theme: dTheme, doctor_sidebar_theme: dSide,
          }))
          setThemeDoctor(dTheme as ThemeKey)
          setSidebarDoctor(dSide as SidebarKey)
          applyTheme(getPalette(dTheme))
          applySidebarTheme(dSide as SidebarKey)
        })
        .subscribe()

      ch3 = supabase.channel(`status-live-doc-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "doctor_daily_status", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id, doc.id))
        .subscribe()

      clockInterval = setInterval(() => loadData(supabase, profile.clinic_id, doc.id), 60000)
    }

    setup()
    return () => {
      cancelled = true
      if (ch1) supabase.removeChannel(ch1)
      if (ch2) supabase.removeChannel(ch2)
      if (ch3) supabase.removeChannel(ch3)
      if (clockInterval) clearInterval(clockInterval)
    }
  }, [router])

  const toggleAttendance = async () => {
    if (!clinicId || !doctorId) return
    const supabase = createClient()
    const todayStr = getTodayDateString()
    const newStatus = attendance === "arrived" ? "left" : "arrived"
    const { error } = await supabase.from("doctor_daily_status").upsert(
      { clinic_id: clinicId, doctor_id: doctorId, date: todayStr, status: newStatus },
      { onConflict: 'clinic_id,doctor_id,date' }
    )
    if (error) toast.error("Failed: " + error.message)
    else { setAttendance(newStatus); toast.success(newStatus === "arrived" ? "✅ Marked arrived" : "🚪 Marked left") }
  }

  const handleAddWalkIn = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clinicId || !doctorId) return
    if (!walkInForm.name || !walkInForm.phone) { toast.error("Name and phone required"); return }
    if (emergency) { toast.error("🚨 Queue paused"); return }

    setAddingWalkIn(true)
    const supabase = createClient()
    try {
      const todayStr = getTodayDateString()
      const tokenNumber = await getNextSequentialToken(clinicId, doctorId, todayStr)
      const finalToken = formatToken(tokenNumber, clinicData.token_prefix || "")

      const { error } = await supabase.from("appointments").insert({
        clinic_id: clinicId,
        doctor_id: doctorId,
        patient_name: walkInForm.name.trim(),
        patient_phone: walkInForm.phone.trim(),
        complaint: walkInForm.complaint.trim() || null,
        token_number: finalToken,
        status: "waiting",
        booking_fee_paid: false,
        created_at: new Date().toISOString(),
      })
      if (error) throw error

      toast.success(`✅ Walk-in added — Token: ${finalToken}`)
      setWalkInForm({ name: "", phone: "", complaint: "" })
      await loadData(supabase, clinicId, doctorId)
    } catch (err: any) {
      toast.error("Failed: " + (err?.message || "Unknown error"))
    } finally {
      setAddingWalkIn(false)
    }
  }

  const callNextPatient = async (appt: any) => {
    if (!clinicId) return
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ status: "in_consultation" }).eq("id", appt.id)
    if (error) toast.error("Failed")
    else { toast.success(`Called ${appt.patient_name}`); await loadData(supabase, clinicId, doctorId!) }
  }

  const completeConsultation = async (appt: any) => {
    if (!clinicId) return
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ status: "completed" }).eq("id", appt.id)
    if (error) toast.error("Failed")
    else { toast.success("Consultation completed"); await loadData(supabase, clinicId, doctorId!) }
  }

  const savePrescription = async () => {
    if (!prescriptionFor || !prescriptionText.trim()) { toast.error("Write prescription first"); return }
    setSavingRx(true)
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ prescription: prescriptionText.trim() }).eq("id", prescriptionFor.id)
    if (error) toast.error("Failed: " + error.message)
    else { toast.success("💊 Prescription saved"); setPrescriptionFor(null); setPrescriptionText(""); await loadData(supabase, clinicId!, doctorId!) }
    setSavingRx(false)
  }

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !currentUserId) return
    if (!file.type.startsWith('image/')) { toast.error("Select image"); return }
    if (file.size > 5 * 1024 * 1024) { toast.error("Max 5MB"); return }
    setUploadingPic(true)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const path = `doctor-avatars/${currentUserId}.${ext}`
      const { error: upErr } = await supabase.storage.from('doctor-profiles').upload(path, file, { upsert: true })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(path)
      const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", currentUserId)
      if (dbErr) throw dbErr
      setMyProfile(prev => ({ ...prev, avatar_url: publicUrl }))
      toast.success("Profile picture updated")
    } catch (err: any) {
      toast.error("Upload failed: " + (err?.message || "Unknown error"))
    } finally {
      setUploadingPic(false)
      if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const saveProfile = async () => {
    if (!currentUserId) return
    setSavingProfile(true)
    const supabase = createClient()
    const { error } = await supabase.from("profiles").update({ full_name: myProfile.full_name, phone: myProfile.phone }).eq("id", currentUserId)
    if (error) toast.error("Failed: " + error.message)
    else toast.success("Profile saved")
    setSavingProfile(false)
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (passwordForm.newPassword !== passwordForm.confirmPassword) { toast.error("Passwords don't match"); return }
    if (passwordForm.newPassword.length < 6) { toast.error("Min 6 chars"); return }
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
    const { error } = await supabase.from("clinics").update({ doctor_theme: themeDoctor, doctor_sidebar_theme: sidebarDoctor }).eq("id", clinicId)
    if (error) toast.error("Failed")
    else { toast.success("🎨 Theme updated"); applyTheme(getPalette(themeDoctor)); applySidebarTheme(sidebarDoctor) }
    setSavingTheme(false)
  }

  const handleLogout = async () => { setUserMenu(false); const supabase = createClient(); await supabase.auth.signOut(); router.push("/login") }

  const filteredAppointments = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return appointments
    return appointments.filter((a: any) =>
      (a.patient_name || "").toLowerCase().includes(q) ||
      (a.patient_phone || "").includes(q) ||
      (a.token_number || "").toLowerCase().includes(q)
    )
  }, [appointments, searchQuery])

  const queueStats = useMemo(() => ({
    total: appointments.length,
    waiting: appointments.filter((a: any) => a.status === "waiting").length,
    inConsult: appointments.filter((a: any) => a.status === "in_consultation").length,
    completed: appointments.filter((a: any) => a.status === "completed").length,
  }), [appointments])

  const doctorPalette = getPalette(clinicData.doctor_theme as ThemeKey)
  const primaryBg = doctorPalette.primary
  const primaryHover = doctorPalette.primaryHover
  const primaryText = doctorPalette.primaryText
  const primaryLight = doctorPalette.primaryLight
  const primaryBorder = doctorPalette.primaryBorder

  const navItems = [
    { id: "chamber", label: "My Chamber", icon: Stethoscope },
    { id: "patients", label: "Today's Patients", icon: Users },
  ] as const

  const settingsChildren = [
    { id: "profile", label: "Profile", icon: User },
    { id: "password", label: "Change Password", icon: KeyRound },
    { id: "theme", label: "Theme Colors", icon: Palette },
  ] as const
  const isSettingsActive = activeTab === "profile" || activeTab === "password" || activeTab === "theme"

  if (loading) return <BrandLoader message="Preparing your chamber" />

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
            <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--theme-sidebar-muted)' }}>Doctor Panel</p>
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
              style={{ color: isSettingsActive ? '#e2e8f0' : 'var(--theme-sidebar-muted)', backgroundColor: isSettingsActive ? primaryBg : 'transparent' }}>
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
                <div className="h-9 w-9 rounded-full flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: primaryBg }}>{(myProfile.full_name || currentEmail || "D").charAt(0).toUpperCase()}</div>
              )}
              {uploadingPic && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-3 w-3 animate-spin text-white" /></div>}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-sm font-semibold text-white truncate leading-tight">{myProfile.full_name || currentEmail || "Doctor"}</p>
              <p className="text-[11px] truncate" style={{ color: 'var(--theme-sidebar-muted)' }}>{myProfile.specialty || "Doctor"}</p>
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
                {activeTab === "chamber" ? "My Chamber" : activeTab === "patients" ? "Today's Patients" : activeTab === "profile" ? "My Profile" : activeTab === "password" ? "Change Password" : "Theme Colors"}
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
          {activeTab === "chamber" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-[var(--text-primary)]">{queueStats.total}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Total Today</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-blue-600">{queueStats.waiting}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Waiting</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-orange-600">{queueStats.inConsult}</div><p className="text-xs text-[var(--text-secondary)] mt-1">In Consult</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-green-600">{queueStats.completed}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Completed</p></CardContent></Card>
              </div>

              <div className="flex items-center justify-between p-4 bg-[var(--bg-surface)] rounded-xl border border-[var(--border-default)]">
                <div>
                  <h3 className="font-semibold text-[var(--text-primary)]">Attendance Status</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-1">
                    {attendance === "arrived" ? "🟢 You are marked present" : attendance === "left" ? "🔴 You have left for the day" : "⚪ Not marked yet"}
                  </p>
                </div>
                <Button onClick={toggleAttendance} className="text-white" style={{ backgroundColor: attendance === "arrived" ? "#dc2626" : "#16a34a" }}>
                  {attendance === "arrived" ? "Mark Left" : "Mark Arrived"}
                </Button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-1 h-fit bg-[var(--bg-surface)] border-[var(--border-default)]">
                  <CardHeader><CardTitle className="flex items-center gap-2"><User className="h-5 w-5" style={{ color: primaryText }} /> Add Walk-in</CardTitle></CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddWalkIn} className="space-y-4">
                      <div><label className="text-xs font-medium text-[var(--text-secondary)]">Patient Name *</label><Input value={walkInForm.name} onChange={e => setWalkInForm({ ...walkInForm, name: e.target.value })} placeholder="Full name" required disabled={emergency} /></div>
                      <div><label className="text-xs font-medium text-[var(--text-secondary)]">Phone *</label><Input value={walkInForm.phone} onChange={e => setWalkInForm({ ...walkInForm, phone: e.target.value })} placeholder="+91 98765 43210" required disabled={emergency} /></div>
                      <div><label className="text-xs font-medium text-[var(--text-secondary)]">Complaint</label><Textarea value={walkInForm.complaint} onChange={e => setWalkInForm({ ...walkInForm, complaint: e.target.value })} placeholder="e.g., Fever" rows={2} disabled={emergency} /></div>
                      <Button type="submit" disabled={addingWalkIn || emergency} className="w-full text-white" style={{ backgroundColor: primaryBg }}>
                        {addingWalkIn ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Adding...</> : <><User className="mr-2 h-4 w-4" /> Add Walk-in</>}
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card className="lg:col-span-2 bg-[var(--bg-surface)] border-[var(--border-default)]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Stethoscope className="h-5 w-5" style={{ color: primaryText }} /> Patient Queue</CardTitle>
                    <div className="relative mt-2">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
                      <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search patients..." className="pl-9 h-9 text-sm" />
                    </div>
                  </CardHeader>
                  <CardContent>
                    {filteredAppointments.length === 0 ? (
                      <div className="text-center py-12 text-[var(--text-secondary)]">
                        <Stethoscope className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p className="font-medium">No patients in queue</p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[600px] overflow-y-auto">
                        {filteredAppointments.map((a: any) => (
                          <div key={a.id} className={`p-4 rounded-lg border ${a.status === "in_consultation" ? "bg-orange-50 border-orange-200" : a.status === "completed" ? "bg-green-50 border-green-200 opacity-70" : "bg-[var(--bg-subtle)] border-[var(--border-subtle)]"}`}>
                            <div className="flex items-start justify-between gap-3 mb-2">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className="h-12 w-12 rounded-full flex items-center justify-center font-bold text-lg flex-shrink-0" style={{ backgroundColor: primaryLight, color: primaryText }}>{a.token_number || "-"}</div>
                                <div className="min-w-0 flex-1">
                                  <p className="font-bold text-[var(--text-primary)] truncate">{a.patient_name}</p>
                                  <p className="text-xs text-[var(--text-secondary)] truncate">📞 {a.patient_phone || "—"} {a.complaint && `• ${a.complaint}`}</p>
                                </div>
                              </div>
                              <Badge className={a.status === "completed" ? "bg-green-100 text-green-700" : a.status === "in_consultation" ? "bg-orange-100 text-orange-700" : "bg-blue-100 text-blue-700"}>{a.status.replace('_', ' ')}</Badge>
                            </div>
                            <div className="flex gap-2 flex-wrap">
                              {a.status === "waiting" && <Button size="sm" onClick={() => callNextPatient(a)} className="bg-orange-600 hover:bg-orange-700 text-white"><Phone className="mr-1 h-3 w-3" /> Call Patient</Button>}
                              {a.status === "in_consultation" && <Button size="sm" onClick={() => { setPrescriptionFor(a); setPrescriptionText(a.prescription || "") }} className="bg-blue-600 hover:bg-blue-700 text-white"><FileText className="mr-1 h-3 w-3" /> Write Rx</Button>}
                              {a.status === "in_consultation" && <Button size="sm" onClick={() => completeConsultation(a)} className="bg-green-600 hover:bg-green-700 text-white"><CheckCircle2 className="mr-1 h-3 w-3" /> Complete</Button>}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              {prescriptionFor && (
                <Card className="bg-[var(--bg-surface)] border-2 border-[var(--border-default)]">
                  <CardHeader>
                    <CardTitle className="flex items-center justify-between">
                      <span className="flex items-center gap-2"><FileText className="h-5 w-5" style={{ color: primaryText }} /> Prescription — {prescriptionFor.patient_name} ({prescriptionFor.token_number})</span>
                      <Button variant="ghost" size="sm" onClick={() => { setPrescriptionFor(null); setPrescriptionText("") }}><XCircle className="h-4 w-4" /></Button>
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <Textarea value={prescriptionText} onChange={e => setPrescriptionText(e.target.value)} placeholder="Write prescription here..." rows={8} className="font-mono text-sm" />
                    <div className="flex justify-end gap-2">
                      <Button variant="outline" onClick={() => { setPrescriptionFor(null); setPrescriptionText("") }}>Cancel</Button>
                      <Button onClick={savePrescription} disabled={savingRx} className="text-white" style={{ backgroundColor: primaryBg }}>{savingRx ? "Saving..." : "Save Prescription"}</Button>
                    </div>
                  </CardContent>
                </Card>
              )}
            </>
          )}

          {activeTab === "patients" && (
            <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
              <CardHeader><CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" style={{ color: primaryText }} /> Today's Patients</CardTitle><CardDescription className="text-[var(--text-secondary)]">{appointments.length} patients today</CardDescription></CardHeader>
              <CardContent>
                {appointments.length === 0 ? <p className="text-center text-[var(--text-secondary)] py-12">No patients today.</p> : (
                  <div className="space-y-2">
                    {appointments.map((a: any) => (
                      <div key={a.id} className="flex items-center justify-between p-3 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-subtle)]">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm" style={{ backgroundColor: primaryLight, color: primaryText }}>{a.token_number || "-"}</div>
                          <div>
                            <p className="font-medium text-[var(--text-primary)] text-sm">{a.patient_name}</p>
                            <p className="text-xs text-[var(--text-secondary)]">📞 {a.patient_phone || "—"} {a.complaint && `• ${a.complaint}`}</p>
                          </div>
                        </div>
                        <Badge className={a.status === "completed" ? "bg-green-100 text-green-700" : a.status === "in_consultation" ? "bg-orange-100 text-orange-700" : "bg-blue-100 text-blue-700"}>{a.status}</Badge>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          )}

          {activeTab === "profile" && (
            <div className="max-w-2xl mx-auto">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader><CardTitle className="flex items-center gap-2"><User className="h-5 w-5" style={{ color: primaryText }} /> My Profile</CardTitle></CardHeader>
                <CardContent className="space-y-5">
                  <div className="flex items-center gap-5 p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
                    <div className="relative">
                      {myProfile.avatar_url ? <img src={myProfile.avatar_url} alt="Profile" className="h-20 w-20 rounded-full object-cover border-4 border-white shadow-md" /> : <div className="h-20 w-20 rounded-full flex items-center justify-center text-white font-bold text-2xl border-4 border-white shadow-md" style={{ background: `linear-gradient(to bottom right, ${primaryBg}, ${primaryHover})` }}>{(myProfile.full_name || "D").charAt(0).toUpperCase()}</div>}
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
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Specialty</label><Input value={myProfile.specialty} onChange={e => setMyProfile({ ...myProfile, specialty: e.target.value })} className="mt-1" /></div>
                    <div><label className="text-sm font-medium text-[var(--text-primary)]">Degree</label><Input value={myProfile.degree} onChange={e => setMyProfile({ ...myProfile, degree: e.target.value })} className="mt-1" /></div>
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
                    <h4 className="text-sm font-semibold text-[var(--text-primary)] mb-3">🩺 Doctor Dashboard Color</h4>
                    <div className="grid grid-cols-4 gap-2">
                      {(Object.keys(THEME_PRESETS) as Array<keyof typeof THEME_PRESETS>).map((key) => {
                        const preset = THEME_PRESETS[key]; const isActive = themeDoctor === key
                        return (
                          <button key={key} type="button" onClick={() => setThemeDoctor(key as ThemeKey)} className={`relative flex flex-col items-center gap-1 p-2 rounded-lg border-2 transition-all ${isActive ? 'border-slate-900 shadow-sm' : 'border-transparent hover:border-[var(--border-default)]'}`} style={{ backgroundColor: 'var(--bg-surface)' }}>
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