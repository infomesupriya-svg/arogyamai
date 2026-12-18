"use client"

import { useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"

export default function LoginPage() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    console.log("🔐 Login attempt for:", email)

    const supabase = createClient()

    // 1. Sign in with Supabase Auth
    const { data: { user }, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })

    if (error) {
      console.error("❌ Auth Error:", error)
      alert("Login failed: " + error.message)
      setLoading(false)
      return
    }

    console.log("✅ Auth Success. User ID:", user?.id)

    // 2. Fetch role + platform_admin flag
    if (user) {
      const { data: profile, error: profileError } = await supabase
        .from("profiles")
        .select("role, platform_admin, clinic_id")
        .eq("id", user.id)
        .single()

      console.log("📋 Profile Result:", { profile, profileError })

      if (profileError || !profile) {
        console.error("❌ Profile Fetch Failed:", profileError)
        alert("Profile Error: " + (profileError?.message || "Profile is null. Check RLS policies."))
        setLoading(false)
        return
      }

      console.log("🚀 Redirecting to:", profile.platform_admin ? "/super" : profile.role === "admin" ? "/admin" : profile.role === "doctor" ? "/doctor" : "/compounder")

      // 3. Redirect based on role / platform_admin
      if (profile.platform_admin) {
        router.push("/super")
      } else if (profile.role === "admin") {
        router.push("/admin")
      } else if (profile.role === "doctor") {
        router.push("/doctor")
      } else if (profile.role === "compounder") {
        router.push("/compounder")
      } else {
        alert("Unknown role. Please contact support.")
        setLoading(false)
      }
    }
  }

  return (
    <div className="flex items-center justify-center min-h-screen bg-gray-100">
      <Card className="w-[350px]">
        <CardHeader>
          <CardTitle className="text-2xl text-center">ArogyamAI Login</CardTitle>
          <CardDescription className="text-center">Enter your credentials to access your dashboard</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleLogin} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>
              <Input 
                id="email" 
                type="email" 
                placeholder="doctor@arogyamai.in" 
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required 
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">Password</Label>
              <Input 
                id="password" 
                type="password" 
                placeholder="••••••••" 
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required 
              />
            </div>
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? "Signing in..." : "Sign In"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}