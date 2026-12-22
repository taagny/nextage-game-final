import { test } from "node:test"
import assert from "node:assert/strict"
import {
  createStreamerState,
  streamerReducer,
  validateStreamChallenge
} from "../../src/utils/streamerGame.js"
import { normalizeStreamEvent, validateStreamRule } from "../../src/utils/streamerRules.js"
import {
  loadStreamerState,
  restoreStreamerState,
  saveStreamerState
} from "../../src/services/streamerStorage.js"

const reduce = (state, action) =>
  streamerReducer(state, {
    now: 1000,
    secret: "TERMO",
    randomWord: "AMIGO",
    blockedLetter: "T",
    ...action
  })
function start(config = {}) {
  return reduce(createStreamerState("TERMO"), {
    type: "start",
    id: "live-1",
    config: { target: 500, ...config }
  })
}
function effect(state, name, quantity = 1) {
  return reduce(
    {
      ...state,
      queue: [
        {
          effect: name,
          quantity,
          actor: "Fictício",
          kind: ["winWords", "revealLetters", "restoreAttempts", "randomGuess"].includes(name)
            ? "good"
            : "bad"
        }
      ]
    },
    { type: "tick" }
  )
}
function guess(state, word) {
  for (const key of word) state = reduce(state, { type: "key", key })
  return reduce(state, { type: "key", key: "ENTER", dictionary: new Set([word]) })
}

test("valida meta, início e desconto antes de iniciar", () => {
  for (const config of [
    { target: 0 },
    { target: 10, initial: 10 },
    { target: 1000001 },
    { target: 100, penalty: -1 }
  ])
    assert.throws(() => validateStreamChallenge(config))
  assert.equal(start().challenge.sequence, 0)
})

test("bônus 1, 10, 25 e 50 são separados das palavras acertadas jogando", () => {
  for (const quantity of [1, 10, 25, 50]) {
    const next = effect(start(), "winWords", quantity)
    assert.equal(next.challenge.sequence, quantity)
    assert.equal(next.challenge.stats.giftWords, quantity)
    assert.equal(next.challenge.stats.playedWins, 0)
    assert.equal(next.round.won, true)
    assert.deepEqual(next.round.results[0], Array(5).fill("correct"))
  }
})

test("vitória manual soma somente um; efeitos retiram pontos sem valores negativos", () => {
  let state = guess(start(), "TERMO")
  assert.equal(state.challenge.stats.playedWins, 1)
  assert.equal(state.challenge.sequence, 1)
  state = effect(state, "losePoints", 50)
  assert.equal(state.challenge.sequence, 0)
  assert.equal(state.challenge.stats.playedLosses, 0)
})

test("derrotas manuais e do público descontam sem zerar, inclusive com configuração antiga", () => {
  let state = start({ initial: 20, lossMode: "reset", penalty: 3 })
  assert.equal(state.challenge.lossMode, "deduct")
  for (let i = 0; i < 6; i++) state = guess(state, "AMIGO")
  assert.equal(state.challenge.sequence, 17)
  assert.equal(state.challenge.stats.playedLosses, 1)
  state = reduce(state, { type: "next" })
  state = effect(state, "loseRound")
  assert.equal(state.challenge.sequence, 14)
  assert.equal(state.challenge.stats.audienceLosses, 1)
  assert.equal(state.challenge.stats.playedLosses, 1)
  assert.equal(state.challenge.best, 20)
  assert.equal(state.round.over, true)
  assert.equal(effect(state, "loseRound").challenge.sequence, 14)
})

test("presente de derrota desconta um por padrão e nunca deixa saldo negativo", () => {
  const state = effect(start({ initial: 20 }), "loseRound")
  assert.equal(state.challenge.sequence, 19)
  assert.equal(state.challenge.stats.audienceLosses, 1)
  for (const initial of [0, 1, 2]) {
    const next = effect(start({ initial, penalty: 3 }), "loseRound")
    assert.equal(next.challenge.sequence, 0)
    assert.equal(next.challenge.stats.audienceLosses, 1)
  }
})

test("descontos de presentes e reset explícito são independentes da penalidade da rodada", () => {
  let state = start({ initial: 100, penalty: 2 })
  for (const quantity of [10, 25, 50]) state = effect(state, "losePoints", quantity)
  assert.equal(state.challenge.sequence, 15)
  assert.equal(state.round.over, false)
  assert.equal(state.challenge.stats.audienceLosses, 0)
  const reset = effect(state, "resetSequence")
  assert.equal(reset.challenge.sequence, 0)
  assert.equal(reset.challenge.best, 100)
  assert.equal(reset.round.over, false)
  assert.equal(reset.challenge.stats.audienceLosses, 0)
})

test("tentativa aleatória na última linha usa o desconto de derrota", () => {
  let state = start({ initial: 20, penalty: 3 })
  for (let i = 0; i < 5; i++) state = guess(state, "AMIGO")
  state = effect(state, "randomGuess")
  assert.equal(state.round.over, true)
  assert.equal(state.challenge.sequence, 17)
  assert.equal(state.challenge.stats.audienceLosses, 1)
  assert.equal(state.challenge.stats.playedLosses, 0)
})

