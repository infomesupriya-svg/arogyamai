"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LogOut, UserPlus, Users, Phone, XCircle, Clock, Stethoscope, Menu, X, IndianRupee, Globe, Lock, Hourglass, CheckCircle2, DoorOpen, Loader2, AlertTriangle, Ban } from "lucide-react"
import { toast } from "sonner"

export default function CompounderDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [compounderUserId, setCompounderUserId] = useState<string | null>(null)
  const [doctors, setDoctors] = useState<any[]>([])
  const [rosters, setRosters] = useState<any[]>([])
  const [dailyStatus, setDailyStatus] = useState<Record<string, string>>({})
  const [queue, setQueue] = useState<any[]>([])
  const [inConsult, setInConsult] = useState<any[]>([])
  const [nowTime, setNowTime] = useState<Date | null>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const [clinicSettings, setClinicSettings] = useState({ is_transactional: true, require_booking_fee: true })
  const [togglingDoctorId, setTogglingDoctorId] = useState<string | null>(null)
  // 👇 null = access to ALL doctors; array = only these doctors (used to filter queue too)
  const [allowedDoctorIds, setAllowedDoctorIds] = useState<string[] | null>(null)

  const [form, setForm] = useState({
    patientName: "", phone: "", altPhone: "", doctorId: "", payBooking: false, payConsult: false
  })

  const getDoctorStatus = (doctorId: string) => {
    if (!nowTime) return { status: 'loading', label: 'Loading...', color: 'slate', icon: '⚪' }

    const manual = dailyStatus[doctorId]
    if (manual === 'arrived') return { status: 'present', label: 'In Chamber (Present)', color: 'green', icon: '🟢' }
    if (manual === 'left') return { status: 'left', label: 'Left for Day', color: 'red', icon: '🔴' }

    const todayStr = `${nowTime.getFullYear()}-${String(nowTime.getMonth() + 1).padStart(2, "0")}-${String(nowTime.getDate()).padStart(2, "0")}`
    const todayRoster = rosters.find((r: any) => r.doctor_id === doctorId && r.date === todayStr)
    if (!todayRoster) return { status: 'off-duty', label: 'Off Duty Today', color: 'slate', icon: '⚪' }

    const nowMins = nowTime.getHours() * 60 + nowTime.getMinutes()
    const [sh, sm] = todayRoster.start_time.split(':').map(Number)
    const startMins = sh * 60 + sm

    if (nowMins < startMins) return { status: 'expected', label: `Expected ${todayRoster.start_time.slice(0, 5)}`, color: 'amber', icon: '🟡' }
    return { status: 'late', label: 'Late — Not Arrived', color: 'red', icon: '🔴' }
  }

  const loadAll = async (supabase: any, cId: string, userId: string) => {
    // 1. Resolve which doctors this compounder is allowed to see
    const { data: assignments } = await supabase.from("compounder_assignments").select("doctor_id").eq("compounder_id", userId);
    const assignedIds = assignments?.map((a: any) => a.doctor_id) || [];
    const allowed = assignedIds.length > 0 ? assignedIds : null;
    setAllowedDoctorIds(allowed);

    // 2. Doctors query (filtered by assignment)
    let docsQuery = supabase.from("doctors").select("id, name, specialty, consultation_fee").eq("clinic_id", cId).eq("is_active", true);
    if (allowed) docsQuery = docsQuery.in("id", allowed);
    const docsRes = await docsQuery.order("name");

    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`

    // 👇 3. Appointments query — ALSO filtered by assignment so compounder only sees their doctors' patients
    let apptsQuery = supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).in("status", ["waiting", "booked", "in_consultation"]);
    if (allowed) apptsQuery = apptsQuery.in("doctor_id", allowed);
    apptsQuery = apptsQuery.order("created_at", { ascending: true });

    const [rosRes, apptsRes, statusRes] = await Promise.all([
      supabase.from("roster").select("doctor_id, date, start_time").eq("clinic_id", cId),
      apptsQuery,
      supabase.from("doctor_daily_status").select("doctor_id, status").eq("clinic_id", cId).eq("date", todayStr)
    ])

    if (docsRes.data) setDoctors(docsRes.data)
    if (rosRes.data) setRosters(rosRes.data)

    if (statusRes.data) {
      const map: Record<string, string> = {}
      statusRes.data.forEach((s: any) => { map[s.doctor_id] = s.status })
      setDailyStatus(map)
    } else {
      setDailyStatus({})
    }

    const all = apptsRes.data || []
    setQueue(all.filter((a: any) => a.status === "waiting" || a.status === "booked"))
    setInConsult(all.filter((a: any) => a.status === "in_consultation"))
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let chAppts: any = null, chRoster: any = null, chClinic: any = null, chStatus: any = null, chAssignments: any = null, clockInterval: any = null

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data: profile } = await supabase.from("profiles").select("clinic_id, role").eq("id", user.id).single()
      if (!profile || profile.role !== "compounder") { router.replace("/login"); return }

      setClinicId(profile.clinic_id)
      setCompounderUserId(user.id)
      setNowTime(new Date())

      const { data: clinic } = await supabase.from("clinics").select("is_transactional, require_booking_fee").eq("id", profile.clinic_id).single()
      if (clinic) setClinicSettings({ is_transactional: clinic.is_transactional !== false, require_booking_fee: clinic.require_booking_fee !== false })

      await loadAll(supabase, profile.clinic_id, user.id)
      if (cancelled) return setLoading(false)

      chAppts = supabase.channel(`appts-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id, user.id))
        .subscribe()
      chRoster = supabase.channel(`roster-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "roster", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id, user.id))
        .subscribe()
      chStatus = supabase.channel(`status-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "doctor_daily_status", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id, user.id))
        .subscribe()
      chClinic = supabase.channel(`clinic-live-comp-${user.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "clinics", filter: `id=eq.${profile.clinic_id}` }, (payload: any) => {
          setClinicSettings({ is_transactional: payload.new.is_transactional !== false, require_booking_fee: payload.new.require_booking_fee !== false })
        })
        .subscribe()
      // 👇 Re-filter queue instantly when admin changes this compounder's assignments
      chAssignments = supabase.channel(`assignments-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "compounder_assignments", filter: `compounder_id=eq.${user.id}` }, () => loadAll(supabase, profile.clinic_id, user.id))
        .subscribe()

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
      if (clockInterval) clearInterval(clockInterval)
    }
  }, [])

  const toggleDoctorAttendance = async (doctorId: string) => {
    if (!clinicId) return
    setTogglingDoctorId(doctorId)
    const supabase = createClient()
    const currentStatus = dailyStatus[doctorId]
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`

    let newStatus: string
    if (currentStatus === 'arrived') newStatus = 'left'
    else newStatus = 'arrived'

    const { error } = await supabase.from("doctor_daily_status").upsert({
      clinic_id: clinicId,
      doctor_id: doctorId,
      date: todayStr,
      status: newStatus,
      updated_by: compounderUserId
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
    if (!/^[0-9]{10}$/.test(form.phone)) { toast.error("Please enter a valid 10-digit mobile number"); return }
    if (!form.patientName || !form.doctorId) { toast.error("Patient name and Doctor are required"); return }

    const supabase = createClient()
    const doc = doctors.find((d: any) => d.id === form.doctorId)
    const bookingApplicable = clinicSettings.is_transactional && clinicSettings.require_booking_fee

    const { error } = await supabase.from("appointments").insert({
      clinic_id: clinicId, doctor_id: form.doctorId, patient_name: form.patientName,
      patient_phone: form.phone, patient_alt_phone: form.altPhone || null,
      token_number: queue.length + 1, status: "waiting", appointment_time: new Date().toISOString(),
      booking_fee_paid: bookingApplicable ? form.payBooking : true,
      consultation_fee_paid: form.payConsult,
      booking_fee_amount: bookingApplicable ? 100 : 0,
      consultation_fee_amount: doc?.consultation_fee || 0
    })

    if (error) toast.error("Failed to add patient: " + error.message)
    else {
      const collected = (bookingApplicable && form.payBooking ? 100 : 0) + (form.payConsult ? (doc?.consultation_fee || 0) : 0)
      toast.success(`✅ ${form.patientName} added (Token #${queue.length + 1})${collected > 0 ? ` • ₹${collected} collected` : ""}`)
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
    const todayStr = `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}-${String(new Date().getDate()).padStart(2, "0")}`

    // 👇 Server-side guard 1: doctor must be physically present
    const { data: statusRow } = await supabase.from("doctor_daily_status")
      .select("status").eq("doctor_id", appt.doctor_id).eq("date", todayStr).single()
    if (statusRow?.status !== 'arrived') {
      toast.error("🚫 Doctor is not in chamber. Mark them 'Arrived' first.")
      loadAll(supabase, clinicId!, compounderUserId!)
      return
    }

    // 👇 Server-side guard 2: doctor must not already be consulting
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

  const updateStatus = async (apptId: string, newStatus: string) => {
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update({ status: newStatus }).eq("id", apptId)
    if (error) toast.error("Update failed")
    else { setQueue(prev => prev.filter(a => a.id !== apptId)); toast.success(`Patient marked as ${newStatus}`) }
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }

  const selectedDoctor = doctors.find((d: any) => d.id === form.doctorId)
  const bookingApplicable = clinicSettings.is_transactional && clinicSettings.require_booking_fee
  const collectedNow = (bookingApplicable && form.payBooking ? 100 : 0) + (form.payConsult ? (selectedDoctor?.consultation_fee || 0) : 0)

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

  if (loading) return <div className="flex h-screen items-center justify-center">Loading...</div>

  return (
    <div className="flex h-screen bg-slate-100">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 bg-slate-900 text-slate-100 flex flex-col transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}>
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h1 className="font-bold text-lg">DrClinic</h1>
            <p className="text-xs text-slate-400">Compounder Portal</p>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden text-slate-400 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 p-4">
          <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-purple-600 text-white"><Users className="h-5 w-5" /> Patient Queue</div>
        </nav>
        <div className="p-4 border-t border-slate-800">
          <Button variant="ghost" onClick={handleLogout} className="w-full justify-start text-slate-400 hover:text-white hover:bg-slate-800">
            <LogOut className="mr-2 h-4 w-4" /> Logout
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <header className="bg-white border-b border-slate-200 px-4 md:px-8 py-3 md:py-4 flex justify-between items-center sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="md:hidden text-slate-700 hover:text-purple-600"><Menu className="h-6 w-6" /></button>
            <h2 className="text-lg md:text-xl font-bold text-slate-900">Patient Queue</h2>
          </div>
          <Badge variant="secondary" className="text-sm px-3 py-1">{queue.length} Waiting</Badge>
        </header>

        <div className="p-4 md:p-8 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-6 md:gap-8">
          <Card className="lg:col-span-1 h-fit">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5 text-purple-600" /> Add Patient</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddPatient} className="space-y-4">
                <div><Label className="text-xs">Patient Name *</Label><Input value={form.patientName} onChange={e => setForm({ ...form, patientName: e.target.value })} required placeholder="Full Name" /></div>
                <div><Label className="text-xs">Mobile Number * (10-digit)</Label><Input type="tel" inputMode="numeric" maxLength={10} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, "") })} required placeholder="9876543210" /></div>
                <div><Label className="text-xs">Alternative Number (Optional)</Label><Input type="tel" inputMode="numeric" maxLength={10} value={form.altPhone} onChange={e => setForm({ ...form, altPhone: e.target.value.replace(/\D/g, "") })} placeholder="9876543210" /></div>
                <div>
                  <Label className="text-xs">Select Doctor *</Label>
                  <select value={form.doctorId} onChange={e => setForm({ ...form, doctorId: e.target.value })} required className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-500">
                    <option value="" disabled>Choose a doctor</option>
                    {doctors.map((doc: any) => {
                      const st = getDoctorStatus(doc.id)
                      const busy = busyDoctorIds.has(doc.id)
                      const docName = doc.name || "Doctor"
                      return <option key={doc.id} value={doc.id}>{docName} — {busy ? "🔴 In Consultation" : st.label} {busy ? "" : st.icon}{clinicSettings.is_transactional && doc.consultation_fee ? ` (₹${doc.consultation_fee})` : ""}</option>
                    })}
                  </select>
                </div>

                {clinicSettings.is_transactional && selectedDoctor && (
                  <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
                    <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                      <IndianRupee className="h-3 w-3 text-purple-600" /> Counter Payment (collected now)
                    </p>
                    {bookingApplicable && (
                      <label className="flex items-center justify-between p-2.5 bg-white rounded-md border border-slate-200 cursor-pointer">
                        <span className="text-xs font-medium text-slate-700">Booking Fee</span>
                        <span className="flex items-center gap-2">
                          <span className="text-xs font-bold text-slate-900">₹100</span>
                          <input type="checkbox" checked={form.payBooking} onChange={e => setForm({ ...form, payBooking: e.target.checked })} className="h-4 w-4 accent-purple-600" />
                        </span>
                      </label>
                    )}
                    <label className="flex items-center justify-between p-2.5 bg-white rounded-md border border-slate-200 cursor-pointer">
                      <span className="text-xs font-medium text-slate-700">Consultation Fee</span>
                      <span className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900">₹{selectedDoctor.consultation_fee || 0}</span>
                        <input type="checkbox" checked={form.payConsult} onChange={e => setForm({ ...form, payConsult: e.target.checked })} className="h-4 w-4 accent-purple-600" />
                      </span>
                    </label>
                    <div className="flex items-center justify-between pt-1 border-t border-slate-200">
                      <span className="text-xs font-semibold text-slate-600">Collected now</span>
                      <span className="text-sm font-bold text-purple-700">₹{collectedNow}</span>
                    </div>
                    {collectedNow === 0 && (
                      <p className="text-[10px] text-amber-600">
                        {bookingApplicable ? "Uncollected fees will appear as payment steps in the queue." : "Consultation fee will appear as a payment step in the queue."}
                      </p>
                    )}
                  </div>
                )}

                <Button type="submit" className="w-full bg-purple-600 hover:bg-purple-700"><UserPlus className="mr-2 h-4 w-4" /> Add to Queue</Button>
              </form>
            </CardContent>
          </Card>

          <div className="lg:col-span-2 space-y-6 md:space-y-8">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2"><Stethoscope className="h-5 w-5 text-purple-600" /> Doctor Attendance & Chamber</CardTitle>
                <p className="text-xs text-slate-500">Green = doctor physically present. Until you click "Mark Arrived", a doctor past their scheduled time shows as <strong className="text-red-600">Late — Not Arrived</strong>, and their patients cannot be called.</p>
              </CardHeader>
              <CardContent>
                {doctors.length === 0 ? <p className="text-center text-slate-500 py-6">No doctors assigned or available.</p> : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {doctors.map((doc: any) => {
                      const st = getDoctorStatus(doc.id)
                      const busy = busyDoctorIds.has(doc.id)
                      const manualStatus = dailyStatus[doc.id]
                      const isToggling = togglingDoctorId === doc.id
                      const isPresent = manualStatus === 'arrived'

                      const cardBg = busy ? 'bg-amber-50 border-amber-300'
                        : st.status === 'present' ? 'bg-green-50 border-green-200'
                        : st.status === 'late' ? 'bg-red-50 border-red-200'
                        : st.status === 'left' ? 'bg-slate-100 border-slate-300'
                        : st.status === 'expected' ? 'bg-amber-50 border-amber-200'
                        : 'bg-slate-50 border-slate-200'

                      const labelColor = busy ? 'text-amber-700'
                        : st.color === 'green' ? 'text-green-700'
                        : st.color === 'amber' ? 'text-amber-700'
                        : st.color === 'red' ? 'text-red-700'
                        : 'text-slate-500'

                      return (
                        <div key={doc.id} className={`p-4 rounded-lg border ${cardBg}`}>
                          <div className="flex items-start justify-between mb-2">
                            <div className="min-w-0 flex-1">
                              <p className="font-bold text-slate-900 truncate">{doc.name || "Doctor"}</p>
                              <p className="text-xs text-slate-500 truncate">{doc.specialty || 'General'}</p>
                            </div>
                            <span className="text-xl ml-2">{busy ? '🔒' : st.icon}</span>
                          </div>

                          <div className="flex items-center justify-between gap-2 mb-2">
                            <span className={`text-xs font-semibold ${labelColor}`}>
                              {busy ? 'In Consultation' : st.label}
                            </span>
                            {clinicSettings.is_transactional && <span className="text-xs font-semibold text-slate-500">₹{doc.consultation_fee || 0}</span>}
                          </div>

                          {st.status === 'late' && !busy && (
                            <div className="flex items-center gap-1 text-[10px] text-red-600 mb-2">
                              <AlertTriangle className="h-3 w-3" /> Doctor hasn't arrived yet
                            </div>
                          )}

                          <div className="pt-2 border-t border-slate-200/60 flex gap-1.5 items-center">
                            {!isPresent ? (
                              <Button
                                size="sm"
                                onClick={() => toggleDoctorAttendance(doc.id)}
                                disabled={isToggling}
                                className="flex-1 h-7 text-xs bg-green-600 hover:bg-green-700 text-white"
                              >
                                {isToggling ? <Loader2 className="h-3 w-3 animate-spin" /> : <><CheckCircle2 className="h-3 w-3 mr-1" /> Mark Arrived</>}
                              </Button>
                            ) : (
                              <Button
                                size="sm"
                                onClick={() => toggleDoctorAttendance(doc.id)}
                                disabled={isToggling}
                                className="flex-1 h-7 text-xs bg-red-600 hover:bg-red-700 text-white"
                              >
                                {isToggling ? <Loader2 className="h-3 w-3 animate-spin" /> : <><DoorOpen className="h-3 w-3 mr-1" /> Mark Left</>}
                              </Button>
                            )}
                            {manualStatus && (
                              <Badge className={`${manualStatus === 'arrived' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'} text-[10px]`}>
                                {manualStatus === 'arrived' ? '✅ Present' : '🚪 Left'}
                              </Badge>
                            )}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {inConsult.length > 0 && (
              <Card className="border-amber-200">
                <CardHeader className="py-3">
                  <CardTitle className="text-sm flex items-center gap-2 text-amber-700">
                    <Lock className="h-4 w-4" /> In Chamber Now ({inConsult.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="px-6 pb-4 space-y-2">
                  {inConsult.map((a: any) => (
                    <div key={a.id} className="flex items-center justify-between gap-2 text-sm bg-amber-50 rounded-lg border border-amber-200 p-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="font-semibold text-slate-900 truncate">{a.patient_name}</span>
                        <span className="text-xs text-slate-500 truncate">with {a.doctors?.name || "Doctor"}</span>
                      </div>
                      <Badge className="bg-amber-100 text-amber-700 flex-shrink-0">🩺 With Doctor</Badge>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2"><Clock className="h-5 w-5 text-blue-600" /> Waiting Queue</CardTitle>
                <Badge variant="secondary" className="text-base px-3 py-1">{queue.length} Patients</Badge>
              </CardHeader>
              <CardContent>
                {queue.length === 0 ? (
                  <div className="text-center py-10 text-slate-500">
                    <Users className="h-10 w-10 mx-auto mb-3 opacity-20" />
                    <p>No patients waiting right now.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {queue.map((appt: any, index: number) => {
                      const step = getPaymentStep(appt)
                      const doctorBusy = busyDoctorIds.has(appt.doctor_id)
                      const isNext = nextCallIdByDoctor[appt.doctor_id] === appt.id
                      // 👇 PRESENCE gate: doctor must be marked arrived
                      const doctorPresent = dailyStatus[appt.doctor_id] === 'arrived'
                      return (
                        <div key={appt.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-white border border-slate-200 rounded-lg hover:shadow-sm transition-shadow">
                          <div className="flex items-center gap-4 min-w-0">
                            <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center font-bold text-purple-700 text-lg flex-shrink-0">{index + 1}</div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-bold text-slate-900 truncate">{appt.patient_name}</p>
                                {appt.status === "booked" && <Badge className="bg-blue-100 text-blue-700 text-[10px] flex items-center gap-1"><Globe className="h-3 w-3" /> Online</Badge>}
                              </div>
                              <div className="flex items-center gap-3 text-xs text-slate-500 mt-1 flex-wrap">
                                <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {appt.patient_phone}</span>
                                {appt.patient_alt_phone && <span className="text-slate-400">(Alt: {appt.patient_alt_phone})</span>}
                                {appt.doctors?.name && <span className="flex items-center gap-1 text-purple-600 font-medium">🩺 {appt.doctors.name}</span>}
                              </div>
                              {clinicSettings.is_transactional && (
                                <div className="flex gap-1.5 mt-2 flex-wrap">
                                  {bookingApplicable && (
                                    <Badge className={appt.booking_fee_paid ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}>
                                      Booking ₹{appt.booking_fee_amount || 100}: {appt.booking_fee_paid ? "Paid" : "Due"}
                                    </Badge>
                                  )}
                                  {(appt.consultation_fee_amount || 0) > 0 && (
                                    <Badge className={appt.consultation_fee_paid ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}>
                                      Consult ₹{appt.consultation_fee_amount}: {appt.consultation_fee_paid ? "Paid" : "Due"}
                                    </Badge>
                                  )}
                                </div>
                              )}
                            </div>
                          </div>

                          <div className="flex gap-2 flex-shrink-0 flex-wrap items-center">
                            {step === "booking" && (
                              <Button size="sm" onClick={() => collectBookingFee(appt)} className="bg-amber-600 hover:bg-amber-700">
                                <IndianRupee className="mr-1 h-4 w-4" /> Collect Booking ₹{appt.booking_fee_amount || 100}
                              </Button>
                            )}
                            {step === "consult" && (
                              <Button size="sm" onClick={() => collectConsultFee(appt)} className="bg-amber-600 hover:bg-amber-700">
                                <IndianRupee className="mr-1 h-4 w-4" /> Collect Consult ₹{appt.consultation_fee_amount}
                              </Button>
                            )}
                            {step === "call" && (
                              !doctorPresent ? (
                                <Badge className="bg-red-50 text-red-600 border border-red-200 flex items-center gap-1">
                                  <Ban className="h-3 w-3" /> Doctor not in chamber
                                </Badge>
                              ) : doctorBusy ? (
                                <Badge className="bg-slate-100 text-slate-600 border border-slate-300 flex items-center gap-1">
                                  <Lock className="h-3 w-3" /> Doctor Busy — Waiting
                                </Badge>
                              ) : isNext ? (
                                <Button size="sm" variant="outline" onClick={() => callPatient(appt)} className="text-blue-600 border-blue-200 hover:bg-blue-50">
                                  Call
                                </Button>
                              ) : (
                                <Badge className="bg-blue-50 text-blue-700 border border-blue-200 flex items-center gap-1">
                                  <Hourglass className="h-3 w-3" /> In Queue — Waiting
                                </Badge>
                              )
                            )}
                            <Button size="sm" variant="destructive" onClick={() => updateStatus(appt.id, "cancelled")}>
                              <XCircle className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}