import { checkGuess } from "../utils/gameLogic.js"
import { createStreamerState, validateStreamChallenge } from "../utils/streamerGame.js"
import { emptyStreamTracking, streamInteger, validateStreamRule } from "../utils/streamerRules.js"

export function streamerStorageKey(ownerId) {
  const project = import.meta.env?.VITE_FIREBASE_PROJECT_ID || "default"
  return `nextage:streamer:v1:${project}:${ownerId || "guest"}`
}

const integer = (v, min = 0, max = 1000000000) =>
  typeof v === "number" && streamInteger(v, min, max) !== null
const list = (v, max) => Array.isArray(v) && v.length <= max
const word = (v) => typeof v === "string" && /^[A-Z]{5}$/.test(v)
const object = (v) => v && typeof v === "object" && !Array.isArray(v)

function validRound(round) {
  if (!object(round) || !word(round.secret) || !list(round.board, 6) || round.board.length !== 6)
    return false
  if (
    !round.board.every(
      (row) => list(row, 5) && row.length === 5 && row.every((c) => /^[A-Z]?$/.test(c))
    )
  )
    return false
  if (
    !list(round.results, 6) ||
    round.results.length !== 6 ||
    !integer(round.currentRow, 0, 5) ||
    !integer(round.currentCol, 0, 4)
  )
    return false
  if (
    typeof round.over !== "boolean" ||
    typeof round.won !== "boolean" ||
    typeof round.isManualSelection !== "boolean"
  )
    return false
  if (!list(round.hints, 5) || !round.hints.every((n) => integer(n, 0, 4))) return false
  if (
    !object(round.blocked) ||
    Object.keys(round.blocked).length > 3 ||
    !Object.entries(round.blocked).every(
      ([k, end]) => /^[A-Z]$/.test(k) && integer(end, 0, Number.MAX_SAFE_INTEGER)
    )
  )
    return false
  for (let i = 0; i < 6; i++) {
    const result = round.results[i]
    if (result === null) {
      if (i < round.currentRow) return false
      continue
    }
    if (i > round.currentRow || !round.board[i].every((c) => /^[A-Z]$/.test(c))) return false
    if (
      JSON.stringify(result) !== JSON.stringify(checkGuess(round.secret, round.board[i].join("")))
    )
      return false
  }
  if (round.won && (!round.over || round.board[round.currentRow].join("") !== round.secret))
    return false
  if (!round.over && round.results[round.currentRow] !== null) return false
  return round.nextAt === null || integer(round.nextAt, 0, Number.MAX_SAFE_INTEGER)
}

function validChallenge(c) {
  if (!object(c) || !["running", "complete", "ended"].includes(c.status)) return false
  try {
    validateStreamChallenge(c)
  } catch {
    return false
  }
  return (
    typeof c.id === "string" &&
    c.id.length <= 80 &&
    integer(c.sequence) &&
    integer(c.best) &&
    c.best >= c.sequence &&
    integer(c.startedAt, 0, Number.MAX_SAFE_INTEGER) &&
    (c.reachedAt === null || integer(c.reachedAt, 0, Number.MAX_SAFE_INTEGER)) &&
    object(c.stats) &&
    ["playedWins", "playedLosses", "giftWords", "audienceLosses"].every((key) =>
      integer(c.stats[key])
    )
  )
}

function restoreTracking(input) {
  if (!object(input)) return emptyStreamTracking()
  const result = emptyStreamTracking()
  result.seen = list(input.seen, 500)
    ? input.seen.filter((s) => typeof s === "string" && s.length <= 160)
    : []
  result.follows = list(input.follows, 2000)
    ? input.follows.filter((s) => typeof s === "string" && s.length <= 100)
    : []
  if (object(input.combos))
    result.combos = Object.fromEntries(
      Object.entries(input.combos)
        .slice(-150)
        .filter(([, c]) => object(c) && integer(c.count, 1, 10000) && typeof c.ended === "boolean")
    )
  result.totalLikes = integer(input.totalLikes, 0, Number.MAX_SAFE_INTEGER)
    ? input.totalLikes
    : null
  // Recomeçar os marcos parciais e intervalos evita executar efeitos antigos na retomada.
  return result
}

export function restoreStreamerState(value, fallbackSecret) {
  if (!object(value) || value.version !== 1 || !validRound(value.round))
    throw new Error("Sessão inválida")
  if (value.challenge !== null && !validChallenge(value.challenge))
    throw new Error("Desafio inválido")
  if (!list(value.rules, 30)) throw new Error("Regras inválidas")
  const rules = value.rules.map(validateStreamRule)
  if (new Set(rules.map((r) => r.id)).size !== rules.length || rules.some((r) => !r.id))
    throw new Error("Regras repetidas")
  const clean = createStreamerState(fallbackSecret)
  return {
    ...clean,
    // Desafios antigos também passam a descontar derrotas, preservando o progresso salvo.
    challenge: value.challenge
      ? { ...value.challenge, ...validateStreamChallenge(value.challenge) }
      : null,
    round: { ...value.round, nextAt: null },
    rules,
    tracking: restoreTracking(value.tracking),
    paused: true,
    previous: list(value.previous, 10) ? value.previous.filter(validChallenge) : [],
    history: list(value.history, 40)
      ? value.history
          .filter(
            (h) =>
              object(h) &&
              typeof h.text === "string" &&
              h.text.length <= 200 &&
              typeof h.actor === "string" &&
              h.actor.length <= 60 &&
              integer(h.at, 0, Number.MAX_SAFE_INTEGER)
          )
          .map((h) => ({
            text: h.text,
            actor: h.actor,
            at: h.at,
            kind: h.kind === "bad" ? "bad" : "good",
            simulated: h.simulated === true
          }))
      : [],
    catalog: list(value.catalog, 100)
      ? value.catalog.filter(
          (g) =>
            object(g) &&
            typeof g.id === "string" &&
            g.id.length <= 100 &&
            typeof g.name === "string" &&
            g.name.length <= 100
        )
      : []
  }
}

export function loadStreamerState(key, secret, storage) {
  try {
    storage ??= globalThis.localStorage
    const raw = storage.getItem(key)
    if (!raw) return { state: createStreamerState(secret), error: "" }
    if (raw.length > 150000) throw new Error("Sessão muito grande")
    return { state: restoreStreamerState(JSON.parse(raw), secret), error: "" }
  } catch {
    return {
      state: createStreamerState(secret),
      error:
        "Não foi possível recuperar o desafio salvo. Confira o armazenamento do navegador antes de iniciar outro."
    }
  }
}

export function saveStreamerState(key, state, storage) {
  try {
    storage ??= globalThis.localStorage
    // Recebimentos e animações pertencem à sessão atual; não devem tocar de novo na recarga.
    storage.setItem(
      key,
      JSON.stringify({ ...state, queue: [], feedback: undefined, lastGift: null })
    )
    return ""
  } catch {
    return "Não foi possível salvar o desafio neste navegador. Evite recarregar a página até resolver o armazenamento."
  }
}
