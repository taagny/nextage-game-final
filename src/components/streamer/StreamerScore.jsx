import { useEffect, useRef } from "react"
import { streamFeedbackIcon } from "../../utils/streamerFeedback.js"
import StreamerEffectIcon from "./StreamerEffectIcon"

const number = (value) => value.toLocaleString("pt-BR")

export default function StreamerScore({ value, target, cue }) {
  const counter = useRef(null)
  const previous = useRef(value)
  useEffect(() => {
    const element = counter.current
    const from = previous.current
    previous.current = value
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)")
    let frame
    const start = performance.now()
    function draw(now) {
      const progress = Math.min(1, (now - start) / 480)
      const eased = 1 - (1 - progress) ** 3
      element.textContent = number(Math.round(from + (value - from) * eased))
      if (progress < 1) frame = requestAnimationFrame(draw)
    }
    if (from !== value && !motion.matches) frame = requestAnimationFrame(draw)
    return () => {
      cancelAnimationFrame(frame)
      element.textContent = number(value)
    }
  }, [value])
  return (
    <div
      className={`streamer-score${value >= 1000000 ? " streamer-score-long" : ""}`}
      data-feedback={cue?.effect}
    >
      <strong
        ref={counter}
        data-testid="streamer-sequence"
        aria-label={`${number(value)} vitórias no desafio`}
      >
        {number(value)}
      </strong>
      <span>/ {target == null ? "—" : number(target)}</span>
      {cue && (
        <div
          className={`streamer-score-impact ${cue.kind}`}
          key={`${cue.id}:${cue.startedAt}`}
          aria-hidden="true"
          data-effect={cue.effect}
          data-icon={streamFeedbackIcon(cue)}
        >
          <StreamerEffectIcon name={streamFeedbackIcon(cue)} />
          {cue.effect === "resetSequence" ? (
            <span>RESET</span>
          ) : cue.delta !== 0 ? (
            <span>
              {cue.delta > 0 ? "+" : "−"}
              {number(Math.abs(cue.delta))}
            </span>
          ) : null}
        </div>
      )}
    </div>
  )
}
