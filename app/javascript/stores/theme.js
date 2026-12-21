import { create } from 'zustand'
import { persist } from 'zustand/middleware'

const getInitialTheme = () => {
  try {
    const storedTheme = localStorage.getItem('theme-storage')
    if (storedTheme) {
      const parsed = JSON.parse(storedTheme)
      if (typeof parsed?.state?.isDarkMode === 'boolean') {
        return parsed.state.isDarkMode
      }
    }
  } catch {
    // Ignore malformed or inaccessible localStorage values
  }

  // Default to dark mode
  return true
}

export const useThemeStore = create(
  persist(
    (set) => ({
      isDarkMode: getInitialTheme(),
      toggleDarkMode: () =>
        set((state) => ({ isDarkMode: !state.isDarkMode })),
      setDarkMode: (isDark) =>
        set({ isDarkMode: isDark }),
    }),
    {
      name: 'theme-storage',
    }
  )
)
