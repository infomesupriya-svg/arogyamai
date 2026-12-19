"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"

export default function Home() {
  const router = useRouter()
  const [brandLogo, setBrandLogo] = useState("")

  useEffect(() => {
    const supabase = createClient()

    // Load brand logo for splash screen
    supabase
      .from("platform_settings")
      .select("brand_logo_url")
      .limit(1)
      .single()
      .then(({ data }) => {
        if (data?.brand_logo_url) setBrandLogo(data.brand_logo_url)
      })

    // Smart redirect based on user role
    const route = async () => {
      const { data: { user } } = await supabase.auth.getUser()

      if (!user) {
        router.replace("/login")
        return
      }

      const { data: profile } = await supabase
        .from("profiles")
        .select("role, platform_admin")
        .eq("id", user.id)
        .single()

      if (profile?.platform_admin) router.replace("/super")
      else if (profile?.role === "admin") router.replace("/admin")
      else if (profile?.role === "doctor") router.replace("/doctor")
      else if (profile?.role === "compounder") router.replace("/compounder")
      else router.replace("/login")
    }

    route()
  }, [router])

  // Branded splash while checking session
  return (
    <div className="flex h-screen items-center justify-center bg-slate-950">
      <div className="flex flex-col items-center gap-5">
        {brandLogo ? (
          <div className="bg-white rounded-xl px-6 py-4 shadow-lg">
            <img src={brandLogo} alt="ArogyaMai" className="h-12 w-auto object-contain" />
          </div>
        ) : (
          <div className="h-14 w-14 rounded-xl bg-purple-600 flex items-center justify-center text-white font-bold text-2xl shadow-lg">
            A
          </div>
        )}
        <div className="h-8 w-8 rounded-full border-4 border-purple-500 border-t-transparent animate-spin" />
        <p className="text-slate-400 text-sm tracking-wide">Loading ArogyaMai…</p>
      </div>
    </div>
  )
}