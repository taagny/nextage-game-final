import StreamerBoard from "./StreamerBoard"
import StreamerEffect from "./StreamerEffect"
import StreamerScore from "./StreamerScore"

const number = (value) => value.toLocaleString("pt-BR")

export default function StreamerStage({
  stageRef,
  state,
  hasControl,
  pressKey,
  send,
  dictionaryReady,
  dictionaryError
}) {
  const challenge = state.challenge
  const latest = state.history[0]
  const cue = hasControl ? state.feedback.current : null
  const reached = challenge?.reachedAt != null
  return (
    <section
      className="streamer-stage"
      aria-label="Quadro da transmissão vertical 9:16"
      ref={stageRef}
      tabIndex={-1}
    >
      <div className="streamer-stage-content">
        <header className="streamer-stage-brand">
          <span>NEXTAGE</span>
          <span className="streamer-stage-badge">DESAFIO DA LIVE</span>
        </header>
        <section className="streamer-live-goal" aria-label="Meta do desafio">
          <div className="streamer-live-goal-label">
            <span>SEQUÊNCIA DA LIVE</span>
            <span>
              {!challenge
                ? "Prepare o desafio"
                : challenge.status === "ended"
                  ? "Encerrado"
                  : reached
                    ? "Meta alcançada!"
                    : "BEM × MAL"}
            </span>
          </div>
          <StreamerScore value={challenge?.sequence ?? 0} target={challenge?.target} cue={cue} />
          <progress
            value={Math.min(challenge?.sequence ?? 0, challenge?.target ?? 1)}
            max={challenge?.target ?? 1}
            aria-label="Progresso da meta"
          />
          <p className="streamer-live-loss">
            {challenge
              ? `Derrota: −${number(challenge.penalty)} ${challenge.penalty === 1 ? "vitória" : "vitórias"}.`
              : "O público pode ajudar ou atrapalhar."}
          </p>
        </section>
        <StreamerBoard
          state={state}
          hasControl={hasControl}
          pressKey={pressKey}
          send={send}
          dictionaryReady={dictionaryReady}
          dictionaryError={dictionaryError}
          cue={cue}
        />
        <StreamerEffect cue={cue} latest={latest} />
      </div>
    </section>
  )
}
