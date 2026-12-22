import { test } from "node:test"
import assert from "node:assert/strict"
import {
  advanceStreamFeedback,
  describeStreamFeedback,
  emptyStreamFeedback,
  pushStreamFeedback,
  streamFeedbackIcon,
  STREAM_FEEDBACK_DURATION,
  STREAM_FEEDBACK_LIMIT
} from "../../src/utils/streamerFeedback.js"
import { createStreamerState, streamerReducer } from "../../src/utils/streamerGame.js"
import { restoreStreamerState, saveStreamerState } from "../../src/services/streamerStorage.js"
import { normalizeStreamEvent, validateStreamRule } from "../../src/utils/streamerRules.js"

const cue = (changes = {}) => ({
  effect: "winWords",
  eventType: "gift",
  actor: "Maria",
  actorKey: "viewer-1",
  ruleId: "rose",
  giftId: "5655",
  giftName: "Rose",
  comboKey: "combo-1",
  simulated: false,
  kind: "good",
  from: 10,
  to: 11,
  delta: 1,
  quantity: 1,
  units: 1,
  ...changes
})
const reduce = (state, action) =>
  streamerReducer(state, {
    now: 1000,
    secret: "TERMO",
    randomWord: "AMIGO",
    blockedLetter: "T",
    ...action
  })
const start = () =>
  reduce(createStreamerState("TERMO"), {
    type: "start",
    config: { target: 500, initial: 20 },
    id: "fixture"
  })
function apply(state, effect, quantity = 1, now = 1000) {
  return reduce({ ...state, queue: [{ ...cue(), effect, quantity }] }, { type: "tick", now })
}

test("combo visual soma apenas o delta aplicado, sem tocar na pontuação", () => {
  let feedback = pushStreamFeedback(emptyStreamFeedback(), cue(), 1000)
  const id = feedback.current.id
  feedback = pushStreamFeedback(
    feedback,
    cue({ from: 11, to: 15, delta: 4, quantity: 4, units: 4 }),
    1500
  )
  assert.equal(feedback.current.id, id)
  assert.equal(feedback.current.delta, 5)
  assert.equal(feedback.current.units, 5)
  assert.equal(feedback.current.from, 10)
  assert.equal(feedback.current.to, 15)
  assert.equal(feedback.pending.length, 0)
  assert.match(describeStreamFeedback(feedback.current).source, /combo ×5/)
  assert.equal(describeStreamFeedback(feedback.current).badge, "+5")
})

test("pacotes reais de combo sem groupId preservam autoria e somam um único aviso", () => {
  let state = reduce(start(), {
    type: "save-rule",
    rule: validateStreamRule({
      id: "rose",
      event: "gift",
      gift: "5655",
      effect: "winWords",
      quantity: 1
    })
  })
  for (const [repeatCount, msgId, repeatEnd, now] of [
    [1, "a", false, 1000],
    [3, "b", false, 1500],
    [3, "c", true, 2000]
  ]) {
    const event = normalizeStreamEvent({
      event: "gift",
      data: {
        giftId: 5655,
        giftName: "Rose",
        giftType: 1,
        nickname: "Maria",
        userId: "viewer-1",
        repeatCount,
        msgId,
        repeatEnd
      }
    })
    state = reduce(state, { type: "event", event, now })
    state = reduce(state, { type: "tick", now: now + 1 })
  }
  assert.equal(state.challenge.sequence, 23)
  assert.equal(state.feedback.current.actor, "Maria")
  assert.equal(state.feedback.current.giftId, "5655")
  assert.equal(state.feedback.current.delta, 3)
  assert.equal(state.feedback.current.units, 3)
  assert.equal(state.feedback.pending.length, 0)
  assert.equal(state.history.length, 2)
})

test("pessoas, regras, combos e simulações diferentes não são agrupados", () => {
  for (const change of [
    { actorKey: "outro" },
    { ruleId: "outra" },
    { comboKey: "combo-2" },
    { simulated: true }
  ]) {
    let feedback = pushStreamFeedback(emptyStreamFeedback(), cue(), 1000)
    feedback = pushStreamFeedback(feedback, cue(change), 1100)
    assert.equal(feedback.current.delta, 1)
    assert.equal(feedback.pending.length, 1)
  }
})

