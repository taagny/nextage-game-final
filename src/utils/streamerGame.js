import { checkGuess } from "./gameLogic.js"
import { createWordleInput, wordleInputReducer } from "./wordleInput.js"
import {
  advanceStreamFeedback,
  emptyStreamFeedback,
  pushStreamFeedback
} from "./streamerFeedback.js"
import {
  emptyStreamTracking,
  routeStreamEvent,
  streamInteger,
  validateStreamRule
} from "./streamerRules.js"

const MAX_SEQUENCE = 1000000000
export const STREAM_QUEUE_LIMIT = 100
const bounded = (value) => Math.max(0, Math.min(MAX_SEQUENCE, value))

export function createStreamRound(secret) {
  return {
    ...createWordleInput(),
    secret,
    results: Array(6).fill(null),
    over: false,
    won: false,
    hints: [],
    blocked: {},
    nextAt: null
  }
}

export function createStreamerState(secret) {
  return {
    version: 1,
    challenge: null,
    round: createStreamRound(secret),
    rules: [],
    tracking: emptyStreamTracking(),
    queue: [],
    paused: true,
    history: [],
    previous: [],
    catalog: [],
    lastGift: null,
    feedback: emptyStreamFeedback(),
    notice: "",
    dropped: 0
  }
}

export function validateStreamChallenge(input) {
  const target = streamInteger(input.target, 1, 1000000)
  const initial = streamInteger(input.initial ?? 0, 0, 999999)
  const penalty = streamInteger(input.penalty ?? 1, 1, 10000)
  if (target === null || initial === null || initial >= target)
    throw new Error("Defina uma meta de até 1.000.000, maior que a sequência inicial.")
  if (penalty === null) throw new Error("O desconto por derrota deve estar entre 1 e 10.000.")
  return {
    target,
    initial,
    penalty,
    lossMode: "deduct",
    goalAction: input.goalAction === "continue" ? "continue" : "stop"
  }
}

function logEffect(state, text, kind, now, actor = "Você", simulated = false) {
  return {
    ...state,
    history: [{ text, kind, at: now, actor, simulated }, ...state.history].slice(0, 40)
  }
}

function showFeedback(before, after, command, now, details = {}) {
  const cue = {
    effect: command.effect,
    kind: after.challenge.sequence < before.challenge.sequence ? "bad" : command.kind,
    actor: command.actor || "Você",
    actorKey: command.actorKey || command.actor || "manual",
    ruleId: command.ruleId || "manual",
    ruleName: command.ruleName || "",
    eventType: command.eventType || "manual",
    giftId: command.giftId || "",
    giftName: command.giftName || "",
    comboKey: command.comboKey || "",
    units: command.units || 1,
    simulated: Boolean(command.simulated),
    from: before.challenge.sequence,
    to: after.challenge.sequence,
    delta: after.challenge.sequence - before.challenge.sequence,
    quantity: command.quantity,
    row: after.round.currentRow,
    word: after.round.board[after.round.currentRow].join(""),
    ...details
  }
  return { ...after, feedback: pushStreamFeedback(after.feedback, cue, now) }
}

function checkGoal(state, now) {
  const c = state.challenge
  if (c.sequence < c.target || c.reachedAt !== null) return state
  const stop = c.goalAction === "stop"
  return logEffect(
    {
      ...state,
      challenge: { ...c, reachedAt: now, status: stop ? "complete" : "running" },
      paused: stop || state.paused,
      queue: stop ? [] : state.queue
    },
    "Meta da live alcançada!",
    "good",
    now
  )
}

function finishRound(state, won, source, quantity, now) {
  const c = state.challenge
  const sequence = won ? bounded(c.sequence + quantity) : bounded(c.sequence - c.penalty)
  const stats = { ...c.stats }
  if (won) {
    const key = source === "manual" ? "playedWins" : "giftWords"
    stats[key] = bounded(stats[key] + quantity)
  } else {
    const key = source === "manual" ? "playedLosses" : "audienceLosses"
    stats[key] = bounded(stats[key] + 1)
  }
  return {
    ...state,
    challenge: { ...c, sequence, best: Math.max(c.best, sequence), stats },
    round: { ...state.round, over: true, won, nextAt: source === "audience" ? now + 1800 : null }
  }
}

function guessWord(state, word, source, now) {
  const round = state.round
  const result = checkGuess(round.secret, word)
  const board = round.board.map((row, i) => (i === round.currentRow ? [...word] : row))
  const results = round.results.map((row, i) => (i === round.currentRow ? result : row))
  let next = { ...state, notice: "", round: { ...round, board, results } }
  const won = word === round.secret
  if (won || round.currentRow === 5) {
    next = finishRound(next, won, source, 1, now)
    if (source === "manual") {
      next = logEffect(
        next,
        won ? "Palavra acertada: +1" : "Derrota na rodada",
        won ? "good" : "bad",
        now
      )
      next = showFeedback(
        state,
        next,
        { effect: won ? "winWords" : "loseRound", kind: won ? "good" : "bad", quantity: 1 },
        now
      )
    }
  } else next.round = { ...next.round, ...wordleInputReducer(next.round, { type: "next-row" }) }
  return checkGoal(next, now)
}

