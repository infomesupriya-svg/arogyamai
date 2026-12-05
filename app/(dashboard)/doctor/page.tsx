"use client"
import { toast } from "sonner"
import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Textarea } from "@/components/ui/textarea"
import { LogOut, Users, CheckCircle, Loader2, Clock, X, FileText, UserX, Stethoscope } from "lucide-react"

// Safe date formatter - runs only in browser
const formatTime = (iso: string) => {
  try {
    return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  } catch {
    return ""
  }
}

export default function DoctorDashboard() {
  const router = useRouter()
  const [waiting, setWaiting] = useState<any[]>([])
  const [completed, setCompleted] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [doctorId, setDoctorId] = useState<string | null>(null)
  const [doctorName, setDoctorName] = useState("")
  const [doctorSpecialty, setDoctorSpecialty] = useState("")
  const [selectedPatient, setSelectedPatient] = useState<any | null>(null)
  const [notes, setNotes] = useState("")
  const [saving, setSaving] = useState(false)
  const [debug, setDebug] = useState("")
  const [dutyShift, setDutyShift] = useState("")

  const loadData = async (supabase: any, cId: string, docId: string) => {
    const { data, error } = await supabase
      .from("appointments")
      .select("*")
      .eq("clinic_id", cId)
      .eq("doctor_id", docId)
      .order("created_at", { ascending: true })

    if (!error && data) {
      const today = new Date()
      today.setHours(0, 0, 0, 0)
      const todays = data.filter((a: any) => new Date(a.created_at) >= today)
      setWaiting(todays.filter((a: any) => a.status === 'checked_in' || a.status === 'booked' || a.status === 'in_consultation'))
      setCompleted(todays.filter((a: any) => a.status === 'completed'))
    }
    setLoading(false)
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let channel: any = null

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return

      const { data: profile } = await supabase.from("profiles").select("clinic_id, role").eq("id", user.id).single()
      if (!profile?.clinic_id || cancelled) return
      if (!["doctor", "admin"].includes(profile.role)) { router.replace("/login"); return }

      const { data: docRow } = await supabase.from("doctors").select("id, name, specialty").eq("user_id", user.id).maybeSingle()
      if (!docRow) {
        setDebug("⚠️ No doctor record is linked to your login yet. Ask the admin to link you in the doctors table.")
        setLoading(false)
        return
      }
      setDoctorId(docRow.id)
      setDoctorName(docRow.name)
      setDoctorSpecialty(docRow.specialty || "")

      const dd = new Date()
      const todayStr = `${dd.getFullYear()}-${String(dd.getMonth() + 1).padStart(2, "0")}-${String(dd.getDate()).padStart(2, "0")}`
      const { data: myRoster } = await supabase.from("roster").select("start_time, end_time").eq("doctor_id", docRow.id).eq("date", todayStr).maybeSingle()
      setDutyShift(myRoster ? `On duty today: ${String(myRoster.start_time).slice(0, 5)} – ${String(myRoster.end_time).slice(0, 5)}` : "No roster slot today — clinic default policy applies.")

      await loadData(supabase, profile.clinic_id, docRow.id)
      if (cancelled) return

      channel = supabase.channel(`appointments-live-doctor-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "appointments", filter: `clinic_id=eq.${profile.clinic_id}` }, () => loadData(supabase, profile.clinic_id, docRow.id))
        .subscribe()
    }

    setup()
    return () => {
      cancelled = true
      if (channel) supabase.removeChannel(channel)
    }
  }, [])

  const openConsultation = (apt: any) => { setSelectedPatient(apt); setNotes(apt.notes || "") }
  const closeConsultation = () => { setSelectedPatient(null); setNotes("") }

  const handleFinish = async (newStatus: string) => {
    if (!selectedPatient) return
    setSaving(true)
    const supabase = createClient()
    const { error } = await supabase
      .from("appointments")
      .update({ status: newStatus, notes: notes, doctor_id: doctorId })
      .eq("id", selectedPatient.id)
    if (error) toast.error("Error: " + error.message)
    else closeConsultation()
    setSaving(false)
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
    router.refresh()
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 px-8 py-4 flex justify-between items-center sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="h-8 w-8 rounded-lg bg-blue-600 flex items-center justify-center text-white font-bold">D</div>
          <h1 className="text-xl font-bold text-slate-900">DrClinic <span className="text-slate-400 font-normal">| Doctor Portal</span></h1>
          {doctorName && (
            <Badge className="bg-blue-100 text-blue-700 hover:bg-blue-100 ml-2">
              <Stethoscope className="mr-1 h-3 w-3" /> {doctorName}{doctorSpecialty ? ` • ${doctorSpecialty}` : ""}
            </Badge>
          )}
        </div>
        <Button variant="outline" size="sm" onClick={handleLogout} className="text-red-500 hover:text-red-600 hover:bg-red-50">
          <LogOut className="mr-2 h-4 w-4" /> Logout
        </Button>
      </header>

      <main className="p-8 max-w-7xl mx-auto space-y-8">
        {debug && (
          <Card className="border-amber-300 bg-amber-50">
            <CardContent className="py-4 text-amber-800 text-sm font-medium">{debug}</CardContent>
          </Card>
        )}

        <div>
          <h2 className="text-2xl font-bold text-slate-900">My Patient Queue</h2>
          <p className="text-slate-500">Only your patients, {doctorName || "Doctor"} — click one to consult.</p>
          {dutyShift && <Badge variant="outline" className="mt-2 border-blue-200 text-blue-700">🕒 {dutyShift}</Badge>}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">My Waiting Room</CardTitle>
              <Users className="h-4 w-4 text-blue-500" />
            </CardHeader>
            <CardContent><div className="text-3xl font-bold text-blue-600">{waiting.length}</div></CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium text-slate-500">My Completed Today</CardTitle>
              <CheckCircle className="h-4 w-4 text-green-500" />
            </CardHeader>
            <CardContent><div className="text-3xl font-bold text-green-600">{completed.length}</div></CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader><CardTitle>My Live Queue</CardTitle></CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex justify-center py-10"><Loader2 className="h-8 w-8 animate-spin text-slate-400" /></div>
            ) : waiting.length === 0 ? (
              <p className="text-center text-slate-500 py-10">No patients waiting for you right now.</p>
            ) : (
              <div className="space-y-3">
                {waiting.map((apt, index) => (
                  <div key={apt.id} onClick={() => openConsultation(apt)}
                    className={`flex items-center justify-between p-4 rounded-lg border cursor-pointer transition-all hover:shadow-md hover:scale-[1.01] ${index === 0 ? 'bg-blue-50 border-blue-200' : 'bg-white border-slate-200'}`}>
                    <div className="flex items-center gap-4">
                      <div className={`h-12 w-12 rounded-full flex items-center justify-center font-bold text-lg ${index === 0 ? 'bg-blue-200 text-blue-700' : 'bg-slate-100 text-slate-600'}`}>
                        A-{apt.token_number}
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 text-lg">{apt.patient_name}</p>
                        <p className="text-sm text-slate-500 flex items-center gap-2">
                          <Clock className="h-3 w-3" /> {formatTime(apt.appointment_time)}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {apt.status === 'in_consultation' ? (
                        <Badge className="bg-orange-100 text-orange-700 hover:bg-orange-100">In Consultation 🩺</Badge>
                      ) : (
                        <Badge className="bg-green-100 text-green-700 hover:bg-green-100">Waiting</Badge>
                      )}
                      <FileText className="h-4 w-4 text-slate-400" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {completed.length > 0 && (
          <Card className="opacity-80">
            <CardHeader><CardTitle className="text-slate-500">My Completed Today</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-3">
                {completed.map((apt) => (
                  <div key={apt.id} className="flex items-center justify-between p-4 rounded-lg border bg-slate-50 border-slate-200">
                    <div className="flex items-center gap-4">
                      <div className="h-10 w-10 rounded-full bg-green-100 flex items-center justify-center font-bold text-green-700"><CheckCircle className="h-5 w-5" /></div>
                      <div>
                        <p className="font-medium text-slate-700 line-through">{apt.patient_name}</p>
                        <p className="text-xs text-slate-400">Token A-{apt.token_number}</p>
                        {apt.notes && <p className="text-xs text-slate-500 mt-1">📝 {apt.notes}</p>}
                      </div>
                    </div>
                    <Badge variant="outline" className="text-green-600 border-green-200">Completed</Badge>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </main>

      {selectedPatient && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div className="absolute inset-0 bg-black/40" onClick={closeConsultation} />
          <div className="relative w-full max-w-md bg-white h-full shadow-2xl p-6 overflow-y-auto">
            <div className="flex justify-between items-start mb-6">
              <div>
                <h3 className="text-2xl font-bold text-slate-900">{selectedPatient.patient_name}</h3>
                <p className="text-sm text-slate-500">Token A-{selectedPatient.token_number} • {formatTime(selectedPatient.appointment_time)}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={closeConsultation}><X className="h-5 w-5" /></Button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="text-sm font-medium text-slate-700 mb-2 block">Consultation Notes / Prescription</label>
                <Textarea value={notes} onChange={(e) => setNotes(e.target.value)}
                  placeholder={"Fever since 2 days...\nPrescription: Paracetamol 500mg, 1-0-1 for 3 days..."}
                  rows={10} className="resize-none" />
              </div>
              <div className="space-y-2 pt-4 border-t">
                <Button className="w-full bg-green-600 hover:bg-green-700" onClick={() => handleFinish('completed')} disabled={saving}>
                  {saving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <CheckCircle className="mr-2 h-4 w-4" />} Save Notes & Complete
                </Button>
                <Button variant="outline" className="w-full text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => handleFinish('no show')} disabled={saving}>
                  <UserX className="mr-2 h-4 w-4" /> Mark as No-Show
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}