test("revelação, devolução de tentativas e bloqueio não corrompem tabuleiro", () => {
  let state = effect(start(), "revealLetters", 2)
  assert.deepEqual(state.round.hints, [0, 1])
  state = guess(state, "AMIGO")
  assert.equal(state.round.currentRow, 1)
  state = effect(state, "restoreAttempts", 1)
  assert.equal(state.round.currentRow, 0)
  assert.deepEqual(state.round.board[0], Array(5).fill(""))
  assert.equal(state.round.results[0], null)
  state = effect(state, "blockKey", 2)
  state = reduce(state, { type: "key", key: "T", now: 1500 })
  assert.equal(state.round.board[0][0], "")
  state = reduce(state, { type: "tick", now: 3001 })
  state = reduce(state, { type: "key", key: "T", now: 3002 })
  assert.equal(state.round.board[0][0], "T")
})

test("palavra aleatória é uma tentativa avaliada, não uma vitória garantida", () => {
  const next = effect(start(), "randomGuess")
  assert.equal(next.round.board[0].join(""), "AMIGO")
  assert.equal(next.round.currentRow, 1)
  assert.equal(next.challenge.sequence, 0)
})

test("devolver tentativas antes do primeiro envio preserva a palavra em digitação", () => {
  let state = reduce(start(), { type: "key", key: "T" })
  state = effect(state, "restoreAttempts", 1)
  assert.equal(state.round.board[0][0], "T")
  assert.equal(state.round.currentCol, 1)
})

test("meta concluída interrompe a fila; modo continuar conserva novas interações", () => {
  const complete = effect(start({ target: 10 }), "winWords", 25)
  assert.equal(complete.challenge.status, "complete")
  assert.equal(complete.paused, true)
  assert.equal(effect(complete, "resetSequence").challenge.sequence, 25)
  const continued = effect(start({ target: 10, goalAction: "continue" }), "winWords", 25)
  assert.equal(continued.challenge.status, "running")
  assert.equal(effect(continued, "resetSequence").challenge.sequence, 0)
})

test("retoma após recarga com cursor e rodada, pausada e sem reexecutar efeitos pendentes", () => {
  let state = start()
  state = reduce(state, { type: "key", key: "T" })
  state = reduce(state, { type: "select", row: 0, column: 3 })
  state.queue = [{ effect: "winWords", quantity: 50 }]
  const restored = restoreStreamerState(JSON.parse(JSON.stringify(state)), "AMIGO")
  assert.equal(restored.round.secret, "TERMO")
  assert.equal(restored.round.board[0][0], "T")
  assert.equal(restored.round.currentCol, 3)
  assert.equal(restored.paused, true)
  assert.deepEqual(restored.queue, [])
})

test("recarga migra derrota de desafio antigo sem alterar progresso, regras ou histórico", () => {
  let state = guess(start({ initial: 20, penalty: 3 }), "TERMO")
  state = reduce(state, { type: "next" })
  state.challenge.lossMode = "reset"
  state = reduce(state, {
    type: "save-rule",
    rule: validateStreamRule({
      id: "galaxy",
      event: "gift",
      gift: "Galaxy",
      effect: "resetSequence",
      quantity: 1
    })
  })
  state.previous = [{ ...state.challenge, status: "ended" }]
  const original = structuredClone(state)
  let saved
  saveStreamerState("teste", state, { setItem: (_key, value) => (saved = value) })
  const { state: restored, error } = loadStreamerState("teste", "AMIGO", { getItem: () => saved })
  assert.equal(error, "")
  assert.equal(restored.challenge.lossMode, "deduct")
  assert.equal(restored.challenge.sequence, 21)
  assert.equal(restored.challenge.best, 21)
  assert.equal(restored.challenge.penalty, 3)
  assert.deepEqual(restored.challenge.stats, original.challenge.stats)
  assert.deepEqual(restored.rules, original.rules)
  assert.deepEqual(restored.history, original.history)
  assert.deepEqual(restored.previous, original.previous)
  assert.deepEqual(state, original)
  assert.equal(restored.paused, true)
  const resumed = reduce(restored, { type: "pause", value: false })
  assert.equal(effect(resumed, "loseRound").challenge.sequence, 18)
})

test("armazenamento inválido e quota retornam aviso; cursor inválido é recusado", () => {
  const bad = { getItem: () => "{invalido" }
  assert.match(loadStreamerState("teste", "TERMO", bad).error, /recuperar/)
  assert.match(
    saveStreamerState("teste", start(), {
      setItem: () => {
        throw Error("Quota")
      }
    }),
    /salvar/
  )
  const state = start()
  state.round.currentRow = "0"
  assert.throws(() => restoreStreamerState(state, "AMIGO"))
})

