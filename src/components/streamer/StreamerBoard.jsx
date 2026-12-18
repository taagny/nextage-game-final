import Keyboard from "../Keyboard"

export default function StreamerBoard({
  state,
  hasControl,
  pressKey,
  send,
  dictionaryReady,
  dictionaryError
}) {
  const round = state.round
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
      <div className="game-grid">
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
        {Object.keys(round.blocked).length > 0 && (
          <p className="streamer-error">
            Letras bloqueadas temporariamente: {Object.keys(round.blocked).join(", ")}
          </p>
        )}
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
