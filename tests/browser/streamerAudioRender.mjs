import assert from "node:assert/strict"
import { writeFileSync } from "node:fs"
import path from "node:path"

async function renderInBrowser() {
  const { scheduleStreamerSound } = await import("/src/services/streamerAudio.js")
  const { STREAM_EFFECTS } = await import("/src/utils/streamerRules.js")
  async function render(effect, volume, encode = false) {
    const sampleRate = 44100
    const context = new OfflineAudioContext(1, Math.ceil(sampleRate * 1.6), sampleRate)
    const sound = scheduleStreamerSound(context, effect, volume)
    const rendered = await context.startRendering()
    sound.stop()
    const samples = rendered.getChannelData(0)
    let peak = 0,
      energy = 0,
      tailPeak = 0,
      invalid = 0
    for (let i = 0; i < samples.length; i++) {
      if (!Number.isFinite(samples[i])) invalid++
      peak = Math.max(peak, Math.abs(samples[i]))
      energy += samples[i] ** 2
      if (i >= samples.length - sampleRate / 10) tailPeak = Math.max(tailPeak, Math.abs(samples[i]))
    }
    const result = {
      effect,
      volume,
      peak,
      rms: Math.sqrt(energy / samples.length),
      tailPeak,
      invalid,
      duration: sound.duration
    }
    if (encode) {
      const buffer = new ArrayBuffer(44 + samples.length * 2)
      const view = new DataView(buffer)
      const text = (offset, value) =>
        [...value].forEach((letter, index) => view.setUint8(offset + index, letter.charCodeAt(0)))
      text(0, "RIFF")
      view.setUint32(4, buffer.byteLength - 8, true)
      text(8, "WAVE")
      text(12, "fmt ")
      view.setUint32(16, 16, true)
      view.setUint16(20, 1, true)
      view.setUint16(22, 1, true)
      view.setUint32(24, sampleRate, true)
      view.setUint32(28, sampleRate * 2, true)
      view.setUint16(32, 2, true)
      view.setUint16(34, 16, true)
      text(36, "data")
      view.setUint32(40, samples.length * 2, true)
      samples.forEach((sample, index) =>
        view.setInt16(44 + index * 2, Math.round(Math.max(-1, Math.min(1, sample)) * 32767), true)
      )
      const bytes = new Uint8Array(buffer)
      let binary = ""
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
      result.wav = btoa(binary)
    }
    return result
  }
  const sounds = []
  for (const effect of Object.keys(STREAM_EFFECTS)) sounds.push(await render(effect, 1, true))
  const quiet = await render("winWords", 0.1)
  const doubled = await render("winWords", 0.2)
  return { sounds, volumeRatio: doubled.rms / quiet.rms }
}

export async function renderStreamerSounds(evaluate, directory) {
  // O teste mede o áudio produzido pelo Web Audio real, além dos mocks de limpeza dos nós.
  const rendered = await evaluate(`(${renderInBrowser.toString()})()`)
  for (const sound of rendered.sounds) {
    assert.equal(sound.invalid, 0, sound.effect)
    assert.ok(sound.peak > 0.01 && sound.peak < 0.95, JSON.stringify({ ...sound, wav: undefined }))
    assert.ok(sound.rms > 0.001, sound.effect)
    assert.ok(sound.tailPeak < 0.001, sound.effect)
    assert.ok(sound.duration < 1.4, sound.effect)
    writeFileSync(path.join(directory, `som-${sound.effect}.wav`), Buffer.from(sound.wav, "base64"))
  }
  assert.ok(
    rendered.volumeRatio > 1.9 && rendered.volumeRatio < 2.1,
    `Escala de volume: ${rendered.volumeRatio}`
  )
  writeFileSync(
    path.join(directory, "sons.json"),
    JSON.stringify(
      {
        source: "OfflineAudioContext no Chrome, sem saída de áudio no sistema",
        sampleRate: 44100,
        sounds: rendered.sounds.map((sound) => ({ ...sound, wav: undefined })),
        volumeRatio: rendered.volumeRatio
      },
      null,
      2
    )
  )
}
