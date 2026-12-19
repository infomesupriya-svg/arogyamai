"use client"

import { useState, useEffect, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { createClient as createRawClient } from "@supabase/supabase-js"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { LogOut, Plus, Building2, Users, Search, Power, X, Save, Stethoscope, Phone, MapPin, ArrowLeft, AlertTriangle, Activity, Trash2, CalendarDays, SlidersHorizontal, Shield, Clock, MessageCircle, User, Loader2, Camera, Upload, Palette, Crown } from "lucide-react"
import RosterManager from "@/components/roster-manager"
import { toast } from "sonner"

export default function SuperAdminDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [clinics, setClinics] = useState<any[]>([])
  const [search, setSearch] = useState("")
  const [brandLogo, setBrandLogo] = useState("")
  const [uploadingBrand, setUploadingBrand] = useState(false)
  const brandLogoInputRef = useRef<HTMLInputElement>(null)

  const [selectedClinic, setSelectedClinic] = useState<any>(null)
  const [manageTab, setManageTab] = useState<"controls" | "staff" | "doctors" | "roster" | "activity">("controls")
  const [clinicStaff, setClinicStaff] = useState<any[]>([])
  const [clinicDoctors, setClinicDoctors] = useState<any[]>([])
  const [clinicActivity, setClinicActivity] = useState<any[]>([])
  const [ctrl, setCtrl] = useState({
    name: "", address: "", phone: "", whatsapp_number: "", owner_phone: "",
    token_prefix: "A", is_active: true, emergency_mode: false,
    is_transactional: true, require_booking_fee: true, logo_url: ""
  })
  const [savingCtrl, setSavingCtrl] = useState(false)
  const [manageLoading, setManageLoading] = useState(false)
  const [uploadingLogo, setUploadingLogo] = useState(false)
  const logoInputRef = useRef<HTMLInputElement>(null)
  const [uploadingStaffId, setUploadingStaffId] = useState<string | null>(null)
  const [uploadingStaffRole, setUploadingStaffRole] = useState<string | null>(null)
  const staffAvatarInputRef = useRef<HTMLInputElement>(null)
  const [staffAvatarTarget, setStaffAvatarTarget] = useState<{ id: string; role: string; doctorId?: string } | null>(null)

  const [createModal, setCreateModal] = useState(false)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [form, setForm] = useState({
    name: "", address: "", phone: "", whatsapp_number: "", owner_phone: "",
    adminEmail: "", adminName: "", adminPassword: ""
  })

  const [staffForm, setStaffForm] = useState({ email: "", password: "", role: "doctor", fullName: "", phone: "", specialty: "", degree: "", designation: "", fee: 300 })
  const [addingStaff, setAddingStaff] = useState(false)

  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return
      const { data: profile, error: pErr } = await supabase.from("profiles")
        .select("platform_admin, role").eq("id", user.id).single()
      if (pErr || !profile || !profile.platform_admin) { router.replace("/login"); return }
      await loadBrandLogo()
      await loadClinics()
      if (!cancelled) setLoading(false)
    }
    setup()
    return () => { cancelled = true }
  }, [])

  const loadBrandLogo = async () => {
    const supabase = createClient()
    const { data } = await supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
    if (data?.brand_logo_url) setBrandLogo(data.brand_logo_url)
  }

  const handleBrandLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    if (!file.type.startsWith('image/')) { toast.error("Select an image"); return }
    if (file.size > 2 * 1024 * 1024) { toast.error("Max 2MB"); return }
    setUploadingBrand(true)
    const supabase = createClient()
    const ext = file.name.split('.').pop()
    const path = `brand/arogyamai-logo.${ext}`
    const { error: upErr } = await supabase.storage.from('doctor-profiles').upload(path, file, { upsert: true })
    if (upErr) { toast.error("Upload failed: " + upErr.message); setUploadingBrand(false); return }
    const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(path)
    const { error } = await supabase.from("platform_settings").update({ brand_logo_url: publicUrl }).eq("brand_name", "ArogyaMai")
    if (error) toast.error("Save failed: " + error.message)
    else { setBrandLogo(publicUrl); toast.success("Brand logo updated — visible across all dashboards") }
    setUploadingBrand(false)
    if (brandLogoInputRef.current) brandLogoInputRef.current.value = ""
  }

  const removeBrandLogo = async () => {
    const supabase = createClient()
    const { error } = await supabase.from("platform_settings").update({ brand_logo_url: null }).eq("brand_name", "ArogyaMai")
    if (error) toast.error("Failed to remove")
    else { setBrandLogo(""); toast.success("Brand logo removed") }
  }

  const loadClinics = async () => {
    const supabase = createClient()
    const { data: clinicsData, error } = await supabase.from("clinics").select("*").order("created_at", { ascending: false })
    if (error) { toast.error("Failed to load clinics: " + (error?.message || "Unknown error")); return }
    const { data: doctorsData } = await supabase.from("doctors").select("clinic_id")
    const clinicsWithCounts = (clinicsData || []).map(clinic => ({
      ...clinic,
      doctorCount: doctorsData?.filter((d: any) => d.clinic_id === clinic.id).length || 0
    }))
    setClinics(clinicsWithCounts)
  }

  const loadClinicData = async (cId: string) => {
    setManageLoading(true)
    const supabase = createClient()
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const [staffRes, docsRes, actRes] = await Promise.all([
      supabase.from("profiles").select("id, email, role, full_name, phone, avatar_url").eq("clinic_id", cId).order("role"),
      supabase.from("doctors").select("*").eq("clinic_id", cId).order("name"),
      supabase.from("appointments").select("*, doctors(name)").eq("clinic_id", cId).gte("created_at", today.toISOString()).order("created_at", { ascending: false })
    ])
    setClinicStaff(staffRes.data || [])
    setClinicDoctors(docsRes.data || [])
    setClinicActivity(actRes.data || [])
    setManageLoading(false)
  }

  const openManage = (clinic: any) => {
    setSelectedClinic(clinic)
    setManageTab("controls")
    setCtrl({
      name: clinic.name || "", address: clinic.address || "",
      phone: clinic.phone || "", whatsapp_number: clinic.whatsapp_number || "",
      owner_phone: clinic.owner_phone || "", token_prefix: clinic.token_prefix || "A",
      is_active: clinic.is_active !== false, emergency_mode: !!clinic.emergency_mode,
      is_transactional: clinic.is_transactional !== false,
      require_booking_fee: clinic.require_booking_fee !== false,
      logo_url: clinic.logo_url || ""
    })
    loadClinicData(clinic.id)
  }

  const updateClinic = async (patch: any, successMsg?: string) => {
    if (!selectedClinic) return
    const supabase = createClient()
    const { error } = await supabase.from("clinics").update(patch).eq("id", selectedClinic.id)
    if (error) { toast.error("Update failed: " + (error?.message || "Unknown error")); return false }
    setCtrl(prev => ({ ...prev, ...patch }))
    setSelectedClinic((prev: any) => ({ ...prev, ...patch }))
    setClinics(prev => prev.map(c => c.id === selectedClinic.id ? { ...c, ...patch } : c))
    if (successMsg) toast.success(successMsg)
    return true
  }

  const saveControls = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingCtrl(true)
    const ok = await updateClinic({
      name: ctrl.name, address: ctrl.address, phone: ctrl.phone,
      whatsapp_number: ctrl.whatsapp_number, owner_phone: ctrl.owner_phone,
      token_prefix: ctrl.token_prefix
    }, "Clinic details saved")
    setSavingCtrl(false)
    if (ok) loadClinics()
  }

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !selectedClinic) return
    if (!file.type.startsWith('image/')) { toast.error("Select an image"); return }
    if (file.size > 2 * 1024 * 1024) { toast.error("Max 2MB"); return }
    setUploadingLogo(true)
    const supabase = createClient()
    const ext = file.name.split('.').pop()
    const path = `clinic-logos/${selectedClinic.id}-logo.${ext}`
    const { error: upErr } = await supabase.storage.from('doctor-profiles').upload(path, file, { upsert: true })
    if (upErr) { toast.error("Upload failed: " + upErr.message); setUploadingLogo(false); return }
    const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(path)
    const ok = await updateClinic({ logo_url: publicUrl }, "Clinic logo updated")
    if (ok) loadClinics()
    setUploadingLogo(false)
    if (logoInputRef.current) logoInputRef.current.value = ""
  }

  const removeLogo = async () => {
    if (!selectedClinic) return
    const ok = await updateClinic({ logo_url: null }, "Logo removed")
    if (ok) loadClinics()
  }

  // 👇 STAFF AVATAR UPLOAD (Super Admin override)
  const handleStaffAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file || !staffAvatarTarget) return
    if (!file.type.startsWith('image/')) { toast.error("Select an image"); return }
    if (file.size > 5 * 1024 * 1024) { toast.error("Max 5MB"); return }
    setUploadingStaffId(staffAvatarTarget.id)
    setUploadingStaffRole(staffAvatarTarget.role)
    try {
      const supabase = createClient()
      const ext = file.name.split('.').pop()
      const path = `staff-avatars/${staffAvatarTarget.id}.${ext}`
      const { error: upErr } = await supabase.storage.from('doctor-profiles').upload(path, file, { upsert: true })
      if (upErr) throw upErr
      const { data: { publicUrl } } = supabase.storage.from('doctor-profiles').getPublicUrl(path)

      if (staffAvatarTarget.role === 'doctor' && staffAvatarTarget.doctorId) {
        const { error: dbErr } = await supabase.from("doctors").update({ profile_picture: publicUrl }).eq("id", staffAvatarTarget.doctorId)
        if (dbErr) throw dbErr
        setClinicDoctors(prev => prev.map(d => d.id === staffAvatarTarget.doctorId ? { ...d, profile_picture: publicUrl } : d))
      } else {
        const { error: dbErr } = await supabase.from("profiles").update({ avatar_url: publicUrl }).eq("id", staffAvatarTarget.id)
        if (dbErr) throw dbErr
        setClinicStaff(prev => prev.map(s => s.id === staffAvatarTarget.id ? { ...s, avatar_url: publicUrl } : s))
      }
      toast.success("Staff profile picture updated")
    } catch (err: any) {
      toast.error("Upload failed: " + (err?.message || "Unknown error"))
    } finally {
      setUploadingStaffId(null)
      setUploadingStaffRole(null)
      setStaffAvatarTarget(null)
      if (staffAvatarInputRef.current) staffAvatarInputRef.current.value = ""
    }
  }

  const removeStaffAvatar = async (staff: any) => {
    if (!confirm(`Remove profile picture for ${staff.full_name || staff.name || staff.email}?`)) return
    const supabase = createClient()
    try {
      if (staff.role === 'doctor' && staff.id) {
        const { error } = await supabase.from("doctors").update({ profile_picture: null }).eq("id", staff.id)
        if (error) throw error
        setClinicDoctors(prev => prev.map(d => d.id === staff.id ? { ...d, profile_picture: null } : d))
      } else {
        const { error } = await supabase.from("profiles").update({ avatar_url: null }).eq("id", staff.id)
        if (error) throw error
        setClinicStaff(prev => prev.map(s => s.id === staff.id ? { ...s, avatar_url: null } : s))
      }
      toast.success("Profile picture removed")
    } catch (err: any) {
      toast.error("Failed: " + (err?.message || "Unknown error"))
    }
  }

  const handleAddStaff = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedClinic || !staffForm.email || !staffForm.fullName || !staffForm.password) {
      toast.error("Name, email and password are required"); return
    }
    setAddingStaff(true)
    const authClient = createRawClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: authData, error: authErr } = await authClient.auth.signUp({ email: staffForm.email, password: staffForm.password })
    if (authErr || !authData.user) { toast.error("Auth error: " + (authErr?.message || "Unknown error")); setAddingStaff(false); return }
    const supabase = createClient()
    const userId = authData.user.id
    const { error: pErr } = await supabase.from("profiles").insert({
      id: userId, email: staffForm.email, role: staffForm.role,
      clinic_id: selectedClinic.id, full_name: staffForm.fullName, phone: staffForm.phone || null
    })
    if (pErr) { toast.error("Profile error: " + (pErr?.message || "Unknown error")); setAddingStaff(false); return }
    if (staffForm.role === "doctor") {
      const { error: dErr } = await supabase.from("doctors").insert({
        clinic_id: selectedClinic.id, user_id: userId, name: staffForm.fullName,
        specialty: staffForm.specialty || null, degree: staffForm.degree || null,
        designation: staffForm.designation || null, consultation_fee: staffForm.fee, is_active: true
      })
      if (dErr) { toast.error("Doctor error: " + (dErr?.message || "Unknown error")); setAddingStaff(false); return }
    }
    toast.success(`${staffForm.fullName} added to ${selectedClinic.name}`)
    setStaffForm({ email: "", password: "", role: "doctor", fullName: "", phone: "", specialty: "", degree: "", designation: "", fee: 300 })
    loadClinicData(selectedClinic.id)
    setAddingStaff(false)
  }

  const removeStaff = async (staff: any) => {
    if (!confirm(`Remove ${staff.full_name || staff.email} from this clinic?`)) return
    const supabase = createClient()
    await supabase.from("doctors").delete().eq("user_id", staff.id)
    const { error } = await supabase.from("profiles").delete().eq("id", staff.id)
    if (error) toast.error("Remove failed: " + (error?.message || "Unknown error"))
    else { toast.success("Staff removed"); loadClinicData(selectedClinic.id) }
  }

  const toggleDoctorActive = async (doc: any) => {
    const supabase = createClient()
    const { error } = await supabase.from("doctors").update({ is_active: !doc.is_active }).eq("id", doc.id)
    if (error) toast.error("Update failed: " + (error?.message || "Unknown error"))
    else {
      setClinicDoctors(prev => prev.map(d => d.id === doc.id ? { ...d, is_active: !doc.is_active } : d))
      toast.success(doc.is_active ? "Doctor deactivated" : "Doctor activated")
    }
  }

  const updateDoctorFee = async (doc: any, fee: number) => {
    const supabase = createClient()
    const { error } = await supabase.from("doctors").update({ consultation_fee: fee }).eq("id", doc.id)
    if (error) toast.error("Fee update failed: " + (error?.message || "Unknown error"))
    else toast.success("Fee updated")
  }

  const deleteClinic = async () => {
    if (!selectedClinic) return
    if (!confirm(`⚠️ DELETE "${selectedClinic.name}" permanently? All staff, doctors, rosters and appointments will be erased. This cannot be undone.`)) return
    setDeleting(true)
    const supabase = createClient()
    const cId = selectedClinic.id
    const { error } = await supabase.rpc("delete_clinic_cascade", { p_clinic_id: cId })
    if (error) { toast.error("Delete failed: " + (error?.message || "Unknown error")); setDeleting(false); return }
    toast.success(`🗑️ "${selectedClinic.name}" deleted with all related data`)
    setSelectedClinic(null)
    await loadClinics()
    setDeleting(false)
  }

  const handleCreateClinic = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name || !form.adminEmail || !form.adminPassword) { toast.error("Name, admin email and password are required"); return }
    setSaving(true)
    const supabase = createClient()
    const { data: clinic, error: cErr } = await supabase.from("clinics").insert({
      name: form.name, address: form.address, phone: form.phone,
      whatsapp_number: form.whatsapp_number, owner_phone: form.owner_phone,
      token_prefix: "A", require_booking_fee: true, emergency_mode: false, is_active: true, is_transactional: true
    }).select().single()
    if (cErr || !clinic) { toast.error("Clinic error: " + (cErr?.message || "Unknown error")); setSaving(false); return }
    const authClient = createRawClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, { auth: { persistSession: false, autoRefreshToken: false } })
    const { data: authData, error: aErr } = await authClient.auth.signUp({ email: form.adminEmail, password: form.adminPassword })
    if (aErr || !authData.user) {
      toast.error("Admin auth error: " + (aErr?.message || "Unknown error"))
      await supabase.from("clinics").delete().eq("id", clinic.id)
      setSaving(false); return
    }
    const { error: pErr } = await supabase.from("profiles").insert({
      id: authData.user.id, email: form.adminEmail, role: "admin",
      clinic_id: clinic.id, full_name: form.adminName || "Clinic Admin"
    })
    if (pErr) { toast.error("Profile error: " + (pErr?.message || "Unknown error")); setSaving(false); return }
    toast.success(`✅ Clinic "${form.name}" created`)
    setCreateModal(false)
    setForm({ name: "", address: "", phone: "", whatsapp_number: "", owner_phone: "", adminEmail: "", adminName: "", adminPassword: "" })
    loadClinics()
    setSaving(false)
  }

  const handleLogout = async () => { const supabase = createClient(); await supabase.auth.signOut(); router.push("/login") }

  const filteredClinics = clinics.filter(c => c.name?.toLowerCase().includes(search.toLowerCase()) || c.address?.toLowerCase().includes(search.toLowerCase()))
  const activeClinics = clinics.filter(c => c.is_active !== false).length
  const totalDoctors = clinics.reduce((sum, c) => sum + (c.doctorCount || 0), 0)

  const roleBadge = (role: string) => {
    if (role === "admin") return <Badge className="bg-purple-100 text-purple-700">Admin</Badge>
    if (role === "doctor") return <Badge className="bg-blue-100 text-blue-700">Doctor</Badge>
    if (role === "compounder") return <Badge className="bg-emerald-100 text-emerald-700">Compounder</Badge>
    return <Badge>{role}</Badge>
  }

  const getStaffAvatar = (staff: any) => {
    if (staff.role === 'doctor') {
      const doc = clinicDoctors.find((d: any) => d.user_id === staff.id)
      return doc?.profile_picture || staff.avatar_url
    }
    return staff.avatar_url
  }

  const getDoctorIdForStaff = (staff: any) => {
    if (staff.role === 'doctor') {
      const doc = clinicDoctors.find((d: any) => d.user_id === staff.id)
      return doc?.id
    }
    return null
  }

  if (loading) return <div className="flex h-screen items-center justify-center">Loading...</div>

  return (
    <div className="flex h-screen bg-slate-100">
      <aside className="hidden md:flex w-64 bg-slate-900 text-slate-100 flex-col">
        <div className="px-3 py-4 border-b border-slate-800">
              <button 
                onClick={() => brandLogoInputRef.current?.click()} 
                className="relative group flex items-center justify-center w-full" 
                title="Change brand logo"
              >
                {brandLogo ? (
                  <div className="bg-white rounded-lg px-4 py-3 flex items-center justify-center w-full">
                    <img 
                      src={brandLogo} 
                      alt="ArogyaMai" 
                      className="h-12 w-auto max-w-full object-contain"
                    />
                  </div>
                ) : (
                  <div className="h-12 w-12 rounded-lg bg-purple-600 flex items-center justify-center text-white font-bold text-2xl">A</div>
                )}
                {uploadingBrand && (
                  <div className="absolute inset-0 rounded-lg bg-black/50 flex items-center justify-center">
                    <Loader2 className="h-5 w-5 animate-spin text-white" />
                  </div>
                )}
              </button>
            </div>
        <nav className="flex-1 p-4 space-y-2">
          <button onClick={() => setSelectedClinic(null)} className="w-full flex items-center gap-3 px-4 py-3 rounded-lg bg-purple-600 text-white text-sm font-medium">
            <Building2 className="h-5 w-5" /> All Clinics
          </button>
        </nav>
        <div className="p-4 border-t border-slate-800">
          <Button variant="ghost" onClick={handleLogout} className="w-full justify-start text-slate-400 hover:text-white hover:bg-slate-800">
            <LogOut className="mr-2 h-4 w-4" /> Logout
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        {!selectedClinic && (
          <>
            <header className="bg-white border-b border-slate-200 px-4 md:px-8 py-4 flex justify-between items-center sticky top-0 z-30">
              <h2 className="text-xl font-bold text-slate-900">Clinic Management</h2>
              <Button onClick={() => setCreateModal(true)} className="bg-purple-600 hover:bg-purple-700">
                <Plus className="mr-2 h-4 w-4" /> New Clinic
              </Button>
            </header>

            <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
              {/* Platform Branding Card */}
              <Card className="border-purple-200 bg-gradient-to-r from-purple-50 to-white">
                <CardHeader>
                  <CardTitle className="text-base flex items-center gap-2">
                    <Crown className="h-5 w-5 text-purple-600" />
                    Platform Branding
                  </CardTitle>
                  <CardDescription>This logo appears in all clinic dashboards (Admin, Doctor, Compounder).</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="flex items-center gap-6">
                    <div className="h-20 w-20 rounded-xl bg-white border-2 border-purple-100 flex items-center justify-center overflow-hidden shadow-sm">
                      {brandLogo ? (
                        <img src={brandLogo} alt="Brand" className="h-full w-full object-contain p-2" />
                      ) : (
                        <div className="h-16 w-16 rounded-lg bg-purple-600 flex items-center justify-center text-white font-bold text-2xl">A</div>
                      )}
                    </div>
                    <div className="flex-1">
                      <p className="text-sm font-semibold text-slate-700 mb-1">ArogyaMai Brand Logo</p>
                      <p className="text-xs text-slate-500 mb-3">PNG or SVG recommended. Max 2MB. Updates instantly across all clinics.</p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={() => brandLogoInputRef.current?.click()} disabled={uploadingBrand}>
                          {uploadingBrand ? <><Loader2 className="mr-1 h-3 w-3 animate-spin" /> Uploading...</> : <><Upload className="mr-1 h-3 w-3" /> Upload Brand Logo</>}
                        </Button>
                        {brandLogo && (
                          <Button variant="outline" size="sm" onClick={removeBrandLogo} disabled={uploadingBrand} className="text-red-600 border-red-200 hover:bg-red-50">
                            <Trash2 className="mr-1 h-3 w-3" /> Remove
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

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
                        <div className="flex items-center gap-2 text-xs text-slate-500">
                          <Stethoscope className="h-3.5 w-3.5" /> {clinic.doctorCount || 0} doctors
                        </div>
                        {clinic.emergency_mode && <Badge className="bg-red-100 text-red-700 animate-pulse">🚨 Emergency</Badge>}
                        <div className="flex gap-2 pt-2">
                          <Button size="sm" onClick={() => openManage(clinic)} className="flex-1 bg-purple-600 hover:bg-purple-700">
                            <SlidersHorizontal className="mr-1 h-4 w-4" /> Manage
                          </Button>
                          <Button
                            variant={clinic.is_active !== false ? "destructive" : "default"}
                            size="sm"
                            onClick={async () => {
                              const supabase = createClient()
                              const next = clinic.is_active === false
                              const { error } = await supabase.from("clinics").update({ is_active: next }).eq("id", clinic.id)
                              if (error) toast.error("Failed: " + (error?.message || "Unknown error"))
                              else { toast.success(next ? "✅ Activated" : "🚫 Suspended"); loadClinics() }
                            }}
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
          </>
        )}

        {selectedClinic && (
          <>
            <header className="bg-white border-b border-slate-200 px-4 md:px-8 py-4 flex justify-between items-center sticky top-0 z-30">
              <div className="flex items-center gap-3">
                <Button variant="outline" size="sm" onClick={() => setSelectedClinic(null)}>
                  <ArrowLeft className="mr-1 h-4 w-4" /> Back
                </Button>
                <div>
                  <h2 className="text-lg md:text-xl font-bold text-slate-900">{selectedClinic.name}</h2>
                  <p className="text-xs text-slate-500">Full technical control</p>
                </div>
              </div>
              <div className="flex gap-2">
                {selectedClinic.emergency_mode && <Badge className="bg-red-100 text-red-700 animate-pulse">🚨 Emergency</Badge>}
                <Badge className={selectedClinic.is_active !== false ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                  {selectedClinic.is_active !== false ? "Active" : "Suspended"}
                </Badge>
              </div>
            </header>

            <div className="p-4 md:p-8 max-w-6xl mx-auto space-y-6">
              <div className="flex gap-2 bg-white p-1.5 rounded-xl border border-slate-200 overflow-x-auto">
                {([
                  { key: "controls", label: "Controls", icon: SlidersHorizontal },
                  { key: "staff", label: `Staff (${clinicStaff.length})`, icon: Users },
                  { key: "doctors", label: `Doctors (${clinicDoctors.length})`, icon: Stethoscope },
                  { key: "roster", label: "Roster", icon: CalendarDays },
                  { key: "activity", label: `Today (${clinicActivity.length})`, icon: Activity },
                ] as const).map(tab => (
                  <button
                    key={tab.key}
                    onClick={() => setManageTab(tab.key)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium transition-all flex items-center gap-2 flex-shrink-0 ${manageTab === tab.key ? "bg-purple-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}
                  >
                    <tab.icon className="h-4 w-4" /> {tab.label}
                  </button>
                ))}
              </div>

              {manageLoading && <p className="text-center text-slate-500 py-8">Loading clinic data...</p>}

              {!manageLoading && manageTab === "controls" && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Platform Branding (read-only here, managed from main screen) */}
                  <Card className="border-purple-200 bg-gradient-to-r from-purple-50 to-white lg:col-span-2">
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2">
                        <Crown className="h-4 w-4 text-purple-600" />
                        Platform Branding
                      </CardTitle>
                      <CardDescription>Managed from the main Super Admin screen. Visible across all clinics.</CardDescription>
                    </CardHeader>
                    <CardContent>
                      <div className="flex items-center gap-4">
                        <div className="h-16 w-16 rounded-xl bg-white border-2 border-purple-100 flex items-center justify-center overflow-hidden shadow-sm">
                          {brandLogo ? (
                            <img src={brandLogo} alt="Brand" className="h-full w-full object-contain p-2" />
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-purple-600 flex items-center justify-center text-white font-bold text-xl">A</div>
                          )}
                        </div>
                        <div className="flex-1">
                          <p className="text-sm font-semibold text-slate-700">ArogyaMai Brand</p>
                          <p className="text-xs text-slate-500">Click the logo in the sidebar to change it.</p>
                        </div>
                        <Button variant="outline" size="sm" onClick={() => { setSelectedClinic(null); setTimeout(() => brandLogoInputRef.current?.click(), 100) }}>
                          <Camera className="mr-1 h-3 w-3" /> Change
                        </Button>
                      </div>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2"><Building2 className="h-4 w-4 text-purple-600" /> Clinic Details</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <form onSubmit={saveControls} className="space-y-4">
                        <div><Label className="text-xs">Clinic Name</Label><Input value={ctrl.name} onChange={e => setCtrl({ ...ctrl, name: e.target.value })} className="mt-1" /></div>
                        <div><Label className="text-xs">Address</Label><Textarea value={ctrl.address} onChange={e => setCtrl({ ...ctrl, address: e.target.value })} rows={2} className="mt-1" /></div>
                        <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <p className="text-xs font-semibold text-slate-700">Contact Numbers</p>
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div><Label className="text-xs flex items-center gap-1"><Phone className="h-3 w-3" /> Clinic Phone</Label><Input value={ctrl.phone} onChange={e => setCtrl({ ...ctrl, phone: e.target.value })} placeholder="+91..." className="mt-1" /></div>
                            <div><Label className="text-xs flex items-center gap-1"><MessageCircle className="h-3 w-3" /> WhatsApp</Label><Input value={ctrl.whatsapp_number} onChange={e => setCtrl({ ...ctrl, whatsapp_number: e.target.value })} placeholder="+91..." className="mt-1" /></div>
                            <div><Label className="text-xs flex items-center gap-1"><User className="h-3 w-3" /> Owner Phone</Label><Input value={ctrl.owner_phone} onChange={e => setCtrl({ ...ctrl, owner_phone: e.target.value })} placeholder="+91..." className="mt-1" /></div>
                          </div>
                        </div>
                        <div><Label className="text-xs">Token Prefix</Label><Input value={ctrl.token_prefix} onChange={e => setCtrl({ ...ctrl, token_prefix: e.target.value })} maxLength={3} className="mt-1" /></div>
                        <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <p className="text-xs font-semibold text-slate-700">Clinic Logo</p>
                          <div className="flex items-center gap-4">
                            <div className="h-16 w-16 rounded-lg bg-white border border-slate-200 flex items-center justify-center overflow-hidden flex-shrink-0">
                              {ctrl.logo_url ? <img src={ctrl.logo_url} alt="Logo" className="h-full w-full object-contain p-1" /> : <Building2 className="h-6 w-6 text-slate-300" />}
                            </div>
                            <div className="flex-1">
                              <p className="text-xs text-slate-500 mb-2">Shown in admin/doctor/compounder sidebars. PNG/SVG, max 2MB.</p>
                              <div className="flex gap-2">
                                <Button type="button" variant="outline" size="sm" onClick={() => logoInputRef.current?.click()} disabled={uploadingLogo}>
                                  {uploadingLogo ? <><Loader2 className="mr-1 h-3 w-3 animate-spin" /> Uploading...</> : <><Plus className="mr-1 h-3 w-3" /> Upload</>}
                                </Button>
                                {ctrl.logo_url && <Button type="button" variant="outline" size="sm" onClick={removeLogo} disabled={uploadingLogo}><Trash2 className="mr-1 h-3 w-3" /> Remove</Button>}
                              </div>
                            </div>
                          </div>
                        </div>
                        <Button type="submit" disabled={savingCtrl} className="bg-purple-600 hover:bg-purple-700">
                          <Save className="mr-2 h-4 w-4" /> {savingCtrl ? "Saving..." : "Save Details"}
                        </Button>
                      </form>
                    </CardContent>
                  </Card>

                  <Card>
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2"><SlidersHorizontal className="h-4 w-4 text-purple-600" /> Operational Switches</CardTitle>
                      <CardDescription>Changes apply instantly.</CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-3">
                      {([
                        { key: "is_active", label: "Clinic Active", desc: "OFF = suspend entire clinic", color: "bg-green-600" },
                        { key: "emergency_mode", label: "Emergency Mode", desc: "ON = pause the patient queue", color: "bg-red-600" },
                        { key: "is_transactional", label: "Financial Transactions", desc: "OFF = privacy / queue-only mode", color: "bg-purple-600" },
                        { key: "require_booking_fee", label: "Require Booking Fee", desc: "ON = strict booking flow", color: "bg-blue-600" },
                      ] as const).map(sw => (
                        <div key={sw.key} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-200">
                          <div>
                            <p className="text-sm font-medium text-slate-700">{sw.label}</p>
                            <p className="text-xs text-slate-500">{sw.desc}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => updateClinic({ [sw.key]: !ctrl[sw.key] }, `${sw.label}: ${!ctrl[sw.key] ? "ON" : "OFF"}`)}
                            className={`relative h-7 w-12 rounded-full transition-colors ${ctrl[sw.key] ? sw.color : "bg-slate-300"}`}
                          >
                            <span className={`absolute top-1 h-5 w-5 rounded-full bg-white transition-all ${ctrl[sw.key] ? "left-6" : "left-1"}`} />
                          </button>
                        </div>
                      ))}
                    </CardContent>
                  </Card>

                  <Card className="lg:col-span-2 border-red-200">
                    <CardHeader>
                      <CardTitle className="text-base flex items-center gap-2 text-red-600"><AlertTriangle className="h-4 w-4" /> Danger Zone</CardTitle>
                    </CardHeader>
                    <CardContent className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <p className="text-sm text-slate-600">Permanently delete this clinic with all staff, doctors, rosters and appointments.</p>
                      <Button variant="destructive" onClick={deleteClinic} disabled={deleting}>
                        {deleting ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Deleting...</> : <><Trash2 className="mr-2 h-4 w-4" /> Delete Clinic</>}
                      </Button>
                    </CardContent>
                  </Card>
                </div>
              )}

              {!manageLoading && manageTab === "staff" && (
                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <Card className="lg:col-span-1 h-fit">
                    <CardHeader><CardTitle className="text-base flex items-center gap-2"><Shield className="h-4 w-4 text-purple-600" /> Add Staff</CardTitle></CardHeader>
                    <CardContent>
                      <form onSubmit={handleAddStaff} className="space-y-3">
                        <div><Label className="text-xs">Role</Label>
                          <select value={staffForm.role} onChange={e => setStaffForm({ ...staffForm, role: e.target.value })} className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white mt-1">
                            <option value="doctor">Doctor</option>
                            <option value="compounder">Compounder</option>
                            <option value="admin">Admin</option>
                          </select>
                        </div>
                        <div><Label className="text-xs">Full Name</Label><Input value={staffForm.fullName} onChange={e => setStaffForm({ ...staffForm, fullName: e.target.value })} required className="mt-1" /></div>
                        <div><Label className="text-xs">Email</Label><Input type="email" value={staffForm.email} onChange={e => setStaffForm({ ...staffForm, email: e.target.value })} required className="mt-1" /></div>
                        <div><Label className="text-xs">Password</Label><Input type="password" value={staffForm.password} onChange={e => setStaffForm({ ...staffForm, password: e.target.value })} minLength={6} required className="mt-1" /></div>
                        <div><Label className="text-xs">Phone</Label><Input value={staffForm.phone} onChange={e => setStaffForm({ ...staffForm, phone: e.target.value })} className="mt-1" /></div>
                        {staffForm.role === "doctor" && (
                          <>
                            <div><Label className="text-xs">Specialty</Label><Input value={staffForm.specialty} onChange={e => setStaffForm({ ...staffForm, specialty: e.target.value })} className="mt-1" /></div>
                            <div><Label className="text-xs">Fee (₹)</Label><Input type="number" value={staffForm.fee} onChange={e => setStaffForm({ ...staffForm, fee: Number(e.target.value) })} className="mt-1" /></div>
                          </>
                        )}
                        <Button type="submit" disabled={addingStaff} className="w-full bg-purple-600 hover:bg-purple-700">
                          <Plus className="mr-2 h-4 w-4" /> {addingStaff ? "Adding..." : "Add Staff"}
                        </Button>
                      </form>
                    </CardContent>
                  </Card>

                  <Card className="lg:col-span-2">
                    <CardHeader><CardTitle className="text-base">All Staff ({clinicStaff.length})</CardTitle><CardDescription className="text-xs">Super Admin can override profile pictures for any staff member.</CardDescription></CardHeader>
                    <CardContent className="space-y-3">
                      {clinicStaff.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No staff in this clinic.</p> :
                        clinicStaff.map(s => {
                          const avatar = getStaffAvatar(s)
                          const doctorId = getDoctorIdForStaff(s)
                          const isUploading = uploadingStaffId === s.id
                          return (
                            <div key={s.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100 gap-3">
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                <div className="relative flex-shrink-0">
                                  {avatar ? (
                                    <img src={avatar} alt={s.full_name} className="h-11 w-11 rounded-full object-cover border-2 border-white shadow-sm" />
                                  ) : (
                                    <div className={`h-11 w-11 rounded-full flex items-center justify-center font-bold text-white ${s.role === 'doctor' ? 'bg-blue-600' : s.role === 'compounder' ? 'bg-emerald-600' : 'bg-purple-600'}`}>
                                      {(s.full_name || s.email).charAt(0).toUpperCase()}
                                    </div>
                                  )}
                                  {isUploading && <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center"><Loader2 className="h-4 w-4 animate-spin text-white" /></div>}
                                  <button
                                    onClick={() => setStaffAvatarTarget({ id: s.id, role: s.role, doctorId })}
                                    className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-md hover:bg-purple-700"
                                    title="Change profile picture (Super Admin override)"
                                  >
                                    <Camera className="h-2.5 w-2.5" />
                                  </button>
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <p className="font-bold text-slate-900 text-sm truncate">{s.full_name || s.email}</p>
                                    {roleBadge(s.role)}
                                  </div>
                                  <p className="text-xs text-slate-500 truncate">{s.email}{s.phone && ` • 📞 ${s.phone}`}</p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1 flex-shrink-0">
                                {avatar && (
                                  <Button variant="ghost" size="sm" onClick={() => removeStaffAvatar(s)} className="text-red-500 hover:text-red-700 hover:bg-red-50" title="Remove picture">
                                    <Trash2 className="h-4 w-4" />
                                  </Button>
                                )}
                                <Button variant="ghost" size="sm" onClick={() => removeStaff(s)}>
                                  <Trash2 className="h-4 w-4 text-red-500" />
                                </Button>
                              </div>
                            </div>
                          )
                        })}
                    </CardContent>
                  </Card>
                </div>
              )}

              {!manageLoading && manageTab === "doctors" && (
                <Card>
                  <CardHeader><CardTitle className="text-base">Doctors ({clinicDoctors.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-3">
                    {clinicDoctors.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No doctors in this clinic.</p> :
                      clinicDoctors.map(d => (
                        <div key={d.id} className="flex flex-col md:flex-row md:items-center justify-between p-4 bg-slate-50 rounded-lg border border-slate-100 gap-3">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="relative flex-shrink-0">
                              {d.profile_picture ? (
                                <img src={d.profile_picture} alt={d.name} className="h-12 w-12 rounded-full object-cover border-2 border-white shadow-sm" />
                              ) : (
                                <div className="h-12 w-12 rounded-full bg-blue-600 flex items-center justify-center text-white font-bold text-lg">
                                  {(d.name || "D").charAt(0).toUpperCase()}
                                </div>
                              )}
                              <button
                                onClick={() => {
                                  const staff = clinicStaff.find((s: any) => s.role === 'doctor' && getDoctorIdForStaff(s) === d.id)
                                  if (staff) setStaffAvatarTarget({ id: staff.id, role: 'doctor', doctorId: d.id })
                                }}
                                className="absolute -bottom-1 -right-1 h-5 w-5 rounded-full bg-purple-600 text-white flex items-center justify-center shadow-md hover:bg-purple-700"
                                title="Change photo"
                              >
                                <Camera className="h-2.5 w-2.5" />
                              </button>
                            </div>
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-bold text-slate-900">{d.name}</p>
                                <Badge className={d.is_active ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}>
                                  {d.is_active ? "Active" : "Inactive"}
                                </Badge>
                              </div>
                              <p className="text-xs text-slate-500 mt-1">{d.specialty || "General"}{d.degree && ` • ${d.degree}`}{d.designation && ` • ${d.designation}`}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-3">
                            <div className="flex items-center gap-1">
                              <span className="text-xs text-slate-500">Fee ₹</span>
                              <Input
                                type="number"
                                defaultValue={d.consultation_fee}
                                onBlur={e => { if (Number(e.target.value) !== d.consultation_fee) updateDoctorFee(d, Number(e.target.value)) }}
                                className="w-24 h-8 text-xs"
                              />
                            </div>
                            <Button variant={d.is_active ? "destructive" : "default"} size="sm" onClick={() => toggleDoctorActive(d)}>
                              <Power className="mr-1 h-4 w-4" /> {d.is_active ? "Deactivate" : "Activate"}
                            </Button>
                          </div>
                        </div>
                      ))}
                  </CardContent>
                </Card>
              )}

              {!manageLoading && manageTab === "roster" && (
                <RosterManager clinicId={selectedClinic.id} />
              )}

              {!manageLoading && manageTab === "activity" && (
                <Card>
                  <CardHeader><CardTitle className="text-base flex items-center gap-2"><Activity className="h-4 w-4 text-purple-600" /> Today's Appointments ({clinicActivity.length})</CardTitle></CardHeader>
                  <CardContent className="space-y-2 max-h-[500px] overflow-y-auto">
                    {clinicActivity.length === 0 ? <p className="text-sm text-slate-500 text-center py-8">No appointments today.</p> :
                      clinicActivity.map(a => (
                        <div key={a.id} className="flex items-center justify-between p-3 bg-slate-50 rounded-lg border border-slate-100 gap-2">
                          <div className="flex items-center gap-3 flex-1 min-w-0">
                            <div className="h-8 w-8 rounded-full bg-purple-100 flex items-center justify-center font-bold text-purple-700 text-xs flex-shrink-0">{a.token_number || "-"}</div>
                            <div className="flex-1 min-w-0">
                              <p className="font-medium text-slate-900 text-sm truncate">{a.patient_name}</p>
                              <p className="text-xs text-slate-500 truncate">{a.doctors?.name || "No doctor"}{a.patient_phone && ` • 📞 ${a.patient_phone}`}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 flex-shrink-0">
                            <span className="text-xs text-slate-400 hidden sm:flex items-center gap-1"><Clock className="h-3 w-3" /> {new Date(a.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            <Badge variant={a.status === "completed" ? "default" : "secondary"} className={a.status === "completed" ? "bg-green-100 text-green-700" : ""}>{a.status}</Badge>
                          </div>
                        </div>
                      ))}
                  </CardContent>
                </Card>
              )}
            </div>
          </>
        )}
      </main>

      {createModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-lg max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex justify-between items-center">
              <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2"><Plus className="h-5 w-5 text-purple-600" /> New Clinic</h3>
              <button onClick={() => setCreateModal(false)} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <form onSubmit={handleCreateClinic} className="p-6 space-y-4">
              <div><Label className="text-sm font-medium">Clinic Name *</Label><Input value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} placeholder="e.g. City Care Clinic" required className="mt-1" /></div>
              <div><Label className="text-sm font-medium">Address</Label><Textarea value={form.address} onChange={e => setForm({ ...form, address: e.target.value })} rows={2} className="mt-1" /></div>
              <div className="space-y-3 p-3 bg-slate-50 rounded-lg border border-slate-200">
                <p className="text-xs font-semibold text-slate-700">Contact Numbers</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div><Label className="text-xs flex items-center gap-1"><Phone className="h-3 w-3" /> Clinic Phone</Label><Input value={form.phone} onChange={e => setForm({ ...form, phone: e.target.value })} placeholder="+91..." className="mt-1" /></div>
                  <div><Label className="text-xs flex items-center gap-1"><MessageCircle className="h-3 w-3" /> WhatsApp</Label><Input value={form.whatsapp_number} onChange={e => setForm({ ...form, whatsapp_number: e.target.value })} placeholder="+91..." className="mt-1" /></div>
                  <div><Label className="text-xs flex items-center gap-1"><User className="h-3 w-3" /> Owner Phone</Label><Input value={form.owner_phone} onChange={e => setForm({ ...form, owner_phone: e.target.value })} placeholder="+91..." className="mt-1" /></div>
                </div>
              </div>
              <div className="pt-2 border-t border-slate-100">
                <p className="text-xs font-bold text-purple-600 uppercase tracking-wide mb-3">Admin Account</p>
                <div className="space-y-3">
                  <div><Label className="text-sm font-medium">Admin Email *</Label><Input type="email" value={form.adminEmail} onChange={e => setForm({ ...form, adminEmail: e.target.value })} required className="mt-1" /></div>
                  <div><Label className="text-sm font-medium">Admin Name</Label><Input value={form.adminName} onChange={e => setForm({ ...form, adminName: e.target.value })} className="mt-1" /></div>
                  <div><Label className="text-sm font-medium">Admin Password *</Label><Input type="password" value={form.adminPassword} onChange={e => setForm({ ...form, adminPassword: e.target.value })} minLength={6} required className="mt-1" /></div>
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

      <input ref={brandLogoInputRef} type="file" accept="image/*" onChange={handleBrandLogoUpload} className="hidden" />
      <input ref={logoInputRef} type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
      <input ref={staffAvatarInputRef} type="file" accept="image/*" onChange={handleStaffAvatarUpload} className="hidden" />
    </div>
  )
}