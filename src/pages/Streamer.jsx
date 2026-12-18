import { useState } from "react"
import { Link } from "react-router-dom"
import { useAuth } from "../context/useAuth"
import { useStreamer } from "../hooks/useStreamer.js"
import { useBoardKeyboard } from "../hooks/useBoardKeyboard.js"
import StreamerBoard from "../components/streamer/StreamerBoard"
import StreamerChallengeForm from "../components/streamer/StreamerChallengeForm"
import StreamerDialog from "../components/streamer/StreamerDialog"
import StreamerRules from "../components/streamer/StreamerRules"
import "../styles/streamer.css"

const number = (n) => n.toLocaleString("pt-BR")
const CONNECTION_LABELS = {
  disconnected: "Desconectado",
  connecting: "Conectando…",
  connected: "Aplicativo conectado",
  reconnecting: "Tentando reconectar…",
  error: "Conexão indisponível",
  blocked: "Conexão bloqueada pelo navegador"
}

export default function Streamer() {
  const { user } = useAuth()
  return <StreamerSession key={user?.uid || "guest"} ownerId={user?.uid} />
}

function StreamerSession({ ownerId }) {
  const {
    state,
    send,
    pressKey,
    simulate,
    hasControl,
    storageError,
    connection,
    dictionaryReady,
    dictionaryError,
    connect,
    disconnect
  } = useStreamer(ownerId)
  const [dialog, setDialog] = useState(null)
  const [targetError, setTargetError] = useState("")
  const challenge = state.challenge
  const running = challenge?.status === "running"
  useBoardKeyboard(pressKey, hasControl && running)

  function openRules() {
    send({ type: "pause", value: true })
    setDialog("rules")
  }
  function start(config) {
    if (
      challenge &&
      !window.confirm("Iniciar outro desafio? O resultado atual ficará nos desafios anteriores.")
    )
      return
    send({ type: "start", config, id: crypto.randomUUID() })
    setDialog(null)
  }
  function extend(event) {
    event.preventDefault()
    const target = Number(new FormData(event.currentTarget).get("target"))
    if (!Number.isInteger(target) || target <= challenge.sequence || target > 1000000) {
      setTargetError("Escolha uma meta maior que a sequência atual, até 1.000.000.")
      return
    }
    send({ type: "extend", target })
    setDialog(null)
    setTargetError("")
  }
  const liveConnected = ["connected", "connecting", "reconnecting", "error"].includes(connection)

  return (
    <main className={`streamer-page${challenge ? " streamer-has-challenge" : ""}`}>
      <div className="streamer-page-heading">
        <div>
          <Link to="/" className="streamer-back">
            ← Voltar ao Clássico
          </Link>
          <p className="streamer-eyebrow">MODO STREAMER</p>
          <h2>{challenge ? "Desafio da live" : "Você joga. O público decide."}</h2>
          {!challenge && <p>Uma meta por live. Ajuda de um lado, sabotagem do outro.</p>}
        </div>
        <button
          className="streamer-button"
          disabled={!hasControl}
          onClick={() => setDialog("challenge")}
        >
          Novo desafio
        </button>
      </div>
      {!hasControl && (
        <p className="streamer-alert" role="status">
          {navigator.locks
            ? "Aguardando controle do modo Streamer. Se ele estiver aberto em outra aba, feche essa outra aba para jogar aqui."
            : "Use um navegador com suporte a controle de abas, como Chrome ou Edge, em localhost ou HTTPS."}
        </p>
      )}
      {storageError && (
        <p className="streamer-alert streamer-error" role="alert">
          {storageError}
        </p>
      )}
      <section className="streamer-goal" aria-label="Meta do desafio">
        <div>
          <span className="streamer-eyebrow">SEQUÊNCIA DA LIVE</span>
          <div className="streamer-score">
            <strong data-testid="streamer-sequence">{number(challenge?.sequence ?? 0)}</strong>
            <span>/ {challenge ? number(challenge.target) : "—"}</span>
          </div>
        </div>
        <div className="streamer-goal-detail">
          <p>
            {!challenge
              ? "Prepare sua próxima live"
              : challenge.status === "ended"
                ? "Desafio encerrado"
                : challenge.reachedAt !== null
                  ? "Meta alcançada!"
                  : "Público do bem × público do mal"}
          </p>
          <p className="streamer-small">
            {challenge
              ? `Derrota: ${challenge.lossMode === "reset" ? "zera a sequência" : `desconta ${challenge.penalty}`}.`
              : "Seu progresso do Clássico e do Runner continua separado."}
          </p>
          {challenge && (
            <progress
              value={Math.min(challenge.sequence, challenge.target)}
              max={challenge.target}
              aria-label="Progresso da meta"
            />
          )}
        </div>
      </section>
      {challenge?.reachedAt !== null && challenge?.reachedAt !== undefined && (
        <div className="streamer-goal-complete" role="status">
          <p>
            Meta de {number(challenge.target)} alcançada.{" "}
            {challenge.status === "complete"
              ? "O desafio foi concluído e as interações foram pausadas."
              : "Você pode continuar jogando."}
          </p>
          <button
            className="streamer-button"
            disabled={!hasControl}
            onClick={() => setDialog("extend")}
          >
            Definir próxima meta
          </button>
        </div>
      )}
      <div className="streamer-workspace">
        <StreamerBoard
          state={state}
          hasControl={hasControl}
          pressKey={pressKey}
          send={send}
          dictionaryReady={dictionaryReady}
          dictionaryError={dictionaryError}
        />
        <aside className="streamer-sidebar">
          <section className="streamer-panel">
            <h3>Controle da live</h3>
            <p
              className={`streamer-connection ${connection === "connected" ? "connected" : ""}`}
              role="status"
            >
              {CONNECTION_LABELS[connection]}
            </p>
            <p className="streamer-small">
              Abra o TikFinity Desktop neste computador e conecte sua live nele. Este indicador
              confirma a conexão com o aplicativo.
            </p>
            <button
              className="streamer-button"
              disabled={!hasControl}
              onClick={liveConnected ? disconnect : connect}
            >
              {liveConnected ? "Desconectar TikFinity" : "Conectar TikFinity"}
            </button>
            {["error", "reconnecting", "blocked"].includes(connection) && (
              <p className="streamer-error streamer-small">
                Confira se o TikFinity está aberto e se o navegador permite acessar a rede local. Se
                o site publicado bloquear, teste o NEXTAGE em localhost.
              </p>
            )}
            <div className="streamer-actions">
              <button
                className="streamer-button streamer-primary"
                disabled={!hasControl || !running}
                onClick={() => send({ type: "pause", value: !state.paused })}
              >
                {state.paused ? "Retomar interações" : "Pausar interações"}
              </button>
              <button className="streamer-button" disabled={!hasControl} onClick={openRules}>
                Configurar interações
              </button>
            </div>
            <p className="streamer-small">
              {state.paused
                ? "Interações pausadas. Novos eventos reais são descartados; você ainda pode jogar."
                : "Interações ativas. Os efeitos são executados em fila."}{" "}
              {state.queue.length > 0 ? `${state.queue.length} na fila.` : ""}
            </p>
            {state.dropped > 0 && (
              <p className="streamer-small" role="status">
                {state.dropped} efeito(s) descartado(s) por fila cheia. Aumente os intervalos das
                regras.
              </p>
            )}
            {!challenge && (
              <button
                className="streamer-button streamer-primary"
                disabled={!hasControl}
                onClick={() => setDialog("challenge")}
              >
                Preparar desafio
              </button>
            )}
          </section>
          {challenge && (
            <section className="streamer-panel">
              <h3>Nesta live</h3>
              <dl className="streamer-stats">
                <div>
                  <dt>Palavras acertadas jogando</dt>
                  <dd>{number(challenge.stats.playedWins)}</dd>
                </div>
                <div>
                  <dt>Palavras por interações</dt>
                  <dd>{number(challenge.stats.giftWords)}</dd>
                </div>
                <div>
                  <dt>Derrotas jogando / público</dt>
                  <dd>
                    {number(challenge.stats.playedLosses)} /{" "}
                    {number(challenge.stats.audienceLosses)}
                  </dd>
                </div>
                <div>
                  <dt>Maior sequência da live</dt>
                  <dd>{number(challenge.best)}</dd>
                </div>
              </dl>
              {running && (
                <button
                  className="streamer-button streamer-danger"
                  disabled={!hasControl}
                  onClick={() => {
                    if (window.confirm("Encerrar este desafio? Seu resultado continuará salvo."))
                      send({ type: "end" })
                  }}
                >
                  Encerrar desafio
                </button>
              )}
            </section>
          )}
          <section className="streamer-panel">
            <h3>Últimas interações</h3>
            <p className="streamer-latest" role="status">
              {state.history[0]
                ? `${state.history[0].actor}: ${state.history[0].text}`
                : "Os efeitos aparecerão aqui."}
            </p>
            <ol className="streamer-history">
              {state.history.slice(0, 12).map((entry, index) => (
                <li key={`${entry.at}-${index}`} className={entry.kind}>
                  <span>
                    {entry.simulated ? "TESTE · " : ""}
                    {entry.actor}
                  </span>
                  <p>{entry.text}</p>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
      <p className="streamer-footnote">
        Desafio e regras salvos neste navegador, separados por conta. Ao recarregar ou voltar a esta
        página, confira o desafio e reconecte o TikFinity antes de retomar as interações. Os
        resultados deste modo ficam fora do ranking normal.
      </p>
      {state.previous.length > 0 && (
        <details className="streamer-panel streamer-previous">
          <summary>Desafios anteriores neste navegador</summary>
          <ul>
            {state.previous.map((c) => (
              <li key={c.id}>
                {new Date(c.startedAt).toLocaleDateString("pt-BR")} · Meta {number(c.target)} ·
                Terminou com {number(c.sequence)} · Recorde {number(c.best)}
              </li>
            ))}
          </ul>
        </details>
      )}
      {dialog && (
        <StreamerDialog
          title={
            dialog === "rules"
              ? "Interações da live"
              : dialog === "extend"
                ? "Próxima meta"
                : "Novo desafio da live"
          }
          onClose={() => setDialog(null)}
        >
          {dialog === "challenge" && <StreamerChallengeForm onStart={start} />}
          {dialog === "rules" && <StreamerRules state={state} send={send} simulate={simulate} />}
          {dialog === "extend" && (
            <form className="streamer-form" onSubmit={extend}>
              <label>
                Nova meta
                <input
                  type="number"
                  name="target"
                  min={challenge.sequence + 1}
                  max={1000000}
                  defaultValue={Math.min(
                    1000000,
                    Math.max(challenge.target * 2, challenge.sequence + 1)
                  )}
                  required
                />
              </label>
              {targetError && (
                <p className="streamer-error" role="alert">
                  {targetError}
                </p>
              )}
              <button className="streamer-button streamer-primary" type="submit">
                Salvar meta e manter progresso
              </button>
            </form>
          )}
        </StreamerDialog>
      )}
    </main>
  )
}
