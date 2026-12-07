"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { LogOut, Plus, Building2, Search, Eye, Power, X, Save, Stethoscope, Phone, MapPin, Users } from "lucide-react"
import { toast } from "sonner"

export default function SuperAdminDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [clinics, setClinics] = useState<any[]>([])
  const [search, setSearch] = useState("")
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [createModal, setCreateModal] = useState(false)
  const [viewModal, setViewModal] = useState<{ open: boolean; clinic: any }>({ open: false, clinic: null })
  const [saving, setSaving] = useState(false)

  const [form, setForm] = useState({
    name: "",
    address: "",
    phone: "",
    adminEmail: "",
    adminName: "",
    adminPassword: ""
  })

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return

      const { data: profile, error: pErr } = await supabase.from("profiles")
        .select("platform_admin, role")
        .eq("id", user.id).single()

      if (pErr || !profile || !profile.platform_admin) {
        router.replace("/login")
        return
      }

      await loadClinics()
      if (!cancelled) setLoading(false)
    }
    setup()
    return () => { cancelled = true }
  }, [])

  const loadClinics = async () => {
    const supabase = createClient()
    
    // 1. Fetch clinics
    const { data: clinicsData, error } = await supabase.from("clinics")
      .select("*")
      .order("created_at", { ascending: false })

    if (error) {
      toast.error("Failed to load clinics: " + (error?.message || "Unknown error"))
      return
    }

    // 2. Fetch counts separately to avoid relationship errors
    const { data: docs } = await supabase.from("doctors").select("clinic_id")
    const { data: pros } = await supabase.from("profiles").select("clinic_id")

    // 3. Map counts to clinics
    const mapped = (clinicsData || []).map(c => ({
      ...c,
      doctors: [{ count: docs?.filter((d: any) => d.clinic_id === c.id).length || 0 }],
      profiles: [{ count: pros?.filter((p: any) => p.clinic_id === c.id).length || 0 }]
    }))

    setClinics(mapped)
  }

  const handleCreateClinic = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name || !form.adminEmail || !form.adminPassword) {
      toast.error("Name, admin email and password are required")
      return
    }

    setSaving(true)
    const supabase = createClient()

    // 1. Create clinic
    const { data: clinic, error: cErr } = await supabase.from("clinics")
      .insert({
        name: form.name,
        address: form.address,
        phone: form.phone,
        token_prefix: "A",
        require_booking_fee: true,
        is_transactional: true,
        emergency_mode: false
      })
      .select()
      .single()

    if (cErr || !clinic) {
      toast.error("Failed to create clinic: " + (cErr?.message || "Unknown error"))
      setSaving(false)
      return
    }

    // 2. Create admin user
    const { data: authData, error: aErr } = await supabase.auth.signUp({
      email: form.adminEmail,
      password: form.adminPassword
    })

    if (aErr || !authData.user) {
      toast.error("Failed to create admin user: " + (aErr?.message || "Unknown error"))
      await supabase.from("clinics").delete().eq("id", clinic.id)
      setSaving(false)
      return
    }

    // 3. Create profile
    const { error: pErr } = await supabase.from("profiles").insert({
      id: authData.user.id,
      email: form.adminEmail,
      role: "admin",
      clinic_id: clinic.id,
      full_name: form.adminName || "Clinic Admin",
      platform_admin: false
    })

    if (pErr) {
      toast.error("Failed to create admin profile: " + (pErr?.message || "Unknown error"))
      setSaving(false)
      return
    }

    toast.success(`✅ Clinic "${form.name}" created successfully`)
    setCreateModal(false)
    setForm({ name: "", address: "", phone: "", adminEmail: "", adminName: "", adminPassword: "" })
    await loadClinics()
    setSaving(false)
  }

  const toggleSuspend = async (clinic: any) => {
    const supabase = createClient()
    const next = !clinic.is_active
    const { error } = await supabase.from("clinics")
      .update({ is_active: next })
      .eq("id", clinic.id)

    if (error) toast.error("Failed: " + (error?.message || "Unknown error"))
    else {
      toast.success(next ? "✅ Clinic activated" : "🚫 Clinic suspended")
      setClinics(prev => prev.map(c => c.id === clinic.id ? { ...c, is_active: next } : c))
    }
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }

  const filteredClinics = clinics.filter(c =>
    c.name?.toLowerCase().includes(search.toLowerCase()) ||
    c.address?.toLowerCase().includes(search.toLowerCase())
  )

  const totalDoctors = clinics.reduce((sum, c) => sum + (c.doctors?.[0]?.count || 0), 0)
  const activeClinics = clinics.filter(c => c.is_active !== false).length

  if (loading) return <div className="flex h-screen items-center justify-center">Loading...</div>

  return (
    <div className="flex h-screen bg-slate-100">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-64 bg-slate-900 text-slate-100 flex flex-col transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}>
        <div className="p-6 border-b border-slate-800 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-lg bg-purple-600 flex items-center justify-center text-white font-bold text-xl">S</div>
            <div>
              <h1 className="font-bold text-lg">DrClinic</h1>
              <p className="text-xs text-slate-400">Super Admin</p>
            </div>
          </div>
          <button onClick={() => setSidebarOpen(false)} className="md:hidden text-slate-400 hover:text-white"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 p-4 space-y-2">
          <div className="w-full flex items-center gap-3 px-4 py-3 rounded-lg bg-purple-600 text-white text-sm font-medium">
            <Building2 className="h-5 w-5" /> All Clinics
          </div>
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
            <button onClick={() => setSidebarOpen(true)} className="md:hidden text-slate-700 hover:text-purple-600">
              <svg className="h-6 w-6" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <h2 className="text-lg md:text-xl font-bold text-slate-900">Clinic Management</h2>
          </div>
          <Button onClick={() => setCreateModal(true)} className="bg-purple-600 hover:bg-purple-700">
            <Plus className="mr-2 h-4 w-4" /> <span className="hidden sm:inline">New Clinic</span>
          </Button>
        </header>

        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <Card><CardContent className="pt-6 text-center"><div className="text-3xl font-bold text-purple-600">{clinics.length}</div><p className="text-xs text-slate-500 mt-1">Total Clinics</p></CardContent></Card>
            <Card><CardContent className="pt-6 text-center"><div className="text-3xl font-bold text-green-600">{activeClinics}</div><p className="text-xs text-slate-500 mt-1">Active</p></CardContent></Card>
            <Card><CardContent className="pt-6 text-center"><div className="text-3xl font-bold text-blue-600">{totalDoctors}</div><p className="text-xs text-slate-500 mt-1">Total Doctors</p></CardContent></Card>
          </div>

          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search clinics..." className="pl-9" />
          </div>

          {filteredClinics.length === 0 ? (
            <Card className="border-dashed"><CardContent className="flex flex-col items-center justify-center py-16 text-center">
              <Building2 className="h-12 w-12 text-slate-300 mb-3" />
              <h3 className="text-lg font-semibold text-slate-900">No clinics found</h3>
              <p className="text-slate-500 mt-1">Create your first clinic to get started.</p>
            </CardContent></Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredClinics.map(clinic => (
                <Card key={clinic.id} className={`hover:shadow-md transition-shadow ${clinic.is_active === false ? "opacity-60 border-red-200" : ""}`}>
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-base truncate">{clinic.name}</CardTitle>
                      <Badge className={clinic.is_active !== false ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                        {clinic.is_active !== false ? "Active" : "Suspended"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="flex items-start gap-2 text-xs text-slate-500">
                      <MapPin className="h-3.5 w-3.5 mt-0.5 flex-shrink-0" />
                      <span className="line-clamp-2">{clinic.address || "No address"}</span>
                    </div>
                    {clinic.phone && (
                      <div className="flex items-center gap-2 text-xs text-slate-500">
                        <Phone className="h-3.5 w-3.5" /> {clinic.phone}
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <Stethoscope className="h-3.5 w-3.5" /> {clinic.doctors?.[0]?.count || 0} doctors
                    </div>
                    <div className="flex gap-2 pt-2">
                      <Button variant="outline" size="sm" onClick={() => setViewModal({ open: true, clinic })} className="flex-1">
                        <Eye className="mr-1 h-4 w-4" /> View
                      </Button>
                      <Button
                        variant={clinic.is_active !== false ? "destructive" : "default"}
                        size="sm"
                        onClick={() => toggleSuspend(clinic)}
                        className="flex-1"
                      >
                        <Power className="mr-1 h-4 w-4" /> {clinic.is_active !== false ? "Suspend" : "Activate"}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      </main>

      {/* Create Clinic Modal */}
      {createModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Plus className="h-5 w-5 text-purple-600" /> New Clinic
              </h3>
              <button onClick={() => setCreateModal(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreateClinic} className="p-6 space-y-4">
              <div>
                <Label className="text-sm font-medium">Clinic Name *</Label>
                <Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. City Care Clinic" required className="mt-1" />
              </div>
              <div>
                <Label className="text-sm font-medium">Address</Label>
                <Textarea value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} placeholder="Full address" rows={2} className="mt-1" />
              </div>
              <div>
                <Label className="text-sm font-medium">Clinic Phone</Label>
                <Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+91 ..." className="mt-1" />
              </div>
              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-purple-600 uppercase tracking-wide mb-3">Admin Account</p>
                <div className="space-y-3">
                  <div>
                    <Label className="text-sm font-medium">Admin Email *</Label>
                    <Input type="email" value={form.adminEmail} onChange={e => setForm({ ...form, adminEmail: e.target.value })} placeholder="admin@clinic.com" required className="mt-1" />
                  </div>
                  <div>
                    <Label className="text-sm font-medium">Admin Name</Label>
                    <Input value={form.adminName} onChange={e => setForm({ ...form, adminName: e.target.value })} placeholder="Full name" className="mt-1" />
                  </div>
                  <div>
                    <Label className="text-sm font-medium">Admin Password *</Label>
                    <Input type="password" value={form.adminPassword} onChange={e => setForm({ ...form, adminPassword: e.target.value })} placeholder="Min 6 chars" minLength={6} required className="mt-1" />
                  </div>
                </div>
              </div>
              <div className="flex gap-2 pt-2">
                <Button type="button" variant="outline" onClick={() => setCreateModal(false)} className="flex-1">Cancel</Button>
                <Button type="submit" disabled={saving} className="flex-1 bg-purple-600 hover:bg-purple-700">
                  <Save className="mr-2 h-4 w-4" /> {saving ? "Creating..." : "Create Clinic"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* View Clinic Modal */}
      {viewModal.open && viewModal.clinic && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-md shadow-2xl">
            <div className="border-b border-slate-200 p-6 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-900">{viewModal.clinic.name}</h3>
              <button onClick={() => setViewModal({ open: false, clinic: null })} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-3">
              <div className="flex items-start gap-2 text-sm"><MapPin className="h-4 w-4 text-slate-400 mt-0.5" /><span>{viewModal.clinic.address || "No address"}</span></div>
              {viewModal.clinic.phone && <div className="flex items-center gap-2 text-sm"><Phone className="h-4 w-4 text-slate-400" /> {viewModal.clinic.phone}</div>}
              <div className="flex items-center gap-2 text-sm"><Users className="h-4 w-4 text-slate-400" /> {viewModal.clinic.doctors?.[0]?.count || 0} doctors</div>
              <div className="pt-3 border-t border-slate-100">
                <Badge className={viewModal.clinic.is_active !== false ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                  {viewModal.clinic.is_active !== false ? "Active" : "Suspended"}
                </Badge>
              </div>
              <div className="text-xs text-slate-400">Created: {new Date(viewModal.clinic.created_at).toLocaleDateString()}</div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}