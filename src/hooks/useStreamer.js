import { useEffect, useEffectEvent, useLayoutEffect, useReducer, useRef, useState } from "react"
import { answers } from "../utils/answers.js"
import { streamerReducer } from "../utils/streamerGame.js"
import { normalizeStreamEvent } from "../utils/streamerRules.js"
import {
  loadStreamerState,
  saveStreamerState,
  streamerStorageKey
} from "../services/streamerStorage.js"
import { createTikfinityClient } from "../services/tikfinityClient.js"

function randomAnswer() {
  return answers[Math.floor(Math.random() * answers.length)]
}

export function useStreamer(ownerId) {
  const key = streamerStorageKey(ownerId)
  const [loaded] = useState(() => loadStreamerState(key, randomAnswer()))
  const [state, dispatch] = useReducer(streamerReducer, loaded.state)
  const [storageError, setStorageError] = useState(loaded.error)
  const [hasControl, setHasControl] = useState(false)
  const [connection, setConnection] = useState("disconnected")
  const [dictionary, setDictionary] = useState(null)
  const [dictionaryError, setDictionaryError] = useState(false)
  const client = useRef(null)
  const receive = useEffectEvent((event) => {
    if (hasControl) dispatch({ type: "event", event, now: Date.now() })
  })

  useEffect(() => {
    const connection = createTikfinityClient({ onStatus: setConnection, onEvent: receive })
    client.current = connection
    return () => {
      connection.disconnect()
      client.current = null
    }
  }, [])

  useEffect(() => {
    if (!hasControl) client.current?.disconnect()
  }, [hasControl])

  useEffect(() => {
    let active = true
    let held = false
    let requesting = false
    let release = () => {}
    async function acquire() {
      if (!active || held || requesting || !navigator.locks?.request) return
      requesting = true
      try {
        await navigator.locks.request(key, { ifAvailable: true }, async (lock) => {
          if (!lock || !active) return
          held = true
          dispatch({ type: "restore", state: loadStreamerState(key, randomAnswer()).state })
          setHasControl(true)
          await new Promise((resolve) => {
            release = resolve
          })
        })
      } catch {
        if (active)
          setStorageError(
            "Não foi possível obter o controle exclusivo desta aba. Confira as permissões do navegador."
          )
      } finally {
        requesting = false
      }
    }
    acquire()
    const retry = setInterval(acquire, 2000)
    return () => {
      active = false
      clearInterval(retry)
      release()
    }
  }, [key])

  useEffect(() => {
    function sync(event) {
      if (event.key === key && !hasControl)
        dispatch({ type: "restore", state: loadStreamerState(key, randomAnswer()).state })
    }
    window.addEventListener("storage", sync)
    return () => window.removeEventListener("storage", sync)
  }, [key, hasControl])

  useLayoutEffect(() => {
    if (!hasControl) return
    const error = saveStreamerState(key, state)
    if (error) queueMicrotask(() => setStorageError(error))
  }, [key, state, hasControl])

  useEffect(() => {
    const controller = new AbortController()
    fetch("/dictionary.json", { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error("Dicionário indisponível")
        return response.json()
      })
      .then((words) => {
        if (!Array.isArray(words)) throw new Error("Dicionário inválido")
        setDictionary(new Set(words))
      })
      .catch((error) => {
        if (error.name !== "AbortError") setDictionaryError(true)
      })
    return () => controller.abort()
  }, [])

  useEffect(() => {
    if (!hasControl) return
    const timer = setInterval(
      () =>
        dispatch({
          type: "tick",
          now: Date.now(),
          secret: randomAnswer(),
          randomWord: randomAnswer(),
          blockedLetter: answers[Math.floor(Math.random() * answers.length)][0]
        }),
      500
    )
    return () => clearInterval(timer)
  }, [hasControl])

  function send(action) {
    if (hasControl) dispatch({ ...action, now: Date.now(), secret: randomAnswer() })
  }

  function pressKey(pressed) {
    if (pressed === "ENTER" && !state.round.over && !dictionary) return
    send({ type: "key", key: pressed, dictionary })
  }

  function simulate(rule) {
    const id = crypto.randomUUID()
    const event = normalizeStreamEvent({
      event: rule.event,
      data: {
        msgId: id,
        userId: id,
        nickname: "Teste do streamer",
        giftId: /^\d+$/.test(rule.gift) ? rule.gift : "teste",
        giftName: rule.gift,
        repeatCount: 1,
        giftType: 1,
        repeatEnd: true,
        groupId: id,
        likeCount: rule.threshold,
        comment: rule.command
      }
    })
    send({ type: "event", event, simulated: true })
  }

  return {
    state,
    send,
    pressKey,
    simulate,
    hasControl,
    storageError,
    connection,
    dictionaryReady: Boolean(dictionary),
    dictionaryError,
    connect: () => {
      if (hasControl) client.current?.connect()
    },
    disconnect: () => client.current?.disconnect()
  }
}
