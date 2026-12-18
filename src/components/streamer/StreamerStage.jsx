import StreamerBoard from "./StreamerBoard"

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
          <div
            className={`streamer-score${(challenge?.sequence ?? 0) >= 1000000 ? " streamer-score-long" : ""}`}
          >
            <strong data-testid="streamer-sequence">{number(challenge?.sequence ?? 0)}</strong>
            <span>/ {challenge ? number(challenge.target) : "—"}</span>
          </div>
          <progress
            value={Math.min(challenge?.sequence ?? 0, challenge?.target ?? 1)}
            max={challenge?.target ?? 1}
            aria-label="Progresso da meta"
          />
          <p className="streamer-live-loss">
            {challenge
              ? `Derrota: ${challenge.lossMode === "reset" ? "zera a sequência" : `desconta ${number(challenge.penalty)}`}.`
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
        />
        <footer
          className={`streamer-stage-alert ${latest?.kind === "bad" ? "bad" : "good"}`}
          role="status"
        >
          <span>
            {latest
              ? `${latest.simulated ? "TESTE · " : ""}${latest.kind === "bad" ? "Do mal" : "Do bem"} · ${latest.actor}`
              : "PÚBLICO DO BEM × PÚBLICO DO MAL"}
          </span>
          <strong>{latest ? latest.text : "Quem vai vencer este desafio?"}</strong>
        </footer>
      </div>
    </section>
  )
}
