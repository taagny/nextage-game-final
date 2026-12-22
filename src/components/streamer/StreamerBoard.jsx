import Keyboard from "../Keyboard"
import { useEffect, useRef } from "react"
import StreamerBlockTimers from "./StreamerBlockTimers"

export default function StreamerBoard({
  state,
  hasControl,
  pressKey,
  send,
  dictionaryReady,
  dictionaryError,
  cue
}) {
  const round = state.round
  const grid = useRef(null)
  useEffect(() => {
    if (!cue || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const animations = []
    if (cue.effect === "loseRound")
      animations.push(
        grid.current.animate(
          [
            { transform: "translateX(0)" },
            { transform: "translateX(-4px)" },
            { transform: "translateX(4px)" },
            { transform: "translateX(-2px)" },
            { transform: "translateX(0)" }
          ],
          { duration: 320 }
        )
      )
    else if (cue.effect === "revealLetters") {
      const hints = grid.current.parentElement.querySelector(".streamer-hints")
      if (hints)
        animations.push(hints.animate([{ opacity: 0.25 }, { opacity: 1 }], { duration: 600 }))
    } else if (["winWords", "randomGuess", "restoreAttempts"].includes(cue.effect)) {
      const row = grid.current.children[cue.row]
      if (row && [...row.children].map((cell) => cell.textContent).join("") === cue.word)
        for (const [index, cell] of [...row.children].entries())
          animations.push(
            cell.animate(
              [
                { transform: "translateY(0)", opacity: cue.effect === "randomGuess" ? 0.2 : 1 },
                {
                  transform: "translateY(-4px)",
                  opacity: 1,
                  outline: `2px solid ${cue.kind === "bad" ? "var(--error-text)" : "var(--success)"}`
                },
                { transform: "translateY(0)", opacity: 1 }
              ],
              { duration: 500, delay: index * 65 }
            )
          )
    }
    return () => animations.forEach((animation) => animation.cancel())
  }, [cue])
  const playing = hasControl && state.challenge?.status === "running"
  return (
    <section className="streamer-board" aria-label="Tabuleiro da live">
      <div className="streamer-board-heading">
        <span>CLÁSSICO · LIVE</span>
        <p>
          {!state.challenge
            ? "Inicie um desafio para jogar"
            : round.over
              ? round.won
                ? "Palavra concluída"
                : "Rodada encerrada"
              : `Tentativa ${round.currentRow + 1} de 6`}
        </p>
      </div>
      <div className="game-grid" ref={grid}>
        {round.board.map((row, rowIndex) => (
          <div className="game-row" key={rowIndex}>
            {row.map((letter, column) => {
              const status = round.results[rowIndex]?.[column]
              const selected =
                !round.over && rowIndex === round.currentRow && column === round.currentCol
              return (
                <button
                  type="button"
                  key={column}
                  className={`game-tile ${status ? `tile-${status}` : ""} ${selected && playing ? "cursor-active" : ""}`}
                  tabIndex={rowIndex === round.currentRow ? 0 : -1}
                  aria-label={`Linha ${rowIndex + 1}, posição ${column + 1}: ${letter || "vazia"}`}
                  aria-pressed={selected}
                  disabled={!playing || round.over || rowIndex !== round.currentRow}
                  onClick={() => send({ type: "select", row: rowIndex, column })}
                >
                  {letter}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <div className="streamer-board-messages">
        <div className="streamer-round-feedback" role="status">
          {state.notice ||
            (dictionaryError
              ? "Não foi possível carregar o dicionário. Recarregue para tentar novamente."
              : !dictionaryReady
                ? "Carregando dicionário…"
                : round.over
                  ? `A palavra era ${round.secret}.`
                  : "Clique em uma casa ou use as setas para mover o cursor.")}
        </div>
        {round.hints.length > 0 && (
          <p className="streamer-hints">
            Pistas:{" "}
            {[...round.hints]
              .sort()
              .map((index) => `${index + 1}ª posição: ${round.secret[index]}`)
              .join(" · ")}
          </p>
        )}
        {Object.keys(round.blocked).length > 0 && <StreamerBlockTimers blocked={round.blocked} />}
      </div>
      {round.over && playing && (
        <button className="streamer-button streamer-primary" onClick={() => send({ type: "next" })}>
          Próxima palavra ↵
        </button>
      )}
      {!round.over && (
        <Keyboard
          onKeyPress={pressKey}
          board={round.board}
          results={round.results}
          disabled={!playing || round.over || !dictionaryReady}
          disabledKeys={Object.keys(round.blocked)}
        />
      )}
    </section>
  )
}