function applyEffect(state, command, action) {
  const { now, secret, randomWord, blockedLetter } = action
  const quantity = command.quantity
  let next = { ...state, notice: "" }
  let text
  let performed = true
  let details = {}
  switch (command.effect) {
    case "winWords": {
      if (next.round.over) next.round = createStreamRound(secret)
      const round = next.round
      const board = round.board.map((row, i) => (i === round.currentRow ? [...round.secret] : row))
      const results = round.results.map((row, i) =>
        i === round.currentRow ? Array(5).fill("correct") : row
      )
      next = finishRound(
        { ...next, round: { ...round, board, results } },
        true,
        "audience",
        quantity,
        now
      )
      text = `+${quantity} ${quantity === 1 ? "palavra por interação" : "palavras por interação"}`
      break
    }
    case "losePoints": {
      const removed = Math.min(quantity, next.challenge.sequence)
      next.challenge = { ...next.challenge, sequence: next.challenge.sequence - removed }
      text = `−${removed} na sequência`
      break
    }
    case "resetSequence":
      next.challenge = { ...next.challenge, sequence: 0 }
      text = "Sequência zerada pelo público"
      break
    case "loseRound":
      if (next.round.over) {
        text = "A rodada já estava encerrada"
        performed = false
      } else {
        next = finishRound(next, false, "audience", 1, now)
        text = "Derrota provocada pelo público"
      }
      break
    case "randomGuess":
      if (next.round.over) {
        text = "A rodada já estava encerrada"
        performed = false
      } else {
        next = guessWord(next, randomWord, "audience", now)
        text = `Tentativa aleatória: ${randomWord}`
        details = { row: state.round.currentRow, word: randomWord }
      }
      break
    case "revealLetters": {
      if (next.round.over) {
        text = "A rodada já estava encerrada"
        performed = false
        break
      }
      const hints = [...next.round.hints]
      for (let i = 0; i < 5 && hints.length < Math.min(5, next.round.hints.length + quantity); i++)
        if (!hints.includes(i)) hints.push(i)
      next.round = { ...next.round, hints }
      details = { quantity: hints.length - state.round.hints.length }
      performed = details.quantity > 0
      text = `${hints.length} posição(ões) revelada(s)`
      break
    }
    case "restoreAttempts": {
      const row = Math.max(0, next.round.currentRow - quantity)
      if (next.round.over) {
        text = "A rodada já estava encerrada"
        performed = false
      } else if (next.round.currentRow === 0) {
        text = "Nenhuma tentativa usada para devolver"
        performed = false
      } else {
        text = `${next.round.currentRow - row} tentativa(s) devolvida(s)`
        details = { quantity: next.round.currentRow - row }
        next.round = {
          ...next.round,
          currentRow: row,
          currentCol: 0,
          isManualSelection: false,
          board: next.round.board.map((letters, i) => (i >= row ? Array(5).fill("") : letters)),
          results: next.round.results.map((letters, i) => (i >= row ? null : letters))
        }
      }
      break
    }
    case "blockKey": {
      if (next.round.over) {
        text = "A rodada já estava encerrada"
        performed = false
      } else {
        const blocked = Object.fromEntries(
          Object.entries(next.round.blocked).filter(([, end]) => end > now)
        )
        const letter = /^[A-Z]$/.test(blockedLetter) ? blockedLetter : next.round.secret[0]
        if (Object.keys(blocked).length >= 3 && !Object.hasOwn(blocked, letter)) {
          const first = Object.keys(blocked).sort((a, b) => blocked[a] - blocked[b])[0]
          delete blocked[first]
        }
        next.round = {
          ...next.round,
          blocked: { ...blocked, [letter]: now + Math.min(120, quantity) * 1000 }
        }
        text = `Letra ${letter} bloqueada por ${Math.min(120, quantity)} s`
        details = { letter, quantity: Math.min(120, quantity) }
      }
      break
    }
    default:
      return state
  }
  next = logEffect(next, text, command.kind, now, command.actor, command.simulated)
  if (performed) next = showFeedback(state, next, command, now, details)
  return checkGoal(next, now)
}

