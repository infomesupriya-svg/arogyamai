"use client"

import { Sun, Moon } from "lucide-react"
import { useDarkMode } from "@/lib/use-dark-mode"

export default function DarkModeToggle() {
  const { isDark, toggle, mounted } = useDarkMode()

  if (!mounted) return <div className="h-9 w-9" />

  return (
    <button
      onClick={toggle}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)] transition-colors"
      title={isDark ? "Switch to light mode" : "Switch to dark mode"}
    >
      {isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
    </button>
  )
}