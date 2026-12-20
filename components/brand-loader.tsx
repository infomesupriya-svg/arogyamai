"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"

export default function BrandLoader({ message = "Loading", fullscreen = true }: { message?: string; fullscreen?: boolean }) {
  const [brandLogo, setBrandLogo] = useState("")

  useEffect(() => {
    const supabase = createClient()
    supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
      .then(({ data }) => { if (data?.brand_logo_url) setBrandLogo(data.brand_logo_url) })
  }, [])

  const inner = (
    <div className="flex flex-col items-center gap-5">
      <style>{`
        @keyframes bl-pulse{0%{transform:scale(.9);opacity:.5}70%{transform:scale(1.35);opacity:0}100%{transform:scale(1.35);opacity:0}}
        @keyframes bl-ecg{from{stroke-dashoffset:240}to{stroke-dashoffset:0}}
        @keyframes bl-dot{0%,80%,100%{transform:translateY(0);opacity:.4}40%{transform:translateY(-5px);opacity:1}}
        .bl-pulse{animation:bl-pulse 2s ease-out infinite}
        .bl-ecg{stroke-dasharray:240;animation:bl-ecg 2.2s linear infinite}
        .bl-dot{animation:bl-dot 1.2s ease-in-out infinite}
      `}</style>

      {/* logo with pulsing halo */}
      <div className="relative">
        <span className="bl-pulse absolute -inset-3 rounded-3xl bg-teal-500/30" />
        {brandLogo ? (
          <div className="relative rounded-2xl bg-white px-6 py-4 shadow-xl ring-1 ring-slate-200 dark:ring-slate-700">
            <img src={brandLogo} alt="ArogyaMai" className="h-14 w-auto max-w-[220px] object-contain" />
          </div>
        ) : (
          <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-700 to-teal-600 text-2xl font-bold text-white shadow-xl">A</div>
        )}
      </div>

      {/* heartbeat line */}
      <svg className="h-8 w-40" viewBox="0 0 240 40" fill="none">
        <path className="bl-ecg" d="M0 20 H60 L72 20 L80 6 L90 34 L98 20 H150 L160 20 L168 10 L176 30 L184 20 H240" stroke="#0f766e" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      </svg>

      {/* message + bouncing dots */}
      <p className="flex items-center text-sm font-medium text-slate-500 dark:text-slate-400">
        {message}
        <span className="bl-dot ml-2 inline-block h-1.5 w-1.5 rounded-full bg-teal-600" />
        <span className="bl-dot ml-1 inline-block h-1.5 w-1.5 rounded-full bg-teal-600" style={{ animationDelay: ".2s" }} />
        <span className="bl-dot ml-1 inline-block h-1.5 w-1.5 rounded-full bg-teal-600" style={{ animationDelay: ".4s" }} />
      </p>
    </div>
  )

  if (!fullscreen) return inner

  return (
    <div className="flex h-screen items-center justify-center bg-[var(--bg-page,#f8fafc)] dark:bg-slate-950">
      {inner}
    </div>
  )
}