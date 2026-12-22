import { describeStreamFeedback, streamFeedbackIcon } from "../../utils/streamerFeedback.js"
import StreamerEffectIcon from "./StreamerEffectIcon"

export default function StreamerEffect({ cue, latest }) {
  const content = describeStreamFeedback(cue)
  return (
    <footer
      className={`streamer-stage-alert ${cue?.kind || latest?.kind || "good"}`}
      role="status"
      aria-live="polite"
      aria-atomic="true"
    >
      {cue ? (
        <div
          className="streamer-effect"
          key={`${cue.id}:${cue.startedAt}`}
          data-effect={cue.effect}
          data-simulated={cue.simulated}
        >
          <span className="streamer-effect-icon">
            <StreamerEffectIcon name={streamFeedbackIcon(cue)} />
          </span>
          <div className="streamer-effect-copy">
            <span className="streamer-effect-actor">
              {cue.simulated ? "TESTE · " : ""}
              {cue.actor}
            </span>
            <strong>{content.title}</strong>
            <span className="streamer-effect-source">{content.source}</span>
          </div>
          <span className="streamer-effect-badge" aria-hidden="true">
            {content.badge}
          </span>
        </div>
      ) : (
        <div className="streamer-effect-idle">
          <span>
            {latest
              ? `${latest.simulated ? "TESTE · " : ""}${latest.actor}`
              : "PÚBLICO DO BEM × PÚBLICO DO MAL"}
          </span>
          <strong>{latest ? latest.text : "Quem vai vencer este desafio?"}</strong>
        </div>
      )}
    </footer>
  )
}
