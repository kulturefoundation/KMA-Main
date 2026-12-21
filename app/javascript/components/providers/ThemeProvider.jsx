import React, { useEffect } from 'react'
import { useThemeStore } from '../../stores/theme'

export function ThemeProvider({ children }) {
  const { isDarkMode } = useThemeStore()

  useEffect(() => {
    try {
      const storedTheme = localStorage.getItem('theme-storage')
      const systemPrefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches

      if (storedTheme) {
        const parsed = JSON.parse(storedTheme)
        if (typeof parsed?.state?.isDarkMode === 'boolean') {
          document.documentElement.classList.toggle('dark', parsed.state.isDarkMode)
          return
        }
      }
      document.documentElement.classList.toggle('dark', systemPrefersDark)
    } catch {
      document.documentElement.classList.toggle('dark', isDarkMode)
    }
  }, [])

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDarkMode)
  }, [isDarkMode])

  return children
}
