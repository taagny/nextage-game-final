import { test } from "node:test"
import assert from "node:assert/strict"
import { createTikfinityClient, TIKFINITY_ENDPOINT } from "../../src/services/tikfinityClient.js"

function fixture() {
  const sockets = [],
    timers = new Map(),
    statuses = [],
    events = []
  let next = 0
  class Socket {
    readyState = 0
    handlers = {}
    constructor(url) {
      this.url = url
      sockets.push(this)
    }
    addEventListener(name, listener) {
      this.handlers[name] = listener
    }
    emit(name, data = {}) {
      if (name === "open") this.readyState = 1
      this.handlers[name]?.(data)
    }
    close() {
      this.readyState = 3
      this.emit("close")
    }
  }
  const client = createTikfinityClient({
    WebSocketImpl: Socket,
    onStatus: (s) => statuses.push(s),
    onEvent: (e) => events.push(e),
    schedule: (callback, ms) => {
      timers.set(++next, { callback, ms })
      return next
    },
    cancel: (id) => timers.delete(id)
  })
  return { client, sockets, timers, statuses, events }
}

test("TikFinity conecta exclusivamente no endpoint local e valida mensagens", () => {
  const f = fixture()
  f.client.connect()
  f.client.connect()
  assert.equal(f.sockets.length, 1)
  assert.equal(f.sockets[0].url, TIKFINITY_ENDPOINT)
  f.sockets[0].emit("open")
  f.sockets[0].emit("message", { data: "{" })
  f.sockets[0].emit("message", {
    data: JSON.stringify({ event: "follow", data: { uniqueId: "ficticio" } })
  })
  assert.equal(f.events.length, 1)
  assert.equal(f.statuses.at(-1), "connected")
  f.client.disconnect()
})

test("reconecta após queda e cancela timers e mensagens antigas ao desconectar", () => {
  const f = fixture()
  f.client.connect()
  f.sockets[0].emit("open")
  f.sockets[0].close()
  assert.equal(f.statuses.at(-1), "reconnecting")
  const retry = [...f.timers.values()][0]
  assert.equal(retry.ms, 1000)
  retry.callback()
  assert.equal(f.sockets.length, 2)
  f.client.disconnect()
  assert.equal(f.timers.size, 0)
  f.sockets[0].emit("message", { data: JSON.stringify({ event: "follow", data: {} }) })
  assert.equal(f.events.length, 0)
  assert.equal(f.statuses.at(-1), "disconnected")
})

test("bloqueio pelo navegador é comunicado sem lançar erro ao usuário", () => {
  const statuses = []
  class Blocked {
    constructor() {
      throw Error("SecurityError")
    }
  }
  const client = createTikfinityClient({
    WebSocketImpl: Blocked,
    onStatus: (s) => statuses.push(s),
    onEvent: () => {}
  })
  client.connect()
  assert.equal(statuses.at(-1), "blocked")
  client.disconnect()
})
