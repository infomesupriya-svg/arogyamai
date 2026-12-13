"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Calendar, Clock, Plus, Trash2, Stethoscope, Save, Loader2 } from "lucide-react"
import { toast } from "sonner"

interface RosterManagerProps {
  clinicId: string
}

export default function RosterManager({ clinicId }: RosterManagerProps) {
  const [doctors, setDoctors] = useState<any[]>([])
  const [rosters, setRosters] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  
  const [selectedDoctorId, setSelectedDoctorId] = useState("")
  const [selectedDate, setSelectedDate] = useState("")
  const [arrivalTime, setArrivalTime] = useState("")

  useEffect(() => {
    loadData()
  }, [clinicId])

  const loadData = async () => {
    setLoading(true)
    const supabase = createClient()
    const [docsRes, rosRes] = await Promise.all([
      supabase.from("doctors").select("id, name, specialty").eq("clinic_id", clinicId).eq("is_active", true).order("name"),
      supabase.from("roster").select("*").eq("clinic_id", clinicId).order("date", { ascending: true })
    ])
    if (docsRes.data) setDoctors(docsRes.data)
    if (rosRes.data) setRosters(rosRes.data)
    setLoading(false)
  }

  const handleAddShift = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedDoctorId || !selectedDate || !arrivalTime) {
      toast.error("Please fill all fields")
      return
    }

    setSaving(true)
    const supabase = createClient()
    
    // Upsert: Update if exists for this doctor+date, else insert
    const { error } = await supabase.from("roster").upsert({
      clinic_id: clinicId,
      doctor_id: selectedDoctorId,
      date: selectedDate,
      start_time: arrivalTime // Only arrival time now
    }, { onConflict: 'clinic_id,doctor_id,date' })

    if (error) toast.error("Failed to save roster: " + error.message)
    else {
      toast.success("Shift scheduled successfully")
      setSelectedDoctorId("")
      setSelectedDate("")
      setArrivalTime("")
      loadData()
    }
    setSaving(false)
  }

  const handleDeleteShift = async (rosterId: string) => {
    if (!confirm("Remove this shift from the roster?")) return
    const supabase = createClient()
    const { error } = await supabase.from("roster").delete().eq("id", rosterId)
    if (error) toast.error("Failed to delete shift")
    else {
      toast.success("Shift removed")
      loadData()
    }
  }

  const formatDate = (dateStr: string) => {
    if (!dateStr) return ""
    const date = new Date(dateStr)
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
  }

  const formatTime = (timeStr: string) => {
    if (!timeStr) return ""
    const [hours, minutes] = timeStr.split(':')
    const h = parseInt(hours, 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const h12 = h % 12 || 12
    return `${h12}:${minutes} ${ampm}`
  }

  if (loading) return <div className="flex items-center justify-center py-12 text-slate-500"><Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading roster...</div>

  return (
    <div className="space-y-6">
      {/* Add Shift Card */}
      <Card className="border-purple-100 shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2 text-slate-800">
            <Calendar className="h-5 w-5 text-purple-600" /> Schedule a Shift
          </CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleAddShift} className="grid grid-cols-1 md:grid-cols-4 gap-4 items-end">
            <div className="md:col-span-1">
              <Label className="text-xs font-medium text-slate-600 mb-1.5 block">Doctor</Label>
              <select 
                value={selectedDoctorId} 
                onChange={e => setSelectedDoctorId(e.target.value)}
                className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent"
              >
                <option value="">Select Doctor</option>
                {doctors.map(doc => (
                  <option key={doc.id} value={doc.id}>
                    {doc.name} {doc.specialty ? `(${doc.specialty})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <div className="md:col-span-1">
              <Label className="text-xs font-medium text-slate-600 mb-1.5 block">Date</Label>
              <Input 
                type="date" 
                value={selectedDate} 
                onChange={e => setSelectedDate(e.target.value)}
                className="border-slate-200 focus:ring-purple-500"
              />
            </div>
            <div className="md:col-span-1">
              <Label className="text-xs font-medium text-slate-600 mb-1.5 block">Arrival Time</Label>
              <Input 
                type="time" 
                value={arrivalTime} 
                onChange={e => setArrivalTime(e.target.value)}
                className="border-slate-200 focus:ring-purple-500"
              />
            </div>
            <div className="md:col-span-1">
              <Button 
                type="submit" 
                disabled={saving}
                className="w-full bg-purple-600 hover:bg-purple-700 text-white"
              >
                {saving ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Plus className="h-4 w-4 mr-2" />}
                Add Shift
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Roster List */}
      <Card className="shadow-sm">
        <CardHeader className="pb-3">
          <CardTitle className="text-lg flex items-center gap-2 text-slate-800">
            <Clock className="h-5 w-5 text-blue-600" /> Upcoming Shifts ({rosters.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {rosters.length === 0 ? (
            <div className="text-center py-12 text-slate-400">
              <Calendar className="h-12 w-12 mx-auto mb-3 opacity-20" />
              <p className="text-sm">No shifts scheduled yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {rosters.map((roster: any) => {
                const doctor = doctors.find((d: any) => d.id === roster.doctor_id)
                return (
                  <div key={roster.id} className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-100 hover:shadow-sm transition-shadow">
                    <div className="flex items-center gap-4 flex-1">
                      <div className="h-10 w-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 flex-shrink-0">
                        <Stethoscope className="h-5 w-5" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-semibold text-slate-900 text-sm truncate">
                          {doctor?.name || "Unknown Doctor"}
                        </p>
                        <p className="text-xs text-slate-500 truncate">
                          {doctor?.specialty || "General"}
                        </p>
                      </div>
                    </div>
                    
                    <div className="flex items-center gap-6 md:gap-10">
                      <div className="text-center">
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Date</p>
                        <p className="text-sm font-medium text-slate-700">{formatDate(roster.date)}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">Arrives</p>
                        <p className="text-sm font-bold text-purple-700">{formatTime(roster.start_time)}</p>
                      </div>
                      <Button 
                        variant="ghost" 
                        size="sm" 
                        onClick={() => handleDeleteShift(roster.id)}
                        className="text-red-500 hover:text-red-700 hover:bg-red-50"
                      >
                        <Trash2 className="h-4 w-4" />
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
  )
}