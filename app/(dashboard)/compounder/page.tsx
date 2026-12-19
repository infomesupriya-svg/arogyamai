"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LogOut, UserPlus, Users, Phone, XCircle, Clock, Stethoscope, Menu, X, IndianRupee, Globe, Lock, Hourglass, CheckCircle2, DoorOpen, Loader2, AlertTriangle, Ban, CalendarCheck, User, KeyRound, Eye, EyeOff, Mail, ChevronDown, ChevronRight, Settings, UserX } from "lucide-react"
import { toast } from "sonner"
import { getPalette, applyTheme, applySidebarTheme, type SidebarKey } from "@/lib/theme"
import DarkModeToggle from "@/components/dark-mode-toggle"

export default function CompounderDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [compounderUserId, setCompounderUserId] = useState<string | null>(null)
  const [myProfile, setMyProfile] = useState({ full_name: "", avatar_url: "", email: "", phone: "", is_active: true })
  const [clinicLogo, setClinicLogo] = useState("")
  const [doctors, setDoctors] = useState<any[]>([])
  const [rosters, setRosters] = useState<any[]>([])
  const [dailyStatus, setDailyStatus] = useState<Record<string, string>>({})
  const [queue, setQueue] = useState<any[]>([])
  const [inConsult, setInConsult] = useState<any[]>([])
  const [completedList, setCompletedList] = useState<any[]>([])
  const [nowTime, setNowTime] = useState<Date | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [clinicSettings, setClinicSettings] = useState({ is_transactional: true, require_booking_fee: true })
  const [togglingDoctorId, setTogglingDoctorId] = useState<string | null>(null)
  const [allowedDoctorIds, setAllowedDoctorIds] = useState<string[] | null>(null)
  const [selectedDoctorId, setSelectedDoctorId] = useState<string | null>(null)
  const [activeSection, setActiveSection] = useState<"queue" | "profile" | "password">("queue")
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [emergency, setEmergency] = useState(false)
  const [isSuspended, setIsSuspended] = useState(false)

  const [passwordForm, setPasswordForm] = useState({ newPassword: "", confirmPassword: "" })
  const [changingPassword, setChangingPassword] = useState(false)
  const [showNewPass, setShowNewPass] = useState(false)
  const [showConfirmPass, setShowConfirmPass] = useState(false)

  const [form, setForm] = useState({
    patientName: "", phone: "", altPhone: "", doctorId: "", payBooking: false, payConsult: false
  })

  const getDoctorStatus = (doctorId: string) => {
    if (!nowTime) return { status: 'loading', label: 'Loading...', color: 'slate', dot: 'bg-slate-300' }
    const manual = dailyStatus[doctorId]
    if (manual === 'arrived') return { status: 'present', label: 'In Chamber (Present)', color: 'green', dot: 'bg-green-500' }
    if (manual === 'left') return { status: 'left', label: 'Left for Day', color: 'red', dot: 'bg-red-500' }
    const year = nowTime.getFullYear()
    const month = String(nowTime.getMonth() + 1).padStart(2, "0")
    const day = String(nowTime.getDate()).padStart(2, "0")
    const todayStr = `${year}-${month}-${day}`
    const norm = (val: any) => {
      if (!val) return ""
      const s = String(val)
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s
      const d = new Date(s)
      if (isNaN(d.getTime())) return s
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
    }
    const todayRoster = rosters.find((r: any) => r.doctor_id === doctorId && norm(r.date) === todayStr)
    if (!todayRoster) return { status: 'off-duty', label: 'Off Duty Today', color: 'slate', dot: 'bg-slate-300' }
    const nowMins = nowTime.getHours() * 60 + nowTime.getMinutes()
    const [sh, sm] = todayRoster.start_time.split(':').map(Number)
    const startMins = sh * 60 + sm
    if (nowMins < startMins) return { status: 'expected', label: `Expected ${todayRoster.start_time.slice(0, 5)}`, color: 'amber', dot: 'bg-amber-400' }
    return { status: 'late', label: 'Late — Not Arrived', color: 'red', dot: 'bg-red-500' }
  }

  const getNextSchedule = (doctorId: string) => {
    if (!nowTime) return null
    const year = nowTime.getFullYear()
    const month = String(nowTime.getMonth() + 1).padStart(2, "0")
    const day = String(nowTime.getDate()).padStart(2, "0")
    const todayKey = `${year}-${month}-${day}`
    const upcoming = rosters
      .filter((r: any) => r.doctor_id === doctorId)
      .map((r: any) => {
        const s = String(r.date)
        let key = s
        if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) {
          const d = new Date(s)
          if (!isNaN(d.getTime())) key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
        }
        return { key, time: r.start_time }
      })
      .filter((e: any) => e.key && e.key > todayKey)
      .sort((a: any, b: any) => a.key.localeCompare(b.key))
    if (upcoming.length === 0) return null
    const next = upcoming[0]
    const d = new Date(next.key + "T00:00:00")
    return {
      dayName: d.toLocaleDateString("en-US", { weekday: "long" }),
      dateLabel: d.toLocaleDateString("en-US", { day: "numeric", month: "short" }),
      time: (() => { const [h, m] = next.time.split(":").map(Number); return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}` })(),
    }
  }

  const loadAll = async (supabase: any, cId: string, userId: string) => {
    const { data: assignments } = await supabase.from("compounder_assignments").select("doctor_id").eq("compounder_id", userId);
    const assignedIds = assignments?.map((a: any) => a.doctor_id) || [];
    const allowed = assignedIds.length > 0 ? assignedIds : null;
    setAllowedDoctorIds(allowed);

    let docsQuery = supabase.from("doctors").select("id, name, specialty, consultation_fee, profile_picture, user_id").eq("clinic_id", cId).eq("is_active", true);
    if (allowed) docsQuery = docsQuery.in("id", allowed);
    const docsRes = await docsQuery.order("name");

    const todayStart = new Date(); todayStart.setHours(0, 0, 0, 0)
    const todayStr = `${todayStart.getFullYear()}-${String(todayStart.getMonth() + 1).padStart(2, "0")}-${String(todayStart.getDate()).padStart(2, "0")}`

    let apptsQuery = supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).in("status", ["waiting", "booked", "in_consultation"]);
    if (allowed) apptsQuery = apptsQuery.in("doctor_id", allowed);
    apptsQuery = apptsQuery.order("created_at", { ascending: true });

    let doneQuery = supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).eq("status", "completed").gte("created_at", todayStart.toISOString());
    if (allowed) doneQuery = doneQuery.in("doctor_id", allowed);
    doneQuery = doneQuery.order("created_at", { ascending: false }).limit(60);

    const [rosRes, apptsRes, doneRes, statusRes] = await Promise.all([
      supabase.from("roster").select("doctor_id, date, start_time").eq("clinic_id", cId),
      apptsQuery,
      doneQuery,
      supabase.from("doctor_daily_status").select("doctor_id, status").eq("clinic_id", cId).eq("date", todayStr)
    ])

    if (docsRes.data) {
      const raw = docsRes.data
      const userIds = raw.map((d: any) => d.user_id).filter(Boolean)
      let profileMap: Record<string, string> = {}
      if (userIds.length > 0) {
        const { data: profs } = await supabase.from("profiles").select("id, avatar_url").in("id", userIds)
        ;(profs || []).forEach((p: any) => { profileMap[p.id] = p.avatar_url })
      }
      const merged = raw.map((d: any) => ({ ...d, avatar: d.profile_picture || profileMap[d.user_id] || null }))
      setDoctors(merged)
      setSelectedDoctorId(prev => (prev && merged.some((d: any) => d.id === prev)) ? prev : (merged[0]?.id || null))
    }
    if (rosRes.data) setRosters(rosRes.data)

    if (statusRes.data) {
      const map: Record<string, string> = {}
      statusRes.data.forEach((s: any) => { map[s.doctor_id] = s.status })
      setDailyStatus(map)
    } else setDailyStatus({})

    const all = apptsRes.data || []
    setQueue(all.filter((a: any) => a.status === "waiting" || a.status === "booked"))
    setInConsult(all.filter((a: any) => a.status === "in_consultation"))
    setCompletedList(doneRes.data || [])
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let chAppts: any = null, chRoster: any = null, chClinic: any = null, chStatus: any = null, chAssignments: any = null, chProfile: any = null
    let clockInterval: any = null, suspensionCheck: any = null

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      
      const { data: profile } = await supabase.from("profiles").select("clinic_id, role, full_name, avatar_url, email, phone, is_active").eq("id", user.id).single()
      if (!profile || profile.role !== "compounder") { router.replace("/login"); return }

      if (profile.is_active === false) {
        setIsSuspended(true)
        setLoading(false)
        return
      }

      setClinicId(profile.clinic_id)
      setCompounderUserId(user.id)
      setMyProfile({
        full_name: profile.full_name || "", avatar_url: profile.avatar_url || "",
        email: profile.email || "", phone: profile.phone || "", is_active: true
      })
      setNowTime(new Date())

      const { data: clinic } = await supabase.from("clinics").select("is_transactional, require_booking_fee, compounder_theme, compounder_sidebar_theme, emergency_mode, logo_url").eq("id", profile.clinic_id).single()
      if (clinic) {
        setClinicSettings({ is_transactional: clinic.is_transactional !== false, require_booking_fee: clinic.require_booking_fee !== false })
        setEmergency(!!clinic.emergency_mode)
        if (clinic.logo_url) setClinicLogo(clinic.logo_url)
        if (clinic.compounder_theme) applyTheme(getPalette(clinic.compounder_theme))
        if (clinic.compounder_sidebar_theme) applySidebarTheme(clinic.compounder_sidebar_theme as SidebarKey)
      }

      await loadAll(supabase, profile.clinic_id, user.id)
      if (cancelled) return setLoading(false)

      chAppts = supabase.channel(`appts-live-comp-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id, user.id)).subscribe()
      chRoster = supabase.channel(`roster-live-comp-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "roster", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id, user.id)).subscribe()
      chStatus = supabase.channel(`status-live-comp-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "doctor_daily_status", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id, user.id)).subscribe()
      
      chClinic = supabase.channel(`clinic-live-comp-${user.id}`).on("postgres_changes", { event: "UPDATE", schema: "public", table: "clinics", filter: `id=eq.${profile.clinic_id}` }, (payload: any) => {
        setClinicSettings({ is_transactional: payload.new.is_transactional !== false, require_booking_fee: payload.new.require_booking_fee !== false })
        setEmergency(!!payload.new.emergency_mode)
        if (payload.new.logo_url) setClinicLogo(payload.new.logo_url)
        if (payload.new.compounder_theme) applyTheme(getPalette(payload.new.compounder_theme))
        if (payload.new.compounder_sidebar_theme) applySidebarTheme(payload.new.compounder_sidebar_theme as SidebarKey)
      }).subscribe()
      
      chAssignments = supabase.channel(`assignments-live-comp-${user.id}`).on("postgres_changes", { event: "*", schema: "public", table: "compounder_assignments", filter: `compounder_id=eq.${user.id}` }, () => loadAll(supabase, profile.clinic_id, user.id)).subscribe()

      chProfile = supabase.channel(`profile-live-comp-${user.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "profiles", filter: `id=eq.${user.id}` }, (payload: any) => {
          const isActive = payload.new.is_active !== false
          setIsSuspended(!isActive)
          setMyProfile(prev => ({ ...prev, is_active: isActive }))

          if (!isActive) {
            setQueue([]); setInConsult([]); setCompletedList([]); setDoctors([]); setRosters([]); setDailyStatus({})
            toast.error("🚫 Your account has been suspended by the admin.")
          } else {
            loadAll(supabase, profile.clinic_id, user.id)
            toast.success("✅ Your account has been reactivated.")
          }
        })
        .subscribe()

      suspensionCheck = setInterval(async () => {
        if (!user.id) return
        const { data: self } = await supabase.from("profiles").select("is_active").eq("id", user.id).single()
        if (self) {
          const isActive = self.is_active !== false
          setIsSuspended(prev => {
             if (prev === !isActive) return prev;
             if (!isActive) {
                setQueue([]); setInConsult([]); setCompletedList([]); setDoctors([]); setRosters([]); setDailyStatus({})
                toast.error("🚫 Account suspended.")
             } else {
                loadAll(supabase, profile.clinic_id, user.id)
                toast.success("✅ Account reactivated.")
             }
             return !isActive
          })
        }
      }, 15000)

      clockInterval = setInterval(() => setNowTime(new Date()), 30000)
      setLoading(false)
    }
    setup()

    return () => {
      cancelled = true
      if (chAppts) supabase.removeChannel(chAppts)
      if (chRoster) supabase.removeChannel(chRoster)
      if (chClinic) supabase.removeChannel(chClinic)
      if (chStatus) supabase.removeChannel(chStatus)
      if (chAssignments) supabase.removeChannel(chAssignments)
      if (chProfile) supabase.removeChannel(chProfile)
      if (clockInterval) clearInterval(clockInterval)
      if (suspensionCheck) clearInterval(suspensionCheck)
    }
  }, [])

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
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`
    const newStatus = currentStatus === 'arrived' ? 'left' : 'arrived'
    const { error } = await supabase.from("doctor_daily_status").upsert({
      clinic_id: clinicId, doctor_id: doctorId, date: todayStr, status: newStatus, updated_by: compounderUserId
    }, { onConflict: 'clinic_id,doctor_id,date' })
    if (error) toast.error("Failed to update status: " + error.message)
    else {
      const doctor = doctors.find((d: any) => d.id === doctorId)
      toast.success(`${doctor?.name || 'Doctor'} marked ${newStatus === 'arrived' ? '✅ Arrived' : '🚪 Left'}`)
      loadAll(supabase, clinicId, compounderUserId!)
    }
    setTogglingDoctorId(null)
  }

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clinicId || !compounderUserId) return
    if (isSuspended) { toast.error("Your account is suspended. Contact admin."); return }
    if (emergency) { toast.error("🚨 Queue is paused by admin. Cannot add patients."); return }
    if (!/^[0-9]{10}$/.test(form.phone)) { toast.error("Please enter a valid 10-digit mobile number"); return }
    if (!form.patientName || !form.doctorId) { toast.error("Patient name and Doctor are required"); return }
    const supabase = createClient()
    const doc = doctors.find((d: any) => d.id === form.doctorId)
    const bookingApplicable = clinicSettings.is_transactional && clinicSettings.require_booking_fee
    const { error } = await supabase.from("appointments").insert({
      clinic_id: clinicId, doctor_id: form.doctorId, patient_name: form.patientName,
      patient_phone: form.phone, patient_alt_phone: form.altPhone || null,
      token_number: queue.filter((q: any) => q.doctor_id === form.doctorId).length + 1,
      status: "waiting", appointment_time: new Date().toISOString(),
      booking_fee_paid: bookingApplicable ? form.payBooking : true,
      consultation_fee_paid: form.payConsult,
      booking_fee_amount: bookingApplicable ? 100 : 0,
      consultation_fee_amount: doc?.consultation_fee || 0
    })
    if (error) toast.error("Failed to add patient: " + error.message)
    else {
      const collected = (bookingApplicable && form.payBooking ? 100 : 0) + (form.payConsult ? (doc?.consultation_fee || 0) : 0)
      toast.success(`✅ ${form.patientName} added to ${doc?.name || 'queue'}${collected > 0 ? ` • ₹${collected} collected` : ""}`)
      setSelectedDoctorId(form.doctorId)
      setForm({ patientName: "", phone: "", altPhone: "", doctorId: "", payBooking: false, payConsult: false })
      loadAll(supabase, clinicId, compounderUserId)
    }
  }

  const collectBookingFee = async (appt: any) => {
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ booking_fee_paid: true }).eq("id", appt.id)
    if (error) toast.error("Update failed")
    else toast.success(`✅ Booking fee ₹${appt.booking_fee_amount || 100} collected`)
  }

  const collectConsultFee = async (appt: any) => {
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ consultation_fee_paid: true }).eq("id", appt.id)
    if (error) toast.error("Update failed")
    else toast.success(`✅ Consultation fee ₹${appt.consultation_fee_amount} collected`)
  }

  const callPatient = async (appt: any) => {
    const supabase = createClient()
    if (isSuspended) { toast.error("Your account is suspended. Contact admin."); return }
    if (emergency) { toast.error("🚨 Queue is paused by admin. Cannot call patients."); return }
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`
    const { data: statusRow } = await supabase.from("doctor_daily_status").select("status").eq("doctor_id", appt.doctor_id).eq("date", todayStr).single()
    if (statusRow?.status !== 'arrived') {
      toast.error("🚫 Doctor is not in chamber. Mark them 'Arrived' first.")
      loadAll(supabase, clinicId!, compounderUserId!)
      return
    }
    const { data: busy } = await supabase.from("appointments").select("id").eq("doctor_id", appt.doctor_id).eq("status", "in_consultation").limit(1)
    if (busy && busy.length > 0) {
      toast.error("🔒 This doctor is still in consultation. Please wait.")
      loadAll(supabase, clinicId!, compounderUserId!)
      return
    }
    const { error } = await supabase.from("appointments").update({ status: "in_consultation" }).eq("id", appt.id)
    if (error) toast.error("Update failed")
    else toast.success(`📢 ${appt.patient_name} called to chamber`)
  }

  const markDone = async (appt: any) => {
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ status: "completed" }).eq("id", appt.id)
    if (error) toast.error("Update failed")
    else toast.success(`✅ ${appt.patient_name} marked completed`)
  }

  const cancelPatient = async (apptId: string) => {
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ status: "cancelled" }).eq("id", apptId)
    if (error) toast.error("Update failed")
    else toast.success("Patient cancelled")
  }

  const handleLogout = async () => { const supabase = createClient(); await supabase.auth.signOut(); router.push("/login") }

  const bookingApplicable = clinicSettings.is_transactional && clinicSettings.require_booking_fee
  const selectedDoctor = doctors.find((d: any) => d.id === selectedDoctorId)
  const selectedFormDoctor = doctors.find((d: any) => d.id === form.doctorId)
  const collectedNow = (bookingApplicable && form.payBooking ? 100 : 0) + (form.payConsult ? (selectedFormDoctor?.consultation_fee || 0) : 0)

  const getPaymentStep = (appt: any) => {
    if (!clinicSettings.is_transactional) return "call"
    if (clinicSettings.require_booking_fee && !appt.booking_fee_paid) return "booking"
    if (!appt.consultation_fee_paid && (appt.consultation_fee_amount || 0) > 0) return "consult"
    return "call"
  }

  const busyDoctorIds = new Set(inConsult.map((a: any) => a.doctor_id))
  const nextCallIdByDoctor: Record<string, string> = {}
  queue.forEach((a: any) => {
    if (getPaymentStep(a) !== "call") return
    if (!nextCallIdByDoctor[a.doctor_id]) nextCallIdByDoctor[a.doctor_id] = a.id
  })

  const doctorWaiting = queue.filter((a: any) => a.doctor_id === selectedDoctorId)
  const doctorInChamber = inConsult.filter((a: any) => a.doctor_id === selectedDoctorId)
  const doctorCompleted = completedList.filter((a: any) => a.doctor_id === selectedDoctorId)
  const selectedPresent = selectedDoctorId ? dailyStatus[selectedDoctorId] === 'arrived' : false
  const selectedBusy = selectedDoctorId ? busyDoctorIds.has(selectedDoctorId) : false

  const waitingCountFor = (doctorId: string) => queue.filter((a: any) => a.doctor_id === doctorId).length
  const chamberCountFor = (doctorId: string) => inConsult.filter((a: any) => a.doctor_id === doctorId).length

  const isSettingsActive = activeSection === "profile" || activeSection === "password"

  if (isSuspended) {
    return (
      <div className="flex h-screen items-center justify-center bg-[var(--bg-page)]">
        <Card className="max-w-md bg-[var(--bg-surface)] border-red-300">
          <CardContent className="p-8 text-center">
            <div className="h-16 w-16 rounded-full bg-red-100 flex items-center justify-center mx-auto mb-4">
              <UserX className="h-8 w-8 text-red-600" />
            </div>
            <h2 className="text-2xl font-bold text-[var(--text-primary)] mb-2">Account Suspended</h2>
            <p className="text-[var(--text-secondary)] mb-6">
              Your account has been suspended by the clinic administrator. You cannot access the patient queue system at this time.
            </p>
            <div className="space-y-3">
              <p className="text-sm text-[var(--text-secondary)]">
                If you believe this is an error, please contact your clinic administrator.
              </p>
              <Button onClick={handleLogout} className="w-full bg-red-600 hover:bg-red-700 text-white">
                <LogOut className="mr-2 h-4 w-4" /> Logout
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    )
  }

  if (loading) return <div className="flex h-screen items-center justify-center bg-[var(--bg-page)]">Loading...</div>

  return (
    <div className="flex h-screen bg-[var(--bg-page)]">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 flex flex-col transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}
        style={{ backgroundColor: 'var(--theme-sidebar-bg)', color: '#e2e8f0' }}>
        <div className="p-6 flex items-center justify-between" style={{ borderBottom: '1px solid var(--theme-sidebar-border)' }}>
          <div className="flex items-center gap-3 min-w-0">
            {clinicLogo ? (
              <img src={clinicLogo} alt="Clinic Logo" className="h-10 w-10 rounded-lg object-contain bg-white p-0.5 flex-shrink-0" />
            ) : myProfile.avatar_url ? (
              <img src={myProfile.avatar_url} alt="Compounder" className="h-10 w-10 rounded-full object-cover border-2 border-[var(--theme-primary-ring)] flex-shrink-0" />
            ) : (
              <div className="h-10 w-10 rounded-full bg-[var(--theme-primary)] flex items-center justify-center text-white font-bold text-xl flex-shrink-0">
                {(myProfile.full_name || "C").charAt(0).toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <h1 className="font-bold text-lg truncate">DrClinic</h1>
              <p className="text-xs truncate" style={{ color: 'var(--theme-sidebar-muted)' }}>Compounder Portal</p>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden hover:text-white" style={{ color: 'var(--theme-sidebar-muted)' }}><X className="h-5 w-5" /></button>
        </div>

        <nav className="flex-1 p-4 space-y-1">
          <button onClick={() => { setActiveSection("queue"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeSection === "queue" ? "text-white" : "hover:text-white"}`}
            style={activeSection === "queue" ? { backgroundColor: 'var(--theme-primary)' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
            onMouseEnter={(e) => { if (activeSection !== "queue") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
            onMouseLeave={(e) => { if (activeSection !== "queue") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
            <Users className="h-5 w-5" /> Patient Queue
          </button>

          <div className="pt-2">
            <button onClick={() => setSettingsOpen(!settingsOpen)}
              className={`w-full flex items-center justify-between px-4 py-2 rounded-lg text-xs font-semibold uppercase tracking-wide transition-colors hover:text-white ${isSettingsActive ? "text-white" : ""}`}
              style={{ color: isSettingsActive ? '#e2e8f0' : 'var(--theme-sidebar-muted)', backgroundColor: isSettingsActive ? 'var(--theme-primary)' : 'transparent' }}
              onMouseEnter={(e) => { if (!isSettingsActive) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
              onMouseLeave={(e) => { if (!isSettingsActive) (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
              <span className="flex items-center gap-2"><Settings className="h-4 w-4" /> Settings</span>
              {settingsOpen ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
            </button>
            {settingsOpen && (
              <div className="mt-1 space-y-1 pl-2">
                <button onClick={() => { setActiveSection("profile"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeSection === "profile" ? "text-white" : "hover:text-white"}`}
                  style={activeSection === "profile" ? { backgroundColor: 'var(--theme-primary)' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
                  onMouseEnter={(e) => { if (activeSection !== "profile") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
                  onMouseLeave={(e) => { if (activeSection !== "profile") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
                  <User className="h-4 w-4" /> Profile
                </button>
                <button onClick={() => { setActiveSection("password"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${activeSection === "password" ? "text-white" : "hover:text-white"}`}
                  style={activeSection === "password" ? { backgroundColor: 'var(--theme-primary)' } : { color: 'var(--theme-sidebar-muted)', backgroundColor: 'transparent' }}
                  onMouseEnter={(e) => { if (activeSection !== "password") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)' }}
                  onMouseLeave={(e) => { if (activeSection !== "password") (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent' }}>
                  <KeyRound className="h-4 w-4" /> Change Password
                </button>
              </div>
            )}
          </div>
        </nav>

        <div className="p-4" style={{ borderTop: '1px solid var(--theme-sidebar-border)' }}>
          <Button variant="ghost" onClick={handleLogout} className="w-full justify-start hover:text-white"
            style={{ color: 'var(--theme-sidebar-muted)' }}
            onMouseEnter={(e) => (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'var(--theme-sidebar-hover)'}
            onMouseLeave={(e) => (e.currentTarget as HTMLButtonElement).style.backgroundColor = 'transparent'}>
            <LogOut className="mr-2 h-4 w-4" /> Logout
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <header className="bg-[var(--bg-surface)] border-b border-[var(--border-default)] px-4 md:px-8 py-3 md:py-4 flex justify-between items-center sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="md:hidden hover:text-[var(--theme-primary-text)]"><Menu className="h-6 w-6" /></button>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-[var(--text-primary)]">
                {activeSection === "queue" ? "Patient Queue" : activeSection === "profile" ? "My Profile" : "Change Password"}
              </h2>
              <p className="text-xs md:text-sm text-[var(--text-secondary)]">
                {activeSection === "queue" ? "Welcome back, " + (myProfile.full_name || "Compounder") :
                 activeSection === "profile" ? "View your account details" :
                 "Update your login password"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {activeSection === "queue" && (
              <>
                {emergency && <Badge className="bg-red-100 text-red-700 border border-red-200 animate-pulse">🚨 EMERGENCY</Badge>}
                <Badge className="bg-blue-100 text-blue-700">{queue.length} Waiting</Badge>
                <Badge className="bg-amber-100 text-amber-700">{inConsult.length} In Chamber</Badge>
                <Badge className="bg-green-100 text-green-700">{completedList.length} Done</Badge>
              </>
            )}
            <DarkModeToggle />
          </div>
        </header>

        <div className="p-4 md:p-8 max-w-7xl mx-auto">
          {activeSection === "queue" && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
              {emergency && (
                <div className="lg:col-span-3 p-4 bg-red-50 border-2 border-red-300 rounded-xl text-red-700 font-semibold flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5" />
                  🚨 Emergency mode active — the admin has paused all queue operations.
                </div>
              )}
              <Card className="lg:col-span-1 h-fit bg-[var(--bg-surface)] border-[var(--border-default)]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" style={{ color: 'var(--theme-primary-text)' }} /> Add Patient</CardTitle>
                </CardHeader>
                <CardContent>
                  <form onSubmit={handleAddPatient} className="space-y-4">
                    <div><Label className="text-xs text-[var(--text-primary)]">Patient Name *</Label><Input value={form.patientName} onChange={e => setForm({ ...form, patientName: e.target.value })} required placeholder="Full Name" /></div>
                    <div><Label className="text-xs text-[var(--text-primary)]">Mobile Number * (10-digit)</Label><Input type="tel" inputMode="numeric" maxLength={10} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, "") })} required placeholder="9876543210" /></div>
                    <div><Label className="text-xs text-[var(--text-primary)]">Alternative Number (Optional)</Label><Input type="tel" inputMode="numeric" maxLength={10} value={form.altPhone} onChange={e => setForm({ ...form, altPhone: e.target.value.replace(/\D/g, "") })} placeholder="9876543210" /></div>
                    <div>
                      <Label className="text-xs text-[var(--text-primary)]">Select Doctor *</Label>
                      <select value={form.doctorId} onChange={e => setForm({ ...form, doctorId: e.target.value })} required className="w-full border border-[var(--border-default)] rounded-md px-3 py-2 text-sm bg-[var(--bg-surface)] text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--theme-primary-ring)]">
                        <option value="" disabled>Choose a doctor</option>
                        {doctors.map((doc: any) => {
                          const st = getDoctorStatus(doc.id)
                          const busy = busyDoctorIds.has(doc.id)
                          const dot = st.color === 'green' ? '🟢' : st.color === 'amber' ? '🟡' : st.color === 'red' ? '🔴' : '⚪'
                          const statusLabel = busy ? '🔒 In Consultation' : st.label
                          const feeLabel = clinicSettings.is_transactional && doc.consultation_fee ? ` • ₹${doc.consultation_fee}` : ''
                          return <option key={doc.id} value={doc.id}>{dot} {doc.name || "Doctor"} — {statusLabel}{feeLabel}</option>
                        })}
                      </select>
                      <div className="flex flex-wrap gap-2 mt-2 text-[10px] text-[var(--text-secondary)]">
                        <span>🟢 Present</span><span>🟡 Expected</span><span>🔴 Late / Left</span><span>⚪ Off Duty</span>
                      </div>
                    </div>
                    {clinicSettings.is_transactional && selectedFormDoctor && (
                      <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg space-y-2">
                        <p className="text-xs font-semibold text-[var(--text-primary)] flex items-center gap-1"><IndianRupee className="h-3 w-3" style={{ color: 'var(--theme-primary-text)' }} /> Counter Payment (collected now)</p>
                        {bookingApplicable && (
                          <label className="flex items-center justify-between p-2.5 bg-[var(--bg-surface)] rounded-md border border-[var(--border-default)] cursor-pointer">
                            <span className="text-xs font-medium text-[var(--text-primary)]">Booking Fee</span>
                            <span className="flex items-center gap-2"><span className="text-xs font-bold text-[var(--text-primary)]">₹100</span><input type="checkbox" checked={form.payBooking} onChange={e => setForm({ ...form, payBooking: e.target.checked })} className="h-4 w-4" /></span>
                          </label>
                        )}
                        <label className="flex items-center justify-between p-2.5 bg-[var(--bg-surface)] rounded-md border border-[var(--border-default)] cursor-pointer">
                          <span className="text-xs font-medium text-[var(--text-primary)]">Consultation Fee</span>
                          <span className="flex items-center gap-2"><span className="text-xs font-bold text-[var(--text-primary)]">₹{selectedFormDoctor.consultation_fee || 0}</span><input type="checkbox" checked={form.payConsult} onChange={e => setForm({ ...form, payConsult: e.target.checked })} className="h-4 w-4" /></span>
                        </label>
                        <div className="flex items-center justify-between pt-1 border-t border-[var(--border-subtle)]">
                          <span className="text-xs font-semibold text-[var(--text-secondary)]">Collected now</span>
                          <span className="text-sm font-bold" style={{ color: 'var(--theme-primary-text)' }}>₹{collectedNow}</span>
                        </div>
                      </div>
                    )}
                    <Button type="submit" className="w-full text-white" style={{ backgroundColor: 'var(--theme-primary)' }}><UserPlus className="mr-2 h-4 w-4" /> Add to Queue</Button>
                  </form>
                </CardContent>
              </Card>

              <div className="lg:col-span-2 space-y-5">
                {doctors.length === 0 ? (
                  <Card className="bg-[var(--bg-surface)] border-[var(--border-default)]"><CardContent className="py-10 text-center text-[var(--text-secondary)]">No doctors assigned to you.</CardContent></Card>
                ) : (
                  <>
                    <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                      {doctors.map((doc: any) => {
                        const st = getDoctorStatus(doc.id)
                        const active = selectedDoctorId === doc.id
                        const wCount = waitingCountFor(doc.id)
                        const cCount = chamberCountFor(doc.id)
                        const initial = (doc.name || "D").charAt(0).toUpperCase()
                        const showNext = st.status === 'off-duty' || st.status === 'left'
                        const next = showNext ? getNextSchedule(doc.id) : null
                        const cardBg =
                          st.color === 'green' ? 'bg-green-50 border-green-300' :
                          st.color === 'amber' ? 'bg-amber-50 border-amber-300' :
                          st.color === 'red'   ? 'bg-red-50 border-red-300' :
                          'bg-[var(--bg-subtle)] border-[var(--border-default)]'
                        const labelColor =
                          st.color === 'green' ? 'text-green-700' :
                          st.color === 'amber' ? 'text-amber-700' :
                          st.color === 'red'   ? 'text-red-700' :
                          'text-[var(--text-secondary)]'
                        return (
                          <button key={doc.id} onClick={() => setSelectedDoctorId(doc.id)}
                            className={`text-left p-3 rounded-xl border-2 transition-all hover:shadow-sm ${cardBg} ${active ? 'ring-2 ring-[var(--theme-primary-ring)] ring-offset-1' : ''}`}>
                            <div className="flex items-center gap-2 mb-1.5">
                              <span className="relative h-9 w-9 rounded-full overflow-hidden bg-white ring-1 ring-black/5 flex-shrink-0">
                                {doc.avatar ? <img src={doc.avatar} alt={doc.name} className="h-full w-full object-cover" /> : <span className="h-full w-full flex items-center justify-center text-xs font-bold text-white bg-slate-400">{initial}</span>}
                                <span className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${st.dot}`} />
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="font-bold text-[var(--text-primary)] text-sm truncate leading-tight">{doc.name || "Doctor"}</p>
                                <p className="text-[10px] text-[var(--text-secondary)] truncate leading-tight">{doc.specialty || "General"}</p>
                              </div>
                            </div>
                            <div className="flex items-center justify-between gap-1">
                              <span className={`text-[11px] font-semibold ${labelColor}`}>{st.label}</span>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                {wCount > 0 && <span className="text-[10px] font-bold text-blue-700 bg-blue-100 px-1.5 py-0.5 rounded-full">⏳{wCount}</span>}
                                {cCount > 0 && <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded-full">🩺{cCount}</span>}
                              </div>
                            </div>
                            {showNext && (
                              <div className={`mt-1.5 pt-1.5 border-t border-black/5 flex items-center gap-1 text-[10px] font-medium ${next ? 'text-indigo-600' : 'text-[var(--text-tertiary)] italic'}`}>
                                <CalendarCheck className="h-3 w-3 flex-shrink-0" />
                                {next ? `Next: ${next.dayName}, ${next.dateLabel} · ${next.time}` : 'No upcoming schedule'}
                              </div>
                            )}
                          </button>
                        )
                      })}
                    </div>

                    {selectedDoctor && (
                      <Card className="border-[var(--border-default)] bg-[var(--bg-surface)]">
                        <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {selectedDoctor.avatar ? (
                              <img src={selectedDoctor.avatar} alt={selectedDoctor.name} className="h-12 w-12 rounded-full object-cover border-2 flex-shrink-0" style={{ borderColor: 'var(--theme-primary-border)' }} />
                            ) : (
                              <div className="h-12 w-12 rounded-full flex items-center justify-center flex-shrink-0" style={{ backgroundColor: 'var(--theme-primary-light)', color: 'var(--theme-primary-text)' }}><Stethoscope className="h-5 w-5" /></div>
                            )}
                            <div className="min-w-0">
                              <p className="font-bold text-[var(--text-primary)] truncate">{selectedDoctor.name || "Doctor"}</p>
                              <p className="text-xs text-[var(--text-secondary)] truncate">{selectedDoctor.specialty || "General"}{clinicSettings.is_transactional && selectedDoctor.consultation_fee ? ` • ₹${selectedDoctor.consultation_fee}` : ""}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <Badge className={`${getDoctorStatus(selectedDoctor.id).color === 'green' ? 'bg-green-100 text-green-700' : getDoctorStatus(selectedDoctor.id).color === 'red' ? 'bg-red-100 text-red-700' : getDoctorStatus(selectedDoctor.id).color === 'amber' ? 'bg-amber-100 text-amber-700' : 'bg-slate-100 text-slate-600'}`}>
                              {getDoctorStatus(selectedDoctor.id).label}
                            </Badge>
                            <Button size="sm" onClick={() => toggleDoctorAttendance(selectedDoctor.id)} disabled={togglingDoctorId === selectedDoctor.id}
                              className={selectedPresent ? "bg-red-600 hover:bg-red-700 text-white" : "bg-green-600 hover:bg-green-700 text-white"}>
                              {togglingDoctorId === selectedDoctor.id ? <Loader2 className="h-4 w-4 animate-spin" /> : selectedPresent ? <><DoorOpen className="h-4 w-4 mr-1" /> Mark Left</> : <><CheckCircle2 className="h-4 w-4 mr-1" /> Mark Arrived</>}
                            </Button>
                          </div>
                        </CardContent>
                      </Card>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                      <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-default)] overflow-hidden flex flex-col">
                        <div className="px-4 py-2.5 bg-blue-50 border-b border-blue-100 flex items-center justify-between">
                          <span className="text-sm font-bold text-blue-700 flex items-center gap-1.5"><Clock className="h-4 w-4" /> Waiting</span>
                          <span className="text-xs font-bold text-blue-700 bg-blue-100 px-2 py-0.5 rounded-full">{doctorWaiting.length}</span>
                        </div>
                        <div className="p-3 space-y-2 overflow-y-auto max-h-[420px]">
                          {doctorWaiting.length === 0 ? <p className="text-center text-xs text-[var(--text-tertiary)] py-8">No patients waiting.</p> : doctorWaiting.map((appt: any, i: number) => {
                            const step = getPaymentStep(appt)
                            const isNext = nextCallIdByDoctor[appt.doctor_id] === appt.id
                            return (
                              <div key={appt.id} className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)]">
                                <div className="flex items-start justify-between gap-2">
                                  <div className="flex items-center gap-2 min-w-0">
                                    <span className="h-6 w-6 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold flex-shrink-0">{i + 1}</span>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-[var(--text-primary)] text-sm truncate flex items-center gap-1">{appt.patient_name}{appt.status === "booked" && <Globe className="h-3 w-3 text-blue-500" />}</p>
                                      <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1"><Phone className="h-2.5 w-2.5" /> {appt.patient_phone}</p>
                                    </div>
                                  </div>
                                  <button onClick={() => cancelPatient(appt.id)} className="text-red-400 hover:text-red-600 flex-shrink-0"><XCircle className="h-4 w-4" /></button>
                                </div>
                                {clinicSettings.is_transactional && (
                                  <div className="flex gap-1 mt-2 flex-wrap">
                                    {bookingApplicable && <Badge className={appt.booking_fee_paid ? "bg-green-100 text-green-700 text-[10px]" : "bg-amber-100 text-amber-700 text-[10px]"}>{appt.booking_fee_paid ? "Booking ✓" : "Booking due"}</Badge>}
                                    {(appt.consultation_fee_amount || 0) > 0 && <Badge className={appt.consultation_fee_paid ? "bg-green-100 text-green-700 text-[10px]" : "bg-amber-100 text-amber-700 text-[10px]"}>{appt.consultation_fee_paid ? "Consult ✓" : "Consult due"}</Badge>}
                                  </div>
                                )}
                                <div className="mt-2">
                                  {step === "booking" && <Button size="sm" onClick={() => collectBookingFee(appt)} className="w-full h-7 text-xs bg-amber-600 hover:bg-amber-700"><IndianRupee className="h-3 w-3 mr-1" />Collect Booking</Button>}
                                  {step === "consult" && <Button size="sm" onClick={() => collectConsultFee(appt)} className="w-full h-7 text-xs bg-amber-600 hover:bg-amber-700"><IndianRupee className="h-3 w-3 mr-1" />Collect Consult</Button>}
                                  {step === "call" && (
                                    !selectedPresent ? <div className="flex items-center justify-center gap-1 h-7 text-[11px] font-medium text-red-600 bg-red-50 rounded border border-red-100"><Ban className="h-3 w-3" /> Doctor not in chamber</div>
                                    : selectedBusy ? <div className="flex items-center justify-center gap-1 h-7 text-[11px] font-medium text-[var(--text-secondary)] bg-[var(--bg-subtle)] rounded border border-[var(--border-default)]"><Lock className="h-3 w-3" /> Doctor busy</div>
                                    : isNext ? <Button size="sm" onClick={() => callPatient(appt)} className="w-full h-7 text-xs bg-blue-600 hover:bg-blue-700">Call to Chamber</Button>
                                    : <div className="flex items-center justify-center gap-1 h-7 text-[11px] font-medium text-blue-700 bg-blue-50 rounded border border-blue-100"><Hourglass className="h-3 w-3" /> In queue</div>
                                  )}
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>

                      <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-default)] overflow-hidden flex flex-col">
                        <div className="px-4 py-2.5 bg-amber-50 border-b border-amber-100 flex items-center justify-between">
                          <span className="text-sm font-bold text-amber-700 flex items-center gap-1.5"><DoorOpen className="h-4 w-4" /> In Chamber</span>
                          <span className="text-xs font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full">{doctorInChamber.length}</span>
                        </div>
                        <div className="p-3 space-y-2 overflow-y-auto max-h-[420px]">
                          {doctorInChamber.length === 0 ? <p className="text-center text-xs text-[var(--text-tertiary)] py-8">Chamber is empty.</p> : doctorInChamber.map((appt: any) => (
                            <div key={appt.id} className="p-3 rounded-lg border border-amber-200 bg-amber-50/60">
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-[var(--text-primary)] text-sm truncate">{appt.patient_name}</p>
                                  <p className="text-[11px] text-[var(--text-secondary)] flex items-center gap-1"><Phone className="h-2.5 w-2.5" /> {appt.patient_phone}</p>
                                </div>
                                <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-2 py-0.5 rounded-full flex-shrink-0">🩺 Consulting</span>
                              </div>
                              <Button size="sm" onClick={() => markDone(appt)} className="w-full h-7 text-xs mt-2 bg-green-600 hover:bg-green-700 text-white"><CheckCircle2 className="h-3 w-3 mr-1" /> Mark Done</Button>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="bg-[var(--bg-surface)] rounded-xl border border-[var(--border-default)] overflow-hidden flex flex-col">
                        <div className="px-4 py-2.5 bg-green-50 border-b border-green-100 flex items-center justify-between">
                          <span className="text-sm font-bold text-green-700 flex items-center gap-1.5"><CalendarCheck className="h-4 w-4" /> Completed</span>
                          <span className="text-xs font-bold text-green-700 bg-green-100 px-2 py-0.5 rounded-full">{doctorCompleted.length}</span>
                        </div>
                        <div className="p-3 space-y-2 overflow-y-auto max-h-[420px]">
                          {doctorCompleted.length === 0 ? <p className="text-center text-xs text-[var(--text-tertiary)] py-8">No patients completed yet.</p> : doctorCompleted.map((appt: any) => (
                            <div key={appt.id} className="p-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-subtle)] opacity-90">
                              <div className="flex items-center justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="font-semibold text-[var(--text-primary)] text-sm truncate">{appt.patient_name}</p>
                                  <p className="text-[11px] text-[var(--text-tertiary)] flex items-center gap-1"><Phone className="h-2.5 w-2.5" /> {appt.patient_phone}</p>
                                </div>
                                <span className="text-[10px] text-[var(--text-tertiary)] flex-shrink-0">{new Date(appt.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          )}

          {activeSection === "profile" && (
            <div className="max-w-2xl mx-auto">
              <Card className="border-[var(--border-default)] bg-[var(--bg-surface)]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2"><User className="h-5 w-5" style={{ color: 'var(--theme-primary-text)' }} /> My Profile</CardTitle>
                  <p className="text-sm text-[var(--text-secondary)]">Your personal details.</p>
                </CardHeader>
                <CardContent className="space-y-5">
                  <div className="flex items-center gap-5 p-4 bg-[var(--bg-subtle)] rounded-lg border border-[var(--border-default)]">
                    <div className="relative">
                      {myProfile.avatar_url ? (
                        <img src={myProfile.avatar_url} alt="Profile" className="h-20 w-20 rounded-full object-cover border-4 border-white shadow-md" />
                      ) : (
                        <div className="h-20 w-20 rounded-full flex items-center justify-center text-white font-bold text-2xl border-4 border-white shadow-md" style={{ background: `linear-gradient(to bottom right, var(--theme-primary), var(--theme-primary-hover))` }}>
                          {(myProfile.full_name || "C").charAt(0).toUpperCase()}
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold text-[var(--text-primary)]">Profile Picture</h4>
                      <p className="text-xs text-[var(--text-secondary)] mb-2">Shown in the sidebar.</p>
                    </div>
                  </div>
                  <div className="space-y-0 divide-y divide-[var(--border-subtle)]">
                    <div className="flex items-start gap-3 py-3">
                      <span className="h-9 w-9 rounded-full bg-[var(--theme-primary-light)] flex items-center justify-center flex-shrink-0" style={{ color: 'var(--theme-primary-text)' }}><Mail className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold">Email</p><p className="text-sm text-[var(--text-primary)] font-medium mt-0.5 break-words">{myProfile.email || "—"}</p></div>
                    </div>
                    <div className="flex items-start gap-3 py-3">
                      <span className="h-9 w-9 rounded-full bg-[var(--theme-primary-light)] flex items-center justify-center flex-shrink-0" style={{ color: 'var(--theme-primary-text)' }}><Phone className="h-4 w-4" /></span>
                      <div className="min-w-0 flex-1"><p className="text-[10px] uppercase tracking-wide text-[var(--text-tertiary)] font-semibold">Phone</p><p className="text-sm text-[var(--text-primary)] font-medium mt-0.5 break-words">{myProfile.phone || "—"}</p></div>
                    </div>
                  </div>
                  <div className="p-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg text-xs text-[var(--text-secondary)]">
                    <p className="font-semibold text-[var(--text-primary)]">Note:</p>
                    <p className="mt-1">Contact your clinic admin to update your name, phone number, or profile picture.</p>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}

          {activeSection === "password" && (
            <div className="max-w-2xl mx-auto">
              <Card className="border-[var(--border-default)] bg-[var(--bg-surface)]">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <KeyRound className="h-5 w-5" style={{ color: 'var(--theme-primary-text)' }} /> Change Password
                  </CardTitle>
                  <p className="text-sm text-[var(--text-secondary)]">Update your login password. Minimum 6 characters required.</p>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-3 p-3 bg-[var(--bg-subtle)] border border-[var(--border-default)] rounded-lg text-sm text-[var(--text-secondary)] mb-5">
                    <Mail className="h-4 w-4 text-[var(--text-tertiary)] flex-shrink-0" />
                    <span>Account: <strong className="text-[var(--text-primary)]">{myProfile.email || "—"}</strong></span>
                  </div>
                  <form onSubmit={handleChangePassword} className="space-y-5 max-w-md">
                    <div>
                      <Label className="text-sm font-medium text-[var(--text-primary)]">New Password *</Label>
                      <div className="relative mt-1">
                        <Input type={showNewPass ? "text" : "password"} value={passwordForm.newPassword} onChange={e => setPasswordForm({ ...passwordForm, newPassword: e.target.value })} placeholder="Enter new password (min 6 chars)" minLength={6} required className="pr-10" />
                        <button type="button" onClick={() => setShowNewPass(!showNewPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">
                          {showNewPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-[var(--text-primary)]">Confirm Password *</Label>
                      <div className="relative mt-1">
                        <Input type={showConfirmPass ? "text" : "password"} value={passwordForm.confirmPassword} onChange={e => setPasswordForm({ ...passwordForm, confirmPassword: e.target.value })} placeholder="Re-enter new password" minLength={6} required className="pr-10" />
                        <button type="button" onClick={() => setShowConfirmPass(!showConfirmPass)} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]">
                          {showConfirmPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                      {passwordForm.confirmPassword && passwordForm.newPassword !== passwordForm.confirmPassword && (
                        <p className="text-xs text-red-600 mt-1.5 flex items-center gap-1"><AlertTriangle className="h-3 w-3" /> Passwords do not match</p>
                      )}
                      {passwordForm.confirmPassword && passwordForm.newPassword === passwordForm.confirmPassword && passwordForm.newPassword.length >= 6 && (
                        <p className="text-xs text-green-600 mt-1.5 flex items-center gap-1"><CheckCircle2 className="h-3 w-3" /> Passwords match</p>
                      )}
                    </div>
                    <div className="flex items-start gap-2 p-3 bg-amber-50 border border-amber-200 rounded-lg text-xs text-amber-700">
                      <AlertTriangle className="h-4 w-4 flex-shrink-0 mt-0.5" />
                      <span>After changing your password, you will remain logged in. Use the new password the next time you sign in.</span>
                    </div>
                    <div className="flex justify-end pt-2 border-t border-[var(--border-subtle)]">
                      <Button type="submit" disabled={changingPassword || passwordForm.newPassword !== passwordForm.confirmPassword || passwordForm.newPassword.length < 6} className="text-white" style={{ backgroundColor: 'var(--theme-primary)' }}>
                        {changingPassword ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Changing...</> : <><KeyRound className="mr-2 h-4 w-4" /> Change Password</>}
                      </Button>
                    </div>
                  </form>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>
    </div>
  )
}