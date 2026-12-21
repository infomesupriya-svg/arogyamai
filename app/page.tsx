"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"

export default function Home() {
  const router = useRouter()
  const [brandLogo, setBrandLogo] = useState("")
  const [year, setYear] = useState(2026) // Safe default

  useEffect(() => {
    // Set year safely on the client side
    setYear(new Date().getFullYear())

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
      if (!user) { router.replace("/login"); return }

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

  return (
    <div
      className="flex min-h-screen items-center justify-center overflow-hidden"
      style={{
        background: "linear-gradient(135deg, #1e3a8a 0%, #0f766e 55%, #15803d 100%)",
      }}
    >
      {/* decorative glow orbs */}
      <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-16 h-[28rem] w-[28rem] rounded-full bg-teal-300/20 blur-3xl" />

      <style>{`
        @keyframes am-fade-up{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
        @keyframes am-dot{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-5px);opacity:1}}
        @keyframes am-pulse{0%{transform:scale(.92);opacity:.45}70%{transform:scale(1.35);opacity:0}100%{transform:scale(1.35);opacity:0}}
        .am-fade-up{animation:am-fade-up .7s cubic-bezier(.22,1,.36,1) both}
        .am-dot{animation:am-dot 1.2s ease-in-out infinite}
        .am-pulse{animation:am-pulse 2s ease-out infinite}
      `}</style>

      <div className="am-fade-up relative z-10 flex flex-col items-center gap-5">
        {/* logo with pulsing halo */}
        <div className="relative">
          <span className="am-pulse absolute -inset-4 rounded-3xl bg-white/25" />
          {brandLogo ? (
            <div className="relative rounded-2xl bg-white px-8 py-6 shadow-2xl">
              <img src={brandLogo} alt="ArogyaMai" className="h-16 w-auto max-w-[260px] object-contain" />
            </div>
          ) : (
            <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-3xl font-bold text-teal-700 shadow-2xl">A</div>
          )}
        </div>

        {/* bouncing dots loader */}
        <p className="flex items-center text-sm font-medium text-white/80">
          Preparing your workspace
          <span className="am-dot ml-2 inline-block h-1.5 w-1.5 rounded-full bg-white" />
          <span className="am-dot ml-1 inline-block h-1.5 w-1.5 rounded-full bg-white" style={{ animationDelay: ".2s" }} />
          <span className="am-dot ml-1 inline-block h-1.5 w-1.5 rounded-full bg-white" style={{ animationDelay: ".4s" }} />
        </p>

        <p className="text-xs text-white/50">© {year} ArogyaMai. Smarter Clinic Management.</p>
      </div>
    </div>
  )
}