import { test } from "node:test"
import assert from "node:assert/strict"
import { createStreamerAudio, scheduleStreamerSound } from "../../src/services/streamerAudio.js"
import { STREAM_EFFECTS } from "../../src/utils/streamerRules.js"

function fixture() {
  const nodes = [],
    sources = [],
    contexts = []
  const parameter = () => ({
    events: [],
    setValueAtTime(value, at) {
      this.events.push({ value, at })
    },
    exponentialRampToValueAtTime(value, at) {
      this.events.push({ value, at })
    }
  })
  function node(extra = {}) {
    const value = {
      connect() {},
      disconnect() {
        this.disconnected = true
      },
      ...extra
    }
    nodes.push(value)
    return value
  }
  function source(extra = {}) {
    const value = node({
      start(at) {
        this.startedAt = at
      },
      stop(at) {
        this.stoppedAt = at
        this.stopped = true
      },
      ...extra
    })
    sources.push(value)
    return value
  }
  class Context {
    constructor() {
      this.state = "suspended"
      this.currentTime = 10
      this.sampleRate = 44100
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
      return source({ frequency: parameter() })
    }
    createBufferSource() {
      return source({ buffer: null })
    }
    createBuffer(_channels, length) {
      return { getChannelData: () => new Float32Array(length) }
    }
    createGain() {
      return node({ gain: parameter() })
    }
    createBiquadFilter() {
      return node({ frequency: parameter(), Q: parameter() })
    }
    createDynamicsCompressor() {
      return node({
        threshold: parameter(),
        knee: parameter(),
        ratio: parameter(),
        attack: parameter(),
        release: parameter()
      })
    }
    createDelay() {
      return node({ delayTime: parameter() })
    }
  }
  return { player: createStreamerAudio(Context), nodes, sources, contexts }
}

test("som fica silencioso até ativar, e bônus usa camadas além dos três bipes antigos", async (t) => {
  const { player, sources, contexts } = fixture()
  t.after(() => player.close())
  assert.equal(player.play("winWords", 0.2), false)
  assert.equal(contexts.length, 0)
  assert.equal(await player.unlock(), true)
  assert.equal(player.play("winWords", 0.2), true)
  assert.ok(sources.filter((source) => source.frequency).length > 3)
  assert.ok(sources.some((source) => source.buffer))
  assert.ok(sources.every((source) => source.stoppedAt - source.startedAt < 1))
})

test("todas as ações possuem som curto e liberam as camadas ao trocar de ação", async (t) => {
  const { player, sources, nodes } = fixture()
  t.after(() => player.close())
  await player.unlock()
  for (const effect of Object.keys(STREAM_EFFECTS)) {
    const previous = [...nodes]
    assert.equal(player.play(effect, 0.4), true, effect)
    assert.ok(
      previous.every((node) => node.disconnected),
      effect
    )
  }
  player.stop()
  assert.ok(sources.every((source) => source.stopped && source.disconnected))
  assert.ok(nodes.every((node) => node.disconnected))
})

test("volume zero e inválido não criam camadas; áudio suspenso não toca", async (t) => {
  const { player, nodes, contexts } = fixture()
  t.after(() => player.close())
  await player.unlock()
  for (const volume of [0, -1, NaN, Infinity]) assert.equal(player.play("winWords", volume), false)
  assert.equal(nodes.length, 0)
  contexts[0].state = "suspended"
  assert.equal(player.play("winWords", 0.2), false)
})

test("agendamento offline mantém a cauda dentro do aviso visual e limpeza é idempotente", async (t) => {
  const { player, contexts, nodes } = fixture()
  t.after(() => player.close())
  await player.unlock()
  for (const effect of Object.keys(STREAM_EFFECTS)) {
    const sound = scheduleStreamerSound(contexts[0], effect, 0.5)
    assert.ok(sound.duration > 0.2 && sound.duration < 1.4, effect)
    sound.stop()
    sound.stop()
  }
  assert.ok(nodes.every((node) => node.disconnected))
})

test("falha parcial de áudio limpa o grafo e não interrompe o jogo", async (t) => {
  const { player, contexts, nodes } = fixture()
  t.after(() => player.close())
  await player.unlock()
  contexts[0].createBuffer = () => {
    throw new Error("Memória indisponível")
  }
  assert.equal(player.play("blockKey", 0.2), false)
  assert.ok(nodes.every((node) => node.disconnected))
})

test("saída encerra o contexto e suporte ausente continua sendo opcional", async () => {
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
