"use client"

import { useState, useEffect, useMemo, useRef } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Label } from "@/components/ui/label"
import { LogOut, Phone, Stethoscope, Users, CheckCircle, Clock, Menu, X, FileText, Plus, Trash2, Save, Eye, History, Calendar, Search, User, Camera, Upload, GraduationCap, Briefcase, Mail } from "lucide-react"
import { toast } from "sonner"

export default function DoctorDashboard() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [clinicId, setClinicId] = useState<string | null>(null)
  const [doctorId, setDoctorId] = useState<string | null>(null)
  const [doctorData, setDoctorData] = useState<any>(null)
  const [sidebarOpen, setSidebarOpen] = useState(false)
  
  const [activeSection, setActiveSection] = useState<"queue" | "history" | "profile">("queue")
  
  const [waitingQueue, setWaitingQueue] = useState<any[]>([])
  const [completedQueue, setCompletedQueue] = useState<any[]>([])
  const [pastHistory, setPastHistory] = useState<any[]>([])
  const [activeTab, setActiveTab] = useState<"waiting" | "completed">("waiting")
  const [historySearch, setHistorySearch] = useState("")
  
  const [profileForm, setProfileForm] = useState({
    name: "",
    specialty: "",
    designation: "",
    degree: "",
    phone: "",
    email: "",
    bio: "",
    profile_picture: ""
  })
  const [savingProfile, setSavingProfile] = useState(false)
  const [uploadingImage, setUploadingImage] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  
  const [prescriptionModal, setPrescriptionModal] = useState<{ open: boolean; apptId: string | null; patientName: string; phone: string }>({ open: false, apptId: null, patientName: "", phone: "" })
  const [viewPrescription, setViewPrescription] = useState<{ open: boolean; data: any }>({ open: false, data: null })
  const [historyModal, setHistoryModal] = useState<{ open: boolean; phone: string; patientName: string; history: any[] }>({ open: false, phone: "", patientName: "", history: [] })
  
  const [prescriptionForm, setPrescriptionForm] = useState({
    symptoms: "",
    diagnosis: "",
    medications: [{ name: "", dosage: "", frequency: "", duration: "" }],
    notes: "",
    followUp: ""
  })

  // Realtime subscription
  useEffect(() => {
    const supabase = createClient()
    let cancelled = false
    let realtimeChannel: any = null

    const fetchQueueData = async (clinicId: string, docId: string) => {
      const today = new Date()
      today.setHours(0, 0, 0, 0)

      const [waitingRes, completedRes, historyRes] = await Promise.all([
        supabase.from("appointments").select("*").eq("clinic_id", clinicId).eq("doctor_id", docId).in("status", ["waiting", "in_consultation"]).order("created_at", { ascending: true }),
        supabase.from("appointments").select("*").eq("clinic_id", clinicId).eq("doctor_id", docId).eq("status", "completed").gte("created_at", today.toISOString()).order("created_at", { ascending: false }),
        supabase.from("appointments").select("*").eq("clinic_id", clinicId).eq("doctor_id", docId).eq("status", "completed").lt("created_at", today.toISOString()).order("created_at", { ascending: false })
      ])

      if (waitingRes.data) setWaitingQueue(waitingRes.data)
      if (completedRes.data) setCompletedQueue(completedRes.data)
      if (historyRes.data) setPastHistory(historyRes.data)
    }

    const setup = async () => {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user || cancelled) return

      const { data: profile } = await supabase.from("profiles")
        .select("clinic_id, role, email, phone, full_name")
        .eq("id", user.id).single()

      if (!profile || profile.role !== "doctor") {
        router.replace("/login")
        return
      }
      setClinicId(profile.clinic_id)

      const { data: doctor } = await supabase.from("doctors")
        .select("*")
        .eq("user_id", user.id)
        .eq("clinic_id", profile.clinic_id)
        .single()

      if (!doctor) {
        toast.error("Doctor profile not found for this clinic.")
        setLoading(false)
        return
      }
      setDoctorId(doctor.id)
      setDoctorData(doctor)

      setProfileForm({
        name: doctor.name || profile.full_name || "",
        specialty: doctor.specialty || "",
        designation: doctor.designation || "",
        degree: doctor.degree || "",
        phone: profile.phone || doctor.phone || "",
        email: profile.email || doctor.email || "",
        bio: doctor.bio || "",
        profile_picture: doctor.profile_picture || ""
      })

      await fetchQueueData(profile.clinic_id, doctor.id)
      
      if (cancelled) return

      // Realtime subscription
      realtimeChannel = supabase
        .channel(`doctor-queue-${user.id}`)
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'appointments',
            filter: `clinic_id=eq.${profile.clinic_id}`
          },
          () => {
            fetchQueueData(profile.clinic_id, doctor.id)
          }
        )
        .subscribe()

      setLoading(false)
    }

    setup()

    return () => {
      cancelled = true
      if (realtimeChannel) {
        supabase.removeChannel(realtimeChannel)
      }
    }
  }, [])

  const groupedHistory = useMemo(() => {
    const groups: Record<string, { name: string; phone: string; visits: any[]; lastVisit: Date }> = {}
    pastHistory.forEach(appt => {
      const key = appt.patient_phone || appt.id
      if (!groups[key]) {
        groups[key] = { name: appt.patient_name, phone: appt.patient_phone, visits: [], lastVisit: new Date(appt.created_at) }
      }
      groups[key].visits.push(appt)
      if (new Date(appt.created_at) > groups[key].lastVisit) {
        groups[key].lastVisit = new Date(appt.created_at)
      }
    })
    return Object.values(groups).sort((a, b) => b.lastVisit.getTime() - a.lastVisit.getTime())
  }, [pastHistory])

  const filteredHistory = useMemo(() => {
    if (!historySearch.trim()) return groupedHistory
    const q = historySearch.toLowerCase()
    return groupedHistory.filter(p => p.name.toLowerCase().includes(q) || p.phone?.toLowerCase().includes(q))
  }, [groupedHistory, historySearch])

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.type.startsWith('image/')) {
      toast.error("Please select an image file")
      return
    }

    if (file.size > 5 * 1024 * 1024) {
      toast.error("Image size must be less than 5MB")
      return
    }

    setUploadingImage(true)
    try {
      const supabase = createClient()
      const fileExt = file.name.split('.').pop()
      const fileName = `${doctorId}-${Date.now()}.${fileExt}`
      const filePath = `${fileName}`

      if (profileForm.profile_picture) {
        const oldPath = profileForm.profile_picture.split('/').pop()
        if (oldPath) {
          await supabase.storage.from('doctor-profiles').remove([oldPath])
        }
      }

      const { error: uploadError } = await supabase.storage
        .from('doctor-profiles')
        .upload(filePath, file, { upsert: true })

      if (uploadError) throw uploadError

      const { data: { publicUrl } } = supabase.storage
        .from('doctor-profiles')
        .getPublicUrl(filePath)

      const { error: dbError } = await supabase.from("doctors")
        .update({ profile_picture: publicUrl })
        .eq("id", doctorId)

      if (dbError) throw dbError

      setProfileForm(prev => ({ ...prev, profile_picture: publicUrl }))
      toast.success("Profile picture uploaded successfully")
    } catch (error: any) {
      console.error("Upload error:", error)
      toast.error("Failed to upload image: " + error.message)
    } finally {
      setUploadingImage(false)
    }
  }

  const saveProfile = async () => {
    if (!doctorId) {
      toast.error("Doctor ID not found")
      return
    }
    
    setSavingProfile(true)
    const supabase = createClient()
    
    const { error: doctorError } = await supabase.from("doctors")
      .update({
        name: profileForm.name,
        specialty: profileForm.specialty,
        designation: profileForm.designation || null,
        degree: profileForm.degree || null,
        bio: profileForm.bio || null,
        profile_picture: profileForm.profile_picture || null,
        updated_at: new Date().toISOString()
      })
      .eq("id", doctorId)

    if (doctorError) {
      console.error("Doctor update error:", doctorError)
      toast.error("Failed to save profile: " + doctorError.message)
      setSavingProfile(false)
      return
    }

    const { data: { user } } = await supabase.auth.getUser()
    const { error: profileError } = await supabase.from("profiles")
      .update({
        email: profileForm.email,
        phone: profileForm.phone,
        full_name: profileForm.name
      })
      .eq("id", user?.id)

    if (profileError) {
      console.error("Profile update error:", profileError)
      toast.error("Failed to save contact info: " + profileError.message)
      setSavingProfile(false)
      return
    }

    toast.success("Profile updated successfully")
    
    const { data: refreshedDoctor } = await supabase.from("doctors")
      .select("*")
      .eq("id", doctorId)
      .single()
    
    const { data: refreshedProfile } = await supabase.from("profiles")
      .select("email, phone, full_name")
      .eq("id", user?.id)
      .single()

    if (refreshedDoctor && refreshedProfile) {
      setDoctorData(refreshedDoctor)
      setProfileForm({
        name: refreshedDoctor.name || refreshedProfile.full_name || "",
        specialty: refreshedDoctor.specialty || "",
        designation: refreshedDoctor.designation || "",
        degree: refreshedDoctor.degree || "",
        phone: refreshedProfile.phone || "",
        email: refreshedProfile.email || "",
        bio: refreshedDoctor.bio || "",
        profile_picture: refreshedDoctor.profile_picture || ""
      })
    }
    
    setSavingProfile(false)
  }

  const openPrescription = (appt: any) => {
    setPrescriptionForm({ symptoms: "", diagnosis: "", medications: [{ name: "", dosage: "", frequency: "", duration: "" }], notes: "", followUp: "" })
    setPrescriptionModal({ open: true, apptId: appt.id, patientName: appt.patient_name, phone: appt.patient_phone })
  }

  const addMedication = () => setPrescriptionForm(prev => ({ ...prev, medications: [...prev.medications, { name: "", dosage: "", frequency: "", duration: "" }] }))
  const removeMedication = (index: number) => setPrescriptionForm(prev => ({ ...prev, medications: prev.medications.filter((_, i) => i !== index) }))
  const updateMedication = (index: number, field: string, value: string) => setPrescriptionForm(prev => ({ ...prev, medications: prev.medications.map((med, i) => i === index ? { ...med, [field]: value } : med) }))

  const savePrescription = async () => {
    if (!prescriptionModal.apptId) return
    const supabase = createClient()
    const prescriptionData = {
      symptoms: prescriptionForm.symptoms,
      diagnosis: prescriptionForm.diagnosis,
      medications: prescriptionForm.medications.filter(m => m.name.trim()),
      notes: prescriptionForm.notes,
      followUp: prescriptionForm.followUp,
      createdAt: new Date().toISOString()
    }

    const { error } = await supabase.from("appointments")
      .update({ prescription: prescriptionData, status: "completed" })
      .eq("id", prescriptionModal.apptId)

    if (error) {
      toast.error("Failed to save prescription: " + error.message)
    } else {
      toast.success("Prescription saved successfully")
      setPrescriptionModal({ open: false, apptId: null, patientName: "", phone: "" })
      const completedAppt = waitingQueue.find(a => a.id === prescriptionModal.apptId)
      if (completedAppt) {
        setWaitingQueue(prev => prev.filter(a => a.id !== prescriptionModal.apptId))
        setCompletedQueue(prev => [{ ...completedAppt, prescription: prescriptionData, status: 'completed' }, ...prev])
      }
    }
  }

  const viewPatientPrescription = (appt: any) => setViewPrescription({ open: true, data: appt.prescription })

  const loadPatientHistory = async (phone: string, name: string) => {
    if (!phone) { toast.error("No phone number recorded for this patient."); return }
    const supabase = createClient()
    const { data } = await supabase.from("appointments").select("*").eq("patient_phone", phone).eq("doctor_id", doctorId).eq("status", "completed").order("created_at", { ascending: false })
    setHistoryModal({ open: true, phone, patientName: name, history: data || [] })
  }

  const handleLogout = async () => {
    const supabase = createClient()
    await supabase.auth.signOut()
    router.push("/login")
  }

  if (loading) return <div className="flex h-screen items-center justify-center bg-slate-50">Loading...</div>

  return (
    <div className="flex h-screen bg-slate-50">
      {sidebarOpen && <div className="fixed inset-0 bg-black/50 z-40 md:hidden" onClick={() => setSidebarOpen(false)} />}

      <aside className={`fixed md:static inset-y-0 left-0 z-50 w-72 bg-white border-r border-slate-200 flex flex-col transform transition-transform duration-200 ${sidebarOpen ? "translate-x-0" : "-translate-x-full"} md:translate-x-0`}>
        <div className="p-6 border-b border-slate-200">
          <div className="flex items-center gap-3">
            <div className="relative">
              {profileForm.profile_picture ? (
                <img src={profileForm.profile_picture} alt="Profile" className="h-14 w-14 rounded-full object-cover border-2 border-blue-100" />
              ) : (
                <div className="h-14 w-14 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center text-white font-bold text-xl border-2 border-blue-100">
                  {profileForm.name ? profileForm.name.charAt(0).toUpperCase() : 'D'}
                </div>
              )}
              <button onClick={() => fileInputRef.current?.click()} className="absolute -bottom-1 -right-1 h-6 w-6 rounded-full bg-blue-600 text-white flex items-center justify-center hover:bg-blue-700 shadow-md" title="Change photo">
                <Camera className="h-3 w-3" />
              </button>
              <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
            </div>
            <div className="flex-1 min-w-0">
              <h2 className="font-bold text-slate-900 truncate text-sm">{profileForm.name || "Doctor"}</h2>
              {profileForm.specialty && <p className="text-xs text-blue-600 font-medium truncate">{profileForm.specialty}</p>}
              {profileForm.designation && <p className="text-xs text-slate-500 truncate">{profileForm.designation}</p>}
            </div>
          </div>
        </div>
        
        <nav className="flex-1 p-4 space-y-2">
          <button onClick={() => { setActiveSection("queue"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeSection === "queue" ? "bg-blue-50 text-blue-700 border border-blue-100" : "text-slate-600 hover:bg-slate-100"}`}>
            <Stethoscope className="h-5 w-5" /> Patient Queue
            {waitingQueue.length > 0 && <Badge className="ml-auto bg-blue-600 text-white">{waitingQueue.length}</Badge>}
          </button>
          <button onClick={() => { setActiveSection("history"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeSection === "history" ? "bg-purple-50 text-purple-700 border border-purple-100" : "text-slate-600 hover:bg-slate-100"}`}>
            <History className="h-5 w-5" /> Patient History
            {groupedHistory.length > 0 && <Badge className="ml-auto bg-purple-600 text-white">{groupedHistory.length}</Badge>}
          </button>
          <button onClick={() => { setActiveSection("profile"); setSidebarOpen(false) }} className={`w-full flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-medium transition-colors ${activeSection === "profile" ? "bg-slate-100 text-slate-900 border border-slate-200" : "text-slate-600 hover:bg-slate-100"}`}>
            <User className="h-5 w-5" /> Profile
          </button>
        </nav>

        <div className="p-4 border-t border-slate-200">
          <Button variant="ghost" onClick={handleLogout} className="w-full justify-start text-slate-500 hover:text-red-600 hover:bg-red-50">
            <LogOut className="mr-2 h-4 w-4" /> Logout
          </Button>
        </div>
      </aside>

      <main className="flex-1 overflow-y-auto">
        <header className="bg-white border-b border-slate-200 px-4 md:px-8 py-3 md:py-4 flex justify-between items-center sticky top-0 z-30">
          <div className="flex items-center gap-3">
            <button onClick={() => setSidebarOpen(true)} className="md:hidden text-slate-700 hover:text-blue-600"><Menu className="h-6 w-6" /></button>
            <div>
              <h2 className="text-lg md:text-xl font-bold text-slate-900">
                {activeSection === "queue" ? "My Patient Queue" : activeSection === "history" ? "Patient History" : "My Profile"}
              </h2>
              <p className="text-xs md:text-sm text-slate-500">Welcome back, {profileForm.name || "Doctor"}</p>
            </div>
          </div>
          {activeSection === "queue" && (
            <div className="flex gap-3 md:gap-4">
              <div className="text-center px-3 md:px-4 py-2 bg-slate-100 rounded-lg">
                <div className="text-xl md:text-2xl font-bold text-blue-600">{waitingQueue.length}</div>
                <p className="text-[10px] md:text-xs text-slate-500">Waiting</p>
              </div>
              <div className="text-center px-3 md:px-4 py-2 bg-slate-100 rounded-lg">
                <div className="text-xl md:text-2xl font-bold text-green-600">{completedQueue.length}</div>
                <p className="text-[10px] md:text-xs text-slate-500">Completed</p>
              </div>
            </div>
          )}
        </header>

        <div className="p-4 md:p-8 max-w-5xl mx-auto">
          {activeSection === "queue" && (
            <>
              <div className="flex gap-2 mb-6 bg-white p-1 rounded-lg border border-slate-200 w-fit">
                <button onClick={() => setActiveTab("waiting")} className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${activeTab === "waiting" ? "bg-blue-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}>
                  <Clock className="h-4 w-4" /> Waiting ({waitingQueue.length})
                </button>
                <button onClick={() => setActiveTab("completed")} className={`px-4 py-2 rounded-md text-sm font-medium transition-all flex items-center gap-2 ${activeTab === "completed" ? "bg-green-600 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"}`}>
                  <CheckCircle className="h-4 w-4" /> Today ({completedQueue.length})
                </button>
              </div>

              {activeTab === "waiting" ? (
                waitingQueue.length === 0 ? (
                  <Card className="border-dashed"><CardContent className="flex flex-col items-center justify-center py-16 text-center"><Users className="h-8 w-8 text-slate-400 mb-4" /><h3 className="text-lg font-semibold text-slate-900">No patients waiting</h3></CardContent></Card>
                ) : (
                  <div className="space-y-4">
                    {waitingQueue.map((appt, index) => (
                      <Card key={appt.id} className={`border-l-4 ${appt.status === 'in_consultation' ? 'border-l-amber-500' : 'border-l-blue-500'}`}>
                        <CardContent className="p-4 md:p-5">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="flex items-center gap-4 flex-1">
                              <div className={`h-14 w-14 rounded-full flex items-center justify-center font-bold text-xl flex-shrink-0 ${appt.status === 'in_consultation' ? 'bg-amber-100 text-amber-700' : 'bg-blue-100 text-blue-700'}`}>{index + 1}</div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-center gap-2 mb-1 flex-wrap">
                                  <h4 className="text-lg font-bold text-slate-900">{appt.patient_name}</h4>
                                  {appt.status === 'in_consultation' && <Badge className="bg-amber-100 text-amber-700 hover:bg-amber-100">In Chamber</Badge>}
                                </div>
                                <div className="flex items-center gap-4 text-sm text-slate-600 mt-1 flex-wrap">
                                  <span className="flex items-center gap-1.5"><Phone className="h-4 w-4 text-slate-400" /> {appt.patient_phone || "No phone"}</span>
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2 md:gap-3">
                              <Button variant="outline" size="sm" onClick={() => loadPatientHistory(appt.patient_phone, appt.patient_name)} className="text-slate-600 border-slate-200 hover:bg-slate-50"><History className="mr-1 h-4 w-4" /> History</Button>
                              <Button onClick={() => openPrescription(appt)} className="bg-green-600 hover:bg-green-700 text-white" size="sm"><FileText className="mr-1 h-4 w-4" /> Prescription</Button>
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )
              ) : (
                completedQueue.length === 0 ? (
                  <Card className="border-dashed"><CardContent className="flex flex-col items-center justify-center py-16 text-center"><CheckCircle className="h-8 w-8 text-slate-400 mb-4" /><h3 className="text-lg font-semibold text-slate-900">No patients completed yet</h3></CardContent></Card>
                ) : (
                  <div className="space-y-4">
                    {completedQueue.map((appt) => (
                      <Card key={appt.id} className="border-l-4 border-l-green-500 opacity-90 hover:opacity-100 transition-opacity">
                        <CardContent className="p-4 md:p-5">
                          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                            <div className="flex items-center gap-4 flex-1">
                              <div className="h-14 w-14 rounded-full bg-green-100 flex items-center justify-center font-bold text-xl text-green-700 flex-shrink-0"><CheckCircle className="h-6 w-6" /></div>
                              <div className="flex-1 min-w-0">
                                <h4 className="text-lg font-bold text-slate-900">{appt.patient_name}</h4>
                                <div className="flex items-center gap-4 text-sm text-slate-600 mt-1 flex-wrap">
                                  <span className="flex items-center gap-1.5"><Phone className="h-4 w-4 text-slate-400" /> {appt.patient_phone}</span>
                                  <span className="text-xs text-slate-400 flex items-center gap-1"><Clock className="h-3 w-3" /> Completed at {new Date(appt.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                                </div>
                              </div>
                            </div>
                            <div className="flex flex-wrap gap-2 md:gap-3">
                              <Button variant="outline" size="sm" onClick={() => loadPatientHistory(appt.patient_phone, appt.patient_name)} className="text-slate-600 border-slate-200 hover:bg-slate-50"><History className="mr-1 h-4 w-4" /> History</Button>
                              {appt.prescription && <Button variant="outline" size="sm" onClick={() => viewPatientPrescription(appt)} className="text-purple-600 border-purple-200 hover:bg-purple-50"><Eye className="mr-1 h-4 w-4" /> View Rx</Button>}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                )
              )}
            </>
          )}

          {activeSection === "history" && (
            <div className="space-y-4">
              <Card>
                <CardContent className="p-4">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
                    <Input value={historySearch} onChange={e => setHistorySearch(e.target.value)} placeholder="Search by patient name or phone number..." className="pl-9 h-10 text-sm" />
                  </div>
                </CardContent>
              </Card>

              {filteredHistory.length === 0 ? (
                <Card className="border-dashed"><CardContent className="flex flex-col items-center justify-center py-16 text-center"><Calendar className="h-8 w-8 text-slate-400 mb-4" /><h3 className="text-lg font-semibold text-slate-900">{historySearch ? "No patients match your search" : "No past patient records"}</h3></CardContent></Card>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredHistory.map((patient) => (
                    <Card key={patient.phone || patient.name} className="hover:shadow-md transition-shadow cursor-pointer border-l-4 border-l-purple-500" onClick={() => loadPatientHistory(patient.phone, patient.name)}>
                      <CardContent className="p-4">
                        <div className="flex items-start gap-3">
                          <div className="h-12 w-12 rounded-full bg-purple-100 flex items-center justify-center font-bold text-lg text-purple-700 flex-shrink-0"><User className="h-6 w-6" /></div>
                          <div className="flex-1 min-w-0">
                            <h4 className="font-bold text-slate-900 truncate">{patient.name}</h4>
                            <div className="flex items-center gap-2 text-sm text-slate-600 mt-1"><Phone className="h-3.5 w-3.5 text-slate-400" /><span className="truncate">{patient.phone || "No phone"}</span></div>
                            <div className="flex items-center gap-3 text-xs text-slate-500 mt-2">
                              <span className="flex items-center gap-1"><Calendar className="h-3 w-3" /> Last visit: {patient.lastVisit.toLocaleDateString()}</span>
                              <Badge variant="secondary" className="text-xs">{patient.visits.length} {patient.visits.length === 1 ? 'visit' : 'visits'}</Badge>
                            </div>
                            {patient.visits[0]?.prescription?.diagnosis && (
                              <p className="text-xs text-slate-500 mt-2 truncate">Last diagnosis: <span className="font-medium text-slate-700">{patient.visits[0].prescription.diagnosis}</span></p>
                            )}
                          </div>
                          <button className="text-purple-600 hover:bg-purple-50 p-2 rounded-md"><Eye className="h-4 w-4" /></button>
                        </div>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeSection === "profile" && (
            <div className="max-w-3xl mx-auto space-y-6">
              <Card>
                <CardHeader>
                  <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                    <User className="h-5 w-5 text-blue-600" /> Doctor Profile
                  </h3>
                  <p className="text-sm text-slate-500">Update your professional details and profile picture</p>
                </CardHeader>
                <CardContent className="space-y-6">
                  <div className="flex items-center gap-6 p-6 bg-slate-50 rounded-lg border border-slate-200">
                    <div className="relative">
                      {profileForm.profile_picture ? (
                        <img src={profileForm.profile_picture} alt="Profile" className="h-24 w-24 rounded-full object-cover border-4 border-white shadow-md" />
                      ) : (
                        <div className="h-24 w-24 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center text-white font-bold text-3xl border-4 border-white shadow-md">
                          {profileForm.name ? profileForm.name.charAt(0).toUpperCase() : 'D'}
                        </div>
                      )}
                      {uploadingImage && (
                        <div className="absolute inset-0 rounded-full bg-black/50 flex items-center justify-center">
                          <div className="h-6 w-6 border-2 border-white border-t-transparent rounded-full animate-spin" />
                        </div>
                      )}
                    </div>
                    <div className="flex-1">
                      <h4 className="font-semibold text-slate-900 mb-1">Profile Picture</h4>
                      <p className="text-sm text-slate-500 mb-3">Upload a professional photo (max 5MB)</p>
                      <div className="flex gap-2">
                        <Button type="button" variant="outline" size="sm" onClick={() => fileInputRef.current?.click()} disabled={uploadingImage}>
                          <Upload className="mr-2 h-4 w-4" /> {uploadingImage ? "Uploading..." : "Upload Photo"}
                        </Button>
                        {profileForm.profile_picture && (
                          <Button type="button" variant="outline" size="sm" onClick={() => setProfileForm(prev => ({ ...prev, profile_picture: "" }))}>
                            <Trash2 className="mr-2 h-4 w-4" /> Remove
                          </Button>
                        )}
                      </div>
                      <input ref={fileInputRef} type="file" accept="image/*" onChange={handleImageUpload} className="hidden" />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Full Name *</Label>
                      <Input value={profileForm.name} onChange={e => setProfileForm(prev => ({ ...prev, name: e.target.value }))} placeholder="Dr. John Doe" className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Specialty *</Label>
                      <Input value={profileForm.specialty} onChange={e => setProfileForm(prev => ({ ...prev, specialty: e.target.value }))} placeholder="e.g., Cardiology" className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Designation</Label>
                      <Input value={profileForm.designation} onChange={e => setProfileForm(prev => ({ ...prev, designation: e.target.value }))} placeholder="e.g., Senior Consultant" className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Degree</Label>
                      <Input value={profileForm.degree} onChange={e => setProfileForm(prev => ({ ...prev, degree: e.target.value }))} placeholder="e.g., MBBS, MD" className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Phone</Label>
                      <Input value={profileForm.phone} onChange={e => setProfileForm(prev => ({ ...prev, phone: e.target.value }))} placeholder="+91 98765 43210" className="mt-1" />
                    </div>
                    <div>
                      <Label className="text-sm font-medium text-slate-700">Email</Label>
                      <Input type="email" value={profileForm.email} onChange={e => setProfileForm(prev => ({ ...prev, email: e.target.value }))} placeholder="doctor@clinic.com" className="mt-1" />
                    </div>
                  </div>

                  <div>
                    <Label className="text-sm font-medium text-slate-700">Bio / About</Label>
                    <Textarea value={profileForm.bio} onChange={e => setProfileForm(prev => ({ ...prev, bio: e.target.value }))} placeholder="Brief description about your experience and expertise..." rows={4} className="mt-1" />
                  </div>

                  <div className="flex justify-end gap-3 pt-4 border-t border-slate-200">
                    <Button onClick={saveProfile} disabled={savingProfile} className="bg-blue-600 hover:bg-blue-700">
                      <Save className="mr-2 h-4 w-4" /> {savingProfile ? "Saving..." : "Save Profile"}
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <h3 className="text-lg font-bold text-slate-900">Profile Preview</h3>
                  <p className="text-sm text-slate-500">This is how your profile appears to patients</p>
                </CardHeader>
                <CardContent>
                  <div className="flex items-start gap-4 p-6 bg-gradient-to-br from-blue-50 to-purple-50 rounded-lg border border-blue-100">
                    {profileForm.profile_picture ? (
                      <img src={profileForm.profile_picture} alt="Profile" className="h-20 w-20 rounded-full object-cover border-4 border-white shadow-lg" />
                    ) : (
                      <div className="h-20 w-20 rounded-full bg-gradient-to-br from-blue-600 to-blue-700 flex items-center justify-center text-white font-bold text-2xl border-4 border-white shadow-lg">
                        {profileForm.name ? profileForm.name.charAt(0).toUpperCase() : 'D'}
                      </div>
                    )}
                    <div className="flex-1">
                      <h4 className="text-xl font-bold text-slate-900">{profileForm.name || "Doctor Name"}</h4>
                      <div className="flex flex-wrap gap-2 mt-2">
                        {profileForm.specialty && <Badge className="bg-blue-100 text-blue-700">{profileForm.specialty}</Badge>}
                        {profileForm.designation && <Badge variant="outline" className="text-slate-600 border-slate-300 flex items-center gap-1"><Briefcase className="h-3 w-3" /> {profileForm.designation}</Badge>}
                        {profileForm.degree && <Badge variant="outline" className="text-slate-600 border-slate-300 flex items-center gap-1"><GraduationCap className="h-3 w-3" /> {profileForm.degree}</Badge>}
                      </div>
                      {profileForm.bio && <p className="text-sm text-slate-600 mt-3">{profileForm.bio}</p>}
                      <div className="flex flex-wrap gap-4 mt-3 text-sm text-slate-500">
                        {profileForm.phone && <span className="flex items-center gap-1"><Phone className="h-4 w-4" /> {profileForm.phone}</span>}
                        {profileForm.email && <span className="flex items-center gap-1"><Mail className="h-4 w-4" /> {profileForm.email}</span>}
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </main>

      {prescriptionModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex justify-between items-center z-10">
              <div>
                <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2"><FileText className="h-5 w-5 text-green-600" /> Write Prescription</h3>
                <p className="text-sm text-slate-500 mt-1">Patient: {prescriptionModal.patientName}</p>
                {prescriptionModal.phone && <button onClick={() => loadPatientHistory(prescriptionModal.phone, prescriptionModal.patientName)} className="text-xs text-blue-600 hover:underline mt-1 flex items-center gap-1"><History className="h-3 w-3" /> View Patient History</button>}
              </div>
              <button onClick={() => setPrescriptionModal({ open: false, apptId: null, patientName: "", phone: "" })} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-6">
              <div><Label className="text-sm font-medium text-slate-700">Symptoms / Chief Complaint</Label><Textarea value={prescriptionForm.symptoms} onChange={e => setPrescriptionForm(prev => ({ ...prev, symptoms: e.target.value }))} placeholder="e.g., Fever, cough, body ache for 3 days" rows={3} className="mt-1" /></div>
              <div><Label className="text-sm font-medium text-slate-700">Diagnosis</Label><Input value={prescriptionForm.diagnosis} onChange={e => setPrescriptionForm(prev => ({ ...prev, diagnosis: e.target.value }))} placeholder="e.g., Upper Respiratory Tract Infection" className="mt-1" /></div>
              <div>
                <div className="flex items-center justify-between mb-2"><Label className="text-sm font-medium text-slate-700">Medications</Label><Button type="button" variant="outline" size="sm" onClick={addMedication} className="text-green-600 border-green-200 hover:bg-green-50"><Plus className="mr-1 h-4 w-4" /> Add Medicine</Button></div>
                <div className="space-y-3">
                  {prescriptionForm.medications.map((med, index) => (
                    <div key={index} className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                      <div className="flex items-center justify-between"><span className="text-xs font-semibold text-slate-600">Medicine #{index + 1}</span>{prescriptionForm.medications.length > 1 && <button onClick={() => removeMedication(index)} className="text-red-500 hover:text-red-700"><Trash2 className="h-4 w-4" /></button>}</div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div><Label className="text-xs text-slate-600">Medicine Name</Label><Input value={med.name} onChange={e => updateMedication(index, "name", e.target.value)} placeholder="e.g., Paracetamol 500mg" className="mt-1" /></div>
                        <div><Label className="text-xs text-slate-600">Dosage</Label><Input value={med.dosage} onChange={e => updateMedication(index, "dosage", e.target.value)} placeholder="e.g., 1 tablet" className="mt-1" /></div>
                        <div><Label className="text-xs text-slate-600">Frequency</Label><Input value={med.frequency} onChange={e => updateMedication(index, "frequency", e.target.value)} placeholder="e.g., 3 times daily" className="mt-1" /></div>
                        <div><Label className="text-xs text-slate-600">Duration</Label><Input value={med.duration} onChange={e => updateMedication(index, "duration", e.target.value)} placeholder="e.g., 5 days" className="mt-1" /></div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <div><Label className="text-sm font-medium text-slate-700">Additional Notes / Instructions</Label><Textarea value={prescriptionForm.notes} onChange={e => setPrescriptionForm(prev => ({ ...prev, notes: e.target.value }))} placeholder="e.g., Take medicines after meals" rows={2} className="mt-1" /></div>
              <div><Label className="text-sm font-medium text-slate-700">Follow-up Date (Optional)</Label><Input type="date" value={prescriptionForm.followUp} onChange={e => setPrescriptionForm(prev => ({ ...prev, followUp: e.target.value }))} className="mt-1" /></div>
            </div>
            <div className="sticky bottom-0 bg-white border-t border-slate-200 p-6 flex justify-end gap-3 z-10">
              <Button variant="outline" onClick={() => setPrescriptionModal({ open: false, apptId: null, patientName: "", phone: "" })}>Cancel</Button>
              <Button onClick={savePrescription} className="bg-green-600 hover:bg-green-700"><Save className="mr-2 h-4 w-4" /> Save Prescription</Button>
            </div>
          </div>
        </div>
      )}

      {viewPrescription.open && viewPrescription.data && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex justify-between items-center z-10">
              <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2"><FileText className="h-5 w-5 text-purple-600" /> Prescription Details</h3>
              <button onClick={() => setViewPrescription({ open: false, data: null })} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6 space-y-4">
              <div><h4 className="text-sm font-bold text-slate-700 mb-1">Symptoms</h4><p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg">{viewPrescription.data.symptoms || "N/A"}</p></div>
              <div><h4 className="text-sm font-bold text-slate-700 mb-1">Diagnosis</h4><p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg">{viewPrescription.data.diagnosis || "N/A"}</p></div>
              <div><h4 className="text-sm font-bold text-slate-700 mb-2">Medications</h4><div className="space-y-2">{viewPrescription.data.medications?.map((med: any, idx: number) => (<div key={idx} className="p-3 bg-blue-50 border border-blue-200 rounded-lg"><p className="font-semibold text-blue-900">{med.name}</p><p className="text-xs text-blue-700 mt-1">{med.dosage} • {med.frequency} • {med.duration}</p></div>)) || <p className="text-sm text-slate-500">No medications prescribed</p>}</div></div>
              {viewPrescription.data.notes && <div><h4 className="text-sm font-bold text-slate-700 mb-1">Notes</h4><p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg">{viewPrescription.data.notes}</p></div>}
              {viewPrescription.data.followUp && <div><h4 className="text-sm font-bold text-slate-700 mb-1">Follow-up</h4><p className="text-sm text-slate-600 bg-slate-50 p-3 rounded-lg">{new Date(viewPrescription.data.followUp).toLocaleDateString()}</p></div>}
            </div>
          </div>
        </div>
      )}

      {historyModal.open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm">
          <div className="bg-white rounded-xl w-full max-w-3xl max-h-[90vh] overflow-y-auto shadow-2xl">
            <div className="sticky top-0 bg-white border-b border-slate-200 p-6 flex justify-between items-center z-10">
              <div>
                <h3 className="text-xl font-bold text-slate-900 flex items-center gap-2"><History className="h-5 w-5 text-blue-600" /> Patient History</h3>
                <p className="text-sm text-slate-500 mt-1">{historyModal.patientName} • {historyModal.phone}</p>
              </div>
              <button onClick={() => setHistoryModal({ open: false, phone: "", patientName: "", history: [] })} className="text-slate-400 hover:text-slate-600"><X className="h-5 w-5" /></button>
            </div>
            <div className="p-6">
              {historyModal.history.length === 0 ? (
                <div className="text-center py-12 text-slate-500"><Calendar className="h-12 w-12 mx-auto mb-3 opacity-20" /><p>No past records found for this patient.</p></div>
              ) : (
                <div className="space-y-6">
                  {historyModal.history.map((record, idx) => (
                    <div key={record.id} className="border border-slate-200 rounded-lg p-4 relative">
                      <div className="absolute top-4 right-4 text-xs text-slate-400">{new Date(record.created_at).toLocaleDateString()}</div>
                      <h4 className="font-bold text-slate-800 mb-2">Visit #{historyModal.history.length - idx}</h4>
                      {record.prescription?.diagnosis && <div className="mb-3"><span className="text-xs font-semibold text-slate-500 uppercase">Diagnosis:</span><p className="text-sm text-slate-700">{record.prescription.diagnosis}</p></div>}
                      {record.prescription?.medications?.length > 0 && <div className="mb-3"><span className="text-xs font-semibold text-slate-500 uppercase">Medications:</span><ul className="list-disc list-inside text-sm text-slate-700 mt-1">{record.prescription.medications.map((med: any, i: number) => (<li key={i}>{med.name} ({med.dosage} - {med.frequency})</li>))}</ul></div>}
                      {record.prescription?.notes && <div><span className="text-xs font-semibold text-slate-500 uppercase">Notes:</span><p className="text-sm text-slate-700 italic">{record.prescription.notes}</p></div>}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}