import { normalizeStreamEvent } from "../utils/streamerRules.js"

export const TIKFINITY_ENDPOINT = "ws://localhost:21213/"

// Conecta somente ao aplicativo local. Não recebe senha, cookie ou token do TikTok.
export function createTikfinityClient({
  onStatus,
  onEvent,
  WebSocketImpl = globalThis.WebSocket,
  schedule = globalThis.setTimeout,
  cancel = globalThis.clearTimeout
}) {
  let socket = null
  let timer = null
  let timeout = null
  let desired = false
  let retries = 0

  function attempt() {
    if (!desired || socket) return
    onStatus("connecting")
    let current
    try {
      current = new WebSocketImpl(TIKFINITY_ENDPOINT)
    } catch {
      desired = false
      onStatus("blocked")
      return
    }
    socket = current
    timeout = schedule(() => {
      if (socket === current && current.readyState !== 1) current.close()
    }, 8000)
    current.addEventListener("open", () => {
      if (socket !== current || !desired) return
      cancel(timeout)
      retries = 0
      onStatus("connected")
    })
    current.addEventListener("message", (message) => {
      if (socket !== current || !desired || typeof message.data !== "string") return
      const event = normalizeStreamEvent(message.data)
      if (event) onEvent(event)
    })
    current.addEventListener("error", () => {
      if (socket === current && desired) onStatus("error")
    })
    current.addEventListener("close", () => {
      if (socket !== current) return
      socket = null
      cancel(timeout)
      if (!desired) return
      onStatus("reconnecting")
      timer = schedule(attempt, Math.min(15000, 1000 * 2 ** Math.min(retries++, 4)))
    })
  }

  return {
    connect() {
      if (desired) return
      desired = true
      retries = 0
      attempt()
    },
    disconnect() {
      desired = false
      cancel(timer)
      cancel(timeout)
      const old = socket
      socket = null
      old?.close()
      onStatus("disconnected")
    }
  }
}
