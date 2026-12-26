import { create } from 'zustand'
import { get as apiGet, destroy } from '@rails/request.js'

const SESSION_TOKEN_KEY = 'kma-session-token'
let inMemorySessionToken = null

export function getSessionToken() {
  if (inMemorySessionToken) return inMemorySessionToken
  try {
    const stored = window.localStorage.getItem(SESSION_TOKEN_KEY) || null
    inMemorySessionToken = stored
    return stored
  } catch {
    return inMemorySessionToken
  }
}

export function setSessionToken(token) {
  inMemorySessionToken = token || null
  try {
    if (token) window.localStorage.setItem(SESSION_TOKEN_KEY, token)
    else window.localStorage.removeItem(SESSION_TOKEN_KEY)
  } catch {
    // Storage may be restricted; in-memory token and cookie auth still apply.
  }
}

export function clearSessionToken() {
  setSessionToken(null)
}

export function authHeaders(extra = {}) {
  const token = getSessionToken()
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...extra,
  }
}

let authRequestId = 0

const useAuthStore = create((set, get) => ({
  currentUser: null,
  labelUser: null,
  cartItemCount: 0,
  unreadMessagesCount: 0,
  i18n: { locale: 'en' },
  tenant: null,
  env: {},
  loading: true,
  error: null,

  // Initialize auth state
  initAuth: async () => {
    const requestId = ++authRequestId
    
    try {
      set({ loading: true })
      const response = await apiGet('/api/v1/me.json', {
        headers: authHeaders(),
      })

      if (requestId !== authRequestId) return
      
      const contentType = response?.headers?.get?.('content-type') || ''
      if (response.ok && contentType.includes('application/json')) {
        const newCsrfToken = response.headers.get("X-CSRF-Token")
        if (newCsrfToken) {
          get().updateCsrfToken(newCsrfToken)
        }
        const data = await response.json
        if (!data.current_user && getSessionToken()) {
          clearSessionToken()
        }
        
        set({ 
          currentUser: data.current_user,
          labelUser: data.label_user,
          cartItemCount: data.cart_item_count,
          unreadMessagesCount: data.current_user?.unread_messages_count || 0,
          i18n: data.i18n,
          tenant: data.tenant,
          env: data.env,
          loading: false,
          error: null
        })
      } else {
        set({ 
          currentUser: null,
          labelUser: null,
          cartItemCount: 0,
          unreadMessagesCount: 0,
          loading: false,
          error: 'Failed to load user data'
        })
      }
    } catch (error) {
      if (requestId !== authRequestId) return

      set({ 
        currentUser: null,
        labelUser: null,
        cartItemCount: 0,
        unreadMessagesCount: 0,
        loading: false,
        error: error.message
      })
    }
  },


  // Sign out
  signOut: async () => {
    authRequestId += 1

    try {
      const response = await destroy('/users/sign_out.json', {
        headers: authHeaders(),
      })

      if (response.ok) {
        const newCsrfToken = response.headers.get("X-CSRF-Token");
        if (newCsrfToken) {
          get().updateCsrfToken(newCsrfToken);
        }
      }
    } catch (error) {
      set({ error: error.message })
    } finally {
      clearSessionToken()
      set({ 
        currentUser: null,
        labelUser: null,
        cartItemCount: 0,
        unreadMessagesCount: 0,
        loading: false,
      })
    }
  },

  // Update cart item count
  updateCartItemCount: (count) => {
    set({ cartItemCount: count })
  },

  // Update unread messages count
  updateUnreadMessagesCount: (count) => {
    set({ unreadMessagesCount: count })
  },

  // Increment unread messages count
  incrementUnreadMessagesCount: () => {
    set((state) => ({ unreadMessagesCount: state.unreadMessagesCount + 1 }))
  },

  // Decrement unread messages count
  decrementUnreadMessagesCount: () => {
    set((state) => ({ 
      unreadMessagesCount: Math.max(0, state.unreadMessagesCount - 1) 
    }))
  },

  setSession: (user, token) => {
    authRequestId += 1
    if (token) setSessionToken(token)
    set({ currentUser: user || null, loading: false, error: null })
  },

  setCurrentUser: (user) => {
    authRequestId += 1
    set({ currentUser: user, loading: false })
  },

  // Clear any errors
  clearError: () => {
    set({ error: null })
  },

  // Helper functions
  isAuthenticated: () => {
    return !!get().currentUser
  },

  isAdmin: () => {
    return get().currentUser?.is_admin || false
  },

  isCreator: () => {
    return get().currentUser?.is_creator || false
  },

  canSellProducts: () => {
    return get().currentUser?.can_sell_products || false
  },

  canCreateProducts: () => {
    return get().currentUser?.can_create_products || false
  },

  isLabel: () => {
    return get().currentUser?.label || false
  },

  isEditor: () => {
    return get().currentUser?.editor || false
  },
  updateCsrfToken: (token) => {
    const csrfMeta = document.querySelector('meta[name="csrf-token"]')
    csrfMeta?.setAttribute("content", token)
    try {
      localStorage.setItem("csrfToken", token)
    } catch {
      // Storage may be restricted inside sandboxed frames; meta tag still holds the token.
    }
  }
  
}))

export default useAuthStore
