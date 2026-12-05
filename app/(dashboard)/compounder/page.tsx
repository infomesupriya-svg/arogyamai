"use client"

import { useState, useEffect, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { LogOut, UserPlus, Play, CheckCircle, XCircle, Clock, Loader2, AlertTriangle, IndianRupee, RefreshCw } from "lucide-react"
import { toast } from "sonner"

export default function CompounderDashboard() {
  const router = useRouter()
  const [patientName, setPatientName] = useState("")
  const [currentTime, setCurrentTime] = useState("")
  const [appointments, setAppointments] = useState<any[]>([])
  const [doctors, setDoctors] = useState<any[]>([])
  const [selectedDoctor, setSelectedDoctor] = useState("")
  const [doctorFee, setDoctorFee] = useState(0)
  const [bookingAmount, setBookingAmount] = useState(0)
  const [bookingPaid, setBookingPaid] = useState(false)
  const [loading, setLoading] = useState(false)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [emergency, setEmergency] = useState(false)
  const [requireBooking, setRequireBooking] = useState(true)

  // Live Chamber Status State
  const [rosters, setRosters] = useState<any[]>([])
  const [nowTime, setNowTime] = useState<Date | null>(null)

  const inlineBookingRef = useRef<HTMLInputElement | null>(null)

    useEffect(() => {
    setCurrentTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }))
    setNowTime(new Date())
  }, [])

  const loadAppointments = async (supabase: any, cId: string) => {
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const { data, error } = await supabase
      .from("appointments")
      .select("*, doctors(name, consultation_fee)")
      .eq("clinic_id", cId)
      .in("status", ["pending_payment", "checked_in", "in_consultation", "completed"])
      .gte("created_at", today.toISOString())
      .order("created_at", { ascending: true })
    if (!error && data) setAppointments(data)
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let ch1: any = null
    let ch2: any = null
    let clockInterval: any = null

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data: profile } = await supabase.from("profiles").select("clinic_id, role").eq("id", user.id).single()
      if (!profile?.clinic_id || cancelled) return
      if (!["compounder", "admin"].includes(profile.role)) { router.replace("/login"); return }
      setClinicId(profile.clinic_id)
      await loadAppointments(supabase, profile.clinic_id)

      const { data: clinic } = await supabase.from("clinics").select("emergency_mode, require_booking_fee").eq("id", profile.clinic_id).single()
      if (clinic) {
        setEmergency(!!clinic.emergency_mode)
        setRequireBooking(clinic.require_booking_fee !== false)
      }

      const { data: docs } = await supabase.from("doctors").select("id, name, specialty, consultation_fee").eq("clinic_id", profile.clinic_id).eq("is_active", true).order("name")
      if (docs && docs.length) {
        setDoctors(docs)
        setSelectedDoctor(docs[0].id)
        setDoctorFee(docs[0].consultation_fee || 0)
      }

      const { data: ros } = await supabase.from("roster").select("doctor_id, date, start_time, end_time").eq("clinic_id", profile.clinic_id)
      if (ros) setRosters(ros)

      if (cancelled) return

      ch1 = supabase.channel(`appointments-live-compounder-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAppointments(supabase, profile.clinic_id))
        .subscribe()
      ch2 = supabase.channel(`clinic-live-compounder-${user.id}`)
        .on("postgres_changes", { event: "UPDATE", schema: "public", table: "clinics", filter: `id=eq.${profile.clinic_id}` }, (payload: any) => {
          setEmergency(!!payload.new.emergency_mode)
          setRequireBooking(payload.new.require_booking_fee !== false)
        })
        .subscribe()

      clockInterval = setInterval(() => setNowTime(new Date()), 30000)
    }

    setup()
    return () => {
      cancelled = true
      if (ch1) supabase.removeChannel(ch1)
      if (ch2) supabase.removeChannel(ch2)
      if (clockInterval) clearInterval(clockInterval)
    }
  }, [])

    const getDoctorStatus = (doctorId: string) => {
    if (!nowTime) return { status: 'off-duty', label: 'Loading...', icon: '⚪' }
    // ... rest of the function stays the same
    const todayStr = `${nowTime.getFullYear()}-${String(nowTime.getMonth() + 1).padStart(2, "0")}-${String(nowTime.getDate()).padStart(2, "0")}`
    const todayRoster = rosters.find(r => r.doctor_id === doctorId && r.date === todayStr)
    if (!todayRoster) return { status: 'off-duty', label: 'Off Duty', icon: '⚪' }
    const nowMins = nowTime.getHours() * 60 + nowTime.getMinutes()
    const [sh, sm] = todayRoster.start_time.split(':').map(Number)
    const [eh, em] = todayRoster.end_time.split(':').map(Number)
    const startMins = sh * 60 + sm
    const endMins = eh * 60 + em
    if (nowMins < startMins) return { status: 'upcoming', label: `Arrives ${todayRoster.start_time.slice(0, 5)}`, icon: '🟡' }
    if (nowMins <= endMins) return { status: 'in-chamber', label: 'In Chamber', icon: '🟢' }
    return { status: 'ended', label: 'Shift Ended', icon: '🔴' }
  }

  const handleDoctorChange = (docId: string) => {
    setSelectedDoctor(docId)
    const doc = doctors.find(d => d.id === docId)
    setDoctorFee(doc?.consultation_fee || 0)
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
    router.refresh()
  }

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!patientName.trim() || !clinicId || !selectedDoctor || emergency) return

    setLoading(true)
    const supabase = createClient()
    const today = new Date()
    today.setHours(0, 0, 0, 0)
    const { data: todayAppointments } = await supabase
      .from("appointments")
      .select("token_number")
      .eq("clinic_id", clinicId)
      .gte("created_at", today.toISOString())
      .order("token_number", { ascending: false })
      .limit(1)

    let nextToken = 1
    if (todayAppointments && todayAppointments.length > 0) nextToken = todayAppointments[0].token_number + 1

    const effectiveBooking = requireBooking ? bookingAmount : 0
    const hasBookingAmount = effectiveBooking > 0
    const isBookingPaid = hasBookingAmount ? bookingPaid : true
    const finalStatus = (hasBookingAmount && !isBookingPaid) ? "pending_payment" : "checked_in"

    const { error } = await supabase.from("appointments").insert([{
      clinic_id: clinicId,
      patient_name: patientName,
      status: finalStatus,
      token_number: nextToken,
      appointment_time: new Date().toISOString(),
      doctor_id: selectedDoctor,
      booking_amount: effectiveBooking,
      doctor_fee: doctorFee,
      booking_paid: isBookingPaid,
      fee_paid: false,
      booking_refunded: false,
    }])

    if (error) toast.error("Error: " + error.message)
    else {
      toast.success("Patient added successfully")
      setPatientName("")
      setBookingAmount(0)
      setBookingPaid(false)
      if (clinicId) loadAppointments(supabase, clinicId)
    }
    setLoading(false)
  }

  const updateStatus = async (id: string, updates: any) => {
    const supabase = createClient()
    const { error } = await supabase.from("appointments").update(updates).eq("id", id)
    if (error) toast.error("Update failed: " + error.message)
    else {
      toast.success("Updated successfully")
      if (clinicId) loadAppointments(supabase, clinicId)
    }
  }

  const handleSetBooking = (aptId: string) => {
    const val = Number(inlineBookingRef.current?.value || 0)
    if (val > 0) {
      updateStatus(aptId, { booking_amount: val, booking_paid: false })
      if (inlineBookingRef.current) inlineBookingRef.current.value = ""
    } else {
      toast.error("Enter a valid booking amount")
    }
  }

  const pendingList = appointments.filter(a => a.status === "pending_payment")
  const activeList = appointments.filter(a => a.status !== "pending_payment")
  const waitingCount = activeList.filter(a => a.status === "checked_in").length

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center sticky top-0 z-10">
        <div className="flex items-center gap-2">
          <div className="h-8 w-8 rounded-lg bg-emerald-600 flex items-center justify-center text-white font-bold">D</div>
          <h1 className="text-xl font-bold text-slate-900">DrClinic <span className="text-slate-400 font-normal">| Compounder Portal</span></h1>
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout} className="text-red-500 hover:text-red-600 hover:bg-red-50">
          <LogOut className="mr-2 h-4 w-4" /> Logout
        </Button>
      </header>

      <main className="p-8 max-w-7xl mx-auto space-y-8">
        {emergency && (
          <Card className="border-red-300 bg-red-50">
            <CardContent className="flex items-center justify-center gap-3 py-4">
              <AlertTriangle className="h-6 w-6 text-red-600 animate-pulse" />
              <p className="font-bold text-red-700">EMERGENCY MODE — queue paused by clinic admin</p>
            </CardContent>
          </Card>
        )}

        <div className="flex justify-between items-end">
          <div>
            <h2 className="text-2xl font-bold text-slate-900">Live Queue & Payments</h2>
            <p className="text-slate-500">
              {requireBooking
                ? "Booking Mode ON — collect booking amount first, then fee, then call next."
                : "Simple Mode ON — collect fee only, then call next."}
            </p>
          </div>
          <div className="flex items-center gap-2 text-sm text-slate-500 bg-white px-4 py-2 rounded-lg border border-slate-200">
            <Clock className="h-4 w-4" /><span>Current Time: {currentTime}</span>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="space-y-6">
            <Card className={emergency ? "border-red-200 opacity-60" : "border-emerald-200"}>
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-emerald-700"><UserPlus className="h-5 w-5" /> Add Walk-in Patient</CardTitle>
                <CardDescription>{emergency ? "Disabled during emergency." : "Select doctor and add patient."}</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleAddPatient} className="space-y-4">
                  <select
                    value={selectedDoctor}
                    onChange={(e) => handleDoctorChange(e.target.value)}
                    disabled={emergency}
                    className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  >
                    {doctors.map(d => (
                      <option key={d.id} value={d.id}>
                        {getDoctorStatus(d.id).icon} {d.name} — {getDoctorStatus(d.id).label} (₹{d.consultation_fee})
                      </option>
                    ))}
                  </select>

                  <Input placeholder="Enter patient name..." value={patientName} onChange={(e) => setPatientName(e.target.value)} required disabled={emergency} />

                  {requireBooking && (
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-xs font-medium text-slate-600">Booking Amount (₹)</label>
                        <Input type="number" value={bookingAmount} onChange={(e) => setBookingAmount(Number(e.target.value))} disabled={emergency} placeholder="0" />
                      </div>
                      <div className="flex items-end pb-2">
                        <label className="flex items-center gap-2 text-sm text-slate-700 cursor-pointer">
                          <input type="checkbox" checked={bookingPaid} onChange={(e) => setBookingPaid(e.target.checked)} disabled={emergency || bookingAmount === 0} className="h-4 w-4" />
                          Paid & Confirmed
                        </label>
                      </div>
                    </div>
                  )}

                  <Button type="submit" className="w-full bg-emerald-600 hover:bg-emerald-700" disabled={loading || emergency || !selectedDoctor}>
                    {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : "Add Patient"}
                  </Button>
                </form>
              </CardContent>
            </Card>
            <Card>
              <CardHeader><CardTitle>Queue Stats</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Waiting (Active)</span>
                  <Badge variant="secondary" className="text-lg px-3 py-1">{waitingCount}</Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">Pending Confirmation</span>
                  <Badge variant="outline" className="text-lg px-3 py-1 text-amber-600 border-amber-200">{pendingList.length}</Badge>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-slate-500">With Doctor</span>
                  <Badge variant="outline" className="text-lg px-3 py-1 text-orange-600 border-orange-200">{activeList.filter(a => a.status === "in_consultation").length}</Badge>
                </div>
              </CardContent>
            </Card>
          </div>

          <div className="lg:col-span-2 space-y-6">
            {pendingList.length > 0 && (
              <Card className="border-amber-200 bg-amber-50/50">
                <CardHeader className="pb-3">
                  <CardTitle className="text-base text-amber-700 flex items-center gap-2"><Clock className="h-4 w-4" /> Pending Booking Confirmations</CardTitle>
                  <CardDescription>Collect booking amount to move to active queue.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {pendingList.map(apt => (
                    <div key={apt.id} className="flex items-center justify-between p-4 bg-white rounded-lg border border-amber-200">
                      <div>
                        <p className="font-bold text-slate-900">{apt.patient_name}</p>
                        <p className="text-xs text-slate-500">Dr. {apt.doctors?.name} • Booking: ₹{apt.booking_amount}</p>
                      </div>
                      <Button size="sm" className="bg-amber-600 hover:bg-amber-700" onClick={() => updateStatus(apt.id, { status: 'checked_in', booking_paid: true })}>
                        <CheckCircle className="mr-2 h-4 w-4" /> Confirm & Add to Queue
                      </Button>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle>Active Queue</CardTitle>
                <CardDescription>
                  {requireBooking ? "Strict flow: Pay Booking → Collect Fee → Call Next." : "Simple flow: Collect Fee → Call Next."}
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                {activeList.length === 0 ? (
                  <p className="text-center text-slate-400 text-sm py-8">No active patients.</p>
                ) : (
                  activeList.map(apt => {
                    const isWithDoctor = apt.status === "in_consultation"
                    const isCompleted = apt.status === "completed"
                    const checkedInList = activeList.filter(a => a.status === "checked_in")
                    const isNext = !isWithDoctor && !isCompleted && checkedInList.length > 0 && checkedInList[0].id === apt.id

                    return (
                      <div key={apt.id} className={`flex flex-col md:flex-row md:items-center justify-between p-4 rounded-lg border gap-4 ${isWithDoctor ? 'bg-orange-50 border-orange-200' : isNext ? 'bg-emerald-50 border-emerald-200' : 'bg-white border-slate-200'}`}>
                        <div className="flex items-center gap-4 flex-1">
                          <div className={`h-12 w-12 rounded-full flex items-center justify-center font-bold text-lg ${isWithDoctor ? 'bg-orange-200 text-orange-700' : isNext ? 'bg-emerald-200 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                            A-{apt.token_number}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-bold text-slate-900 text-lg">{apt.patient_name}</p>
                            <p className="text-sm text-slate-500">
                              Dr. {apt.doctors?.name} • Fee: ₹{apt.doctor_fee} 
                              {apt.doctor_id && <span className="ml-2 font-medium">{getDoctorStatus(apt.doctor_id).icon} {getDoctorStatus(apt.doctor_id).label}</span>}
                            </p>

                            {requireBooking && apt.booking_amount === 0 && !apt.fee_paid && !isWithDoctor && !isCompleted && (
                              <div className="flex items-center gap-2 mt-2">
                                <Input
                                  ref={inlineBookingRef}
                                  type="number"
                                  placeholder="Set booking ₹"
                                  className="w-28 h-8 text-xs"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault()
                                      handleSetBooking(apt.id)
                                    }
                                  }}
                                />
                                <Button size="sm" variant="outline" className="h-8 text-xs" onClick={() => handleSetBooking(apt.id)}>Set</Button>
                              </div>
                            )}

                            <div className="flex gap-2 mt-1 flex-wrap">
                              {requireBooking && apt.booking_amount > 0 && (
                                <Badge variant={apt.booking_paid ? "default" : "outline"} className={apt.booking_paid ? (apt.booking_refunded ? "bg-green-100 text-green-700 hover:bg-green-100" : "bg-blue-100 text-blue-700 hover:bg-blue-100") : "text-amber-600 border-amber-200"}>
                                  {apt.booking_refunded ? "Booking Refunded" : apt.booking_paid ? `Booking Paid ₹${apt.booking_amount}` : `Booking Pending ₹${apt.booking_amount}`}
                                </Badge>
                              )}
                              <Badge variant={apt.fee_paid ? "default" : "outline"} className={apt.fee_paid ? "bg-green-100 text-green-700 hover:bg-green-100" : "text-amber-600 border-amber-200"}>
                                {apt.fee_paid ? "Fee Paid" : "Fee Pending"}
                              </Badge>
                            </div>
                          </div>
                        </div>

                        <div className="flex gap-2 flex-wrap">
                          {isWithDoctor ? (
                            <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100">With Doctor 🩺</Badge>
                          ) : isCompleted ? (
                            <>
                              {apt.booking_amount > 0 && !apt.booking_refunded && (
                                <Button size="sm" variant="outline" className="text-green-600 border-green-200 hover:bg-green-50" onClick={() => updateStatus(apt.id, { booking_refunded: true })}>
                                  <RefreshCw className="mr-2 h-4 w-4" /> Refund ₹{apt.booking_amount}
                                </Button>
                              )}
                              <Button variant="ghost" size="sm" className="text-slate-500" disabled>Completed</Button>
                            </>
                          ) : (
                            <>
                              {requireBooking && apt.booking_amount > 0 && !apt.booking_paid && (
                                <Button size="sm" className="bg-blue-600 hover:bg-blue-700" onClick={() => updateStatus(apt.id, { booking_paid: true })}>
                                  <IndianRupee className="mr-2 h-4 w-4" /> Pay Booking ₹{apt.booking_amount}
                                </Button>
                              )}

                              {(!requireBooking || apt.booking_paid) && !apt.fee_paid && (
                                <Button size="sm" className="bg-amber-600 hover:bg-amber-700" onClick={() => updateStatus(apt.id, { fee_paid: true })}>
                                  <IndianRupee className="mr-2 h-4 w-4" /> Collect Fee ₹{apt.doctor_fee}
                                </Button>
                              )}

                              {apt.fee_paid && (!requireBooking || apt.booking_paid) && isNext && (
                                <Button size="sm" className="bg-emerald-600 hover:bg-emerald-700" onClick={() => updateStatus(apt.id, { status: 'in_consultation' })}>
                                  <Play className="mr-2 h-4 w-4" /> Call Next
                                </Button>
                              )}

                              <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => updateStatus(apt.id, { status: 'cancelled' })}>
                                <XCircle className="mr-2 h-4 w-4" /> Cancel
                              </Button>
                            </>
                          )}
                        </div>
                      </div>
                    )
                  })
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  )
}