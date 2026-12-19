"use client"

import { useEffect } from "react"
import { createClient } from "@/lib/supabase/client"

export default function SessionGuard() {
  useEffect(() => {
    const run = async () => {
      const sessionOnly = localStorage.getItem("am_session_only")
      if (sessionOnly === "1") {
        const alive = sessionStorage.getItem("am_alive")
        if (!alive) {
          // Browser was restarted since login → end the session
          const supabase = createClient()
          await supabase.auth.signOut()
          localStorage.removeItem("am_session_only")
        } else {
          sessionStorage.setItem("am_alive", "1")
        }
      }
    }
    run()
  }, [])
  return null
}