"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Calendar, Clock, ChevronLeft, ChevronRight, Stethoscope, Save, Loader2, X, Check, Copy } from "lucide-react"
import { toast } from "sonner"

interface RosterManagerProps {
  clinicId: string
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

export default function RosterManager({ clinicId }: RosterManagerProps) {
  const [doctors, setDoctors] = useState<any[]>([])
  const [rosters, setRosters] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState<string | null>(null)
  const [weekStart, setWeekStart] = useState<Date>(() => {
    const d = new Date()
    d.setDate(d.getDate() - d.getDay())
    d.setHours(0, 0, 0, 0)
    return d
  })
  const [editingCell, setEditingCell] = useState<{ doctorId: string; date: string; dayIndex: number } | null>(null)
  const [editTime, setEditTime] = useState("")
  const [copyToDays, setCopyToDays] = useState<Set<number>>(new Set())
  const [showCopyOptions, setShowCopyOptions] = useState(false)

  useEffect(() => {
    loadData()
  }, [clinicId, weekStart])

  const loadData = async () => {
    setLoading(true)
    const supabase = createClient()
    const weekEnd = new Date(weekStart)
    weekEnd.setDate(weekEnd.getDate() + 6)

    const [docsRes, rosRes] = await Promise.all([
      supabase.from("doctors").select("id, name, specialty").eq("clinic_id", clinicId).eq("is_active", true).order("name"),
      supabase.from("roster").select("*").eq("clinic_id", clinicId)
        .gte("date", weekStart.toISOString().split("T")[0])
        .lte("date", weekEnd.toISOString().split("T")[0])
    ])
    if (docsRes.data) setDoctors(docsRes.data)
    if (rosRes.data) setRosters(rosRes.data)
    setLoading(false)
  }

  const getRosterForCell = (doctorId: string, date: string) => {
    return rosters.find((r: any) => r.doctor_id === doctorId && r.date === date)
  }

  const handleCellClick = (doctorId: string, date: string, dayIndex: number) => {
    const existing = getRosterForCell(doctorId, date)
    setEditingCell({ doctorId, date, dayIndex })
    setEditTime(existing?.start_time || "")
    setCopyToDays(new Set())
    setShowCopyOptions(false)
  }

  const toggleCopyDay = (dayIndex: number) => {
    setCopyToDays(prev => {
      const next = new Set(prev)
      if (next.has(dayIndex)) next.delete(dayIndex)
      else next.add(dayIndex)
      return next
    })
  }

  const handleSaveCell = async () => {
    if (!editingCell || !editTime) {
      setEditingCell(null)
      return
    }

    setSaving(`${editingCell.doctorId}-${editingCell.date}`)
    const supabase = createClient()

    // Save the main cell
    const { error } = await supabase.from("roster").upsert({
      clinic_id: clinicId,
      doctor_id: editingCell.doctorId,
      date: editingCell.date,
      start_time: editTime
    }, { onConflict: 'clinic_id,doctor_id,date' })

    if (error) {
      toast.error("Failed to save: " + error.message)
      setSaving(null)
      return
    }

    // Copy to selected days if any
    if (copyToDays.size > 0) {
      const copies = []
      for (const dayIdx of copyToDays) {
        const targetDate = new Date(weekStart)
        targetDate.setDate(targetDate.getDate() + dayIdx)
        const dateStr = targetDate.toISOString().split("T")[0]
        
        copies.push(supabase.from("roster").upsert({
          clinic_id: clinicId,
          doctor_id: editingCell.doctorId,
          date: dateStr,
          start_time: editTime
        }, { onConflict: 'clinic_id,doctor_id,date' }))
      }
      
      const results = await Promise.all(copies)
      const hasError = results.some(r => r.error)
      if (hasError) toast.warning("Some copies failed to save")
    }

    toast.success("Shift saved" + (copyToDays.size > 0 ? ` + copied to ${copyToDays.size} day(s)` : ""))
    setSaving(null)
    setEditingCell(null)
    setCopyToDays(new Set())
    setShowCopyOptions(false)
    loadData()
  }

  const handleDeleteCell = async (rosterId: string) => {
    if (!confirm("Remove this shift?")) return
    const supabase = createClient()
    const { error } = await supabase.from("roster").delete().eq("id", rosterId)
    if (error) toast.error("Failed to delete")
    else {
      toast.success("Shift removed")
      setEditingCell(null)
      loadData()
    }
  }

  const navigateWeek = (direction: number) => {
    const newWeek = new Date(weekStart)
    newWeek.setDate(newWeek.getDate() + (direction * 7))
    setWeekStart(newWeek)
  }

  const goToCurrentWeek = () => {
    const d = new Date()
    d.setDate(d.getDate() - d.getDay())
    d.setHours(0, 0, 0, 0)
    setWeekStart(d)
  }

  const formatDateStr = (date: Date) => {
    return date.toISOString().split("T")[0]
  }

  const isToday = (date: Date) => {
    const today = new Date()
    return date.toDateString() === today.toDateString()
  }

  const formatTime = (timeStr: string) => {
    if (!timeStr) return ""
    const [hours, minutes] = timeStr.split(':')
    const h = parseInt(hours, 10)
    const ampm = h >= 12 ? 'PM' : 'AM'
    const h12 = h % 12 || 12
    return `${h12}:${minutes} ${ampm}`
  }

  const weekEnd = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 6)

