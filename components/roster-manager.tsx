"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Calendar, Clock, ChevronLeft, ChevronRight, Stethoscope, Loader2, X, Check, Copy, CheckSquare } from "lucide-react"
import { toast } from "sonner"

interface RosterManagerProps {
  clinicId: string
}

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
const DAY_SHORT = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"]

const formatDateStr = (date: Date) => {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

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
  const [editingCell, setEditingCell] = useState<{ doctorId: string; date: string; dayIndex: number; currentTime: string } | null>(null)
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
        .gte("date", formatDateStr(weekStart))
        .lte("date", formatDateStr(weekEnd))
    ])
    if (docsRes.data) setDoctors(docsRes.data)
    if (rosRes.data) setRosters(rosRes.data)
    setLoading(false)
  }

  const getRosterForCell = (doctorId: string, date: string) => {
    return rosters.find((r: any) => r.doctor_id === doctorId && formatDateStr(new Date(r.date)) === date)
  }

  const handleCellClick = (doctorId: string, date: string, dayIndex: number) => {
    const existing = getRosterForCell(doctorId, date)
    setEditingCell({ doctorId, date, dayIndex, currentTime: existing?.start_time || "" })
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

  const selectAllDays = () => {
    const allDays = new Set([0, 1, 2, 3, 4, 5, 6].filter(i => i !== editingCell?.dayIndex))
    setCopyToDays(allDays)
  }

  const clearAllDays = () => {
    setCopyToDays(new Set())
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
        const dateStr = formatDateStr(targetDate)
        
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

  const isToday = (date: Date) => date.toDateString() === new Date().toDateString()
  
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
      <Card>
        <CardContent className="p-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <Button variant="outline" size="sm" onClick={() => navigateWeek(-1)}><ChevronLeft className="h-4 w-4" /></Button>
              <div className="text-center">
                <h3 className="font-bold text-[var(--text-primary)]">{weekLabel}</h3>
                <p className="text-xs text-slate-500">Weekly Doctor Schedule</p>
              </div>
              <Button variant="outline" size="sm" onClick={() => navigateWeek(1)}><ChevronRight className="h-4 w-4" /></Button>
            </div>
            <Button variant="outline" size="sm" onClick={goToCurrentWeek}><Calendar className="h-4 w-4 mr-1" /> This Week</Button>
          </div>
        </CardContent>
      </Card>

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px]">
            <thead>
              <tr className="bg-[var(--bg-subtle)] border-b border-[var(--border-default)]">
                <th className="p-3 text-left text-xs font-semibold text-slate-600 w-48 sticky left-0 bg-[var(--bg-subtle)] z-10">Doctor</th>
                {DAYS.map((day, idx) => {
                  const date = new Date(weekStart)
                  date.setDate(date.getDate() + idx)
                  const today = isToday(date)
                  return (
                    <th key={day} className={`p-3 text-center text-xs font-semibold ${today ? 'text-purple-700 bg-purple-50' : 'text-slate-600'}`}>
                      <div>{DAY_SHORT[idx]}</div>
                      <div className={`text-[10px] font-normal mt-0.5 ${today ? 'text-purple-600' : 'text-[var(--text-tertiary)]'}`}>{date.getDate()}/{date.getMonth() + 1}</div>
                    </th>
                  )
                })}
              </tr>
            </thead>
            <tbody>
              {doctors.length === 0 ? (
                <tr><td colSpan={8} className="p-8 text-center text-slate-500"><Stethoscope className="h-8 w-8 mx-auto mb-2 opacity-30" />No active doctors in this clinic.</td></tr>
              ) : (
                doctors.map((doctor: any) => (
                  <tr key={doctor.id} className="border-b border-[var(--border-subtle)] hover:bg-[var(--bg-subtle)]/50">
                    <td className="p-3 sticky left-0 bg-[var(--bg-surface)] z-10">
                      <div className="flex items-center gap-2">
                        <div className="h-8 w-8 rounded-full bg-blue-100 flex items-center justify-center text-blue-700 flex-shrink-0"><Stethoscope className="h-4 w-4" /></div>
                        <div className="min-w-0"><p className="font-semibold text-[var(--text-primary)] text-sm truncate">{doctor.name}</p><p className="text-[10px] text-slate-500 truncate">{doctor.specialty || "General"}</p></div>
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
                            <div className="flex flex-col gap-1 p-2 bg-[var(--bg-surface)] rounded-lg shadow-lg border-2 border-purple-300">
                              <Input type="time" value={editTime} onChange={e => setEditTime(e.target.value)} className="h-8 text-sm" autoFocus />
                              
                              <button type="button" onClick={() => setShowCopyOptions(!showCopyOptions)} className="flex items-center justify-center gap-1 text-xs text-blue-600 hover:text-blue-800 py-1 font-medium">
                                <Copy className="h-3 w-3" />
                                {showCopyOptions ? "Hide copy options" : "Copy to other days"}
                              </button>

                              {showCopyOptions && (
                                <div className="border-t border-[var(--border-default)] pt-2 space-y-2">
                                  <div className="flex items-center justify-between">
                                    <p className="text-[10px] font-semibold text-slate-600">Select days to copy:</p>
                                    <div className="flex gap-1">
                                      <button type="button" onClick={selectAllDays} className="text-[9px] text-blue-600 hover:underline">All</button>
                                      <button type="button" onClick={clearAllDays} className="text-[9px] text-slate-500 hover:underline">Clear</button>
                                    </div>
                                  </div>
                                  <div className="grid grid-cols-7 gap-1">
                                    {DAYS.map((day, dayIdx) => {
                                      const isCurrentDay = dayIdx === editingCell.dayIndex
                                      const isSelected = copyToDays.has(dayIdx)
                                      return (
                                        <button
                                          key={day}
                                          type="button"
                                          onClick={() => !isCurrentDay && toggleCopyDay(dayIdx)}
                                          disabled={isCurrentDay}
                                          className={`text-[9px] py-1.5 rounded font-medium transition-all ${
                                            isCurrentDay
                                              ? 'bg-[var(--bg-page)] text-[var(--text-tertiary)] cursor-not-allowed opacity-50'
                                              : isSelected
                                              ? 'bg-blue-600 text-white shadow-sm'
                                              : 'bg-[var(--bg-subtle)] text-slate-600 hover:bg-[var(--bg-page)] border border-[var(--border-default)]'
                                          }`}
                                        >
                                          {DAY_SHORT[dayIdx]}
                                        </button>
                                      )
                                    })}
                                  </div>
                                  {copyToDays.size > 0 && (
                                    <div className="flex items-center gap-1 text-[10px] text-blue-600 font-medium">
                                      <CheckSquare className="h-3 w-3" />
                                      Will copy to {copyToDays.size} day{copyToDays.size > 1 ? 's' : ''}
                                    </div>
                                  )}
                                </div>
                              )}

                              <div className="flex gap-1 justify-center pt-1">
                                <button onClick={handleSaveCell} disabled={saving === cellKey} className="h-7 px-3 rounded bg-green-600 text-white flex items-center justify-center hover:bg-green-700 disabled:opacity-50 text-xs gap-1 font-medium">
                                  {saving === cellKey ? <Loader2 className="h-3 w-3 animate-spin" /> : <Check className="h-3 w-3" />}Save
                                </button>
                                <button onClick={() => { setEditingCell(null); setShowCopyOptions(false); setCopyToDays(new Set()) }} className="h-7 px-3 rounded bg-slate-300 text-white flex items-center justify-center hover:bg-slate-400 text-xs gap-1 font-medium">
                                  <X className="h-3 w-3" />Cancel
                                </button>
                              </div>
                              {roster && <button onClick={() => handleDeleteCell(roster.id)} className="text-[10px] text-red-600 hover:underline mt-1">Remove existing shift</button>}
                            </div>
                          ) : roster ? (
                            <button onClick={() => handleCellClick(doctor.id, dateStr, idx)} className={`w-full h-full min-h-[48px] rounded-md border-2 flex flex-col items-center justify-center transition-all hover:shadow-sm ${today ? 'border-purple-300 bg-purple-100' : 'border-green-200 bg-green-50 hover:bg-green-100'}`}>
                              <Clock className={`h-3 w-3 ${today ? 'text-purple-600' : 'text-green-600'}`} />
                              <span className={`text-xs font-bold ${today ? 'text-purple-700' : 'text-green-700'}`}>{formatTime(roster.start_time)}</span>
                            </button>
                          ) : (
                            <button onClick={() => handleCellClick(doctor.id, dateStr, idx)} className={`w-full h-full min-h-[48px] rounded-md border-2 border-dashed flex items-center justify-center transition-all ${today ? 'border-purple-300 hover:bg-purple-50' : 'border-[var(--border-default)] hover:bg-[var(--bg-page)] hover:border-slate-300'}`}>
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

      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600">
        <div className="flex items-center gap-1.5"><div className="w-4 h-4 rounded border-2 border-dashed border-[var(--border-default)]"></div><span>No shift</span></div>
        <div className="flex items-center gap-1.5"><div className="w-4 h-4 rounded border-2 border-green-200 bg-green-50"></div><span>Scheduled</span></div>
        <div className="flex items-center gap-1.5"><div className="w-4 h-4 rounded border-2 border-purple-300 bg-purple-50"></div><span>Today</span></div>
      </div>
    </div>
  )
}