export function streamerReducer(state, action) {
  const now = action.now ?? 0
  switch (action.type) {
    case "restore":
      return action.state
    case "start": {
      const config = validateStreamChallenge(action.config)
      const previous = state.challenge
        ? [{ ...state.challenge, endedAt: now }, ...state.previous].slice(0, 10)
        : state.previous
      return {
        ...createStreamerState(action.secret),
        rules: state.rules,
        catalog: state.catalog,
        previous,
        paused: false,
        challenge: {
          ...config,
          id: action.id,
          startedAt: now,
          reachedAt: null,
          status: "running",
          sequence: config.initial,
          best: config.initial,
          stats: { playedWins: 0, playedLosses: 0, giftWords: 0, audienceLosses: 0 }
        }
      }
    }
    case "pause":
      return {
        ...state,
        paused: action.value,
        queue: [],
        feedback: emptyStreamFeedback(),
        notice: "",
        tracking: { ...state.tracking, progress: {} }
      }
    case "end":
      return state.challenge
        ? {
            ...state,
            paused: true,
            queue: [],
            feedback: emptyStreamFeedback(),
            challenge: { ...state.challenge, status: "ended", endedAt: now }
          }
        : state
    case "extend": {
      const target = streamInteger(action.target, 1, 1000000)
      if (!state.challenge || target === null || target <= state.challenge.sequence) return state
      return {
        ...state,
        challenge: { ...state.challenge, target, status: "running", reachedAt: null },
        paused: true,
        queue: [],
        feedback: emptyStreamFeedback()
      }
    }
    case "save-rule": {
      const rule = validateStreamRule(action.rule)
      if (!rule.id || (!state.rules.some((r) => r.id === rule.id) && state.rules.length >= 30))
        return state
      const exists = state.rules.some((r) => r.id === rule.id)
      return {
        ...state,
        rules: exists
          ? state.rules.map((r) => (r.id === rule.id ? rule : r))
          : [...state.rules, rule],
        queue: [],
        tracking: { ...state.tracking, progress: {}, cooldowns: {} }
      }
    }
    case "delete-rule":
      return { ...state, rules: state.rules.filter((rule) => rule.id !== action.id), queue: [] }
    case "event": {
      const event = action.event
      if (!event) return state
      let catalog = state.catalog
      if (!action.simulated && event.type === "gift" && event.giftId && event.giftName)
        catalog = [
          ...catalog.filter((g) => g.id !== event.giftId),
          { id: event.giftId, name: event.giftName }
        ].slice(-100)
      const enabled = state.challenge?.status === "running" && (!state.paused || action.simulated)
      const { tracking, commands, reason } = routeStreamEvent(
        action.simulated ? emptyStreamTracking() : state.tracking,
        event,
        state.rules,
        now,
        enabled
      )
      const pending = [
        ...state.queue,
        ...commands.map((c) => ({ ...c, simulated: Boolean(action.simulated) }))
      ]
      let lastGift = state.lastGift
      if (!action.simulated && event.type === "gift") {
        const outcome = !state.challenge
          ? "no-challenge"
          : state.challenge.status !== "running"
            ? "ended"
            : state.paused
              ? "paused"
              : commands.length && state.queue.length >= STREAM_QUEUE_LIMIT
                ? "queue-full"
                : reason
        lastGift = { giftId: event.giftId, giftName: event.giftName, at: now, outcome }
      }
      return {
        ...state,
        catalog,
        lastGift,
        tracking: action.simulated ? state.tracking : tracking,
        queue: pending.slice(0, STREAM_QUEUE_LIMIT),
        dropped: state.dropped + Math.max(0, pending.length - STREAM_QUEUE_LIMIT)
      }
    }
    case "tick": {
      const feedback = advanceStreamFeedback(state.feedback, now)
      let next = feedback === state.feedback ? state : { ...state, feedback }
      if (state.challenge?.status !== "running") return next
      if (state.round.nextAt !== null && now >= state.round.nextAt)
        next = { ...next, round: createStreamRound(action.secret) }
      if (Object.values(next.round.blocked).some((end) => end <= now))
        next = {
          ...next,
          round: {
            ...next.round,
            blocked: Object.fromEntries(
              Object.entries(next.round.blocked).filter(([, end]) => end > now)
            )
          }
        }
      if (!next.queue.length || (next.paused && !next.queue[0].simulated)) return next
      const [command, ...queue] = next.queue
      return applyEffect({ ...next, queue }, command, action)
    }
    case "next":
      return state.round.over && state.challenge?.status === "running"
        ? { ...state, notice: "", round: createStreamRound(action.secret) }
        : state
    case "key": {
      if (state.challenge?.status !== "running") return state
      const key = action.key
      if (state.round.over)
        return key === "ENTER"
          ? { ...state, notice: "", round: createStreamRound(action.secret) }
          : state
      if ((state.round.blocked[key] ?? 0) > now)
        return { ...state, notice: `A letra ${key} está temporariamente bloqueada.` }
      if (key === "ENTER") {
        const letters = state.round.board[state.round.currentRow]
        if (letters.some((letter) => !letter))
          return { ...state, notice: "Preencha as cinco letras." }
        const word = letters.join("")
        if (!action.dictionary?.has(word))
          return { ...state, notice: "Palavra não encontrada no dicionário." }
        return guessWord(state, word, "manual", now)
      }
      const input =
        key === "BACKSPACE"
          ? { type: "delete" }
          : key === "ARROWLEFT"
            ? { type: "move", direction: -1 }
            : key === "ARROWRIGHT"
              ? { type: "move", direction: 1 }
              : { type: "letter", letter: key }
      return {
        ...state,
        notice: "",
        round: { ...state.round, ...wordleInputReducer(state.round, input) }
      }
    }
    case "select":
      return state.round.over
        ? state
        : {
            ...state,
            round: {
              ...state.round,
              ...wordleInputReducer(state.round, {
                type: "select",
                row: action.row,
                column: action.column
              })
            }
          }
    default:
      return state
  }
}
