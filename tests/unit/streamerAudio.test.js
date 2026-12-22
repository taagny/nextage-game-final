import { test } from "node:test"
import assert from "node:assert/strict"
import { createStreamerAudio } from "../../src/services/streamerAudio.js"

function fixture() {
  const voices = [],
    gains = [],
    contexts = []
  class Context {
    constructor() {
      this.state = "suspended"
      this.currentTime = 10
      contexts.push(this)
    }
    resume() {
      this.state = "running"
      return Promise.resolve()
    }
    close() {
      this.state = "closed"
      return Promise.resolve()
    }
    createOscillator() {
      const oscillator = {
        frequency: {
          setValueAtTime: (value) => {
            oscillator.hz = value
          }
        },
        connect() {},
        disconnect() {
          this.disconnected = true
        },
        start(at) {
          this.startedAt = at
        },
        stop(at) {
          this.stoppedAt = at
          this.stopped = true
        }
      }
      voices.push(oscillator)
      return oscillator
    }
    createGain() {
      const gain = {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime(value) {
            gain.peak = Math.max(gain.peak || 0, value)
          }
        },
        connect() {},
        disconnect() {
          this.disconnected = true
        }
      }
      gains.push(gain)
      return gain
    }
  }
  return { player: createStreamerAudio(Context), voices, gains, contexts }
}

test("áudio fica silencioso até ser ativado e não cria contexto por recebimento", async () => {
  const { player, contexts, voices } = fixture()
  assert.equal(player.play("winWords", 0.2), false)
  assert.equal(contexts.length, 0)
  assert.equal(await player.unlock(), true)
  assert.equal(player.play("winWords", 0.2), true)
  assert.equal(voices.length, 3)
  assert.ok(voices.every((voice) => voice.stoppedAt - voice.startedAt < 0.2))
})

test("volume zero e inválido não tocam; troca de efeito e pausa liberam os nós de áudio", async () => {
  const { player, voices, gains } = fixture()
  await player.unlock()
  for (const volume of [0, -1, NaN, Infinity]) assert.equal(player.play("winWords", volume), false)
  assert.equal(voices.length, 0)
  player.play("losePoints", 0.5)
  assert.equal(gains[0].peak, 0.06)
  const oldVoices = [...voices],
    oldGains = [...gains]
  player.play("resetSequence", 1)
  assert.ok(oldVoices.every((voice) => voice.disconnected && voice.onended === null))
  assert.ok(oldGains.every((gain) => gain.disconnected))
  player.stop()
  assert.ok(voices.every((voice) => voice.disconnected))
  assert.ok(gains.every((gain) => gain.disconnected))
})

test("saída da página encerra o contexto e suporte ausente não afeta o jogo", async () => {
  const { player, contexts } = fixture()
  await player.unlock()
  player.play("blockKey", 0.2)
  player.close()
  assert.equal(contexts[0].state, "closed")
  assert.equal(player.play("blockKey", 0.2), false)
  assert.equal(await createStreamerAudio(null).unlock(), false)
  assert.equal(
    await createStreamerAudio(
      class {
        constructor() {
          throw new Error("Sem áudio")
        }
      }
    ).unlock(),
    false
  )
})
