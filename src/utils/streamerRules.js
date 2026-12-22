export const STREAM_EVENTS = {
  gift: "Presente",
  follow: "Novo seguidor",
  like: "Meta de curtidas",
  share: "Compartilhamento",
  subscribe: "Inscrição",
  chat: "Comando no chat"
}

export const STREAM_EFFECTS = {
  winWords: { label: "Acertar palavras (bônus)", kind: "good", unit: "Palavras", max: 500 },
  revealLetters: { label: "Revelar letras", kind: "good", unit: "Letras", max: 5 },
  restoreAttempts: { label: "Devolver tentativas", kind: "good", unit: "Tentativas", max: 5 },
  randomGuess: { label: "Jogar uma palavra aleatória", kind: "good", max: 1 },
  losePoints: { label: "Retirar da sequência", kind: "bad", unit: "Pontos", max: 500 },
  loseRound: { label: "Provocar derrota na rodada", kind: "bad", max: 1 },
  resetSequence: { label: "Zerar a sequência", kind: "bad", max: 1 },
  blockKey: { label: "Bloquear uma letra temporariamente", kind: "bad", unit: "Segundos", max: 120 }
}

export function streamInteger(value, minimum, maximum) {
  const number = Number(value)
  return Number.isSafeInteger(number) && number >= minimum && number <= maximum ? number : null
}

export function validateStreamRule(input) {
  if (!input || !Object.hasOwn(STREAM_EVENTS, input.event))
    throw new Error("Escolha um evento válido.")
  if (!Object.hasOwn(STREAM_EFFECTS, input.effect)) throw new Error("Escolha um efeito válido.")
  const effect = STREAM_EFFECTS[input.effect]
  const quantity = streamInteger(input.quantity, 1, effect.max)
  const cooldown = streamInteger(input.cooldown ?? 0, 0, 300)
  const threshold = streamInteger(input.threshold ?? 100, 1, 100000)
  if (quantity === null) throw new Error(`A quantidade deve estar entre 1 e ${effect.max}.`)
  if (cooldown === null) throw new Error("O intervalo deve estar entre 0 e 300 segundos.")
  if (threshold === null) throw new Error("A meta de curtidas deve estar entre 1 e 100.000.")
  const gift = String(input.gift ?? "")
    .trim()
    .slice(0, 100)
  const command = String(input.command ?? "")
    .trim()
    .slice(0, 80)
  if (input.event === "gift" && !gift) throw new Error("Informe o nome exato ou o ID do presente.")
  if (input.event === "chat" && !/^[!/][^\s]+$/.test(command))
    throw new Error("Use um comando sem espaços, começando com ! ou /.")
  return {
    id: String(input.id ?? "").slice(0, 80),
    name:
      String(input.name ?? "")
        .trim()
        .slice(0, 60) || effect.label,
    event: input.event,
    effect: input.effect,
    quantity,
    cooldown,
    threshold,
    gift,
    command,
    combo: input.combo === "end" ? "end" : "unit",
    enabled: input.enabled !== false
  }
}

const text = (value, length = 100) =>
  typeof value === "string" || typeof value === "number" ? String(value).slice(0, length) : ""

// Aceita os campos legados do TikFinity e os campos de usuário aninhados do conector.
export function normalizeStreamEvent(message) {
  try {
    if (typeof message === "string") {
      if (message.length > 65536) return null
      message = JSON.parse(message)
    }
    if (!message || !Object.hasOwn(STREAM_EVENTS, message.event)) return null
    const data = message.data
    if (!data || typeof data !== "object" || Array.isArray(data)) return null
    const user = data.user ?? data
    const gift = data.extendedGiftInfo ?? data.gift ?? {}
    const result = {
      type: message.event,
      id: text(data.msgId ?? data.messageId),
      userId: text(user.userId ?? user.uniqueId ?? data.userId ?? data.uniqueId),
      actor:
        text(user.nickname ?? user.uniqueId ?? data.nickname ?? data.uniqueId, 60) || "Público",
      giftId: text(data.giftId ?? gift.id),
      giftName: text(data.giftName ?? gift.name),
      groupId: text(data.groupId),
      repeatCount: streamInteger(data.repeatCount ?? 1, 1, 10000),
      streakable: Number(data.giftType ?? gift.type) === 1,
      repeatEnd: data.repeatEnd === true || data.repeatEnd === 1,
      likes: streamInteger(data.likeCount ?? 0, 0, 100000),
      totalLikes: streamInteger(data.totalLikeCount, 0, Number.MAX_SAFE_INTEGER),
      comment: text(data.comment, 200)
    }
    if (result.type === "gift" && !result.giftId && !result.giftName) return null
    if (result.type === "gift" && result.repeatCount === null) return null
    if (result.type === "like" && result.likes === null) return null
    return result
  } catch {
    return null
  }
}

