"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { CalendarDays, Trash2, Save, Clock } from "lucide-react"

const fmt = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export default function RosterManager({ clinicId }: { clinicId: string }) {
  const [doctors, setDoctors] = useState<any[]>([])
  const [rows, setRows] = useState<any[]>([])
  const [doctorId, setDoctorId] = useState("")
  const [weekdays, setWeekdays] = useState<number[]>([1, 2, 3, 4, 5]) // Mon-Fri default
  const [startTime, setStartTime] = useState("18:00")
  const [endTime, setEndTime] = useState("21:00")
  const [slotMins, setSlotMins] = useState(10)
  const [busy, setBusy] = useState(false)

  const load = async () => {
    const supabase = createClient()
    const end = new Date()
    end.setDate(end.getDate() + 30) // Show next 30 days
    const { data } = await supabase
      .from("roster")
      .select("id, date, start_time, end_time, doctor_id, doctors(name)")
      .eq("clinic_id", clinicId)
      .gte("date", fmt(new Date()))
      .lte("date", fmt(end))
      .order("date")
      .order("start_time")
    setRows(data || [])
  }

  useEffect(() => {
    const supabase = createClient()
    supabase.from("doctors").select("id, name").eq("clinic_id", clinicId).eq("is_active", true).order("name")
      .then(({ data }) => {
        if (data) {
          setDoctors(data)
          if (data.length) setDoctorId((cur) => cur || data[0].id)
        }
      })
    load()
  }, [clinicId])

  const toggleDay = (d: number) => setWeekdays(w => (w.includes(d) ? w.filter(x => x !== d) : [...w, d]))

  const publishSchedule = async () => {
    if (!doctorId) return
    setBusy(true)
    const supabase = createClient()
    
    // Generate dates for the next 30 days based on selected weekdays
    const dates: string[] = []
    const today = new Date()
    for (let i = 0; i < 30; i++) {
      const d = new Date(today)
      d.setDate(today.getDate() + i)
      if (weekdays.includes(d.getDay())) {
        dates.push(fmt(d))
      }
    }

    if (!dates.length) { alert("Select at least one day."); setBusy(false); return }

    // Check for existing to avoid duplicates
    const { data: existing } = await supabase.from("roster").select("date").eq("clinic_id", clinicId).eq("doctor_id", doctorId).in("date", dates)
    const taken = new Set((existing || []).map((e: any) => e.date))
    const newDates = dates.filter(d => !taken.has(d))

    if (!newDates.length) { 
      alert("Schedule already exists for these days in the next 30 days.")
      setBusy(false)
      return 
    }

    const payload = newDates.map(d => ({
      clinic_id: clinicId, doctor_id: doctorId, date: d,
      start_time: startTime, end_time: endTime, slot_duration_minutes: slotMins,
    }))
    
    const { error } = await supabase.from("roster").insert(payload)
    if (error) alert("Error: " + error.message)
    else { 
      alert(`✅ Schedule saved for ${payload.length} days.`)
      await load() 
    }
    setBusy(false)
  }

  const remove = async (id: string) => {
    const supabase = createClient()
    const { error } = await supabase.from("roster").delete().eq("id", id)
    if (error) alert("Error: " + error.message)
    else load()
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* SCHEDULE FORM */}
      <Card className="lg:col-span-1 h-fit">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><CalendarDays className="h-5 w-5 text-purple-600" /> Weekly Schedule</CardTitle>
          <CardDescription>Pick days and times. We'll auto-generate the next 30 days.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="text-xs font-medium text-slate-600">Doctor</label>
            <select value={doctorId} onChange={e => setDoctorId(e.target.value)} className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white mt-1">
              {doctors.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-medium text-slate-600">Start Time</label>
              <input type="time" value={startTime} onChange={e => setStartTime(e.target.value)} className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white mt-1" />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-600">End Time</label>
              <input type="time" value={endTime} onChange={e => setEndTime(e.target.value)} className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white mt-1" />
            </div>
          </div>

          <div>
            <label className="text-xs font-medium text-slate-600 mb-2 block">Select Days</label>
            <div className="flex flex-wrap gap-2">
              {DAY_LABELS.map((label, idx) => (
                <button key={label} type="button" onClick={() => toggleDay(idx)}
                  className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-all ${weekdays.includes(idx) ? "bg-purple-600 text-white border-purple-600" : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"}`}>
                  {label}
                </button>
              ))}
            </div>
          </div>

          <Button onClick={publishSchedule} disabled={busy} className="w-full bg-purple-600 hover:bg-purple-700">
            <Save className="mr-2 h-4 w-4" /> {busy ? "Saving..." : "Save Weekly Schedule"}
          </Button>
        </CardContent>
      </Card>

      {/* UPCOMING SCHEDULE LIST */}
      <Card className="lg:col-span-2">
        <CardHeader>
          <CardTitle className="flex items-center gap-2"><Clock className="h-5 w-5 text-purple-600" /> Upcoming Schedule (Next 30 Days)</CardTitle>
          <CardDescription>Click the trash icon to remove a specific day (e.g., for a holiday).</CardDescription>
        </CardHeader>
        <CardContent>
          {rows.length === 0 ? (
            <p className="text-sm text-slate-400 text-center py-8">No upcoming shifts scheduled.</p>
          ) : (
            <div className="space-y-2 max-h-[500px] overflow-y-auto pr-2">
              {rows.map(r => (
                <div key={r.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100 hover:bg-slate-100 transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="h-10 w-10 rounded-lg bg-white border border-slate-200 flex flex-col items-center justify-center">
                      <span className="text-[10px] text-slate-500 uppercase font-bold">{new Date(r.date + "T00:00:00").toLocaleDateString([], { month: 'short' })}</span>
                      <span className="text-sm font-bold text-slate-900">{new Date(r.date + "T00:00:00").getDate()}</span>
                    </div>
                    <div>
                      <p className="font-medium text-slate-800 text-sm">{r.doctors?.name}</p>
                      <p className="text-xs text-slate-500">{new Date(r.date + "T00:00:00").toLocaleDateString([], { weekday: 'long' })} • {String(r.start_time).slice(0, 5)}–{String(r.end_time).slice(0, 5)}</p>
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" className="text-red-500 hover:text-red-600 hover:bg-red-50" onClick={() => remove(r.id)}>
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}