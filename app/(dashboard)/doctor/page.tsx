"use client"

import { useState, useEffect, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { LogOut, Phone, Stethoscope, Clock, Menu, X, FileText, Plus, Trash2, Save, Eye, History, Calendar, Search, User, Camera, DoorOpen, Loader2, CalendarCheck, Edit, Mail, GraduationCap, Briefcase, KeyRound, EyeOff, AlertTriangle, CheckCircle2, ChevronDown, ChevronRight, Settings, UserCircle, MoreVertical } from "lucide-react"
import { toast } from "sonner"
import { getPalette, applyTheme, applySidebarTheme, type SidebarKey } from "@/lib/theme"
import DarkModeToggle from "@/components/dark-mode-toggle"

export default function DoctorDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [doctorId, setDoctorId] = useState<string | null>(null)
  const [clinicLogo, setClinicLogo] = useState("")
  const [clinicName, setClinicName] = useState("")
  const [brandLogo, setBrandLogo] = useState("")
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [activeSection, setActiveSection] = useState<"queue" | "history" | "profile" | "password">("queue")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [userMenu, setUserMenu] = useState(false)

  const [chamberQueue, setChamberQueue] = useState<any[]>([])
  const [outsideCount, setOutsideCount] = useState(0)
  const [completedQueue, setCompletedQueue] = useState<any[]>([])
  const [pastHistory, setPastHistory] = useState<any[]>([])
  const [historySearch, setHistorySearch] = useState("")

  const [profileForm, setProfileForm] = useState({ name: "", specialty: "", designation: "", degree: "", phone: "", email: "", bio: "", profile_picture: "" })
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [passwordForm, setPasswordForm] = useState({ newPassword: "", confirmPassword: "" })
  const [changingPassword, setChangingPassword] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)

  const [prescriptionModal, setPrescriptionModal] = useState<{ open: boolean; apptId: string | null; patientName: string; phone: string }>({ open: false, apptId: null, patientName: "", phone: "" })
  const [viewPrescription, setViewPrescription] = useState<{ open: boolean; data: any }>({ open: false, data: null })
  const [historyModal, setHistoryModal] = useState<{ open: boolean; phone: string; patientName: string; history: any[] }>({ open: false, phone: "", patientName: "", history: [] })

  const [prescriptionForm, setPrescriptionForm] = useState({ symptoms: "", diagnosis: "", medications: [{ name: "", dosage: "", frequency: "", duration: "" }], notes: "", followUp: "" })

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let realtimeChannel: any = null, clinicChannel: any = null

    const fetchQueueData = async (cId: string, docId: string) => {
      const today = new Date(); today.setHours(0, 0, 0, 0)
      const [chamberRes, completedRes, historyRes, outsideRes] = await Promise.all([
        supabase.from("appointments").select("*").eq("clinic_id", cId).eq("doctor_id", docId).eq("status", "in_consultation").order("created_at", { ascending: true }),
        supabase.from("appointments").select("*").eq("clinic_id", cId).eq("doctor_id", docId).eq("status", "completed").gte("created_at", today.toISOString()).order("created_at", { ascending: false }),
        supabase.from("appointments").select("*").eq("clinic_id", cId).eq("doctor_id", docId).eq("status", "completed").lt("created_at", today.toISOString()).order("created_at", { ascending: false }),
        supabase.from("appointments").select("id", { count: "exact", head: true }).eq("clinic_id", cId).eq("doctor_id", docId).in("status", ["waiting", "booked"])
      ])
      if (chamberRes.data) setChamberQueue(chamberRes.data)
      if (completedRes.data) setCompletedQueue(completedRes.data)
      if (historyRes.data) setPastHistory(historyRes.data)
      setOutsideCount(outsideRes.count || 0)
    }

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data: profile } = await supabase.from("profiles").select("clinic_id, role, email, phone, full_name").eq("id", user.id).single()
      if (!profile || profile.role !== "doctor") { router.replace("/login"); return }
      setClinicId(profile.clinic_id)

      const { data: platform } = await supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
      if (platform?.brand_logo_url) setBrandLogo(platform.brand_logo_url)

      const { data: clinic } = await supabase.from("clinics").select("doctor_theme, doctor_sidebar_theme, logo_url, name").eq("id", profile.clinic_id).single()
      if (clinic?.logo_url) setClinicLogo(clinic.logo_url)
      if (clinic?.name) setClinicName(clinic.name)
      if (clinic?.doctor_theme) applyTheme(getPalette(clinic.doctor_theme))
      if (clinic?.doctor_sidebar_theme) applySidebarTheme(clinic.doctor_sidebar_theme as SidebarKey)

      const { data: doctor } = await supabase.from("doctors").select("*").eq("user_id", user.id).eq("clinic_id", profile.clinic_id).single()
      if (!doctor) { toast.error("Doctor profile not found."); setLoading(false); return }
      setDoctorId(doctor.id)
      setProfileForm({ name: doctor.name || profile.full_name || "", specialty: doctor.specialty || "", designation: doctor.designation || "", degree: doctor.degree || "", phone: profile.phone || doctor.phone || "", email: profile.email || doctor.email || "", bio: doctor.bio || "", profile_picture: doctor.profile_picture || "" })
      await fetchQueueData(profile.clinic_id, doctor.id)
      if (cancelled) return
      realtimeChannel = supabase.channel(`doctor-queue-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => fetchQueueData(profile.clinic_id, doctor.id)).subscribe()
      clinicChannel = supabase.channel(`clinic-live-doc-${user.id}`).on("postgres_changes", { event: "UPDATE", schema: "public", table: "clinics", filter: `id=eq.${profile.clinic_id}` }, (payload: any) => {
        if (payload.new.logo_url) setClinicLogo(payload.new.logo_url)
        if (payload.new.name) setClinicName(payload.new.name)
        if (payload.new.doctor_theme) applyTheme(getPalette(payload.new.doctor_theme))
        if (payload.new.doctor_sidebar_theme) applySidebarTheme(payload.new.doctor_sidebar_theme as SidebarKey)
      }).subscribe()
      setLoading(false)
    }
    setup()
    return () => { cancelled = true; if (realtimeChannel) supabase.removeChannel(realtimeChannel); if (clinicChannel) supabase.removeChannel(clinicChannel) }
  }, [])

  const groupedHistory = (() => {
    const groups: Record<string, { name: string; phone: string; visits: any[]; lastVisit: Date }> = {}
    pastHistory.forEach((appt: any) => {
      const key = appt.patient_phone || appt.id
      if (!groups[key]) groups[key] = { name: appt.patient_name, phone: appt.patient_phone, visits: [], lastVisit: new Date(appt.created_at) }
      groups[key].visits.push(appt)
      if (new Date(appt.created_at) > groups[key].lastVisit) groups[key].lastVisit = new Date(appt.created_at)
    })
    return Object.values(groups).sort((a, b) => b.lastVisit.getTime() - a.lastVisit.getTime())
  })()

  const filteredHistory = (() => {
    const q = historySearch.trim().toLowerCase()
    if (!q) return groupedHistory
    return groupedHistory.filter(p => p.name.toLowerCase().includes(q) || p.phone?.toLowerCase().includes(q))
  })()

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!doctorId) { toast.error("Session expired. Please log in again."); return }
    if (!file.type.startsWith('image/')) { toast.error("Please select an image file"); return }
    if (file.size > 5 * 1024 * 1024) { toast.error("Image size must be less than 5MB"); return }
    setUploadingImage(true)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const fileName = `${doctorId}.${ext}`
      if (profileForm.profile_picture) {
        const oldPath = profileForm.profile_picture.split('/').pop()
        if (oldPath) await supabase.storage.from('doctor-profiles').remove([oldPath])
      }
      const { error: uploadError } = await supabase.storage.from('doctor-profiles').upload(fileName, file, { upsert: true })
      if (uploadError) throw uploadError
      const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(fileName)
      const { error: dbError } = await supabase.from("doctors").update({ profile_picture: publicUrl }).eq("id", doctorId)
      if (dbError) throw dbError
      setProfileForm(prev => ({ ...prev, profile_picture: publicUrl }))
      toast.success("Profile picture updated")
    } catch (error: any) { toast.error("Failed to upload image: " + (error?.message || "Unknown error")) } finally {
      setUploadingImage(false); if (fileInputRef.current) fileInputRef.current.value = ""
    }
  }

  const removeImage = async () => {
    const supabase = createClient()
    if (profileForm.profile_picture) {
      const oldPath = profileForm.profile_picture.split('/').pop()
      if (oldPath) await supabase.storage.from('doctor-profiles').remove([oldPath])
    }
    const { error } = await supabase.from("doctors").update({ profile_picture: null }).eq("id", doctorId)
    if (error) toast.error("Failed to remove")
    else { setProfileForm(prev => ({ ...prev, profile_picture: "" })); toast.success("Picture removed") }
  }

  const saveProfile = async () => {
    if (!doctorId) { toast.error("Doctor ID not found"); return }
    setSavingProfile(true)
    const supabase = createClient()
    const { error: doctorError } = await supabase.from("doctors").update({ name: profileForm.name, specialty: profileForm.specialty, designation: profileForm.designation || null, degree: profileForm.degree || null, bio: profileForm.bio || null, updated_at: new Date().toISOString() }).eq("id", doctorId)
    if (doctorError) { toast.error("Failed to save: " + doctorError.message); setSavingProfile(false); return }
    const { data: { user } } = await supabase.auth.getUser()
    await supabase.from("profiles").update({ email: profileForm.email, phone: profileForm.phone, full_name: profileForm.name }).eq("id", user?.id)
    toast.success("Profile updated successfully")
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

  const openPrescription = (appt: any) => { setPrescriptionForm({ symptoms: "", diagnosis: "", medications: [{ name: "", dosage: "", frequency: "", duration: "" }], notes: "", followUp: "" }); setPrescriptionModal({ open: true, apptId: appt.id, patientName: appt.patient_name, phone: appt.patient_phone }) }
  const addMedication = () => setPrescriptionForm(prev => ({ ...prev, medications: [...prev.medications, { name: "", dosage: "", frequency: "", duration: "" }] }))
  const removeMedication = (index: number) => setPrescriptionForm(prev => ({ ...prev, medications: prev.medications.filter((_, i) => i !== index) }))
  const updateMedication = (index: number, field: string, value: string) => setPrescriptionForm(prev => ({ ...prev, medications: prev.medications.map((med, i) => i === index ? { ...med, [field]: value } : med) }))

  const savePrescription = async () => {
    if (!prescriptionModal.apptId) return
    const supabase = createClient()
    const prescriptionData = { symptoms: prescriptionForm.symptoms, diagnosis: prescriptionForm.diagnosis, medications: prescriptionForm.medications.filter(m => m.name.trim()), notes: prescriptionForm.notes, followUp: prescriptionForm.followUp, createdAt: new Date().toISOString() }
    const { error } = await supabase.from("appointments").update({ prescription: prescriptionData, status: "completed" }).eq("id", prescriptionModal.apptId)
    if (error) toast.error("Failed to save prescription: " + (error?.message || "Unknown error"))
    else {
      toast.success("Prescription saved — patient completed")
      setPrescriptionModal({ open: false, apptId: null, patientName: "", phone: "" })
      const doneAppt = chamberQueue.find((a: any) => a.id === prescriptionModal.apptId)
      if (doneAppt) { setChamberQueue(prev => prev.filter(a => a.id !== prescriptionModal.apptId)); setCompletedQueue(prev => [{ ...doneAppt, prescription: prescriptionData, status: 'completed' }, ...prev]) }
    }
  }

  const viewPatientPrescription = (appt: any) => setViewPrescription({ open: true, data: appt.prescription })

  const loadPatientHistory = async (phone: string, name: string) => {
    if (!phone) { toast.error("No phone number recorded."); return }
    const supabase = createClient()
    const { data } = await supabase.from("appointments").select("*").eq("patient_phone", phone).eq("doctor_id", doctorId).eq("status", "completed").order("created_at", { ascending: false })
    setHistoryModal({ open: true, phone, patientName: name, history: data || [] })
  }

  const handleLogout = async () => { setUserMenu(false); const supabase = createClient(); await supabase.auth.signOut(); router.push("/login") }

  const isSettingsActive = activeSection === "profile" || activeSection === "password"

  if (loading) return <div className="flex h-screen items-center justify-center bg-[var(--bg-page)]">Loading...</div>

  const userMenuItems = [
    { label: "My Profile", icon: UserCircle, action: () => { setActiveSection("profile"); setUserMenu(false) } },
    { label: "Change Password", icon: KeyRound, action: () => { setActiveSection("password"); setUserMenu(false) } },
    { label: "Logout", icon: LogOut, action: handleLogout, danger: true },
  ]

  return (
    <div className="flex h-screen bg-[var(--bg-page)]">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}
      {userMenu && <div className="fixed inset-0 z-40" onClick={() => setUserMenu(false)} />}

      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 flex flex-col transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}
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

        {/* Clinic workspace */}
        <div className="px-5 py-4 flex items-center gap-3" style={{ borderBottom: '1px solid var(--theme-sidebar-border)' }}>
          {clinicLogo ? (
            <img src={clinicLogo} alt="Clinic" className="h-10 w-10 rounded-xl object-contain bg-white p-1 shadow-sm flex-shrink-0" />
          ) : (
            <div className="h-10 w-10 rounded-xl flex items-center justify-center text-white font-bold text-lg shadow-sm" style={{ backgroundColor: 'var(--theme-primary)' }}>{(clinicName || "C").charAt(0).toUpperCase()}</div>
          )}
          <div className="min-w-0 flex-1">
            <h1 className="font-bold text-sm text-white truncate leading-tight">{clinicName || "Clinic"}</h1>
            <p className="text-[11px] truncate mt-0.5" style={{ color: 'var(--theme-sidebar-muted)' }}>Doctor Portal</p>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 p-3 space-y-1">
          <button onClick={() => { setActiveSection("queue"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeSection === "queue" ? "text-white" : "hover:text-white"}`}
            style={activeSection === "queue" ? { backgroundColor: 'var(--theme-primary)' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
            onMouseEnter={(e) => { if (activeSection !== "queue") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
            onMouseLeave={(e) => { if (activeSection !== "queue") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
            <Stethoscope className="h-5 w-5" /> Patient Queue
            {chamberQueue.length > 0 && <Badge className="ml-auto bg-white/20 text-white">{chamberQueue.length}</Badge>}
          </button>
          <button onClick={() => { setActiveSection("history"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeSection === "history" ? "text-white" : "hover:text-white"}`}
            style={activeSection === "history" ? { backgroundColor: 'var(--theme-primary)' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
            onMouseEnter={(e) => { if (activeSection !== "history") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
            onMouseLeave={(e) => { if (activeSection !== "history") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
            <History className="h-5 w-5" /> Patient History
            {groupedHistory.length > 0 && <Badge className="ml-auto bg-white/20 text-white">{groupedHistory.length}</Badge>}
          </button>

          <div className="pt-2">
            <button onClick={() => setSettingsOpen(!settingsOpen)} className={`w-full flex items-center justify-between px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wide transition-colors hover:text-white ${isSettingsActive ? "text-white" : ""}`}
              style={{ color: isSettingsActive ? '#e2e8f0' : 'var(--theme-sidebar-muted)', backgroundColor: isSettingsActive ? 'var(--theme-primary)' : 'transparent' }}
              onMouseEnter={(e) => { if (!isSettingsActive) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
              onMouseLeave={(e) => { if (!isSettingsActive) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
              <span className="flex items-center gap-2"><Settings className="h-4 w-4" /> Settings</span>
              {settingsOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            {settingsOpen && (
              <div className="mt-1 space-y-1 pl-2">
                <button onClick={() => { setActiveSection("profile"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeSection === "profile" ? "text-white" : "hover:text-white"}`}
                  style={activeSection === "profile" ? { backgroundColor: 'var(--theme-primary)' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
                  onMouseEnter={(e) => { if (activeSection !== "profile") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
                  onMouseLeave={(e) => { if (activeSection !== "profile") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
                  <User className="h-4 w-4" /> Profile
                </button>
                <button onClick={() => { setActiveSection("password"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${activeSection === "password" ? "text-white" : "hover:text-white"}`}
                  style={activeSection === "password" ? { backgroundColor: 'var(--theme-primary)' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
                  onMouseEnter={(e) => { if (activeSection !== "password") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
                  onMouseLeave={(e) => { if (activeSection !== "password") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
                  <KeyRound className="h-4 w-4" /> Change Password
                </button>
              </div>
            )}
          </div>
        </nav>

        {/* User card with dropdown */}
        <div className="p-3 relative" style={{ borderTop: '1px solid var(--theme-sidebar-border)' }}>
          {userMenu && (
            <div className="absolute bottom-full left-3 right-3 mb-2 rounded-xl overflow-hidden shadow-2xl border" style={{ backgroundColor: 'var(--theme-sidebar-bg)', borderColor: 'var(--theme-sidebar-border)' }}>
              {userMenuItems.map((item, i) => (
                <button key={i} onClick={item.action} className={`w-full flex items-center gap-3 px-4 py-2.5 text-sm font-medium transition-colors ${item.danger ? 'text-red-400' : 'text-slate-200 hover:text-white'}`}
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
              {profileForm.profile_picture ? (
                <img src={profileForm.profile_picture} alt="Profile" className="h-9 w-9 rounded-full object-cover border-2" style={{ borderColor: 'var(--theme-primary-ring)' }} />
              ) : (
                <div className="h-9 w-9 rounded-full flex items-center justify-center text-white font-bold text-sm" style={{ backgroundColor: 'var(--theme-primary)' }}>{(profileForm.name || "D").charAt(0).toUpperCase()}</div>
              )}
              {uploadingImage && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-3 w-3 animate-spin text-white" /></div>}
            </div>
            <div className="min-w-0 flex-1 text-left">
              <p className="text-sm font-semibold text-white truncate leading-tight">{profileForm.name || "Doctor"}</p>
              <p className="text-[11px] truncate" style={{ color: 'var(--theme-sidebar-muted)' }}>{profileForm.specialty || "Medical Professional"}</p>
            </div>
            <MoreVertical className="h-4 w-4 flex-shrink-0" style={{ color: 'var(--theme-sidebar-muted)' }} />
          </button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <header className="bg-[var(--bg-surface)] border-b border-[var(--border-default)] px-4 md:px-8 py-3 md:py-4 flex justify-between items-center sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="md:hidden hover:text-[var(--theme-primary-text)]"><Menu className="h-6 w-6" /></button>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-[var(--text-primary)]">{activeSection === "queue" ? "My Chamber" : activeSection === "history" ? "Patient History" : activeSection === "profile" ? "My Profile" : "Change Password"}</h2>
              <p className="text-xs md:text-sm text-[var(--text-secondary)]">{activeSection === "queue" ? `Welcome back, ${profileForm.name || "Doctor"}` : activeSection === "history" ? "Search and view past patient records" : activeSection === "profile" ? "View and update your professional details" : "Update your login password"}</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {activeSection === "queue" && (
              <div className="flex gap-2 md:gap-3">
                <div className="text-center px-3 md:px-4 py-2 bg-blue-50 border border-blue-200 rounded-lg"><div className="text-xl md:text-2xl font-bold text-blue-600">{outsideCount}</div><p className="text-[10px] md:text-xs text-[var(--text-secondary)]">Waiting</p></div>
                <div className="text-center px-3 md:px-4 py-2 bg-amber-50 border border-amber-200 rounded-lg"><div className="text-xl md:text-2xl font-bold text-amber-600">{chamberQueue.length}</div><p className="text-[10px] md:text-xs text-[var(--text-secondary)]">In Chamber</p></div>
                <div className="text-center px-3 md:px-4 py-2 bg-green-50 border border-green-200 rounded-lg"><div className="text-xl md:text-2xl font-bold text-green-600">{completedQueue.length}</div><p className="text-[10px] md:text-xs text-[var(--text-secondary)]">Done</p></div>
              </div>
            )}
            <DarkModeToggle />
          </div>
        </header>

        <div className="p-4 md:p-8 max-w-7xl mx-auto">
          {activeSection === "queue" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-default)] overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-100 flex items-center justify-between"><span className="text-sm font-bold text-blue-700 flex items-center gap-1.5"><Clock className="h-4 w-4" /> Waiting</span><span className="text-xs font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">{outsideCount}</span></div>
                <div className="p-3 space-y-2 overflow-y-auto max-h-[420px]">{outsideCount === 0 ? <p className="text-center text-xs text-[var(--text-tertiary)] py-8">No patients waiting.</p> : <p className="text-center text-xs text-[var(--text-secondary)] py-6">{outsideCount} patient(s) waiting outside.</p>}</div>
              </div>

              <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-default)] overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-100 flex items-center justify-between"><span className="text-sm font-bold text-amber-700 flex items-center gap-1.5"><DoorOpen className="h-4 w-4" /> In Chamber</span><span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">{chamberQueue.length}</span></div>
                <div className="p-3 space-y-2 overflow-y-auto max-h-[420px]">
                  {chamberQueue.length === 0 ? <p className="text-center text-xs text-[var(--text-tertiary)] py-8">Chamber is empty.</p> : chamberQueue.map((appt: any) => (
                    <div key={appt.id} className="p-3 rounded-lg border border-amber-200 bg-amber-50/60">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0"><p className="font-semibold text-[var(--text-primary)] text-sm truncate">{appt.patient_name}</p><p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1"><Phone className="h-2.5 w-2.5" /> {appt.patient_phone}</p></div>
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full flex-shrink-0">🩺 Consulting</span>
                      </div>
                      <div className="flex gap-2 mt-2">
                        <Button size="sm" onClick={() => openPrescription(appt)} className="flex-1 h-7 text-xs bg-green-600 hover:bg-green-700 text-white"><FileText className="h-3 w-3 mr-1" /> Prescription</Button>
                        <Button size="sm" variant="outline" onClick={() => loadPatientHistory(appt.patient_phone, appt.patient_name)} className="h-7 text-xs"><History className="h-3 w-3" /></Button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-default)] overflow-hidden flex flex-col">
                <div className="px-4 py-2.5 bg-green-50 border-b border-green-100 flex items-center justify-between"><span className="text-sm font-bold text-green-700 flex items-center gap-1.5"><CalendarCheck className="h-4 w-4" /> Completed</span><span className="text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">{completedQueue.length}</span></div>
                <div className="p-3 space-y-2 overflow-y-auto max-h-[420px]">
                  {completedQueue.length === 0 ? <p className="text-center text-xs text-[var(--text-tertiary)] py-8">No patients completed yet.</p> : completedQueue.map((appt: any) => (
                    <div key={appt.id} className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] opacity-90">
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0"><p className="font-semibold text-[var(--text-primary)] text-sm truncate">{appt.patient_name}</p><p className="text-[11px] text-[var(--text-tertiary)] flex items-center gap-1"><Phone className="h-2.5 w-2.5" /> {appt.patient_phone}</p></div>
                        <span className="text-[10px] text-[var(--text-tertiary)] flex-shrink-0">{new Date(appt.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                      </div>
                      {appt.prescription && <Button size="sm" variant="outline" onClick={() => viewPatientPrescription(appt)} className="w-full h-6 text-[10px] mt-2 border-[var(--theme-primary-border)] hover:bg-[var(--theme-primary-light)]" style={{ color: 'var(--theme-primary-text)' }}><Eye className="h-3 w-3 mr-1" /> View Rx</Button>}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {activeSection === "history" && (
            <div className="space-y-4">
              <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="p-4"><div className="relative"><Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-[var(--text-tertiary)]" /><Input value={historySearch} onChange={e => setHistorySearch(e.target.value)} placeholder="Search by patient name or phone..." className="pl-9 h-10 text-sm" /></div></CardContent></Card>
              {filteredHistory.length === 0 ? (
                <Card className="border-dashed bg-[var(--bg-surface)]"><CardContent className="flex flex-col items-center justify-center py-16 text-center"><Calendar className="h-8 w-8 text-[var(--text-tertiary)] mb-4" /><h3 className="text-lg font-semibold text-[var(--text-primary)]">{historySearch ? "No patients match your search" : "No past patient records"}</h3></CardContent></Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredHistory.map((patient: any) => (
                    <Card key={patient.phone || patient.name} className="hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-[var(--theme-primary)] bg-[var(--bg-surface)]" onClick={() => loadPatientHistory(patient.phone, patient.name)}><CardContent className="p-4">
                      <div className="flex items-start gap-3">
                        <div className="h-12 w-12 rounded-full bg-[var(--theme-primary-light)] flex items-center justify-center flex-shrink-0" style={{ color: 'var(--theme-primary-text)' }}><User className="h-6 w-6" /></div>
                        <div className="flex-1 min-w-0"><h4 className="font-bold text-[var(--text-primary)] truncate">{patient.name}</h4><div className="flex items-center gap-2 text-sm text-[var(--text-secondary)] mt-1"><Phone className="h-3.5 w-3.5 text-[var(--text-tertiary)]" /><span className="truncate">{patient.phone || "No phone"}</span></div><div className="flex items-center gap-3 text-xs text-[var(--text-secondary)] mt-2"><span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> Last: {patient.lastVisit.toLocaleDateString()}</span><Badge variant="secondary" className="text-xs">{patient.visits.length} visits</Badge></div>{patient.visits[0]?.prescription?.diagnosis && <p className="text-xs text-[var(--text-secondary)] mt-2 truncate">Last: <span className="font-medium text-[var(--text-primary)]">{patient.visits[0].prescription.diagnosis}</span></p>}</div>
                        <span className="p-2" style={{ color: 'var(--theme-primary-text)' }}><Eye className="h-4 w-4" /></span>
                      </div>
                    </CardContent></Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === "profile" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
              <Card className="lg:col-span-1 h-fit overflow-hidden border-[var(--border-default)] bg-[var(--bg-surface)]">
                <div className="h-24 relative" style={{ background: `linear-gradient(to bottom right, var(--theme-primary), var(--theme-primary-hover))` }}>
                  <div className="absolute -bottom-12 left-1/2 -translate-x-1/2">
                    <div className="relative">
                      {profileForm.profile_picture ? (
                        <img src={profileForm.profile_picture} alt="Profile" className="h-24 w-24 rounded-full object-cover border-4 border-white shadow-md" />
                      ) : (
                        <div className="h-24 w-24 rounded-full flex items-center justify-center text-white font-bold text-3xl border-4 border-white shadow-md" style={{ background: `linear-gradient(to bottom right, var(--theme-primary), var(--theme-primary-hover))` }}>{(profileForm.name || "D").charAt(0).toUpperCase()}</div>
                      )}
                      {uploadingImage && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-7 w-7 animate-spin text-white" /></div>}
                      <button onClick={() => fileInputRef.current?.click()} className="absolute -bottom-1 -right-1 h-8 w-8 rounded-full bg-[var(--theme-primary)] text-white flex items-center justify-center hover:bg-[var(--theme-primary-hover)] shadow-md border-2 border-white" title="Change photo"><Camera className="h-4 w-4" /></button>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </div>
                  </div>
                </div>
                <div className="pt-16 px-5 text-center"><h3 className="text-xl font-bold text-[var(--text-primary)] break-words">{profileForm.name || "Doctor"}</h3>{profileForm.specialty && <p className="text-sm font-medium mt-1 break-words" style={{ color: 'var(--theme-primary-text)' }}>{profileForm.specialty}</p>}</div>
                <div className="px-5 py-5 space-y-0 divide-y divide-[var(--border-subtle)]">
                  {profileForm.designation && (<div className="flex items-start gap-3 py-3"><span className="h-9 w-9 rounded-full bg-[var(--theme-primary-light)] flex items-center justify-center flex-shrink-0" style={{ color: 'var(--theme-primary-text)' }}><Briefcase className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold">Designation</p><p className="text-sm text-[var(--text-primary)] font-medium mt-0.5 break-words">{profileForm.designation}</p></div></div>)}
                  {profileForm.degree && (<div className="flex items-start gap-3 py-3"><span className="h-9 w-9 rounded-full bg-[var(--theme-primary-light)] flex items-center justify-center flex-shrink-0" style={{ color: 'var(--theme-primary-text)' }}><GraduationCap className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold">Degree</p><p className="text-sm text-[var(--text-primary)] font-medium mt-0.5 break-words">{profileForm.degree}</p></div></div>)}
                  {profileForm.phone && (<div className="flex items-start gap-3 py-3"><span className="h-9 w-9 rounded-full bg-[var(--theme-primary-light)] flex items-center justify-center flex-shrink-0" style={{ color: 'var(--theme-primary-text)' }}><Phone className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold">Phone</p><p className="text-sm text-[var(--text-primary)] font-medium mt-0.5 break-words">{profileForm.phone}</p></div></div>)}
                  {profileForm.email && (<div className="flex items-start gap-3 py-3"><span className="h-9 w-9 rounded-full bg-[var(--theme-primary-light)] flex items-center justify-center flex-shrink-0" style={{ color: 'var(--theme-primary-text)' }}><Mail className="h-4 w-4" /></span><div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold">Email</p><p className="text-sm text-[var(--text-primary)] font-medium mt-0.5 break-words">{profileForm.email}</p></div></div>)}
                </div>
                {profileForm.bio && (<div className="px-5 pb-5"><p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold mb-2">About</p><p className="text-sm text-[var(--text-secondary)] leading-relaxed bg-[var(--bg-subtle)] rounded-lg p-3 break-words">{profileForm.bio}</p></div>)}
                {profileForm.profile_picture && (<div className="px-5 pb-5"><Button type="button" variant="outline" size="sm" onClick={removeImage} disabled={uploadingImage} className="w-full text-red-600 border-red-200 hover:bg-red-50"><Trash2 className="mr-2 h-4 w-4" /> Remove Photo</Button></div>)}
              </Card>

              <Card className="lg:col-span-2 border-[var(--border-default)] bg-[var(--bg-surface)]">
                <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><Edit className="h-5 w-5" style={{ color: 'var(--theme-primary-text)' }} /> Edit Profile</CardTitle><p className="text-sm text-[var(--text-secondary)]">Update your professional details</p></CardHeader>
                <CardContent className="space-y-5">
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">Full Name *</Label><Input value={profileForm.name} onChange={e => setProfileForm(prev => ({ ...prev, name: e.target.value }))} className="mt-1" /></div>
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">Specialty *</Label><Input value={profileForm.specialty} onChange={e => setProfileForm(prev => ({ ...prev, specialty: e.target.value }))} className="mt-1" /></div>
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">Designation</Label><Input value={profileForm.designation} onChange={e => setProfileForm(prev => ({ ...prev, designation: e.target.value }))} className="mt-1" /></div>
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">Degree</Label><Input value={profileForm.degree} onChange={e => setProfileForm(prev => ({ ...prev, degree: e.target.value }))} className="mt-1" /></div>
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">Phone</Label><Input value={profileForm.phone} onChange={e => setProfileForm(prev => ({ ...prev, phone: e.target.value }))} className="mt-1" /></div>
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">Email</Label><Input type="email" value={profileForm.email} onChange={e => setProfileForm(prev => ({ ...prev, email: e.target.value }))} className="mt-1" /></div>
                  </div>
                  <div><Label className="text-sm font-medium text-[var(--text-primary)]">Bio / About</Label><Textarea value={profileForm.bio} onChange={e => setProfileForm(prev => ({ ...prev, bio: e.target.value }))} rows={4} className="mt-1" /></div>
                  <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]"><Button onClick={saveProfile} disabled={savingProfile} className="text-white" style={{ backgroundColor: 'var(--theme-primary)' }}><Save className="mr-2 h-4 w-4" /> {savingProfile ? "Saving..." : "Save Profile"}</Button></div>
                </CardContent>
              </Card>
            </div>
          )}

          {activeSection === "password" && (
            <div className="max-w-2xl mx-auto">
              <Card className="border-[var(--border-default)] bg-[var(--bg-surface)]">
                <CardHeader><CardTitle className="flex items-center gap-2 text-lg"><KeyRound className="h-5 w-5" style={{ color: 'var(--theme-primary-text)' }} /> Change Password</CardTitle><p className="text-sm text-[var(--text-secondary)]">Update your login password. Minimum 6 characters required.</p></CardHeader>
                <CardContent>
                  <form onSubmit={handleChangePassword} className="space-y-5">
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">New Password *</Label><div className="relative mt-1"><Input type={showNewPass ? "text" : "password"} value={passwordForm.newPassword} onChange={e => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} placeholder="Enter new password (min 6 chars)" minLength={6} required className="pr-10" /><button type="button" onClick={() => setShowNewPass(!showNewPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">{showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div></div>
                    <div><Label className="text-sm font-medium text-[var(--text-primary)]">Confirm Password *</Label><div className="relative mt-1"><Input type={showConfirmPass ? "text" : "password"} value={passwordForm.confirmPassword} onChange={e => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} placeholder="Re-enter new password" minLength={6} required className="pr-10" /><button type="button" onClick={() => setShowConfirmPass(!showConfirmPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">{showConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}</button></div>{passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword && <p className="text-xs text-red-600 mt-1.5 flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Passwords do not match</p>}{passwordForm.confirmPassword && passwordForm.newPassword === passwordForm.confirmPassword && passwordForm.newPassword.length >= 6 && <p className="text-xs text-green-600 mt-1.5 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Passwords match</p>}</div>
                    <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700"><AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" /><span>After changing your password, you will remain logged in. Use the new password the next time you sign in.</span></div>
                    <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]"><Button type="submit" disabled={changingPassword || passwordForm.newPassword !== passwordForm.confirmPassword || passwordForm.newPassword.length < 6} className="text-white" style={{ backgroundColor: 'var(--theme-primary)' }}>{changingPassword ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Changing...</> : <><KeyRound className="mr-2 h-4 w-4" /> Change Password</>}</Button></div>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      {prescriptionModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--bg-surface)] rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-[var(--bg-surface)] border-b border-[var(--border-default)] p-6 flex justify-between items-center z-10">
              <div><h3 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2"><FileText className="h-5 w-5 text-green-600" /> Write Prescription</h3><p className="text-sm text-[var(--text-secondary)] mt-1">Patient: {prescriptionModal.patientName}</p>{prescriptionModal.phone && <button onClick={() => loadPatientHistory(prescriptionModal.phone, prescriptionModal.patientName)} className="text-xs hover:underline mt-1 flex items-center gap-1" style={{ color: 'var(--theme-primary-text)' }}><History className="h-3 w-3" /> View Patient History</button>}</div>
              <button onClick={() => setPrescriptionModal({ open: false, apptId: null, patientName: "", phone: "" })} className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-6">
              <div><Label className="text-sm font-medium text-[var(--text-primary)]">Symptoms / Chief Complaint</Label><Textarea value={prescriptionForm.symptoms} onChange={e => setPrescriptionForm(prev => ({ ...prev, symptoms: e.target.value }))} rows={3} className="mt-1" /></div>
              <div><Label className="text-sm font-medium text-[var(--text-primary)]">Diagnosis</Label><Input value={prescriptionForm.diagnosis} onChange={e => setPrescriptionForm(prev => ({ ...prev, diagnosis: e.target.value }))} className="mt-1" /></div>
              <div>
                <div className="flex items-center justify-between mb-2"><Label className="text-sm font-medium text-[var(--text-primary)]">Medications</Label><Button type="button" variant="outline" size="sm" onClick={addMedication} className="text-green-600 border-green-200 hover:bg-green-50"><Plus className="mr-1 h-4 w-4" /> Add Medicine</Button></div>
                <div className="space-y-3">{prescriptionForm.medications.map((med, index) => (
                  <div key={index} className="p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)] space-y-3">
                    <div className="flex items-center justify-between"><span className="text-xs font-semibold text-[var(--text-secondary)]">Medicine #{index + 1}</span>{prescriptionForm.medications.length > 1 && <button onClick={() => removeMedication(index)} className="text-red-500 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>}</div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div><Label className="text-xs text-[var(--text-secondary)]">Medicine Name</Label><Input value={med.name} onChange={e => updateMedication(index, "name", e.target.value)} className="mt-1" /></div>
                      <div><Label className="text-xs text-[var(--text-secondary)]">Dosage</Label><Input value={med.dosage} onChange={e => updateMedication(index, "dosage", e.target.value)} className="mt-1" /></div>
                      <div><Label className="text-xs text-[var(--text-secondary)]">Frequency</Label><Input value={med.frequency} onChange={e => updateMedication(index, "frequency", e.target.value)} className="mt-1" /></div>
                      <div><Label className="text-xs text-[var(--text-secondary)]">Duration</Label><Input value={med.duration} onChange={e => updateMedication(index, "duration", e.target.value)} className="mt-1" /></div>
                    </div>
                  </div>
                ))}</div>
              </div>
              <div><Label className="text-sm font-medium text-[var(--text-primary)]">Notes / Instructions</Label><Textarea value={prescriptionForm.notes} onChange={e => setPrescriptionForm(prev => ({ ...prev, notes: e.target.value }))} rows={2} className="mt-1" /></div>
              <div><Label className="text-sm font-medium text-[var(--text-primary)]">Follow-up Date (Optional)</Label><Input type="date" value={prescriptionForm.followUp} onChange={e => setPrescriptionForm(prev => ({ ...prev, followUp: e.target.value }))} className="mt-1" /></div>
            </div>
            <div className="sticky bottom-0 bg-[var(--bg-surface)] border-t border-[var(--border-default)] p-6 flex justify-end gap-3 z-10"><Button variant="outline" onClick={() => setPrescriptionModal({ open: false, apptId: null, patientName: "", phone: "" })}>Cancel</Button><Button onClick={savePrescription} className="bg-green-600 hover:bg-green-700"><Save className="mr-2 h-4 w-4" /> Save & Complete</Button></div>
          </div>
        </div>
      )}

      {viewPrescription.open && viewPrescription.data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--bg-surface)] rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-[var(--bg-surface)] border-b border-[var(--border-default)] p-6 flex justify-between items-center z-10"><h3 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2"><FileText className="h-5 w-5" style={{ color: 'var(--theme-primary-text)' }} /> Prescription Details</h3><button onClick={() => setViewPrescription({ open: false, data: null })} className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><X className="h-5 w-5" /></button></div>
            <div className="p-6 space-y-4">
              <div><h4 className="text-sm font-bold text-[var(--text-primary)] mb-1">Symptoms</h4><p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-subtle)] p-3 rounded-lg">{viewPrescription.data.symptoms || "N/A"}</p></div>
              <div><h4 className="text-sm font-bold text-[var(--text-primary)] mb-1">Diagnosis</h4><p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-subtle)] p-3 rounded-lg">{viewPrescription.data.diagnosis || "N/A"}</p></div>
              <div><h4 className="text-sm font-bold text-[var(--text-primary)] mb-2">Medications</h4><div className="space-y-2">{viewPrescription.data.medications?.map((med: any, idx: number) => (<div key={idx} className="p-3 bg-blue-50 border border-blue-200 rounded-lg"><p className="font-semibold text-blue-900">{med.name}</p><p className="text-xs text-blue-700 mt-1">{med.dosage} • {med.frequency} • {med.duration}</p></div>)) || <p className="text-sm text-[var(--text-secondary)]">No medications prescribed</p>}</div></div>
              {viewPrescription.data.notes && <div><h4 className="text-sm font-bold text-[var(--text-primary)] mb-1">Notes</h4><p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-subtle)] p-3 rounded-lg">{viewPrescription.data.notes}</p></div>}
              {viewPrescription.data.followUp && <div><h4 className="text-sm font-bold text-[var(--text-primary)] mb-1">Follow-up</h4><p className="text-sm text-[var(--text-secondary)] bg-[var(--bg-subtle)] p-3 rounded-lg">{new Date(viewPrescription.data.followUp).toLocaleDateString()}</p></div>}
            </div>
          </div>
        </div>
      )}

      {historyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-[var(--bg-surface)] rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-[var(--bg-surface)] border-b border-[var(--border-default)] p-6 flex justify-between items-center z-10"><div><h3 className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2"><History className="h-5 w-5" style={{ color: 'var(--theme-primary-text)' }} /> Patient History</h3><p className="text-sm text-[var(--text-secondary)] mt-1">{historyModal.patientName} • {historyModal.phone}</p></div><button onClick={() => setHistoryModal({ open: false, phone: "", patientName: "", history: [] })} className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"><X className="h-5 w-5" /></button></div>
            <div className="p-6">
              {historyModal.history.length === 0 ? (<div className="text-center py-12 text-[var(--text-secondary)]"><Calendar className="h-12 w-12 mx-auto mb-3 opacity-20" /><p>No past records found for this patient.</p></div>) : (
                <div className="space-y-6">{historyModal.history.map((record: any, idx: number) => (
                  <div key={record.id} className="border border-[var(--border-default)] rounded-lg p-4 relative bg-[var(--bg-subtle)]">
                    <div className="absolute top-4 right-4 text-xs text-[var(--text-tertiary)]">{new Date(record.created_at).toLocaleDateString()}</div>
                    <h4 className="font-bold text-[var(--text-primary)] mb-2">Visit #{historyModal.history.length - idx}</h4>
                    {record.prescription?.diagnosis && <div className="mb-3"><span className="text-xs font-semibold text-[var(--text-tertiary)] uppercase">Diagnosis:</span><p className="text-sm text-[var(--text-primary)]">{record.prescription.diagnosis}</p></div>}
                    {record.prescription?.medications?.length > 0 && (<div className="mb-3"><span className="text-xs font-semibold text-[var(--text-tertiary)] uppercase">Medications:</span><ul className="list-disc list-inside text-sm text-[var(--text-primary)] mt-1">{record.prescription.medications.map((med: any, i: number) => <li key={i}>{med.name} ({med.dosage} - {med.frequency})</li>)}</ul></div>)}
                    {record.prescription?.notes && <div><span className="text-xs font-semibold text-[var(--text-tertiary)] uppercase">Notes:</span><p className="text-sm text-[var(--text-primary)] italic">{record.prescription.notes}</p></div>}
                  </div>
                ))}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}