export function emptyStreamTracking() {
  return { seen: [], follows: [], combos: {}, progress: {}, cooldowns: {}, totalLikes: null }
}

const trimMap = (map, limit = 150) => Object.fromEntries(Object.entries(map).slice(-limit))

export function routeStreamEvent(previous, event, rules, now, enabled = true) {
  const tracking = structuredClone(previous)
  const commands = []
  const result = (reason) => ({ tracking, commands, reason })
  const receipt = event.id
    ? `${event.type}:${event.id}:${event.repeatCount}:${event.repeatEnd}`
    : null
  if (receipt && tracking.seen.includes(receipt)) return result("duplicate")
  if (receipt) tracking.seen = [...tracking.seen, receipt].slice(-500)
  let units = 1
  let finalCombo = true
  if (event.type === "follow" && event.userId) {
    if (tracking.follows.includes(event.userId)) return result("duplicate")
    tracking.follows = [...tracking.follows, event.userId].slice(-2000)
  }
  if (event.type === "gift" && event.streakable) {
    const key = event.groupId || `${event.userId}:${event.giftId || event.giftName}`
    const old = Object.hasOwn(tracking.combos, key) ? tracking.combos[key] : null
    // Um grupo encerrado não reabre em retransmissões com outro msgId.
    if (old?.ended && event.groupId) return result("duplicate")
    const lastCount = old && !old.ended ? old.count : 0
    // Pacotes atrasados não podem reduzir o acumulado e gerar outro bônus depois.
    if (event.repeatCount < lastCount) return result("already-counted")
    units = Math.max(0, event.repeatCount - lastCount)
    finalCombo = event.repeatEnd
    tracking.combos = trimMap({
      ...tracking.combos,
      [key]: { count: event.repeatCount, ended: event.repeatEnd }
    })
  } else if (event.type === "gift") {
    units = event.repeatCount
  }
  if (event.type === "like") {
    units = event.likes
    if (event.totalLikes !== null) {
      const last = tracking.totalLikes
      units = last !== null && event.totalLikes >= last ? event.totalLikes - last : event.likes
      tracking.totalLikes = event.totalLikes
    }
  }
  let matching = 0
  let active = 0
  let cooling = false
  let waiting = false
  for (const rule of rules) {
    if (rule.event !== event.type) continue
    if (
      event.type === "gift" &&
      rule.gift !== event.giftId &&
      rule.gift.toLocaleLowerCase() !== event.giftName.toLocaleLowerCase()
    )
      continue
    if (event.type === "chat" && rule.command.toLowerCase() !== event.comment.trim().toLowerCase())
      continue
    matching++
    if (!rule.enabled) continue
    active++
    let times = units
    if (event.type === "gift" && rule.combo === "end") times = finalCombo ? 1 : 0
    if (event.type === "like") {
      // Curtidas recebidas durante a pausa não ficam acumuladas para depois.
      const progress = enabled
        ? (Object.hasOwn(tracking.progress, rule.id) ? tracking.progress[rule.id] : 0) + units
        : 0
      times = Math.floor(progress / rule.threshold)
      tracking.progress[rule.id] = progress % rule.threshold
    }
    if (!enabled) continue
    if (times < 1) {
      if (event.type === "gift" && rule.combo === "end" && !finalCombo) waiting = true
      continue
    }
    const last = Object.hasOwn(tracking.cooldowns, rule.id)
      ? tracking.cooldowns[rule.id]
      : undefined
    if (last !== undefined && now - last < rule.cooldown * 1000) {
      cooling = true
      continue
    }
    tracking.cooldowns[rule.id] = now
    const command = {
      ruleId: rule.id,
      eventType: event.type,
      actorKey: event.userId || event.actor,
      giftId: event.giftId,
      giftName: event.giftName,
      comboKey:
        event.groupId ||
        (event.type === "gift" && event.streakable
          ? `${event.userId}:${event.giftId || event.giftName}`
          : event.id),
      units: times,
      effect: rule.effect,
      quantity: Math.min(10000, rule.quantity * times),
      actor: event.actor,
      ruleName: rule.name,
      kind: STREAM_EFFECTS[rule.effect].kind
    }
    if (["randomGuess", "blockKey", "loseRound"].includes(rule.effect)) {
      for (let i = 0; i < Math.min(times, 101); i++)
        commands.push({ ...command, quantity: rule.quantity, units: 1 })
    } else commands.push(command)
  }
  return result(
    commands.length
      ? "queued"
      : !enabled
        ? "paused"
        : !matching
          ? "no-rule"
          : !active
            ? "disabled-rule"
            : cooling
              ? "cooldown"
              : waiting
                ? "waiting-combo"
                : "already-counted"
  )
}
