"use client"

import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ShieldAlert, UserPlus, Globe, Eye, Trash2 } from "lucide-react"

const GHOST_CLINIC_ID = "ead0b4ad-d924-4069-ba01-04c7116b40fb"

export default function SecurityTestPage() {
  const [log, setLog] = useState<string[]>([])
  const add = (line: string) => setLog((l) => [...l, line])

    const getMe = async () => {
    const supabase = createClient()
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error("Not logged in")
    
    const { data: profile } = await supabase.from("profiles").select("clinic_id, role").eq("id", user.id).single()
    if (!profile) throw new Error("Profile not found") // This fixes the build error
    
    return { supabase, profile }
  }

  const hackInsertOwn = async () => {
    const { supabase, profile } = await getMe()
    const { data, error } = await supabase.from("appointments").insert([{
      clinic_id: profile.clinic_id, patient_name: "HACK-TEST", status: "checked_in",
      token_number: 900, appointment_time: new Date().toISOString(),
    }]).select()
    if (error) add(`🚫 HACK 1 (create in my clinic): BLOCKED — ${error.message}`)
        else {
      add(`✅ HACK 1 (create in my clinic): ALLOWED for role '${profile.role}' (as designed). Auto-cancelling test row...`)
      if (data && data.length > 0) {
        await supabase.from("appointments").update({ status: "cancelled" }).eq("id", data[0].id)
      }
      add("   → test row cancelled, queue stays clean.")
    }
  }

  const hackInsertGhost = async () => {
    const { supabase } = await getMe()
    const { error } = await supabase.from("appointments").insert([{
      clinic_id: GHOST_CLINIC_ID, patient_name: "HACK-GHOST", status: "checked_in",
      token_number: 1, appointment_time: new Date().toISOString(),
    }])
    add(error ? `🚫 HACK 2 (create in OTHER clinic): BLOCKED — ${error.message}`
              : `⚠️ HACK 2: ALLOWED — THIS IS A REAL PROBLEM, tell me!`)
  }

  const hackReadProfiles = async () => {
    const { supabase } = await getMe()
    const { data } = await supabase.from("profiles").select("email, role")
    add(`👁 HACK 3 (read all profiles): you see ${data?.length ?? 0} row(s) → ` + (data?.map(d => `${d.email} (${d.role})`).join(", ") || "none"))
  }

  const hackDelete = async () => {
    const { supabase } = await getMe()
    const { data } = await supabase.from("appointments").delete().eq("patient_name", "HACK-TEST").select()
    add(`🗑 HACK 4 (delete patient): ${data?.length ?? 0} row(s) deleted (0 = database protects you)`)
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center gap-3">
          <ShieldAlert className="h-8 w-8 text-red-500" />
          <div>
            <h1 className="text-2xl font-bold">Security Test Range</h1>
            <p className="text-slate-400 text-sm">Hack your own app. The database should fight back.</p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <Button variant="outline" className="justify-start bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800" onClick={hackInsertOwn}>
            <UserPlus className="mr-2 h-4 w-4 text-emerald-400" /> Hack 1: Create patient (my clinic)
          </Button>
          <Button variant="outline" className="justify-start bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800" onClick={hackInsertGhost}>
            <Globe className="mr-2 h-4 w-4 text-red-400" /> Hack 2: Create patient (OTHER clinic)
          </Button>
          <Button variant="outline" className="justify-start bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800" onClick={hackReadProfiles}>
            <Eye className="mr-2 h-4 w-4 text-amber-400" /> Hack 3: Read entire staff list
          </Button>
          <Button variant="outline" className="justify-start bg-slate-900 border-slate-700 text-slate-100 hover:bg-slate-800" onClick={hackDelete}>
            <Trash2 className="mr-2 h-4 w-4 text-red-400" /> Hack 4: Delete a patient
          </Button>
        </div>

        <Card className="bg-slate-900 border-slate-700">
          <CardHeader><CardTitle className="text-slate-100">Test Results</CardTitle><CardDescription className="text-slate-400">Each line is proof of what the database allows THIS logged-in role.</CardDescription></CardHeader>
          <CardContent>
            {log.length === 0 ? <p className="text-slate-500 text-sm">No hacks run yet. Press the buttons above.</p> : (
              <div className="space-y-2 font-mono text-xs">
                {log.map((line, i) => <p key={i} className={line.startsWith("🚫") ? "text-red-400" : line.startsWith("✅") ? "text-emerald-400" : line.startsWith("⚠️") ? "text-amber-400" : "text-slate-300"}>{line}</p>)}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}