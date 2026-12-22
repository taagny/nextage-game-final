import { STREAM_SOUND_DESIGNS } from "../utils/streamerSoundDesign.js"

const noiseBuffers = new WeakMap()

function noiseBuffer(context) {
  if (!noiseBuffers.has(context)) {
    const buffer = context.createBuffer(1, context.sampleRate, context.sampleRate)
    const samples = buffer.getChannelData(0)
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1
    noiseBuffers.set(context, buffer)
  }
  return noiseBuffers.get(context)
}

// O mesmo agendamento atende à live e à renderização offline usada na conferência dos sons.
export function scheduleStreamerSound(context, effect, volume) {
  const design = STREAM_SOUND_DESIGNS[effect] || STREAM_SOUND_DESIGNS.winWords
  const nodes = new Set()
  const sources = new Set()
  const keep = (node) => {
    nodes.add(node)
    return node
  }
  function stop() {
    for (const source of sources) {
      try {
        source.stop()
      } catch {
        /* A fonte pode já ter terminado. */
      }
    }
    for (const node of nodes) node.disconnect()
    sources.clear()
    nodes.clear()
  }
  try {
    const at = context.currentTime + 0.008
    const mix = keep(context.createGain())
    const master = keep(context.createGain())
    master.gain.setValueAtTime(Math.max(0, Math.min(1, volume)) * 0.55, at)
    const toneFilter = keep(context.createBiquadFilter())
    toneFilter.type = "lowpass"
    toneFilter.frequency.setValueAtTime(6500, at)
    const compressor = keep(context.createDynamicsCompressor())
    compressor.threshold.setValueAtTime(-12, at)
    compressor.knee.setValueAtTime(12, at)
    compressor.ratio.setValueAtTime(4, at)
    compressor.attack.setValueAtTime(0.004, at)
    compressor.release.setValueAtTime(0.12, at)
    mix.connect(toneFilter)
    toneFilter.connect(master)
    master.connect(compressor)
    compressor.connect(context.destination)

    // Uma única repetição discreta dá espaço aos sinos sem acumular ecos em combos.
    const delay = keep(context.createDelay(0.3))
    const wet = keep(context.createGain())
    delay.delayTime.setValueAtTime(design.echo, at)
    wet.gain.setValueAtTime(0.16, at)
    toneFilter.connect(delay)
    delay.connect(wet)
    wet.connect(master)

    function envelope(level, start, duration, attack = 0.008) {
      const gain = keep(context.createGain())
      const peakAt = start + Math.min(attack, duration * 0.8)
      gain.gain.setValueAtTime(0.0001, start)
      gain.gain.exponentialRampToValueAtTime(level, peakAt)
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration)
      gain.connect(mix)
      return gain
    }

    for (const note of design.tones) {
      const partials = note.bell
        ? [
            [1, 1],
            [2.002, 0.18],
            [3.97, 0.05]
          ]
        : [[1, 1]]
      for (const [ratio, level] of partials) {
        const oscillator = keep(context.createOscillator())
        sources.add(oscillator)
        oscillator.type = note.type || "sine"
        const start = at + note.at
        const duration = note.duration / (ratio === 1 ? 1 : 1.8)
        oscillator.frequency.setValueAtTime(note.hz * ratio, start)
        if (note.to)
          oscillator.frequency.exponentialRampToValueAtTime(note.to * ratio, start + duration)
        oscillator.connect(envelope(note.level * level, start, duration, note.attack))
        oscillator.start(start)
        oscillator.stop(start + duration + 0.01)
      }
    }

    for (const hit of design.noise) {
      const source = keep(context.createBufferSource())
      sources.add(source)
      source.buffer = noiseBuffer(context)
      const filter = keep(context.createBiquadFilter())
      filter.type = "bandpass"
      filter.Q.setValueAtTime(0.7, at + hit.at)
      filter.frequency.setValueAtTime(hit.hz, at + hit.at)
      if (hit.to) filter.frequency.exponentialRampToValueAtTime(hit.to, at + hit.at + hit.duration)
      source.connect(filter)
      filter.connect(envelope(hit.level, at + hit.at, hit.duration, hit.attack))
      source.start(at + hit.at)
      source.stop(at + hit.at + hit.duration + 0.01)
    }

    const duration =
      0.008 +
      Math.max(
        ...design.tones.map((n) => n.at + n.duration),
        ...design.noise.map((n) => n.at + n.duration)
      ) +
      design.echo +
      0.08
    return { stop, duration }
  } catch (error) {
    stop()
    throw error
  }
}

export function createStreamerAudio(
  Context = globalThis.AudioContext || globalThis.webkitAudioContext
) {
  let context, playing, timer
  function stop() {
    clearTimeout(timer)
    playing?.stop()
    playing = undefined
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
        playing = scheduleStreamerSound(context, effect, volume)
        timer = setTimeout(stop, Math.ceil(playing.duration * 1000) + 40)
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