test("simulação não modifica os contadores de eventos reais e funciona durante a pausa", () => {
  let state = start()
  state = reduce(state, {
    type: "save-rule",
    rule: validateStreamRule({
      id: "likes",
      event: "like",
      effect: "winWords",
      quantity: 10,
      threshold: 100
    })
  })
  state.tracking.totalLikes = 100000
  state = reduce(state, { type: "pause", value: true })
  state = reduce(state, {
    type: "event",
    simulated: true,
    event: normalizeStreamEvent({ event: "like", data: { likeCount: 100 } })
  })
  assert.equal(state.tracking.totalLikes, 100000)
  state = reduce(state, { type: "tick" })
  assert.equal(state.challenge.sequence, 10)
  assert.equal(state.history[0].simulated, true)
})

test("fila tem limite e edição conserva a ordem das regras", () => {
  let state = start()
  const make = (id) =>
    validateStreamRule({ id, event: "gift", gift: "1", effect: "randomGuess", quantity: 1 })
  state = reduce(state, { type: "save-rule", rule: make("a") })
  state = reduce(state, { type: "save-rule", rule: make("b") })
  state = reduce(state, { type: "save-rule", rule: { ...make("a"), enabled: false } })
  assert.deepEqual(
    state.rules.map((r) => r.id),
    ["a", "b"]
  )
  state = reduce(state, {
    type: "event",
    event: normalizeStreamEvent({ event: "gift", data: { giftId: 1, repeatCount: 500 } })
  })
  assert.equal(state.queue.length, 100)
  assert.ok(state.dropped > 0)
})

test("novo desafio arquiva o anterior, preserva regras e limpa histórico de seguidores", () => {
  let state = effect(start(), "winWords", 25)
  state.tracking.follows = ["ficticio"]
  state = reduce(state, { type: "start", id: "live-2", config: { target: 100 } })
  assert.equal(state.challenge.sequence, 0)
  assert.equal(state.previous[0].sequence, 25)
  assert.deepEqual(state.tracking.follows, [])
})

test("o envio valida a linha atual mesmo em uma sequência de ações agrupadas", () => {
  const dictionary = new Set(["TERMO"])
  let state = start()
  for (const key of [..."TERMO", "ENTER"]) state = reduce(state, { type: "key", key, dictionary })
  assert.equal(state.challenge.stats.playedWins, 1)
  state = reduce(state, { type: "next" })
  for (const key of [..."TERMA", "ENTER"]) state = reduce(state, { type: "key", key, dictionary })
  assert.equal(state.round.currentRow, 0)
  assert.equal(state.round.over, false)
  assert.match(state.notice, /dicionário/)
})

test("bloqueio do próprio acesso ao localStorage também retorna aviso", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage")
  try {
    Object.defineProperty(globalThis, "localStorage", {
      configurable: true,
      get() {
        throw new Error("SecurityError")
      }
    })
    assert.match(loadStreamerState("teste", "TERMO").error, /recuperar/)
    assert.match(saveStreamerState("teste", start()), /salvar/)
  } finally {
    if (original) Object.defineProperty(globalThis, "localStorage", original)
    else Reflect.deleteProperty(globalThis, "localStorage")
  }
})

test("presente real aparece no diagnóstico mesmo pausado; simulação não se passa por recebimento real", () => {
  let state = reduce(start(), { type: "pause", value: true })
  const event = normalizeStreamEvent({
    event: "gift",
    data: { giftId: 5655, giftName: "Rose", repeatCount: 1 }
  })
  state = reduce(state, { type: "event", event })
  assert.equal(state.lastGift.giftId, "5655")
  assert.equal(state.lastGift.outcome, "paused")
  assert.equal(state.challenge.sequence, 0)
  const before = state.lastGift
  state = reduce(state, { type: "event", event: { ...event, giftId: "999" }, simulated: true })
  assert.deepEqual(state.lastGift, before)
  let saved
  saveStreamerState("teste", state, {
    setItem: (_key, value) => {
      saved = value
    }
  })
  assert.equal(JSON.parse(saved).lastGift, null)
})

test("o diagnóstico informa falta de desafio, regra sem correspondência e fila cheia", () => {
  const event = normalizeStreamEvent({ event: "gift", data: { giftId: 5655, giftName: "Rose" } })
  assert.equal(
    reduce(createStreamerState("TERMO"), { type: "event", event }).lastGift.outcome,
    "no-challenge"
  )
  assert.equal(reduce(start(), { type: "event", event }).lastGift.outcome, "no-rule")
  let state = reduce(start(), {
    type: "save-rule",
    rule: validateStreamRule({
      id: "r",
      event: "gift",
      gift: "5655",
      effect: "winWords",
      quantity: 1
    })
  })
  state.queue = Array.from({ length: 100 }, () => ({ effect: "winWords", quantity: 1 }))
  state = reduce(state, { type: "event", event })
  assert.equal(state.lastGift.outcome, "queue-full")
  assert.equal(state.queue.length, 100)
})
