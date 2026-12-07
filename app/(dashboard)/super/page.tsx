"use client"
// Built by SerpMint

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import {
  LogOut, Building2, Users, Stethoscope, IndianRupee, Plus,
  Power, PowerOff, ShieldCheck, Loader2, Search,
  Eye, Settings, LayoutDashboard, X
} from "lucide-react"
import { toast } from "sonner"

type Tab = "overview" | "clinics" | "users" | "settings"

export default function SuperAdminDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState<Tab>("overview")

  // Data
  const [clinics, setClinics] = useState<any[]>([])
  const [users, setUsers] = useState<any[]>([])
  const [appointments, setAppointments] = useState<any[]>([])

  // UI State
  const [searchTerm, setSearchTerm] = useState("")
  const [selectedClinic, setSelectedClinic] = useState<any | null>(null)
  const [creating, setCreating] = useState(false)

  const [form, setForm] = useState({
    name: "", address: "", token_prefix: "A", require_booking_fee: true,
    adminName: "", adminEmail: "", adminPassword: "",
  })

  const loadAll = async (supabase: any) => {
    const [c, u, a] = await Promise.all([
      supabase.from("clinics").select("*").order("created_at", { ascending: false }),
      supabase.from("profiles").select("id, email, role, full_name, clinic_id, created_at, clinics(name)").order("created_at", { ascending: false }),
      supabase.from("appointments").select("id, clinic_id, doctor_fee, fee_paid, status, created_at"),
    ])
    if (c.data) setClinics(c.data)
    if (u.data) setUsers(u.data)
    if (a.data) setAppointments(a.data)
    setLoading(false)
  }

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data: profile } = await supabase.from("profiles").select("platform_admin, role").eq("id", user.id).single()
      if (!profile?.platform_admin || cancelled) { router.replace("/admin"); return }
      await loadAll(supabase)
    }
    setup()
    return () => { cancelled = true }
  }, [])

  // Aggregations
  const totalDoctors = users.filter(u => u.role === "doctor").length
  const totalPatients = appointments.length
  const totalRevenue = appointments.filter(a => a.fee_paid).reduce((s, a) => s + (Number(a.doctor_fee) || 0), 0)

  const getClinicStats = (cId: string) => {
    const docs = users.filter(u => u.clinic_id === cId && u.role === "doctor")
    const appts = appointments.filter(a => a.clinic_id === cId)
    const rev = appts.filter(a => a.fee_paid).reduce((s, a) => s + (Number(a.doctor_fee) || 0), 0)
    return { docs: docs.length, appts: appts.length, rev }
  }

  const toggleActive = async (c: any) => {
    const supabase = createClient()
    const next = !c.is_active
    const { error } = await supabase.from("clinics").update({ is_active: next }).eq("id", c.id)
    if (error) toast.error("Failed: " + error.message)
    else {
      toast.success(next ? `✅ ${c.name} activated` : `⏸️ ${c.name} suspended`)
      loadAll(supabase)
    }
  }

  const handleCreateClinic = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name || !form.adminEmail || !form.adminPassword) {
      toast.error("Clinic name, admin email & password are required"); return
    }
    setCreating(true)
    const supabase = createClient()

    try {
      // 1. Create the clinic
      const { data: clinic, error: cErr } = await supabase.from("clinics").insert({
        name: form.name, address: form.address, token_prefix: form.token_prefix,
        require_booking_fee: form.require_booking_fee, is_active: true,
      }).select().single()
      
      if (cErr || !clinic) throw new Error("Clinic creation failed: " + cErr.message)

      // 2. Try to sign up the user
      const { data: authData, error: authErr } = await supabase.auth.signUp({
        email: form.adminEmail, password: form.adminPassword,
      })

      // 3. If user already exists, ROLLBACK the clinic and show clear error
      if (authErr?.message?.includes("already registered")) {
        await supabase.from("clinics").delete().eq("id", clinic.id)
        throw new Error(`User ${form.adminEmail} already exists. Please delete them from Supabase Auth → Users, then try again.`)
      }
      
      if (authErr) {
        await supabase.from("clinics").delete().eq("id", clinic.id)
        throw new Error("Auth Error: " + authErr.message)
      }
      
      if (!authData.user) {
        await supabase.from("clinics").delete().eq("id", clinic.id)
        throw new Error("Failed to create user account.")
      }

      const userId = authData.user.id

      // 4. Link the user to the clinic
      const { error: pErr } = await supabase.from("profiles").upsert({
        id: userId, email: form.adminEmail, role: "admin",
        clinic_id: clinic.id, full_name: form.adminName, platform_admin: false,
      }, { onConflict: "id" })
      
      if (pErr) {
        await supabase.from("clinics").delete().eq("id", clinic.id)
        throw new Error("Profile linking failed: " + pErr.message)
      }

      toast.success(`🏥 "${form.name}" onboarded successfully!`)
      setForm({ name: "", address: "", token_prefix: "A", require_booking_fee: true, adminName: "", adminEmail: "", adminPassword: "" })
      await loadAll(supabase)
      
    } catch (err: any) {
      toast.error(err.message || "An unexpected error occurred")
    } finally {
      setCreating(false)
    }
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-950">
        <Loader2 className="h-10 w-10 animate-spin text-purple-400" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Header */}
      <header className="bg-slate-900 border-b border-slate-800 px-8 py-4 flex justify-between items-center sticky top-0 z-10">
        <div className="flex items-center gap-3">
          <div className="h-9 w-9 rounded-lg bg-gradient-to-br from-purple-600 to-fuchsia-600 flex items-center justify-center text-white font-bold">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-lg font-bold">DrClinic <span className="text-purple-400">| Super Admin</span></h1>
            <p className="text-xs text-slate-400">Platform Control Room</p>
          </div>
        </div>
        <Button variant="ghost" size="sm" onClick={handleLogout} className="text-red-400 hover:text-red-300 hover:bg-slate-800">
          <LogOut className="mr-2 h-4 w-4" /> Logout
        </Button>
      </header>

      <div className="max-w-7xl mx-auto p-8">
        {/* Tabs */}
        <div className="flex gap-1 mb-8 bg-slate-900 p-1 rounded-lg w-fit border border-slate-800">
          {[
            { id: "overview", label: "Overview", icon: LayoutDashboard },
            { id: "clinics", label: "Clinics", icon: Building2 },
            { id: "users", label: "Users", icon: Users },
            { id: "settings", label: "Settings", icon: Settings },
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as Tab)}
              className={`flex items-center gap-2 px-4 py-2 rounded-md text-sm font-medium transition-all ${
                activeTab === tab.id ? "bg-purple-600 text-white shadow-sm" : "text-slate-400 hover:text-white hover:bg-slate-800"
              }`}
            >
              <tab.icon className="h-4 w-4" /> {tab.label}
            </button>
          ))}
        </div>

        {/* OVERVIEW TAB */}
        {activeTab === "overview" && (
          <div className="space-y-8">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="bg-slate-900 border-slate-800"><CardContent className="pt-6 text-center">
                <div className="text-3xl font-bold text-purple-400">{clinics.length}</div>
                <p className="text-xs text-slate-400 mt-1">Total Clinics</p>
              </CardContent></Card>
              <Card className="bg-slate-900 border-slate-800"><CardContent className="pt-6 text-center">
                <div className="text-3xl font-bold text-blue-400">{totalDoctors}</div>
                <p className="text-xs text-slate-400 mt-1">Total Doctors</p>
              </CardContent></Card>
              <Card className="bg-slate-900 border-slate-800"><CardContent className="pt-6 text-center">
                <div className="text-3xl font-bold text-emerald-400">{totalPatients}</div>
                <p className="text-xs text-slate-400 mt-1">Total Patients</p>
              </CardContent></Card>
              <Card className="bg-slate-900 border-slate-800"><CardContent className="pt-6 text-center">
                <div className="text-3xl font-bold text-amber-400">₹{totalRevenue.toLocaleString("en-IN")}</div>
                <p className="text-xs text-slate-400 mt-1">Platform Revenue</p>
              </CardContent></Card>
            </div>

            <Card className="bg-slate-900 border-slate-800">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-slate-100"><Plus className="h-5 w-5 text-purple-400" /> Onboard New Clinic</CardTitle>
                <CardDescription className="text-slate-400">Creates the clinic AND its first admin login in one step.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={handleCreateClinic} className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div><label className="text-xs text-slate-400">Clinic Name</label>
                    <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="Sunrise Clinic, Kolkata" required className="bg-slate-800 border-slate-700 text-slate-100" /></div>
                  <div><label className="text-xs text-slate-400">Token Prefix</label>
                    <Input value={form.token_prefix} onChange={e => setForm({ ...form, token_prefix: e.target.value })} maxLength={3} className="bg-slate-800 border-slate-700 text-slate-100" /></div>
                  <div className="md:col-span-2"><label className="text-xs text-slate-400">Address</label>
                    <Textarea value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} rows={2} className="bg-slate-800 border-slate-700 text-slate-100" /></div>
                  <div><label className="text-xs text-slate-400">Admin Full Name</label>
                    <Input value={form.adminName} onChange={e => setForm({ ...form, adminName: e.target.value })} required className="bg-slate-800 border-slate-700 text-slate-100" /></div>
                  <div><label className="text-xs text-slate-400">Admin Email (login)</label>
                    <Input type="email" value={form.adminEmail} onChange={e => setForm({ ...form, adminEmail: e.target.value })} required className="bg-slate-800 border-slate-700 text-slate-100" /></div>
                  <div><label className="text-xs text-slate-400">Admin Password</label>
                    <Input type="password" value={form.adminPassword} onChange={e => setForm({ ...form, adminPassword: e.target.value })} minLength={6} required className="bg-slate-800 border-slate-700 text-slate-100" /></div>
                  <div className="flex items-end pb-1">
                    <label className="flex items-center gap-2 text-sm text-slate-300 cursor-pointer">
                      <input type="checkbox" checked={form.require_booking_fee} onChange={e => setForm({ ...form, require_booking_fee: e.target.checked })} className="h-4 w-4" />
                      Require Booking Fee
                    </label>
                  </div>
                  <div className="md:col-span-2">
                    <Button type="submit" disabled={creating} className="bg-purple-600 hover:bg-purple-700">
                      {creating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Plus className="mr-2 h-4 w-4" />} Create Clinic + Admin
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>
        )}

        {/* CLINICS TAB */}
        {activeTab === "clinics" && (
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="text-slate-100">All Clinics</CardTitle>
                <CardDescription className="text-slate-400">Manage all clinics on the platform.</CardDescription>
              </div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-500" />
                <Input
                  placeholder="Search clinics..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="pl-9 bg-slate-800 border-slate-700 text-slate-100 w-64"
                />
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {clinics.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase())).length === 0 ? (
                <p className="text-slate-500 text-sm py-6 text-center">No clinics found.</p>
              ) : clinics.filter(c => c.name.toLowerCase().includes(searchTerm.toLowerCase())).map(c => {
                const st = getClinicStats(c.id)
                return (
                  <div key={c.id} className={`flex flex-col md:flex-row md:items-center justify-between gap-4 p-4 rounded-lg border ${c.is_active ? "bg-slate-800/60 border-slate-700" : "bg-slate-900 border-slate-800 opacity-60"}`}>
                    <div className="flex items-start gap-3 flex-1 min-w-0">
                      <div className="h-11 w-11 rounded-lg bg-purple-600/20 flex items-center justify-center text-purple-300 font-bold">
                        <Building2 className="h-5 w-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <p className="font-bold text-slate-100 truncate">{c.name}</p>
                          <Badge className={c.is_active ? "bg-emerald-500/20 text-emerald-300" : "bg-red-500/20 text-red-300"}>
                            {c.is_active ? "Active" : "Suspended"}
                          </Badge>
                        </div>
                        <p className="text-xs text-slate-400 truncate">{c.address || "No address"}</p>
                        <div className="flex gap-4 mt-2 text-xs text-slate-400">
                          <span className="flex items-center gap-1"><Stethoscope className="h-3 w-3" /> {st.docs} doctors</span>
                          <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {st.appts} patients</span>
                          <span className="flex items-center gap-1 text-amber-300"><IndianRupee className="h-3 w-3" /> ₹{st.rev.toLocaleString("en-IN")}</span>
                        </div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <Button variant="outline" size="sm" onClick={() => setSelectedClinic(c)} className="border-slate-600 text-slate-200 hover:bg-slate-700">
                        <Eye className="mr-2 h-4 w-4" /> View
                      </Button>
                      <Button variant="outline" size="sm" onClick={() => toggleActive(c)}
                        className={c.is_active ? "border-red-500/40 text-red-300 hover:bg-red-500/10" : "border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/10"}>
                        {c.is_active ? <><PowerOff className="mr-2 h-4 w-4" /> Suspend</> : <><Power className="mr-2 h-4 w-4" /> Activate</>}
                      </Button>
                    </div>
                  </div>
                )
              })}
            </CardContent>
          </Card>
        )}

        {/* USERS TAB */}
        {activeTab === "users" && (
          <Card className="bg-slate-900 border-slate-800">
            <CardHeader>
              <CardTitle className="text-slate-100">Platform Users</CardTitle>
              <CardDescription className="text-slate-400">All admins, doctors, and compounders across all clinics.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <table className="w-full text-sm text-left">
                  <thead className="text-xs text-slate-400 uppercase bg-slate-800/50">
                    <tr>
                      <th className="px-4 py-3">Name / Email</th>
                      <th className="px-4 py-3">Role</th>
                      <th className="px-4 py-3">Clinic</th>
                      <th className="px-4 py-3">Joined</th>
                    </tr>
                  </thead>
                  <tbody>
                    {users.map(u => (
                      <tr key={u.id} className="border-b border-slate-800 hover:bg-slate-800/30">
                        <td className="px-4 py-3">
                          <div className="font-medium text-slate-100">{u.full_name || "Unnamed"}</div>
                          <div className="text-xs text-slate-400">{u.email}</div>
                        </td>
                        <td className="px-4 py-3">
                          <Badge className={
                            u.role === "admin" ? "bg-purple-500/20 text-purple-300" :
                            u.role === "doctor" ? "bg-blue-500/20 text-blue-300" :
                            "bg-emerald-500/20 text-emerald-300"
                          }>{u.role}</Badge>
                        </td>
                        <td className="px-4 py-3 text-slate-300">{u.clinics?.name || "-"}</td>
                        <td className="px-4 py-3 text-slate-400">{new Date(u.created_at).toLocaleDateString()}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </CardContent>
          </Card>
        )}

        {/* SETTINGS TAB */}
        {activeTab === "settings" && (
          <Card className="bg-slate-900 border-slate-800 max-w-2xl">
            <CardHeader>
              <CardTitle className="text-slate-100">Platform Settings</CardTitle>
              <CardDescription className="text-slate-400">Global configurations for the DrClinic platform.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div>
                <label className="text-sm font-medium text-slate-300">Platform Support Email</label>
                <Input defaultValue="support@drclinic.in" className="bg-slate-800 border-slate-700 text-slate-100 mt-1" />
              </div>
              <div>
                <label className="text-sm font-medium text-slate-300">Default Token Prefix</label>
                <Input defaultValue="A" className="bg-slate-800 border-slate-700 text-slate-100 mt-1" />
              </div>
              <div className="flex items-center justify-between p-4 bg-slate-800/50 rounded-lg border border-slate-700">
                <div>
                  <p className="text-sm font-medium text-slate-200">Maintenance Mode</p>
                  <p className="text-xs text-slate-400">Disable access for all clinics temporarily.</p>
                </div>
                <button className="relative h-6 w-11 rounded-full bg-slate-600 transition-colors">
                  <span className="absolute top-1 left-1 h-4 w-4 rounded-full bg-white transition-all" />
                </button>
              </div>
              <Button className="bg-purple-600 hover:bg-purple-700">Save Settings</Button>
            </CardContent>
          </Card>
        )}
      </div>

      {/* CLINIC DETAILS MODAL */}
      {selectedClinic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
          <div className="bg-slate-900 border border-slate-700 rounded-xl w-full max-w-2xl max-h-[80vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-slate-900 border-b border-slate-800 p-6 flex justify-between items-center">
              <div>
                <h3 className="text-xl font-bold text-slate-100">{selectedClinic.name}</h3>
                <p className="text-sm text-slate-400">{selectedClinic.address}</p>
              </div>
              <Button variant="ghost" size="sm" onClick={() => setSelectedClinic(null)}>
                <X className="h-5 w-5 text-slate-400" />
              </Button>
            </div>
            <div className="p-6 space-y-6">
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-slate-800/50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-blue-400">{getClinicStats(selectedClinic.id).docs}</div>
                  <p className="text-xs text-slate-400">Doctors</p>
                </div>
                <div className="bg-slate-800/50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-emerald-400">{getClinicStats(selectedClinic.id).appts}</div>
                  <p className="text-xs text-slate-400">Patients</p>
                </div>
                <div className="bg-slate-800/50 p-4 rounded-lg text-center">
                  <div className="text-2xl font-bold text-amber-400">₹{getClinicStats(selectedClinic.id).rev.toLocaleString("en-IN")}</div>
                  <p className="text-xs text-slate-400">Revenue</p>
                </div>
              </div>

              <div>
                <h4 className="text-sm font-bold text-slate-300 mb-3 uppercase tracking-wide">Clinic Staff</h4>
                <div className="space-y-2">
                  {users.filter(u => u.clinic_id === selectedClinic.id).map(u => (
                    <div key={u.id} className="flex items-center justify-between p-3 bg-slate-800/30 rounded-lg border border-slate-700/50">
                      <div>
                        <p className="text-sm font-medium text-slate-200">{u.full_name || "Unnamed"}</p>
                        <p className="text-xs text-slate-400">{u.email}</p>
                      </div>
                      <Badge className={
                        u.role === "admin" ? "bg-purple-500/20 text-purple-300" :
                        u.role === "doctor" ? "bg-blue-500/20 text-blue-300" :
                        "bg-emerald-500/20 text-emerald-300"
                      }>{u.role}</Badge>
                    </div>
                  ))}
                  {users.filter(u => u.clinic_id === selectedClinic.id).length === 0 && (
                    <p className="text-sm text-slate-500 text-center py-4">No staff assigned yet.</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}