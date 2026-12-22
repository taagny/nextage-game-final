const NOTES = {
  winWords: [523.25, 659.25, 783.99],
  losePoints: [220, 164.81],
  resetSequence: [330, 220, 146.83, 73.42],
  loseRound: [196, 130.81],
  randomGuess: [392, 523.25],
  revealLetters: [659.25, 783.99],
  restoreAttempts: [392, 587.33],
  blockKey: [293.66, 293.66]
}

// Tons curtos gerados localmente: nenhum arquivo de áudio ou serviço externo é necessário.
export function createStreamerAudio(
  Context = globalThis.AudioContext || globalThis.webkitAudioContext
) {
  let context
  const active = new Set()
  function stop() {
    for (const { oscillator, gain } of active) {
      oscillator.onended = null
      try {
        oscillator.stop()
      } catch {
        /* O tom pode já ter terminado. */
      }
      oscillator.disconnect()
      gain.disconnect()
    }
    active.clear()
  }
  return {
    async unlock() {
      if (!Context) return false
      try {
        context ??= new Context()
        if (context.state === "suspended") await context.resume()
        return context.state === "running"
      } catch {
        return false
      }
    },
    play(effect, volume) {
      if (!context || context.state !== "running" || !Number.isFinite(volume) || volume <= 0)
        return false
      stop()
      try {
        const notes = NOTES[effect] || NOTES.winWords
        notes.forEach((frequency, index) => {
          const oscillator = context.createOscillator()
          const gain = context.createGain()
          const at = context.currentTime + index * 0.09
          oscillator.type = "sine"
          oscillator.frequency.setValueAtTime(frequency, at)
          gain.gain.setValueAtTime(0.0001, at)
          gain.gain.exponentialRampToValueAtTime(Math.min(1, volume) * 0.12, at + 0.012)
          gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.16)
          oscillator.connect(gain)
          gain.connect(context.destination)
          const voice = { oscillator, gain }
          active.add(voice)
          oscillator.onended = () => {
            active.delete(voice)
            oscillator.disconnect()
            gain.disconnect()
          }
          oscillator.start(at)
          oscillator.stop(at + 0.18)
        })
        return true
      } catch {
        stop()
        return false
      }
    },
    stop,
    close() {
      stop()
      const closing = context
      context = undefined
      if (closing && closing.state !== "closed") closing.close().catch(() => {})
    }
  }
}
