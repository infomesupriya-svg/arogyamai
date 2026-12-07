"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { LogOut, UserPlus, Users, Phone, XCircle, Clock, Stethoscope } from "lucide-react"
import { toast } from "sonner"

export default function CompounderDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [doctors, setDoctors] = useState<any[]>([])
  const [rosters, setRosters] = useState<any[]>([])
  const [queue, setQueue] = useState<any[]>([])
  const [nowTime, setNowTime] = useState<Date | null>(null)

  const [form, setForm] = useState({
    patientName: "",
    phone: "",
    altPhone: "",
    doctorId: ""
  })

  // 👇 Restored: doctor availability from roster + current time
  const getDoctorStatus = (doctorId: string) => {
    if (!nowTime) return { status: 'off-duty', label: 'Loading...', color: 'slate', icon: '⚪' }
    const todayStr = `${nowTime.getFullYear()}-${String(nowTime.getMonth() + 1).padStart(2, "0")}-${String(nowTime.getDate()).padStart(2, "0")}`
    const todayRoster = rosters.find(r => r.doctor_id === doctorId && r.date === todayStr)
    if (!todayRoster) return { status: 'off-duty', label: 'Off Duty Today', color: 'slate', icon: '⚪' }

    const nowMins = nowTime.getHours() * 60 + nowTime.getMinutes()
    const [sh, sm] = todayRoster.start_time.split(':').map(Number)
    const [eh, em] = todayRoster.end_time.split(':').map(Number)
    const startMins = sh * 60 + sm
    const endMins = eh * 60 + em

    if (nowMins < startMins) return { status: 'upcoming', label: `Arrives ${todayRoster.start_time.slice(0, 5)}`, color: 'amber', icon: '🟡' }
    if (nowMins <= endMins) return { status: 'in-chamber', label: 'In Chamber Now', color: 'green', icon: '🟢' }
    return { status: 'ended', label: 'Shift Ended', color: 'red', icon: '🔴' }
  }

  const loadAll = async (supabase: any, cId: string) => {
    const [docsRes, rosRes, apptsRes] = await Promise.all([
      supabase.from("doctors").select("id, name, specialty").eq("clinic_id", cId).eq("is_active", true).order("name"),
      supabase.from("roster").select("doctor_id, date, start_time, end_time").eq("clinic_id", cId),
      supabase.from("appointments").select("*").eq("clinic_id", cId).eq("status", "waiting").order("created_at", { ascending: true })
    ])
    if (docsRes.data) setDoctors(docsRes.data)
    if (rosRes.data) setRosters(rosRes.data)
    if (apptsRes.data) setQueue(apptsRes.data)
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let chAppts: any = null
    let chRoster: any = null
    let clockInterval: any = null

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return

      const { data: profile } = await supabase.from("profiles")
        .select("clinic_id, role")
        .eq("id", user.id).single()

      if (!profile || profile.role !== "compounder") { router.replace("/login"); return }

      setClinicId(profile.clinic_id)
      setNowTime(new Date())
      await loadAll(supabase, profile.clinic_id)
      if (cancelled) return setLoading(false)

      // Live queue updates
      chAppts = supabase.channel(`appts-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id))
        .subscribe()
      // Live roster updates (status colors refresh)
      chRoster = supabase.channel(`roster-live-comp-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "roster", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadAll(supabase, profile.clinic_id))
        .subscribe()

      // Refresh status every 30s
      clockInterval = setInterval(() => setNowTime(new Date()), 30000)
      setLoading(false)
    }
    setup()
    return () => {
      cancelled = true
      if (chAppts) supabase.removeChannel(chAppts)
      if (chRoster) supabase.removeChannel(chRoster)
      if (clockInterval) clearInterval(clockInterval)
    }
  }, [])

  const handleAddPatient = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!clinicId) return

    if (!/^[0-9]{10}$/.test(form.phone)) { toast.error("Please enter a valid 10-digit mobile number"); return }
    if (!form.patientName || !form.doctorId) { toast.error("Patient name and Doctor are required"); return }

    const supabase = createClient()
    const nextToken = queue.length + 1

    const { error } = await supabase.from("appointments").insert({
      clinic_id: clinicId,
      doctor_id: form.doctorId,
      patient_name: form.patientName,
      patient_phone: form.phone,
      patient_alt_phone: form.altPhone || null,
      token_number: nextToken,
      status: "waiting"
    })

    if (error) toast.error("Failed to add patient: " + error.message)
    else {
      toast.success(`✅ ${form.patientName} added (Token #${nextToken})`)
      setForm({ patientName: "", phone: "", altPhone: "", doctorId: "" })
      loadAll(supabase, clinicId)
    }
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

  if (loading) return <div className="flex h-screen items-center justify-center">Loading...</div>

  return (
    <div className="flex h-screen bg-slate-100">
      {/* Sidebar */}
      <aside className="w-64 bg-slate-900 text-slate-100 flex flex-col">
        <div className="p-6 border-b border-slate-800">
          <h1 className="font-bold text-lg">DrClinic</h1>
          <p className="text-xs text-slate-400">Compounder Portal</p>
        </div>
        <nav className="flex-1 p-4">
          <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-purple-600 text-white">
            <Users className="h-5 w-5" /> Patient Queue
          </div>
        </nav>
        <div className="p-4 border-t border-slate-800">
          <Button variant="ghost" onClick={handleLogout} className="w-full justify-start text-slate-400 hover:text-white hover:bg-slate-800">
            <LogOut className="mr-2 h-4 w-4" /> Logout
          </Button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 overflow-y-auto p-8">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-3 gap-8">

          {/* Add Patient Form */}
          <Card className="lg:col-span-1 h-fit">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <UserPlus className="h-5 w-5 text-purple-600" /> Add Patient
              </CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleAddPatient} className="space-y-4">
                <div>
                  <Label className="text-xs">Patient Name *</Label>
                  <Input value={form.patientName} onChange={e => setForm({ ...form, patientName: e.target.value })} required placeholder="Full Name" />
                </div>
                <div>
                  <Label className="text-xs">Mobile Number * (10-digit)</Label>
                  <Input type="tel" inputMode="numeric" maxLength={10} value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value.replace(/\D/g, "") })} required placeholder="9876543210" />
                </div>
                <div>
                  <Label className="text-xs">Alternative Number (Optional)</Label>
                  <Input type="tel" inputMode="numeric" maxLength={10} value={form.altPhone} onChange={e => setForm({ ...form, altPhone: e.target.value.replace(/\D/g, "") })} placeholder="9876543210" />
                </div>

                {/* Doctor dropdown now shows live status text */}
                <div>
                  <Label className="text-xs">Select Doctor *</Label>
                  <select
                    value={form.doctorId}
                    onChange={e => setForm({ ...form, doctorId: e.target.value })}
                    required
                    className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                  >
                    <option value="" disabled>Choose a doctor</option>
                    {doctors.map(doc => {
                      const st = getDoctorStatus(doc.id)
                      return (
                        <option key={doc.id} value={doc.id}>
                          {doc.name} — {st.label} {st.icon}
                        </option>
                      )
                    })}
                  </select>
                </div>

                <Button type="submit" className="w-full bg-purple-600 hover:bg-purple-700">
                  <UserPlus className="mr-2 h-4 w-4" /> Add to Queue
                </Button>
              </form>
            </CardContent>
          </Card>

          {/* Right column: Chamber Status + Queue */}
          <div className="lg:col-span-2 space-y-8">

            {/* 👇 RESTORED: Live Chamber Status */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Stethoscope className="h-5 w-5 text-purple-600" /> Live Chamber Status
                </CardTitle>
                <p className="text-xs text-slate-500">Doctor availability based on today's roster. Updates every 30s.</p>
              </CardHeader>
              <CardContent>
                {doctors.length === 0 ? (
                  <p className="text-center text-slate-500 py-6">No doctors in the clinic.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {doctors.map(doc => {
                      const st = getDoctorStatus(doc.id)
                      return (
                        <div key={doc.id} className={`p-4 rounded-lg border ${st.status === 'in-chamber' ? 'bg-green-50 border-green-200' : st.status === 'upcoming' ? 'bg-amber-50 border-amber-200' : st.status === 'ended' ? 'bg-red-50 border-red-200' : 'bg-slate-50 border-slate-200'}`}>
                          <div className="flex items-start justify-between mb-2">
                            <div>
                              <p className="font-bold text-slate-900">{doc.name}</p>
                              <p className="text-xs text-slate-500">{doc.specialty || 'General'}</p>
                            </div>
                            <span className="text-xl">{st.icon}</span>
                          </div>
                          <span className={`text-xs font-semibold ${st.color === 'green' ? 'text-green-700' : st.color === 'amber' ? 'text-amber-700' : st.color === 'red' ? 'text-red-700' : 'text-slate-500'}`}>
                            {st.label}
                          </span>
                        </div>
                      )
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Waiting Queue */}
            <Card>
              <CardHeader className="flex flex-row items-center justify-between">
                <CardTitle className="flex items-center gap-2">
                  <Clock className="h-5 w-5 text-blue-600" /> Waiting Queue
                </CardTitle>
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
                    {queue.map((appt, index) => (
                      <div key={appt.id} className="flex items-center justify-between p-4 bg-white border border-slate-200 rounded-lg hover:shadow-sm transition-shadow">
                        <div className="flex items-center gap-4">
                          <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center font-bold text-purple-700 text-lg">{index + 1}</div>
                          <div>
                            <p className="font-bold text-slate-900">{appt.patient_name}</p>
                            <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                              <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {appt.patient_phone}</span>
                              {appt.patient_alt_phone && <span className="text-slate-400">(Alt: {appt.patient_alt_phone})</span>}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => updateStatus(appt.id, "in_consultation")} className="text-blue-600 border-blue-200 hover:bg-blue-50">Call</Button>
                          <Button size="sm" variant="destructive" onClick={() => updateStatus(appt.id, "cancelled")}><XCircle className="h-4 w-4" /></Button>
                        </div>
                      </div>
                    ))}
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