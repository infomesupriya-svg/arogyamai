"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Building2, Stethoscope, User, Phone, CheckCircle2, Loader2, MapPin, CreditCard } from "lucide-react"
import { toast } from "sonner"

const BOOKING_FEE = 100

export default function BookPage() {
  const [clinics, setClinics] = useState<any[]>([])
  const [doctors, setDoctors] = useState<any[]>([])
  const [clinicId, setClinicId] = useState("")
  const [doctorId, setDoctorId] = useState("")
  const [name, setName] = useState("")
  const [phone, setPhone] = useState("")
  const [payBooking, setPayBooking] = useState(true)
  const [payConsult, setPayConsult] = useState(false)
  const [paying, setPaying] = useState(false)
  const [done, setDone] = useState<any>(null)

  useEffect(() => {
    const supabase = createClient()
    supabase.from("clinics").select("id, name, address, is_transactional").eq("is_active", true).order("name")
      .then(({ data }) => setClinics(data || []))
  }, [])

  const loadDoctors = async (cId: string) => {
    setClinicId(cId)
    setDoctorId("")
    const supabase = createClient()
    const { data } = await supabase.from("doctors")
      .select("id, name, specialty, consultation_fee").eq("clinic_id", cId).eq("is_active", true).order("name")
    setDoctors(data || [])
  }

  const selectedDoctor = doctors.find(d => d.id === doctorId)
  const clinic = clinics.find(c => c.id === clinicId)
  const isTransactional = clinic?.is_transactional !== false
  const consultFee = selectedDoctor?.consultation_fee || 0
  const total = (payBooking ? BOOKING_FEE : 0) + (payConsult ? consultFee : 0)

  const submit = async () => {
    if (!clinicId || !doctorId) { toast.error("Select clinic and doctor"); return }
    if (!name.trim()) { toast.error("Enter patient name"); return }
    if (!/^[0-9]{10}$/.test(phone)) { toast.error("Enter valid 10-digit mobile"); return }

    // Simulated payment processing (replace with Razorpay later)
    if (total > 0) {
      setPaying(true)
      await new Promise(r => setTimeout(r, 1200))
      setPaying(false)
    }

    const supabase = createClient()
    const { error } = await supabase.from("appointments").insert({
      clinic_id: clinicId,
      doctor_id: doctorId,
      patient_name: name,
      patient_phone: phone,
      status: "booked",
      booking_fee_paid: payBooking && total > 0 ? true : payBooking && total === 0,
      consultation_fee_paid: payConsult,
      booking_fee_amount: BOOKING_FEE,
      consultation_fee_amount: consultFee,
      appointment_time: new Date().toISOString()
    })

    if (error) toast.error("Booking failed: " + error.message)
    else setDone({ name, phone, clinic: clinic?.name, doctor: selectedDoctor?.name, paid: total, payBooking, payConsult })
  }

  if (done) {
    return (
      <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
        <Card className="w-full max-w-md">
          <CardContent className="p-8 text-center">
            <div className="h-16 w-16 rounded-full bg-green-100 flex items-center justify-center mx-auto mb-4">
              <CheckCircle2 className="h-8 w-8 text-green-600" />
            </div>
            <h2 className="text-xl font-bold text-slate-900">Booking Confirmed!</h2>
            <p className="text-sm text-slate-500 mt-2">Show your mobile number at the clinic counter.</p>
            <div className="mt-6 space-y-2 text-left text-sm bg-slate-50 p-4 rounded-lg border border-slate-200">
              <p><span className="text-slate-500">Patient:</span> <strong>{done.name}</strong></p>
              <p><span className="text-slate-500">Clinic:</span> <strong>{done.clinic}</strong></p>
              <p><span className="text-slate-500">Doctor:</span> <strong>{done.doctor}</strong></p>
              <p><span className="text-slate-500">Paid now:</span> <strong>₹{done.paid}</strong></p>
              {!done.payBooking && <p className="text-amber-600 text-xs">⚠️ Booking fee (₹{BOOKING_FEE}) must be paid at the counter before consultation.</p>}
              {done.payBooking && !done.payConsult && <p className="text-amber-600 text-xs">⚠️ Consultation fee payable at the counter.</p>}
            </div>
            <Button variant="outline" className="mt-6 w-full" onClick={() => { setDone(null); setName(""); setPhone(""); setDoctorId(""); setPayBooking(true); setPayConsult(false) }}>
              Book Another
            </Button>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-slate-100 py-8 px-4">
      <div className="max-w-lg mx-auto">
        <div className="text-center mb-8">
          <div className="h-14 w-14 rounded-xl bg-purple-600 flex items-center justify-center mx-auto mb-3">
            <Stethoscope className="h-7 w-7 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">Book an Appointment</h1>
          <p className="text-sm text-slate-500 mt-1">Pay online or at the clinic — your choice</p>
        </div>

        <Card>
          <CardContent className="p-6 space-y-5">
            <div>
              <Label className="text-sm font-medium flex items-center gap-2"><Building2 className="h-4 w-4 text-purple-600" /> Select Clinic *</Label>
              <select value={clinicId} onChange={e => loadDoctors(e.target.value)} className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white mt-1">
                <option value="">Choose clinic</option>
                {clinics.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
              {clinic && <p className="text-xs text-slate-400 mt-1 flex items-center gap-1"><MapPin className="h-3 w-3" /> {clinic.address || "—"}</p>}
            </div>

            <div>
              <Label className="text-sm font-medium flex items-center gap-2"><Stethoscope className="h-4 w-4 text-purple-600" /> Select Doctor *</Label>
              <select value={doctorId} onChange={e => setDoctorId(e.target.value)} disabled={!clinicId} className="w-full border border-slate-200 rounded-md px-3 py-2 text-sm bg-white mt-1 disabled:bg-slate-100">
                <option value="">Choose doctor</option>
                {doctors.map(d => <option key={d.id} value={d.id}>{d.name} {d.specialty ? `(${d.specialty})` : ""} {isTransactional ? `— ₹${d.consultation_fee}` : ""}</option>)}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <Label className="text-sm font-medium flex items-center gap-2"><User className="h-4 w-4 text-purple-600" /> Patient Name *</Label>
                <Input value={name} onChange={e => setName(e.target.value)} placeholder="Full name" className="mt-1" />
              </div>
              <div>
                <Label className="text-sm font-medium flex items-center gap-2"><Phone className="h-4 w-4 text-purple-600" /> Mobile *</Label>
                <Input inputMode="numeric" maxLength={10} value={phone} onChange={e => setPhone(e.target.value.replace(/\D/g, ""))} placeholder="10-digit" className="mt-1" />
              </div>
            </div>

            {/* 👇 PAYMENT OPTIONS */}
            {isTransactional && selectedDoctor && (
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                <p className="text-sm font-semibold text-slate-700 flex items-center gap-2"><CreditCard className="h-4 w-4 text-purple-600" /> Payment Options</p>
                <label className="flex items-center justify-between p-3 bg-white rounded-lg border border-slate-200 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-slate-800">Booking Fee</p>
                    <p className="text-xs text-slate-500">Required to enter consultation</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-slate-900">₹{BOOKING_FEE}</span>
                    <input type="checkbox" checked={payBooking} onChange={e => setPayBooking(e.target.checked)} className="h-4 w-4 accent-purple-600" />
                  </div>
                </label>
                <label className="flex items-center justify-between p-3 bg-white rounded-lg border border-slate-200 cursor-pointer">
                  <div>
                    <p className="text-sm font-medium text-slate-800">Consultation Fee</p>
                    <p className="text-xs text-slate-500">Pay now or at the counter</p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-sm font-bold text-slate-900">₹{consultFee}</span>
                    <input type="checkbox" checked={payConsult} onChange={e => setPayConsult(e.target.checked)} className="h-4 w-4 accent-purple-600" />
                  </div>
                </label>
                <div className="flex items-center justify-between pt-2 border-t border-slate-200">
                  <span className="text-sm font-semibold text-slate-700">Payable now</span>
                  <span className="text-lg font-bold text-purple-700">₹{total}</span>
                </div>
                {total === 0 && <p className="text-xs text-amber-600">⚠️ You'll pay at the clinic counter. Consultation requires the booking fee to be cleared first.</p>}
              </div>
            )}

            <Button onClick={submit} disabled={paying} className="w-full bg-purple-600 hover:bg-purple-700 h-11">
              {paying ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Processing Payment...</> : total > 0 ? `Pay ₹${total} & Book` : "Book Appointment"}
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}