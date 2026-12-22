export const STREAM_FEEDBACK_DURATION = 1800
export const STREAM_FEEDBACK_LIMIT = 3
const MAX_COMBO_DURATION = 3600

export const emptyStreamFeedback = () => ({ current: null, pending: [], serial: 0 })

function begin(cue, now) {
  return { ...cue, startedAt: now, until: now + STREAM_FEEDBACK_DURATION }
}

export function advanceStreamFeedback(feedback, now) {
  if (!feedback.current || now < feedback.current.until) return feedback
  const [first, ...pending] = feedback.pending
  return { ...feedback, current: first ? begin(first, now) : null, pending }
}

function sameCombo(a, b) {
  return (
    a.effect === b.effect &&
    a.actorKey === b.actorKey &&
    a.ruleId === b.ruleId &&
    a.giftId === b.giftId &&
    a.giftName === b.giftName &&
    a.simulated === b.simulated &&
    a.comboKey === b.comboKey
  )
}

function merge(a, b) {
  return {
    ...a,
    to: b.to,
    delta: a.delta + b.delta,
    quantity: a.quantity + b.quantity,
    units: a.units + b.units,
    row: b.row,
    word: b.word,
    at: b.at,
    until: Math.min((a.startedAt ?? a.at) + MAX_COMBO_DURATION, b.at + STREAM_FEEDBACK_DURATION)
  }
}

export function pushStreamFeedback(feedback, cue, now) {
  const next = advanceStreamFeedback(feedback, now)
  const item = { ...cue, id: next.serial + 1, at: now }
  const serial = item.id
  // A Galáxia entra imediatamente; avisos anteriores ao reset não devem aparecer depois dele.
  if (!next.current || item.effect === "resetSequence")
    return {
      current: begin(item, now),
      pending: item.effect === "resetSequence" ? [] : next.pending,
      serial
    }
  if (
    ["winWords", "losePoints"].includes(item.effect) &&
    sameCombo(next.current, item) &&
    now < next.current.startedAt + MAX_COMBO_DURATION
  )
    return { ...next, serial, current: merge(next.current, item) }
  const last = next.pending.at(-1)
  if (last && ["winWords", "losePoints"].includes(item.effect) && sameCombo(last, item))
    return { ...next, serial, pending: [...next.pending.slice(0, -1), merge(last, item)] }
  // Só os avisos visuais são limitados. Cada efeito do jogo continua sendo aplicado e registrado.
  return { ...next, serial, pending: [...next.pending, item].slice(-STREAM_FEEDBACK_LIMIT) }
}

const number = (value) => value.toLocaleString("pt-BR")

export function describeStreamFeedback(cue) {
  if (!cue) return null
  const amount = number(Math.abs(cue.delta))
  const descriptions = {
    winWords: [
      `+${amount}`,
      `${amount} ${cue.delta === 1 ? "palavra acertada" : "palavras acertadas"}`
    ],
    losePoints: [
      `−${amount}`,
      `${amount} ${cue.delta === -1 ? "vitória retirada" : "vitórias retiradas"}`
    ],
    resetSequence: ["ZERO", "Sequência zerada!"],
    loseRound: ["GG", `Rodada perdida · −${amount}`],
    randomGuess: ["?", `Tentativa: ${cue.word}`],
    revealLetters: [
      "+PISTA",
      `${cue.quantity} ${cue.quantity === 1 ? "letra revelada" : "letras reveladas"}`
    ],
    restoreAttempts: [
      "↶",
      `${cue.quantity} ${cue.quantity === 1 ? "tentativa devolvida" : "tentativas devolvidas"}`
    ],
    blockKey: [cue.letter, `Letra bloqueada por ${cue.quantity} s`]
  }
  const [badge, title] = descriptions[cue.effect]
  const source =
    cue.eventType === "follow" ? "Novo seguidor" : cue.giftName || cue.ruleName || "Jogando na live"
  const count =
    cue.units > 1 ? ` · ${cue.eventType === "gift" ? "combo " : ""}×${number(cue.units)}` : ""
  return { badge, title, source: `${source}${count}` }
}

export function streamFeedbackIcon(cue) {
  if (!cue) return "spark"
  if (cue.effect === "resetSequence") return "galaxy"
  if (cue.eventType === "follow") return "follow"
  if (cue.giftId === "5655" || /^(rose|rosa)$/i.test(cue.giftName)) return "rose"
  if (cue.giftId === "7934" || /^heart\s*me$/i.test(cue.giftName)) return "heart"
  if (/^(donut|doughnut|rosquinha)$/i.test(cue.giftName)) return "donut"
  if (/^(cap|boné|bone)$/i.test(cue.giftName)) return "cap"
  if (/^(sunglasses|óculos escuros)$/i.test(cue.giftName)) return "glasses"
  return {
    winWords: "spark",
    losePoints: "minus",
    loseRound: "gg",
    randomGuess: "dice",
    revealLetters: "eye",
    restoreAttempts: "undo",
    blockKey: "lock"
  }[cue.effect]
}