test("fila visual é limitada e Galáxia substitui imediatamente avisos anteriores", () => {
  let feedback = emptyStreamFeedback()
  for (let i = 0; i < 20; i++)
    feedback = pushStreamFeedback(feedback, cue({ actorKey: `pessoa-${i}` }), 1000 + i)
  assert.equal(feedback.pending.length, STREAM_FEEDBACK_LIMIT)
  feedback = pushStreamFeedback(feedback, cue({ effect: "resetSequence", delta: -20, to: 0 }), 1100)
  assert.equal(feedback.current.effect, "resetSequence")
  assert.deepEqual(feedback.pending, [])
  assert.equal(advanceStreamFeedback(feedback, 1100 + STREAM_FEEDBACK_DURATION).current, null)
})

test("rajada contínua não segura a mesma animação indefinidamente", () => {
  let feedback = pushStreamFeedback(emptyStreamFeedback(), cue(), 1000)
  for (const at of [1500, 2000, 2500, 3000, 3500, 4000])
    feedback = pushStreamFeedback(feedback, cue(), at)
  assert.ok(feedback.current.until <= 4600)
  assert.equal(advanceStreamFeedback(feedback, 5000).current, null)
})

test("aviso pendente recebe sua duração ao aparecer e a fila não muda o jogo", () => {
  let feedback = pushStreamFeedback(emptyStreamFeedback(), cue(), 1000)
  feedback = pushStreamFeedback(feedback, cue({ effect: "blockKey", letter: "T" }), 1100)
  const next = advanceStreamFeedback(feedback, 3000)
  assert.equal(next.current.effect, "blockKey")
  assert.equal(next.current.until, 3000 + STREAM_FEEDBACK_DURATION)
  let state = start()
  for (let i = 0; i < 10; i++) state = apply(state, "winWords", 1, 1000 + i)
  assert.equal(state.challenge.sequence, 30)
  assert.equal(state.challenge.stats.giftWords, 10)
  assert.equal(state.history.length, 10)
  assert.equal(state.feedback.current.delta, 10)
})

test("ações sem efeito na rodada não anunciam uma execução bem-sucedida", () => {
  const state = apply(start(), "winWords")
  for (const effect of ["loseRound", "blockKey", "randomGuess", "revealLetters", "restoreAttempts"])
    assert.deepEqual(apply(state, effect).feedback, state.feedback)
  assert.equal(apply(start(), "restoreAttempts").feedback.current, null)
})

test("apresentação usa quantidades reais de pistas, tentativas e desconto limitado ao saldo", () => {
  let state = apply(start(), "revealLetters", 4)
  state = apply(state, "revealLetters", 4, 3000)
  assert.equal(state.feedback.current.quantity, 1)
  state = apply(state, "losePoints", 50, 5000)
  assert.equal(state.feedback.current.delta, -20)
  assert.equal(describeStreamFeedback(state.feedback.current).badge, "−20")
})

test("recarga não salva nem reproduz animações; pausa, término e novo desafio limpam avisos", () => {
  const state = apply(start(), "winWords")
  let saved
  saveStreamerState("fixture", state, { setItem: (_key, value) => (saved = value) })
  assert.equal(JSON.parse(saved).feedback, undefined)
  assert.deepEqual(JSON.parse(saved).queue, [])
  assert.equal(restoreStreamerState(JSON.parse(saved), "AMIGO").feedback.current, null)
  for (const action of [
    { type: "pause", value: true },
    { type: "end" },
    { type: "start", config: { target: 500 }, id: "next" }
  ])
    assert.equal(reduce(state, action).feedback.current, null)
  const complete = reduce(
    { ...state, challenge: { ...state.challenge, status: "complete" } },
    { type: "tick", now: 10000 }
  )
  assert.equal(complete.feedback.current, null)
})

test("ícones distinguem os presentes e não dependem só da ação escolhida", () => {
  for (const [giftName, icon] of [
    ["Rose", "rose"],
    ["Doughnut", "donut"],
    ["Cap", "cap"],
    ["Sunglasses", "glasses"],
    ["Heart Me", "heart"]
  ])
    assert.equal(streamFeedbackIcon(cue({ giftId: "", giftName })), icon)
  assert.equal(streamFeedbackIcon(cue({ effect: "resetSequence" })), "galaxy")
  assert.equal(streamFeedbackIcon(cue({ eventType: "follow" })), "follow")
})
