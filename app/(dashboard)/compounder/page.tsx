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
  LogOut, LayoutDashboard, Users, Activity, Clock, Menu, XCircle, Search,
  Phone, Info, CheckCircle2, Loader2, Camera, Upload, Trash2, User,
  KeyRound, Eye, EyeOff, ChevronDown, ChevronRight, Mail, Palette, Check,
  UserCircle, MoreVertical, Plus, Stethoscope, FileText, Bell, AlertTriangle
} from "lucide-react"
import { toast } from "sonner"
import { THEME_PRESETS, SIDEBAR_PRESETS, getPalette, applyTheme, applySidebarTheme, type ThemeKey, type SidebarKey } from "@/lib/theme"
import DarkModeToggle from "@/components/dark-mode-toggle"
import BrandLoader from "@/components/brand-loader"
import { getNextSequentialToken, formatToken, getTodayDateString } from "@/lib/token-utils"

export default function CompounderDashboard() {
  const router = useRouter()
  const [activeTab, setActiveTab] = useState<"queue" | "patients" | "profile" | "password" | "theme">("queue")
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
  const [customCompounderHex, setCustomCompounderHex] = useState("#7c3aed")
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
  const [appointments, setAppointments] = useState<any[]>([])
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedDoctor, setSelectedDoctor] = useState<string>("")
  const [addingPatient, setAddingPatient] = useState(false)
  const [patientForm, setPatientForm] = useState({
    name: "", phone: "", age: "", gender: "Male", complaint: "",
  })

  const loadData = async (supabase: any, cId: string) => {
    try {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const results = await Promise.allSettled([
        supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).gte("created_at", today.toISOString()).order("created_at", { ascending: true }),
        supabase.from("clinics").select("*").eq("id", cId).single(),
        supabase.from("doctors").select("id, name, specialty, consultation_fee, profile_picture, user_id").eq("clinic_id", cId).eq("is_active", true).order("name"),
      ])
      const appts = results[0].status === 'fulfilled' ? results[0].value.data : []
      const clinic = results[1].status === 'fulfilled' ? results[1].value.data : null
      const docs = results[2].status === 'fulfilled' ? results[2].value.data : []

      setAppointments(appts || [])
      setDoctors(docs || [])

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
    let ch1: any = null, ch2: any = null, ch3: any = null, clockInterval: any = null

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
      setMyProfile({
        full_name: profile.full_name || "",
        phone: profile.phone || "",
        avatar_url: profile.avatar_url || "",
      })
      setClinicId(profile.clinic_id)

      const { data: platform } = await supabase
        .from("platform_settings")
        .select("brand_logo_url")
        .limit(1)
        .single()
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
          setClinicData(prev => ({
            ...prev,
            name: payload.new.name,
            address: payload.new.address,
            token_prefix: payload.new.token_prefix,
            logo_url: payload.new.logo_url || "",
            require_booking_fee: payload.new.require_booking_fee !== false,
            is_transactional: payload.new.is_transactional !== false,
            compounder_theme: cTheme,
            compounder_sidebar_theme: cSide,
          }))
          setThemeCompounder(cTheme as ThemeKey)
          setSidebarCompounder(cSide as SidebarKey)
          applyTheme(getPalette(cTheme))
          applySidebarTheme(cSide as SidebarKey)
        })
        .subscribe()

      ch3 = supabase.channel(`profiles-live-comp-${user.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id))
        .subscribe()

      clockInterval = setInterval(() => loadData(supabase, profile.clinic_id), 60000)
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

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clinicId || !selectedDoctor) {
      toast.error("Please select a doctor first")
      return
    }
    if (!patientForm.name || !patientForm.phone) {
      toast.error("Name and phone are required")
      return
    }
    if (emergency) {
      toast.error("🚨 Queue is paused in emergency mode")
      return
    }

    setAddingPatient(true)
    const supabase = createClient()

    try {
      // 🔒 Atomic sequential token generation (race-condition proof)
      const todayStr = getTodayDateString()
      const tokenNumber = await getNextSequentialToken(clinicId, selectedDoctor, todayStr)
      const finalToken = formatToken(tokenNumber, clinicData.token_prefix || "")

      const { error } = await supabase.from("appointments").insert({
        clinic_id: clinicId,
        doctor_id: selectedDoctor,
        patient_name: patientForm.name.trim(),
        patient_phone: patientForm.phone.trim(),
        patient_age: patientForm.age ? parseInt(patientForm.age) : null,
        patient_gender: patientForm.gender,
        complaint: patientForm.complaint.trim() || null,
        token_number: finalToken,
        status: "waiting",
        booking_fee_paid: false,
        created_at: new Date().toISOString(),
      })

      if (error) throw error

      toast.success(`✅ Patient added — Token: ${finalToken}`)
      setPatientForm({ name: "", phone: "", age: "", gender: "Male", complaint: "" })
      await loadData(supabase, clinicId)
    } catch (err: any) {
      toast.error("Failed to add patient: " + (err?.message || "Unknown error"))
    } finally {
      setAddingPatient(false)
    }
  }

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
    const { error } = await supabase.from("profiles").update({
      full_name: myProfile.full_name,
      phone: myProfile.phone,
    }).eq("id", currentUserId)
    if (error) toast.error("Save failed: " + error.message)
    else toast.success("Profile saved")
    setSavingProfile(false)
  }

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault()
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      toast.error("Passwords do not match"); return
    }
    if (passwordForm.newPassword.length < 6) {
      toast.error("Min 6 characters"); return
    }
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
    const { error } = await supabase.from("clinics").update({
      compounder_theme: themeCompounder,
      compounder_sidebar_theme: sidebarCompounder,
    }).eq("id", clinicId)
    if (error) toast.error("Failed to save theme")
    else { toast.success("🎨 Theme updated"); applyTheme(getPalette(themeCompounder)); applySidebarTheme(sidebarCompounder) }
    setSavingTheme(false)
  }

  const handleLogout = async () => {
    setUserMenu(false)
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }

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
    waiting: appointments.filter((a: any) => a.status === "waiting" || a.status === "booked").length,
    inConsult: appointments.filter((a: any) => a.status === "in_consultation").length,
    completed: appointments.filter((a: any) => a.status === "completed").length,
  }), [appointments])

  const compounderPalette = getPalette(clinicData.compounder_theme as ThemeKey)
  const primaryBg = compounderPalette.primary
  const primaryHover = compounderPalette.primaryHover
  const primaryText = compounderPalette.primaryText
  const primaryLight = compounderPalette.primaryLight
  const primaryBorder = compounderPalette.primaryBorder

  const navItems = [
    { id: "queue", label: "Patient Queue", icon: Users },
    { id: "patients", label: "Today's Patients", icon: Activity },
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
              className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-default)] transition-all"
              style={{ color: primaryText }}>
              <Menu className="h-5 w-5" /><span className="text-xs font-semibold hidden sm:inline">{sidebarVisible ? "Hide Menu" : "Show Menu"}</span>
            </button>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-[var(--text-primary)]">
                {activeTab === "queue" ? "Patient Queue" : activeTab === "patients" ? "Today's Patients" : activeTab === "profile" ? "My Profile" : activeTab === "password" ? "Change Password" : "Theme Colors"}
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
          {activeTab === "queue" && (
            <>
              <div className="grid grid-cols-2 md:grid-cols-4 gap-3 md:gap-4">
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-[var(--text-primary)]">{queueStats.total}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Total Today</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-blue-600">{queueStats.waiting}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Waiting</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-orange-600">{queueStats.inConsult}</div><p className="text-xs text-[var(--text-secondary)] mt-1">In Consult</p></CardContent></Card>
                <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="pt-4 md:pt-6 text-center"><div className="text-2xl md:text-3xl font-bold text-green-600">{queueStats.completed}</div><p className="text-xs text-[var(--text-secondary)] mt-1">Completed</p></CardContent></Card>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <Card className="lg:col-span-1 h-fit bg-[var(--bg-surface)] border-[var(--border-default)]">
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2"><Plus className="h-5 w-5" style={{ color: primaryText }} /> Add New Patient</CardTitle>
                    {emergency && <p className="text-xs text-red-600 flex items-center gap-1 mt-1"><AlertTriangle className="h-3 w-3" /> Queue is paused</p>}
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleAddPatient} className="space-y-4">
                      <div>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">Select Doctor *</label>
                        <select value={selectedDoctor} onChange={e => setSelectedDoctor(e.target.value)} required disabled={emergency}
                          className="w-full border border-[var(--border-default)] rounded-md px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] disabled:bg-[var(--bg-subtle)]">
                          <option value="">-- Choose Doctor --</option>
                          {doctors.map((doc: any) => (
                            <option key={doc.id} value={doc.id}>{doc.name} {doc.specialty ? `(${doc.specialty})` : ""}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">Patient Name *</label>
                        <Input value={patientForm.name} onChange={e => setPatientForm({ ...patientForm, name: e.target.value })} placeholder="Full name" required disabled={emergency} />
                      </div>
                      <div>
                        <label className="text-xs font-medium text-[var(--text-secondary)]">Phone Number *</label>
                        <Input value={patientForm.phone} onChange={e => setPatientForm({ ...patientForm, phone: e.target.value })} placeholder="+91 98765 43210" required disabled={emergency} />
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
                    <CardTitle className="flex items-center gap-2"><Users className="h-5 w-5" style={{ color: primaryText }} /> Live Queue</CardTitle>
                    <div className="relative mt-2">
                      <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" />
                      <Input value={searchQuery} onChange={e => setSearchQuery(e.target.value)} placeholder="Search by name, phone, or token..." className="pl-9 h-9 text-sm" />
                    </div>
                  </CardHeader>
                  <CardContent>
                    {filteredAppointments.length === 0 ? (
                      <div className="text-center py-12 text-[var(--text-secondary)]">
                        <Users className="h-12 w-12 mx-auto mb-3 opacity-30" />
                        <p className="font-medium">{searchQuery ? "No patients match your search" : "No patients in queue yet"}</p>
                        <p className="text-xs mt-1">Add a patient using the form to get started</p>
                      </div>
                    ) : (
                      <div className="space-y-2 max-h-[600px] overflow-y-auto">
                        {filteredAppointments.map((a: any) => {
                          const statusColors: Record<string, string> = {
                            waiting: "bg-blue-100 text-blue-700",
                            in_consultation: "bg-orange-100 text-orange-700",
                            completed: "bg-green-100 text-green-700",
                            cancelled: "bg-red-100 text-red-700",
                          }
                          return (
                            <div key={a.id} className="flex items-center justify-between p-3 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-subtle)] gap-2">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className="h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm flex-shrink-0" style={{ backgroundColor: primaryLight, color: primaryText }}>
                                  {a.token_number || "-"}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="font-medium text-[var(--text-primary)] text-sm truncate">{a.patient_name}</p>
                                  <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)] mt-0.5 flex-wrap">
                                    {a.patient_phone && <span className="flex items-center gap-1">📞 {a.patient_phone}</span>}
                                    {a.doctors?.name && <span style={{ color: primaryText }}>• 🩺 {a.doctors.name}</span>}
                                  </div>
                                </div>
                              </div>
                              <div className="flex items-center gap-2 flex-shrink-0">
                                <Badge className={statusColors[a.status] || "bg-slate-100 text-slate-700"}>{a.status.replace('_', ' ')}</Badge>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>
            </>
          )}

          {activeTab === "patients" && (
            <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]">
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Activity className="h-5 w-5" style={{ color: primaryText }} /> Today's Patients</CardTitle>
                <CardDescription className="text-[var(--text-secondary)]">All patients registered today ({appointments.length} total)</CardDescription>
              </CardHeader>
              <CardContent>
                {appointments.length === 0 ? (
                  <p className="text-center text-[var(--text-secondary)] py-12">No patients today.</p>
                ) : (
                  <div className="space-y-2">
                    {appointments.map((a: any) => (
                      <div key={a.id} className="flex items-center justify-between p-3 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-subtle)]">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-full flex items-center justify-center font-bold text-sm" style={{ backgroundColor: primaryLight, color: primaryText }}>{a.token_number || "-"}</div>
                          <div>
                            <p className="font-medium text-[var(--text-primary)] text-sm">{a.patient_name}</p>
                            <p className="text-xs text-[var(--text-secondary)]">📞 {a.patient_phone || "—"} • 🩺 {a.doctors?.name || "—"}</p>
                          </div>
                        </div>
                        <Badge className={a.status === "completed" ? "bg-green-100 text-green-700" : a.status === "in_consultation" ? "bg-orange-100 text-orange-700" : "bg-blue-100 text-blue-700"}>
                          {a.status}
                        </Badge>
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
                    <Button type="submit" disabled={changingPassword || passwordForm.newPassword !== passwordForm.confirmPassword || passwordForm.newPassword.length < 6} className="text-white" style={{ backgroundColor: primaryBg }}>
                      {changingPassword ? "Changing..." : "Change Password"}
                    </Button>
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
                    <p className="text-xs text-[var(--text-secondary)]">Changes apply instantly to your dashboard.</p>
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