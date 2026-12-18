import { test } from "node:test"
import assert from "node:assert/strict"
import {
  emptyStreamTracking,
  normalizeStreamEvent,
  routeStreamEvent,
  validateStreamRule
} from "../../src/utils/streamerRules.js"

const rule = (changes = {}) =>
  validateStreamRule({
    id: "rule-1",
    event: "gift",
    effect: "winWords",
    gift: "5655",
    quantity: 10,
    ...changes
  })
const gift = (changes = {}) =>
  normalizeStreamEvent({
    event: "gift",
    data: {
      userId: "ficticio",
      giftId: 5655,
      giftName: "Rosa",
      giftType: 1,
      repeatCount: 1,
      repeatEnd: false,
      ...changes
    }
  })

test("normaliza payload legado e usuário aninhado sem guardar campos extras", () => {
  const event = normalizeStreamEvent(
    JSON.stringify({
      event: "gift",
      data: {
        msgId: "1",
        user: { userId: "7", nickname: "Visitante" },
        extendedGiftInfo: { id: 5655, name: "Rosa", type: 1 },
        repeatCount: 2,
        repeatEnd: true,
        secret: "não copiar"
      }
    })
  )
  assert.equal(event.actor, "Visitante")
  assert.equal(event.giftId, "5655")
  assert.equal(event.streakable, true)
  assert.equal(event.repeatCount, 2)
  assert.equal(event.secret, undefined)
})

test("descarta mensagens inválidas, exageradas e eventos sem suporte", () => {
  for (const input of [
    "{",
    " ".repeat(65537),
    null,
    { event: "roomUser", data: {} },
    { event: "gift", data: {} },
    { event: "gift", data: { giftId: 1, repeatCount: -1 } }
  ])
    assert.equal(normalizeStreamEvent(input), null)
})

test("valida limites dos efeitos, presentes, comandos e intervalo", () => {
  assert.equal(rule({ quantity: "50" }).quantity, 50)
  for (const changes of [
    { quantity: 0 },
    { quantity: 501 },
    { effect: "inexistente" },
    { gift: " " },
    { cooldown: -1 },
    { event: "chat", command: "ajuda" },
    { event: "chat", command: "!duas palavras" }
  ])
    assert.throws(() => rule(changes))
})

test("combo por unidade usa deltas e não repete a quantidade no encerramento", () => {
  let tracking = emptyStreamTracking()
  let total = 0
  for (const data of [
    { repeatCount: 1, msgId: "a" },
    { repeatCount: 3, msgId: "b" },
    { repeatCount: 3, repeatEnd: true, msgId: "c" }
  ]) {
    const result = routeStreamEvent(tracking, gift(data), [rule()], 1000)
    total += result.commands.reduce((n, c) => n + c.quantity, 0)
    tracking = result.tracking
  }
  assert.equal(total, 30)
})

test("combo por encerramento dispara uma vez e pacotes repetidos são idempotentes", () => {
  const configured = rule({ combo: "end" })
  const first = routeStreamEvent(
    emptyStreamTracking(),
    gift({ repeatCount: 3 }),
    [configured],
    1000
  )
  assert.equal(first.commands.length, 0)
  const event = gift({ repeatCount: 3, repeatEnd: true, msgId: "final" })
  const final = routeStreamEvent(first.tracking, event, [configured], 2000)
  assert.equal(final.commands[0].quantity, 10)
  assert.equal(routeStreamEvent(final.tracking, event, [configured], 3000).commands.length, 0)
})

test("dois combos novos do mesmo usuário são independentes", () => {
  const first = routeStreamEvent(
    emptyStreamTracking(),
    gift({ repeatEnd: true, msgId: "a" }),
    [rule()],
    1000
  )
  const second = routeStreamEvent(
    first.tracking,
    gift({ repeatEnd: true, msgId: "b" }),
    [rule()],
    2000
  )
  assert.equal(first.commands[0].quantity, 10)
  assert.equal(second.commands[0].quantity, 10)
})

test("pacotes fora de ordem não reduzem o acumulado e grupo encerrado não reabre", () => {
  let tracking = emptyStreamTracking()
  const commands = []
  for (const data of [
    { groupId: "grupo", repeatCount: 5, msgId: "a" },
    { groupId: "grupo", repeatCount: 3, msgId: "atrasada" },
    { groupId: "grupo", repeatCount: 5, msgId: "b" },
    { groupId: "grupo", repeatCount: 5, repeatEnd: true, msgId: "fim" },
    { groupId: "grupo", repeatCount: 1, msgId: "retransmissao" },
    { groupId: "grupo", repeatCount: 5, repeatEnd: true, msgId: "outro-fim" }
  ]) {
    const routed = routeStreamEvent(tracking, gift(data), [rule()], 1000)
    tracking = routed.tracking
    commands.push(...routed.commands)
  }
  assert.equal(
    commands.reduce((n, c) => n + c.quantity, 0),
    50
  )
})

test("compara nome sem diferenciar caixa e não ativa presentes diferentes", () => {
  assert.equal(
    routeStreamEvent(
      emptyStreamTracking(),
      gift({ repeatEnd: true }),
      [rule({ gift: "rosa" })],
      1000
    ).commands.length,
    1
  )
  assert.equal(
    routeStreamEvent(emptyStreamTracking(), gift(), [rule({ gift: "outro" })], 1000).commands
      .length,
    0
  )
})

