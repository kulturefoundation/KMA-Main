// In-memory no-op shim for @rails/actioncable so no WebSocket errors occur in preview
export function createConsumer(_url?: string) {
  return {
    subscriptions: {
      create(_params: unknown, callbacks?: { connected?: () => void }) {
        // Silently ignore realtime subscriptions when Rails backend is absent
        if (callbacks?.connected) {
          queueMicrotask(() => callbacks.connected?.())
        }
        return {
          unsubscribe() {},
          perform() {},
          send() {},
        }
      },
      remove() {},
    },
    disconnect() {},
    connection: {
      isOpen() {
        return false
      },
    },
  }
}

export default { createConsumer }
