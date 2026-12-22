import { useEffect, useState } from "react"
import StreamerEffectIcon from "./StreamerEffectIcon"

export default function StreamerBlockTimers({ blocked }) {
  const [now, setNow] = useState(Date.now)
  useEffect(() => {
    const lastUntil = Math.max(...Object.values(blocked))
    const timer = setInterval(() => {
      const time = Date.now()
      setNow(time)
      if (time >= lastUntil) clearInterval(timer)
    }, 250)
    return () => clearInterval(timer)
  }, [blocked])
  return (
    <div className="streamer-block-timers" aria-label="Tempo das letras bloqueadas">
      {Object.entries(blocked)
        .filter(([, until]) => until > now)
        .map(([letter, until]) => (
          <span
            className="streamer-block-timer"
            key={letter}
            role="timer"
            aria-label={`Letra ${letter}: ${Math.max(0, Math.ceil((until - now) / 1000))} segundos de bloqueio`}
          >
            <StreamerEffectIcon name="lock" />
            <strong>{letter}</strong> · {Math.max(0, Math.ceil((until - now) / 1000))} s
          </span>
        ))}
    </div>
  )
}