test("Rosa e Rose não são o mesmo nome; o ID reconhece o presente e o diagnóstico explica a diferença", () => {
  const event = gift({ giftName: "Rose", repeatEnd: true })
  const translated = routeStreamEvent(emptyStreamTracking(), event, [rule({ gift: "Rosa" })], 1000)
  assert.equal(translated.reason, "no-rule")
  assert.equal(translated.commands.length, 0)
  const byId = routeStreamEvent(emptyStreamTracking(), event, [rule({ gift: "5655" })], 1000)
  assert.equal(byId.reason, "queued")
  assert.equal(byId.commands[0].quantity, 10)
})

test("o diagnóstico distingue regra desativada, pausa, combo e intervalo", () => {
  const event = gift({ repeatEnd: true })
  assert.equal(
    routeStreamEvent(emptyStreamTracking(), event, [rule({ enabled: false })], 1000).reason,
    "disabled-rule"
  )
  assert.equal(
    routeStreamEvent(emptyStreamTracking(), event, [rule()], 1000, false).reason,
    "paused"
  )
  assert.equal(
    routeStreamEvent(emptyStreamTracking(), gift(), [rule({ combo: "end" })], 1000).reason,
    "waiting-combo"
  )
  const first = routeStreamEvent(
    emptyStreamTracking(),
    gift({ msgId: "a", repeatEnd: true }),
    [rule({ cooldown: 10 })],
    1000
  )
  const later = routeStreamEvent(
    first.tracking,
    gift({ msgId: "b", repeatEnd: true }),
    [rule({ cooldown: 10 })],
    2000
  )
  assert.equal(later.reason, "cooldown")
})

test("curtidas usam diferença acumulada e marcos, sem contar o total anterior à conexão", () => {
  const configured = rule({ event: "like", threshold: 100 })
  let tracking = emptyStreamTracking()
  const counts = []
  for (const [likeCount, totalLikeCount] of [
    [30, 100030],
    [30, 100060],
    [40, 100100],
    [40, 100100],
    [250, 100350]
  ]) {
    const event = normalizeStreamEvent({ event: "like", data: { likeCount, totalLikeCount } })
    const next = routeStreamEvent(tracking, event, [configured], 1000)
    counts.push(next.commands.reduce((n, c) => n + c.quantity, 0))
    tracking = next.tracking
  }
  assert.deepEqual(counts, [0, 0, 10, 0, 20])
})

test("pausa consome recebimentos sem guardar efeitos e respeita intervalo ao retomar", () => {
  const configured = rule({ cooldown: 10 })
  const paused = routeStreamEvent(
    emptyStreamTracking(),
    gift({ msgId: "a" }),
    [configured],
    1000,
    false
  )
  assert.equal(paused.commands.length, 0)
  assert.equal(
    routeStreamEvent(paused.tracking, gift({ msgId: "a" }), [configured], 2000).commands.length,
    0
  )
  const active = routeStreamEvent(
    paused.tracking,
    gift({ msgId: "b", repeatCount: 2 }),
    [configured],
    3000
  )
  assert.equal(active.commands.length, 1)
  assert.equal(
    routeStreamEvent(active.tracking, gift({ msgId: "c", repeatCount: 3 }), [configured], 4000)
      .commands.length,
    0
  )
})

test("seguir novamente com o mesmo usuário não concede outra ajuda no desafio", () => {
  const configured = rule({ event: "follow" })
  const event = normalizeStreamEvent({ event: "follow", data: { userId: "mesmo", msgId: "a" } })
  const first = routeStreamEvent(emptyStreamTracking(), event, [configured], 1000)
  assert.equal(first.commands.length, 1)
  assert.equal(
    routeStreamEvent(first.tracking, { ...event, id: "b" }, [configured], 2000).commands.length,
    0
  )
})

test("comando compara o texto inteiro e tentativas aleatórias respeitam cada unidade", () => {
  const configured = rule({ event: "chat", command: "!ajuda" })
  const event = normalizeStreamEvent({ event: "chat", data: { comment: "!AJUDA" } })
  assert.equal(
    routeStreamEvent(emptyStreamTracking(), event, [configured], 1000).commands.length,
    1
  )
  assert.equal(
    routeStreamEvent(
      emptyStreamTracking(),
      { ...event, comment: "!ajuda extra" },
      [configured],
      1000
    ).commands.length,
    0
  )
  assert.equal(
    routeStreamEvent(
      emptyStreamTracking(),
      gift({ repeatCount: 3 }),
      [rule({ effect: "randomGuess", quantity: 1 })],
      1000
    ).commands.length,
    3
  )
})

test("IDs arbitrários de eventos não contaminam protótipos", () => {
  const next = routeStreamEvent(
    emptyStreamTracking(),
    gift({ groupId: "__proto__" }),
    [rule({ id: "constructor" })],
    1000
  )
  assert.equal(next.commands.length, 1)
  assert.equal(Object.hasOwn(next.tracking.combos, "__proto__"), true)
  assert.equal({}.count, undefined)
})
