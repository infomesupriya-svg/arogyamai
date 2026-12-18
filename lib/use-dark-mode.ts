"use client"

import { useState, useEffect } from "react"

export function useDarkMode() {
  const [isDark, setIsDark] = useState(false)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    const stored = localStorage.getItem("arogyamai-theme")
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches
    const initial = stored ? stored === "dark" : prefersDark
    setIsDark(initial)
    if (initial) document.documentElement.classList.add("dark")
    setMounted(true)
  }, [])

  const toggle = () => {
    setIsDark(prev => {
      const next = !prev
      if (next) {
        document.documentElement.classList.add("dark")
        localStorage.setItem("arogyamai-theme", "dark")
      } else {
        document.documentElement.classList.remove("dark")
        localStorage.setItem("arogyamai-theme", "light")
      }
      return next
    })
  }

  return { isDark, toggle, mounted }
}