  const weekLabel = `${weekStart.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} - ${weekEnd.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`

  if (loading) return <div className="flex items-center justify-center py-12 text-slate-500"><Loader2 className="h-6 w-6 animate-spin mr-2" /> Loading roster...</div>

  return (
    <div className="space-y-4">
      {/* Header with week navigation */}
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => navigateWeek(-1)}>
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="text-center">
                <h3 className="font-bold text-slate-900">{weekLabel}</h3>
                <p className="text-xs text-slate-500">Weekly Doctor Schedule</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => navigateWeek(1)}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
            <Button variant="outline" size="sm" onClick={goToCurrentWeek}>
              <Calendar className="h-4 w-4 mr-1" /> This Week
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Visual Weekly Grid */}
      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200">
                <th className="p-3 text-left text-xs font-semibold text-slate-600 w-48 sticky left-0 bg-slate-50 z-10">Doctor</th>
                {DAYS.map((day, idx) => {
                  const date = new Date(weekStart)
                  date.setDate(date.getDate() + idx)
                  const today = isToday(date)
                  return (
                    <th key={day} className={`p-3 text-center text-xs font-semibold ${today ? 'text-purple-700 bg-purple-50' : 'text-slate-600'}`}>
                      <div>{DAY_SHORT[idx]}</div>
                      <div className={`text-[10px] font-normal mt-0.5 ${today ? 'text-purple-600' : 'text-slate-400'}`}>
                        {date.getDate()}/{date.getMonth() + 1}
                      </div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {doctors.length === 0 ? (
                <tr>
                  <td colSpan={8} className="p-8 text-center text-slate-500">
                    <Stethoscope className="h-8 w-8 mx-auto mb-2 opacity-30" />
                    No active doctors in this clinic.
                  </td>
                </tr>
              ) : (
                doctors.map((doctor: any) => (
                  <tr key={doctor.id} className="border-b border-slate-100 hover:bg-slate-50/50">
                    <td className="p-3 sticky left-0 bg-white z-10">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 flex-shrink-0">
                          <Stethoscope className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 text-sm truncate">{doctor.name}</p>
                          <p className="text-[10px] text-slate-500 truncate">{doctor.specialty || "General"}</p>
                        </div>
                      </div>
                    </td>
                    {DAYS.map((_, idx) => {
                      const date = new Date(weekStart)
                      date.setDate(date.getDate() + idx)
                      const dateStr = formatDateStr(date)
                      const roster = getRosterForCell(doctor.id, dateStr)
                      const today = isToday(date)
                      const cellKey = `${doctor.id}-${dateStr}`
                      const isEditing = editingCell?.doctorId === doctor.id && editingCell?.date === dateStr

                      return (
                        <td key={dateStr} className={`p-1 text-center ${today ? 'bg-purple-50/30' : ''}`}>
                          {isEditing ? (
                            <div className="flex flex-col gap-1 p-1 bg-white rounded-lg shadow-lg border border-slate-200">
                              <Input
                                type="time"
                                value={editTime}
                                onChange={e => setEditTime(e.target.value)}
                                className="h-7 text-xs"
                                autoFocus
                              />
                              
                              {/* Copy to other days toggle */}
                              <button
                                type="button"
                                onClick={() => setShowCopyOptions(!showCopyOptions)}
                                className="flex items-center justify-center gap-1 text-[10px] text-blue-600 hover:text-blue-800 py-1"
                              >
                                <Copy className="h-3 w-3" />
                                {showCopyOptions ? "Hide copy options" : "Copy to other days"}
                              </button>

                              {showCopyOptions && (
                                <div className="border-t border-slate-100 pt-1">
                                  <p className="text-[10px] text-slate-500 mb-1">Select days to copy:</p>
                                  <div className="grid grid-cols-7 gap-0.5">
                                    {DAYS.map((day, dayIdx) => (
                                      <button
                                        key={day}
                                        type="button"
                                        onClick={() => toggleCopyDay(dayIdx)}
                                        disabled={dayIdx === editingCell.dayIndex}
                                        className={`text-[9px] py-1 rounded ${
                                          dayIdx === editingCell.dayIndex
                                            ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                                            : copyToDays.has(dayIdx)
                                            ? 'bg-blue-600 text-white'
                                            : 'bg-slate-50 text-slate-600 hover:bg-slate-100'
                                        }`}
                                      >
                                        {DAY_SHORT[dayIdx]}
                                      </button>
                                    ))}
                                  </div>
                                  {copyToDays.size > 0 && (
                                    <p className="text-[10px] text-blue-600 mt-1">
                                      Will copy to {copyToDays.size} day(s)
                                    </p>
                                  )}
                                </div>
                              )}

                              <div className="flex gap-1 justify-center pt-1">
                                <button
                                  onClick={handleSaveCell}
                                  disabled={saving === cellKey}
                                  className="h-7 px-3 rounded bg-green-600 text-white flex items-center justify-center hover:bg-green-700 disabled:opacity-50 text-xs gap-1"
                                >
                                  {saving === cellKey ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}
                                  Save
                                </button>
                                <button
                                  onClick={() => { setEditingCell(null); setShowCopyOptions(false); setCopyToDays(new Set()) }}
                                  className="h-7 px-3 rounded bg-slate-300 text-white flex items-center justify-center hover:bg-slate-400 text-xs gap-1"
                                >
                                  <X className="h-3 w-3" />
                                  Cancel
                                </button>
                              </div>
                              {roster && (
                                <button
                                  onClick={() => handleDeleteCell(roster.id)}
                                  className="text-[10px] text-red-600 hover:underline mt-1"
                                >
                                  Remove existing shift
                                </button>
                              )}
                            </div>
                          ) : roster ? (
                            <button
                              onClick={() => handleCellClick(doctor.id, dateStr, idx)}
                              className={`w-full h-full min-h-[48px] rounded-md border-2 flex flex-col items-center justify-center transition-all hover:shadow-sm ${today ? 'border-purple-300 bg-purple-100' : 'border-green-200 bg-green-50 hover:bg-green-100'}`}
                            >
                              <Clock className={`h-3 w-3 ${today ? 'text-purple-600' : 'text-green-600'}`} />
                              <span className={`text-xs font-bold ${today ? 'text-purple-700' : 'text-green-700'}`}>
                                {formatTime(roster.start_time)}
                              </span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleCellClick(doctor.id, dateStr, idx)}
                              className={`w-full h-full min-h-[48px] rounded-md border-2 border-dashed flex items-center justify-center transition-all ${today ? 'border-purple-300 hover:bg-purple-50' : 'border-slate-200 hover:bg-slate-100 hover:border-slate-300'}`}
                            >
                              <span className="text-slate-300 text-lg">+</span>
                            </button>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded border-2 border-dashed border-slate-200"></div>
          <span>No shift</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded border-2 border-green-200 bg-green-50"></div>
          <span>Scheduled</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-4 h-4 rounded border-2 border-purple-300 bg-purple-50"></div>
          <span>Today</span>
        </div>
      </div>
    </div>
  )
}