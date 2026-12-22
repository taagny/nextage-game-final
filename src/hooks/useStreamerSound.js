import { useEffect, useRef, useState } from "react"
import { createStreamerAudio } from "../services/streamerAudio.js"
import { streamerStorageKey } from "../services/streamerStorage.js"

function readVolume(key) {
  try {
    const value = Number(localStorage.getItem(key) ?? 20)
    return Number.isFinite(value) && value >= 0 && value <= 100 ? value : 20
  } catch {
    return 20
  }
}

export function useStreamerSound(ownerId, cue, hasControl, paused) {
  const storageKey = `${streamerStorageKey(ownerId)}:volume`
  const [volume, setVolume] = useState(() => readVolume(storageKey))
  const [enabled, setEnabled] = useState(false)
  const [error, setError] = useState("")
  const audio = useRef(null)
  const last = useRef("")

  useEffect(() => {
    const player = createStreamerAudio()
    audio.current = player
    return () => {
      player.close()
      audio.current = null
    }
  }, [])

  useEffect(() => {
    const token = cue ? `${cue.id}:${cue.startedAt}` : ""
    if (token && last.current !== token) {
      last.current = token
      if (enabled && hasControl && !document.hidden) audio.current?.play(cue.effect, volume / 100)
    }
    if (!enabled || !hasControl || !cue || volume === 0 || (paused && !cue.simulated))
      audio.current?.stop()
  }, [cue, enabled, hasControl, volume, paused])

  useEffect(() => {
    const silence = () => {
      if (document.hidden) audio.current?.stop()
    }
    document.addEventListener("visibilitychange", silence)
    return () => document.removeEventListener("visibilitychange", silence)
  }, [])

  async function toggle() {
    if (enabled) {
      setEnabled(false)
      return
    }
    const ready = await audio.current?.unlock()
    setEnabled(Boolean(ready))
    setError(ready ? "" : "Não foi possível ativar o áudio neste navegador. Tente novamente.")
  }

  function changeVolume(value) {
    const next = Number(value)
    if (!Number.isFinite(next) || next < 0 || next > 100) return
    setVolume(next)
    try {
      localStorage.setItem(storageKey, String(next))
    } catch {
      /* O volume continua disponível nesta aba. */
    }
  }

  return {
    enabled,
    volume,
    error,
    toggle,
    changeVolume,
    preview: (effect = "winWords") => audio.current?.play(effect, volume / 100)
  }
}
