"use client"

import { useState, useEffect, useMemo } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Save, ChevronLeft, ChevronRight, Calendar, Copy, Search, AlertTriangle, Stethoscope, X, Clock } from "lucide-react"
import { toast } from "sonner"

interface RosterManagerProps {
  clinicId: string
}

type DayKey = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun"

const DAYS: { key: DayKey; label: string; jsDay: number }[] = [
  { key: "mon", label: "Mon", jsDay: 1 },
  { key: "tue", label: "Tue", jsDay: 2 },
  { key: "wed", label: "Wed", jsDay: 3 },
  { key: "thu", label: "Thu", jsDay: 4 },
  { key: "fri", label: "Fri", jsDay: 5 },
  { key: "sat", label: "Sat", jsDay: 6 },
  { key: "sun", label: "Sun", jsDay: 0 },
]

type CellData = { start: string; end: string; off: boolean }
type RosterGrid = Record<string, Record<DayKey, CellData>>

function getMonday(d: Date) {
  const date = new Date(d)
  const day = date.getDay()
  const diff = date.getDate() - day + (day === 0 ? -6 : 1)
  date.setDate(diff)
  date.setHours(0, 0, 0, 0)
  return date
}

const formatDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

export default function RosterManager({ clinicId }: RosterManagerProps) {
  const [doctors, setDoctors] = useState<any[]>([])
  const [grid, setGrid] = useState<RosterGrid>({})
  const [weekStart, setWeekStart] = useState<Date>(() => getMonday(new Date()))
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [search, setSearch] = useState("")

  const loadWeek = async () => {
    if (!clinicId) return
    setLoading(true)
    setError(null)
    try {
      const supabase = createClient()
      const [docsRes, rosterRes] = await Promise.all([
        supabase.from("doctors").select("id, name, specialty").eq("clinic_id", clinicId).eq("is_active", true).order("name"),
        supabase.from("roster").select("*").eq("clinic_id", clinicId),
      ])
      if (docsRes.error) throw new Error("Doctors query failed: " + docsRes.error.message)
      if (rosterRes.error) throw new Error("Roster query failed: " + rosterRes.error.message)

      const newGrid: RosterGrid = {}
      ;(docsRes.data || []).forEach(doc => {
        newGrid[doc.id] = {} as any
        DAYS.forEach(day => {
          const weekDate = new Date(weekStart)
          weekDate.setDate(weekStart.getDate() + (day.jsDay === 0 ? 6 : day.jsDay - 1))
          const dateStr = formatDate(weekDate)
          const entry = (rosterRes.data || []).find(r => r.doctor_id === doc.id && r.date === dateStr)
          newGrid[doc.id][day.key] = {
            start: entry?.start_time || "09:00",
            end: entry?.end_time || "17:00",
            off: !entry
          }
        })
      })
      setDoctors(docsRes.data || [])
      setGrid(newGrid)
    } catch (err: any) {
      setError(err.message || "Failed to load roster")
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadWeek()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicId, weekStart])

  const updateCell = (doctorId: string, day: DayKey, field: keyof CellData, value: string | boolean) => {
    setGrid(prev => ({
      ...prev,
      [doctorId]: {
        ...prev[doctorId],
        [day]: { ...prev[doctorId][day], [field]: value }
      }
    }))
  }

  const toggleDay = (doctorId: string, day: DayKey) => {
    const cell = grid[doctorId]?.[day]
    if (!cell) return
    updateCell(doctorId, day, "off", !cell.off)
  }

  const applyToAllDays = (doctorId: string) => {
    const monday = grid[doctorId]?.mon
    if (!monday) return
    setGrid(prev => {
      const newGrid = { ...prev }
      const newDoc = { ...prev[doctorId] }
      DAYS.forEach(day => {
        if (day.key === "mon") return
        if (!newDoc[day.key].off) {
          newDoc[day.key] = { ...newDoc[day.key], start: monday.start, end: monday.end }
        }
      })
      newGrid[doctorId] = newDoc
      return newGrid
    })
    toast.success("Monday's schedule applied to all active days")
  }

  const handleSave = async () => {
    setSaving(true)
    setError(null)
    try {
      const supabase = createClient()
      const rowsToInsert: any[] = []

      Object.entries(grid).forEach(([doctorId, days]) => {
        Object.entries(days).forEach(([dayKey, cell]) => {
          if (cell.off) return
          const dayInfo = DAYS.find(d => d.key === dayKey)!
          const weekDate = new Date(weekStart)
          weekDate.setDate(weekStart.getDate() + (dayInfo.jsDay === 0 ? 6 : dayInfo.jsDay - 1))
          rowsToInsert.push({
            clinic_id: clinicId,
            doctor_id: doctorId,
            date: formatDate(weekDate),
            start_time: cell.start,
            end_time: cell.end
          })
        })
      })

      const weekDates = DAYS.map(day => {
        const d = new Date(weekStart)
        d.setDate(weekStart.getDate() + (day.jsDay === 0 ? 6 : day.jsDay - 1))
        return formatDate(d)
      })

      const delRes = await supabase.from("roster").delete().eq("clinic_id", clinicId).in("date", weekDates)
      if (delRes.error) throw new Error("Delete failed: " + delRes.error.message)

      if (rowsToInsert.length > 0) {
        const insRes = await supabase.from("roster").insert(rowsToInsert)
        if (insRes.error) throw new Error("Insert failed: " + insRes.error.message)
      }

      toast.success(`✅ Roster saved (${rowsToInsert.length} shifts)`)
      loadWeek()
    } catch (err: any) {
      setError(err.message || "Failed to save roster")
      toast.error(err.message || "Failed to save roster")
    } finally {
      setSaving(false)
    }
  }

  const shiftWeek = (direction: -1 | 1) => {
    const newDate = new Date(weekStart)
    newDate.setDate(weekStart.getDate() + direction * 7)
    setWeekStart(newDate)
  }

  const isToday = (day: DayKey) => {
    const today = new Date().getDay()
    const jsDay = day === "sun" ? 0 : ["mon", "tue", "wed", "thu", "fri", "sat"].indexOf(day) + 1
    return today === jsDay
  }

  const filteredDoctors = useMemo(() => {
    if (!search.trim()) return doctors
    const q = search.toLowerCase()
    return doctors.filter(d =>
      d.name.toLowerCase().includes(q) ||
      (d.specialty || "").toLowerCase().includes(q)
    )
  }, [doctors, search])

  if (loading) return <div className="py-12 text-center text-slate-500">Loading roster...</div>

  return (
    <Card className="overflow-hidden">
      <CardHeader className="bg-white border-b border-slate-100 pb-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-lg">
              <Calendar className="h-5 w-5 text-purple-600" /> Weekly Roster
            </CardTitle>
            <p className="text-xs text-slate-500 mt-1">
              <span className="inline-block w-3 h-3 rounded bg-emerald-100 border border-emerald-300 mr-1 align-middle" /> Duty
              <span className="inline-block w-3 h-3 rounded bg-rose-100 border border-rose-300 ml-3 mr-1 align-middle" /> Off
              <span className="ml-3 text-purple-600 font-medium">● Today</span>
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="icon" onClick={() => shiftWeek(-1)} className="h-8 w-8"><ChevronLeft className="h-4 w-4" /></Button>
            <span className="text-sm font-semibold text-slate-700 min-w-[160px] text-center">
              {weekStart.toLocaleDateString("en-IN", { day: "2-digit", month: "short" })} –{" "}
              {new Date(weekStart.getTime() + 6 * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
            </span>
            <Button variant="outline" size="icon" onClick={() => shiftWeek(1)} className="h-8 w-8"><ChevronRight className="h-4 w-4" /></Button>
            <Button onClick={handleSave} disabled={saving} className="bg-purple-600 hover:bg-purple-700 ml-2 h-8 px-4 text-sm">
              <Save className="mr-2 h-4 w-4" /> {saving ? "Saving..." : "Save Week"}
            </Button>
          </div>
        </div>

        <div className="relative mt-4 max-w-sm">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search doctors..."
            className="pl-9 h-9 text-sm bg-slate-50 border-slate-200"
          />
        </div>
      </CardHeader>

      <CardContent className="p-0">
        {error && (
          <div className="m-4 flex items-center gap-2 p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            <AlertTriangle className="h-4 w-4 flex-shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {filteredDoctors.length === 0 ? (
          <div className="text-center py-16 text-slate-500">
            <Stethoscope className="h-12 w-12 mx-auto mb-3 opacity-20" />
            <p>{search ? "No doctors match your search." : "No active doctors in this clinic."}</p>
          </div>
        ) : (
          <>
            {/* 👇 DESKTOP: Table layout */}
            <div className="hidden md:block overflow-x-auto">
              <table className="w-full text-sm border-collapse table-fixed">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200">
                    <th className="text-left p-2 font-semibold text-slate-700 w-[22%] sticky left-0 bg-slate-50 z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)]">
                      Doctor
                    </th>
                    {DAYS.map(day => (
                      <th
                        key={day.key}
                        className={`p-2 text-center font-semibold w-[11%] ${
                          isToday(day.key)
                            ? "text-purple-700 bg-purple-100 border-b-2 border-purple-500"
                            : "text-slate-600"
                        }`}
                      >
                        <div className="text-[11px] uppercase tracking-wider">{day.label}</div>
                        <div className="text-[10px] font-normal text-slate-400">
                          {new Date(weekStart.getTime() + (day.jsDay === 0 ? 6 : day.jsDay - 1) * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", { day: "2-digit" })}
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredDoctors.map(doc => (
                    <tr key={doc.id} className="hover:bg-slate-50/50 transition-colors">
                      <td className="p-2 sticky left-0 bg-white z-10 shadow-[2px_0_4px_-2px_rgba(0,0,0,0.05)]">
                        <div className="flex items-center gap-2">
                          <div className="h-8 w-8 rounded-full bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white flex items-center justify-center font-bold text-xs shadow-sm flex-shrink-0">
                            {doc.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1 min-w-0">
                            <p className="font-semibold text-slate-900 truncate text-xs">{doc.name}</p>
                            <p className="text-[10px] text-slate-500 truncate">{doc.specialty || "General"}</p>
                          </div>
                          <button
                            onClick={() => applyToAllDays(doc.id)}
                            className="p-1.5 rounded-md hover:bg-purple-50 text-slate-400 hover:text-purple-600 transition-colors flex-shrink-0"
                            title="Copy Monday's times to all active days"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>

                      {DAYS.map(day => {
                        const cell = grid[doc.id]?.[day.key] || { start: "09:00", end: "17:00", off: true }
                        const today = isToday(day.key)
                        return (
                          <td key={day.key} className="p-1 align-middle">
                            {cell.off ? (
                              <button
                                onClick={() => toggleDay(doc.id, day.key)}
                                className={`w-full h-[54px] rounded-md border-2 border-dashed flex flex-col items-center justify-center transition-all group
                                  ${today
                                    ? "border-rose-400 bg-rose-100 ring-2 ring-purple-400 ring-offset-1"
                                    : "border-rose-300 bg-rose-50 hover:bg-rose-100 hover:border-rose-400"
                                  }`}
                                title="Click to mark as Duty day"
                              >
                                <span className="text-[10px] font-bold uppercase tracking-wider text-rose-500">Off</span>
                                <span className="text-[9px] text-rose-400 opacity-0 group-hover:opacity-100 transition-opacity">+ Add</span>
                              </button>
                            ) : (
                              <div
                                className={`w-full h-[54px] rounded-md border-2 flex flex-col items-center justify-center p-1 relative group
                                  ${today
                                    ? "border-emerald-400 bg-emerald-100 ring-2 ring-purple-400 ring-offset-1"
                                    : "border-emerald-300 bg-emerald-50"
                                  }`}
                              >
                                <button
                                  onClick={() => toggleDay(doc.id, day.key)}
                                  className="absolute -top-1 -right-1 h-3.5 w-3.5 rounded-full bg-white border border-rose-300 text-rose-500 flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity hover:bg-rose-500 hover:text-white hover:border-rose-500 shadow-sm"
                                  title="Mark as Day Off"
                                >
                                  <X className="h-2.5 w-2.5" />
                                </button>
                                <div className="flex items-center gap-0.5 text-[11px] font-mono font-bold text-emerald-800">
                                  <input
                                    type="time"
                                    value={cell.start}
                                    onChange={e => updateCell(doc.id, day.key, "start", e.target.value)}
                                    onClick={e => e.stopPropagation()}
                                    className="bg-transparent border-none p-0 h-4 text-[10px] focus:ring-0 focus:outline-none cursor-pointer w-11 text-center"
                                  />
                                  <span className="text-emerald-400 font-normal text-[10px]">→</span>
                                  <input
                                    type="time"
                                    value={cell.end}
                                    onChange={e => updateCell(doc.id, day.key, "end", e.target.value)}
                                    onClick={e => e.stopPropagation()}
                                    className="bg-transparent border-none p-0 h-4 text-[10px] focus:ring-0 focus:outline-none cursor-pointer w-11 text-center"
                                  />
                                </div>
                                <span className="text-[8px] font-semibold uppercase tracking-wider text-emerald-600">Duty</span>
                              </div>
                            )}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* 👇 MOBILE: Vertical day-by-day layout */}
            <div className="md:hidden space-y-4 p-4">
              {filteredDoctors.map(doc => (
                <Card key={doc.id} className="border border-slate-200">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 rounded-full bg-gradient-to-br from-purple-500 to-fuchsia-600 text-white flex items-center justify-center font-bold text-sm shadow-sm">
                          {doc.name.charAt(0).toUpperCase()}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900 text-sm">{doc.name}</p>
                          <p className="text-xs text-slate-500">{doc.specialty || "General"}</p>
                        </div>
                      </div>
                      <button
                        onClick={() => applyToAllDays(doc.id)}
                        className="p-2 rounded-md hover:bg-purple-50 text-slate-400 hover:text-purple-600 transition-colors"
                        title="Copy Monday's times to all active days"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 space-y-2">
                    {DAYS.map(day => {
                      const cell = grid[doc.id]?.[day.key] || { start: "09:00", end: "17:00", off: true }
                      const today = isToday(day.key)
                      return (
                        <div key={day.key} className={`flex items-center gap-3 p-3 rounded-lg border-2 ${cell.off ? 'border-rose-300 bg-rose-50' : 'border-emerald-300 bg-emerald-50'} ${today ? 'ring-2 ring-purple-400 ring-offset-1' : ''}`}>
                          <div className={`w-12 text-center ${today ? 'text-purple-700 font-bold' : 'text-slate-600 font-semibold'}`}>
                            <div className="text-sm">{day.label}</div>
                            <div className="text-[10px] text-slate-400">
                              {new Date(weekStart.getTime() + (day.jsDay === 0 ? 6 : day.jsDay - 1) * 24 * 60 * 60 * 1000).toLocaleDateString("en-IN", { day: "2-digit" })}
                            </div>
                          </div>
                          
                          {cell.off ? (
                            <button
                              onClick={() => toggleDay(doc.id, day.key)}
                              className="flex-1 h-12 rounded-md border-2 border-dashed border-rose-400 bg-rose-100 flex items-center justify-center text-rose-500 font-bold text-sm"
                            >
                              OFF — Tap to add shift
                            </button>
                          ) : (
                            <div className="flex-1 flex items-center gap-2">
                              <div className="flex items-center gap-1 flex-1">
                                <Clock className="h-4 w-4 text-emerald-600" />
                                <input
                                  type="time"
                                  value={cell.start}
                                  onChange={e => updateCell(doc.id, day.key, "start", e.target.value)}
                                  className="flex-1 h-10 px-2 rounded-md border border-emerald-300 bg-white text-sm font-mono font-semibold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                                />
                              </div>
                              <span className="text-emerald-400 font-bold">→</span>
                              <div className="flex items-center gap-1 flex-1">
                                <Clock className="h-4 w-4 text-emerald-600" />
                                <input
                                  type="time"
                                  value={cell.end}
                                  onChange={e => updateCell(doc.id, day.key, "end", e.target.value)}
                                  className="flex-1 h-10 px-2 rounded-md border border-emerald-300 bg-white text-sm font-mono font-semibold text-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-400"
                                />
                              </div>
                              <button
                                onClick={() => toggleDay(doc.id, day.key)}
                                className="h-10 w-10 rounded-full bg-white border border-rose-300 text-rose-500 flex items-center justify-center hover:bg-rose-500 hover:text-white hover:border-rose-500 transition-colors"
                                title="Mark as Day Off"
                              >
                                <X className="h-4 w-4" />
                              </button>
                            </div>
                          )}
                        </div>
                      )
                    })}
                  </CardContent>
                </Card>
              ))}
            </div>
          </>
        )}

        <div className="px-6 py-3 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center gap-4 text-xs text-slate-500">
          <span className="flex items-center gap-1.5"><div className="h-2.5 w-2.5 rounded bg-emerald-400" /> Duty Day</span>
          <span className="flex items-center gap-1.5"><div className="h-2.5 w-2.5 rounded bg-rose-400" /> Off Day</span>
          <span className="flex items-center gap-1.5"><div className="h-2.5 w-2.5 rounded bg-purple-500" /> Today</span>
        </div>
      </CardContent>
    </Card>
  )
}