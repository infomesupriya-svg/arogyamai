"use client"

import { useState, useEffect } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { Mail, Lock, Eye, EyeOff, Loader2, ShieldCheck, CalendarDays, Stethoscope, AlertTriangle } from "lucide-react"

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

    // Prefill saved email
    const savedEmail = localStorage.getItem("am_email")
    if (savedEmail) { setEmail(savedEmail); setRemember(true) }

    // Load brand logo
    supabase.from("platform_settings").select("brand_logo_url").limit(1).single()
      .then(({ data }) => { if (data?.brand_logo_url) setBrandLogo(data.brand_logo_url) })

    // If already logged in, go straight to dashboard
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

    // Remember-me logic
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

  return (
    <div className="flex min-h-screen bg-white dark:bg-slate-950">

      {/* ── Left: brand panel ───────────────────────────── */}
      <div
        className="relative hidden lg:flex lg:w-1/2 flex-col justify-between overflow-hidden p-12 text-white"
        style={{ background: "linear-gradient(135deg, #1e3a8a 0%, #0f766e 55%, #15803d 100%)" }}
      >
        <div className="pointer-events-none absolute -top-24 -left-24 h-96 w-96 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-16 h-[28rem] w-[28rem] rounded-full bg-teal-300/20 blur-3xl" />

        <div className="relative">
          {brandLogo ? (
            <div className="inline-block rounded-2xl bg-white px-8 py-6 shadow-2xl">
              <img src={brandLogo} alt="ArogyaMai" className="h-24 w-auto max-w-[340px] object-contain" />
            </div>
          ) : (
            <div className="inline-flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-3xl font-bold text-teal-700 shadow-xl">A</div>
          )}
        </div>

        <div className="relative space-y-10">
          <div>
            <h1 className="text-4xl font-bold leading-tight">Smarter Clinic Management,<br />Better Patient Care.</h1>
            <p className="mt-4 max-w-md text-white/80">
              One secure platform for appointments, rosters, prescriptions and billing — built for modern Indian clinics.
            </p>
          </div>
          <ul className="space-y-5">
            {features.map((f, i) => (
              <li key={i} className="flex items-start gap-4">
                <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur-sm ring-1 ring-white/20">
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
      <div className="flex w-full lg:w-1/2 items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md">

          <div className="mb-8 flex justify-center lg:hidden">
            {brandLogo ? (
              <div className="rounded-2xl bg-white px-6 py-4 shadow-lg ring-1 ring-slate-200 dark:ring-slate-700">
                <img src={brandLogo} alt="ArogyaMai" className="h-16 w-auto max-w-[240px] object-contain" />
              </div>
            ) : (
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-teal-600 text-2xl font-bold text-white shadow-lg">A</div>
            )}
          </div>

          <div className="mb-8 text-center lg:text-left">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Welcome back</h2>
            <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Sign in to your clinic dashboard</p>
          </div>

          {error && (
            <div className="mb-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-900 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-5">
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
                  className="pl-10 h-11"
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
                  className="pl-10 pr-10 h-11"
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

            {/* Remember me */}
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
              className="w-full h-11 text-white font-semibold shadow-md transition-all hover:shadow-lg"
              style={{ background: "linear-gradient(to right, #1d4ed8, #0f766e)" }}
            >
              {loading ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" /> Signing in…</> : "Sign In"}
            </Button>
          </form>

          <p className="mt-8 text-center text-xs text-slate-400 dark:text-slate-500">
            Protected by role-based access · © {year} ArogyaMai
          </p>
        </div>
      </div>
    </div>
  )
}