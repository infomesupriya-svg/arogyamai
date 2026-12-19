"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { Mail, Lock, Eye, EyeOff, Loader2, ShieldCheck, CalendarDays, Stethoscope, AlertTriangle, HeartPulse, Pill, CalendarCheck, LayoutDashboard, Users, FileText } from "lucide-react"

export default function LoginPage() {
  const router = useRouter()
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [showPass, setShowPass] = useState(false)
  const [remember, setRemember] = useState(true)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  const [brandLogo, setBrandLogo] = useState("")
  const [year, setYear] = useState(2026)

  useEffect(() => {
    setYear(new Date().getFullYear())
    const supabase = createClient()

    const savedEmail = localStorage.getItem("am_email")
    if (savedEmail) { setEmail(savedEmail); setRemember(true) }

    supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
      .then(({ data }) => { if (data?.brand_logo_url) setBrandLogo(data.brand_logo_url) })

    supabase.auth.getUser().then(async ({ data: { user } }) => {
      if (!user) return
      const { data: profile } = await supabase.from("profiles").select("role, platform_admin").eq("id", user.id).single()
      if (profile?.platform_admin) router.replace("/super")
      else if (profile?.role === "admin") router.replace("/admin")
      else if (profile?.role === "doctor") router.replace("/doctor")
      else if (profile?.role === "compounder") router.replace("/compounder")
    })
  }, [router])

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")
    if (!email || !password) { setError("Please enter your email and password."); return }
    setLoading(true)
    const supabase = createClient()
    const { data, error: authErr } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
    if (authErr || !data.user) {
      setError(authErr?.message === "Invalid login credentials" ? "Incorrect email or password. Please try again." : (authErr?.message || "Login failed."))
      setLoading(false)
      return
    }
    const { data: profile } = await supabase.from("profiles").select("role, platform_admin, is_active").eq("id", data.user.id).single()
    if (!profile) {
      setError("Profile not found. Contact your administrator.")
      await supabase.auth.signOut(); setLoading(false); return
    }
    if (profile.is_active === false) {
      setError("Your account is suspended. Contact your clinic administrator.")
      await supabase.auth.signOut(); setLoading(false); return
    }

    if (remember) {
      localStorage.setItem("am_email", email.trim())
      localStorage.removeItem("am_session_only")
      sessionStorage.removeItem("am_alive")
    } else {
      localStorage.removeItem("am_email")
      localStorage.setItem("am_session_only", "1")
      sessionStorage.setItem("am_alive", "1")
    }

    toast.success("Welcome back!")
    if (profile.platform_admin) router.replace("/super")
    else if (profile.role === "admin") router.replace("/admin")
    else if (profile.role === "doctor") router.replace("/doctor")
    else if (profile.role === "compounder") router.replace("/compounder")
    else { setError("No dashboard assigned to this account."); await supabase.auth.signOut(); setLoading(false) }
  }

  const features = [
    { icon: ShieldCheck, title: "Role-based security", desc: "Separate access for admins, doctors & compounders" },
    { icon: CalendarDays, title: "Smart rosters & live queue", desc: "Real-time patient flow across every chamber" },
    { icon: Stethoscope, title: "Digital prescriptions", desc: "Patient history and Rx at your fingertips" },
  ]

  const floatChips = [
    { icon: HeartPulse, cls: "top-[16%] right-[10%]", delay: "0s" },
    { icon: Stethoscope, cls: "top-[40%] right-[24%]", delay: "1.4s" },
    { icon: CalendarCheck, cls: "bottom-[28%] right-[8%]", delay: "2.2s" },
    { icon: Pill, cls: "top-[62%] right-[38%]", delay: ".8s" },
  ]

  // Wandering bubbles: icon, label, colors, start position, drift path, speed
  const bubbles = [
    { icon: LayoutDashboard, label: "Clinic Dashboard", color: "bg-teal-50/90 text-teal-700 ring-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:ring-teal-800", pos: "top-[8%] left-[6%]", drift: "drift-a", dur: "26s", blink: "0s" },
    { icon: Users, label: "Patient Queue", color: "bg-blue-50/90 text-blue-700 ring-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:ring-blue-800", pos: "top-[16%] right-[8%]", drift: "drift-b", dur: "30s", blink: ".8s" },
    { icon: FileText, label: "Digital Prescriptions", color: "bg-green-50/90 text-green-700 ring-green-200 dark:bg-green-950/60 dark:text-green-300 dark:ring-green-800", pos: "top-[46%] left-[4%]", drift: "drift-c", dur: "24s", blink: "1.6s" },
    { icon: ShieldCheck, label: "Role-based Access", color: "bg-purple-50/90 text-purple-700 ring-purple-200 dark:bg-purple-950/60 dark:text-purple-300 dark:ring-purple-800", pos: "bottom-[24%] right-[6%]", drift: "drift-d", dur: "28s", blink: "2.4s" },
    { icon: HeartPulse, label: "Live Chamber Status", color: "bg-rose-50/90 text-rose-700 ring-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:ring-rose-800", pos: "bottom-[10%] left-[10%]", drift: "drift-b", dur: "32s", blink: "1.2s" },
    { icon: CalendarCheck, label: "Smart Rosters", color: "bg-amber-50/90 text-amber-700 ring-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:ring-amber-800", pos: "top-[70%] right-[16%]", drift: "drift-a", dur: "34s", blink: "2s" },
  ]

  return (
    <div className="flex min-h-screen bg-white dark:bg-slate-950">

      {/* animations */}
      <style>{`
        @keyframes gradient-shift{0%{background-position:0% 50%}50%{background-position:100% 50%}100%{background-position:0% 50%}}
        @keyframes float-slow{0%,100%{transform:translate(0,0) scale(1)}50%{transform:translate(30px,-30px) scale(1.08)}}
        @keyframes float-icon{0%,100%{transform:translateY(0) rotate(-3deg)}50%{transform:translateY(-14px) rotate(3deg)}}
        @keyframes fade-up{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:translateY(0)}}
        @keyframes pulse-ring{0%{transform:scale(.92);opacity:.45}70%{transform:scale(1.22);opacity:0}100%{transform:scale(1.22);opacity:0}}
        @keyframes ecg-draw{from{stroke-dashoffset:1200}to{stroke-dashoffset:0}}
        @keyframes blink-soft{0%,100%{opacity:.35}50%{opacity:.95}}
        @keyframes drift-a{0%{transform:translate(0,0)}25%{transform:translate(16vw,14vh)}50%{transform:translate(4vw,42vh)}75%{transform:translate(-8vw,18vh)}100%{transform:translate(0,0)}}
        @keyframes drift-b{0%{transform:translate(0,0)}25%{transform:translate(-18vw,20vh)}50%{transform:translate(-6vw,-16vh)}75%{transform:translate(12vw,-8vh)}100%{transform:translate(0,0)}}
        @keyframes drift-c{0%{transform:translate(0,0)}30%{transform:translate(14vw,-22vh)}60%{transform:translate(-12vw,-10vh)}100%{transform:translate(0,0)}}
        @keyframes drift-d{0%{transform:translate(0,0)}35%{transform:translate(-16vw,-18vh)}65%{transform:translate(10vw,22vh)}100%{transform:translate(0,0)}}
        .login-gradient{background:linear-gradient(135deg,#1e3a8a 0%,#0f766e 40%,#15803d 70%,#0f766e 100%);background-size:300% 300%;animation:gradient-shift 14s ease infinite}
        .dot-grid{background-image:radial-gradient(circle,rgba(255,255,255,.13) 1px,transparent 1px);background-size:26px 26px}
        .anim-fade-up{animation:fade-up .7s cubic-bezier(.22,1,.36,1) both}
        .orb{animation:float-slow 10s ease-in-out infinite}
        .float-chip{animation:float-icon 6s ease-in-out infinite}
        .pulse-ring{animation:pulse-ring 2.6s ease-out infinite}
        .ecg-path{stroke-dasharray:1200;animation:ecg-draw 6s linear infinite}
      `}</style>

      {/* ── Left: brand panel ───────────────────────────── */}
      <div className="login-gradient relative hidden lg:flex lg:w-1/2 flex-col justify-between overflow-hidden p-12 text-white">
        <div className="dot-grid pointer-events-none absolute inset-0" />
        <div className="orb pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="orb pointer-events-none absolute -bottom-32 -right-16 h-[28rem] w-[28rem] rounded-full bg-teal-300/20 blur-3xl" style={{ animationDelay: "3s" }} />

        {floatChips.map((c, i) => (
          <span key={i} className={`float-chip pointer-events-none absolute ${c.cls} flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 ring-1 ring-white/15 backdrop-blur-sm text-white/70`} style={{ animationDelay: c.delay }}>
            <c.icon className="h-5 w-5" />
          </span>
        ))}

        <svg className="pointer-events-none absolute bottom-24 left-0 right-0 w-full opacity-50" viewBox="0 0 600 80" fill="none" preserveAspectRatio="none">
          <path className="ecg-path" d="M0 40 H120 L140 40 L152 12 L166 66 L180 40 H300 L318 40 L330 20 L344 58 L358 40 H600" stroke="rgba(255,255,255,.7)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </svg>

        <div className="relative anim-fade-up">
          <span className="pulse-ring absolute -inset-3 rounded-3xl bg-white/25" />
          {brandLogo ? (
            <div className="relative inline-block rounded-2xl bg-white px-8 py-6 shadow-2xl">
              <img src={brandLogo} alt="ArogyaMai" className="h-24 w-auto max-w-[340px] object-contain" />
            </div>
          ) : (
            <div className="relative inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-3xl font-bold text-teal-700 shadow-xl">A</div>
          )}
        </div>

        <div className="relative space-y-10">
          <div>
            <h1 className="anim-fade-up text-4xl font-bold leading-tight" style={{ animationDelay: ".1s" }}>
              Smarter Clinic Management,<br />Better Patient Care.
            </h1>
            <p className="anim-fade-up mt-4 max-w-md text-white/80" style={{ animationDelay: ".2s" }}>
              One secure platform for appointments, rosters, prescriptions and billing — built for modern Indian clinics.
            </p>
          </div>
          <ul className="space-y-4">
            {features.map((f, i) => (
              <li key={i} className="anim-fade-up flex items-start gap-4 rounded-2xl bg-white/10 p-4 ring-1 ring-white/15 backdrop-blur-sm transition-all duration-300 hover:-translate-y-1 hover:bg-white/15" style={{ animationDelay: `${.3 + i * .12}s` }}>
                <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-white/15 ring-1 ring-white/20">
                  <f.icon className="h-5 w-5" />
                </span>
                <div>
                  <p className="font-semibold">{f.title}</p>
                  <p className="text-sm text-white/70">{f.desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs text-white/60">© {year} ArogyaMai. All rights reserved.</p>
      </div>

      {/* ── Right: form panel ───────────────────────────── */}
      <div className="relative flex w-full lg:w-1/2 items-center justify-center overflow-hidden p-6 sm:p-12">

        {/* wandering feature bubbles */}
        {bubbles.map((b, i) => (
          <span
            key={i}
            className={`bubble pointer-events-none absolute ${b.pos} z-0 flex items-center gap-2 rounded-full px-4 py-2 text-xs font-semibold ring-1 shadow-sm backdrop-blur ${b.color}`}
            style={{ animation: `${b.drift} ${b.dur} ease-in-out infinite, blink-soft 3.2s ease-in-out infinite`, animationDelay: `0s, ${b.blink}` }}
          >
            <b.icon className="h-3.5 w-3.5" /> {b.label}
          </span>
        ))}

        <div className="relative z-10 w-full max-w-md">

          <div className="anim-fade-up mb-8 flex justify-center lg:hidden">
            {brandLogo ? (
              <div className="rounded-2xl bg-white px-6 py-4 shadow-lg ring-1 ring-slate-200 dark:ring-slate-700">
                <img src={brandLogo} alt="ArogyaMai" className="h-16 w-auto max-w-[240px] object-contain" />
              </div>
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-2xl font-bold text-white shadow-lg">A</div>
            )}
          </div>

          <div className="anim-fade-up mb-8 text-center lg:text-left" style={{ animationDelay: ".15s" }}>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Welcome back</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Sign in to your clinic dashboard</p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="anim-fade-up space-y-5" style={{ animationDelay: ".25s" }}>
            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700 dark:text-slate-300">Email address</Label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@clinic.in"
                  autoComplete="email"
                  required
                  className="pl-10 h-11 transition-shadow focus-visible:ring-teal-500"
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="text-sm font-medium text-slate-700 dark:text-slate-300">Password</Label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <Input
                  type={showPass ? "text" : "password"}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="••••••••"
                  autoComplete="current-password"
                  required
                  className="pl-10 pr-10 h-11 transition-shadow focus-visible:ring-teal-500"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(!showPass)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                >
                  {showPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex cursor-pointer select-none items-center gap-2 text-sm text-slate-600 dark:text-slate-400">
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={e => setRemember(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 accent-teal-600"
                />
                Remember me on this device
              </label>
            </div>

            <Button
              type="submit"
              disabled={loading}
              className="group relative w-full h-11 overflow-hidden text-white font-semibold shadow-md transition-all hover:shadow-xl"
              style={{ background: "linear-gradient(to right, #1d4ed8, #0f766e)" }}
            >
              <span className="pointer-events-none absolute inset-0 -translate-x-full bg-white/20 transition-transform duration-700 group-hover:translate-x-full" />
              {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in…</> : "Sign In"}
            </Button>
          </form>

          <p className="anim-fade-up mt-8 text-center text-xs text-slate-400 dark:text-slate-500" style={{ animationDelay: ".35s" }}>
            Protected by role-based access · © {year} ArogyaMai
          </p>
        </div>
      </div>
    </div>
  )
}