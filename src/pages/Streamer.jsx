import { useRef, useState } from "react"
import { Link } from "react-router-dom"
import { useAuth } from "../context/useAuth"
import { useStreamer } from "../hooks/useStreamer.js"
import { useBoardKeyboard } from "../hooks/useBoardKeyboard.js"
import StreamerStage from "../components/streamer/StreamerStage"
import StreamerChallengeForm from "../components/streamer/StreamerChallengeForm"
import StreamerDialog from "../components/streamer/StreamerDialog"
import StreamerRules from "../components/streamer/StreamerRules"
import StreamerGiftStatus from "../components/streamer/StreamerGiftStatus"
import StreamerSoundControls from "../components/streamer/StreamerSoundControls"
import { useStreamerSound } from "../hooks/useStreamerSound.js"
import "../styles/streamer.css"
import "../styles/streamer-stage.css"
import "../styles/streamer-effects.css"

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
  const sound = useStreamerSound(ownerId, state.feedback.current, hasControl, state.paused)
  const [dialog, setDialog] = useState(null)
  const [targetError, setTargetError] = useState("")
  const [stageError, setStageError] = useState("")
  const stageRef = useRef(null)
  const challenge = state.challenge
  const running = challenge?.status === "running"
  const activeRules = state.rules.filter((rule) => rule.enabled).length
  useBoardKeyboard(pressKey, hasControl && running)

  function openRules() {
    send({ type: "pause", value: true })
    setDialog("rules")
  }
  async function expandStage() {
    try {
      await stageRef.current.requestFullscreen()
      setStageError("")
    } catch {
      setStageError(
        "Não foi possível abrir a tela cheia. Você pode capturar o quadro 9:16 diretamente no painel."
      )
    }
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
        <div className="streamer-actions">
          <button
            className="streamer-button"
            onClick={expandStage}
            disabled={!document.fullscreenEnabled}
          >
            Tela cheia 9:16
          </button>
          <button
            className="streamer-button"
            disabled={!hasControl}
            onClick={() => setDialog("challenge")}
          >
            Novo desafio
          </button>
        </div>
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
      {stageError && (
        <p className="streamer-alert" role="alert">
          {stageError}
        </p>
      )}
      <div className="streamer-workspace">
        <div className="streamer-capture">
          <StreamerStage
            stageRef={stageRef}
            state={state}
            hasControl={hasControl}
            pressKey={pressKey}
            send={send}
            dictionaryReady={dictionaryReady}
            dictionaryError={dictionaryError}
          />
          <p className="streamer-capture-caption">
            Capture apenas o quadro 9:16 no OBS ou LIVE Studio. Em tela cheia, pressione Esc para
            voltar aos controles.
          </p>
        </div>
        <aside className="streamer-sidebar">
          <section className="streamer-panel">
            <h3>Controle da live</h3>
            {challenge?.reachedAt != null && (
              <div className="streamer-goal-complete" role="status">
                <p>
                  Meta de {number(challenge.target)} alcançada.{" "}
                  {challenge.status === "complete"
                    ? "Desafio concluído; interações pausadas."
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
                : activeRules === 0
                  ? "Nenhuma regra está ativa. Abra Configurar interações e ative as regras que deseja usar."
                  : "Interações ativas. Os efeitos são executados em fila."}{" "}
              {state.queue.length > 0 ? `${state.queue.length} na fila.` : ""}
            </p>
            <p className="streamer-small">
              Regras ativas:{" "}
              <strong>
                {activeRules} de {state.rules.length}
              </strong>
            </p>
            {state.dropped > 0 && (
              <p className="streamer-small" role="status">
                {state.dropped} efeito(s) descartado(s) por fila cheia. Aumente os intervalos das
                regras.
              </p>
            )}
            <StreamerGiftStatus gift={state.lastGift} />
            <StreamerSoundControls sound={sound} disabled={!hasControl} />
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
            <p className="streamer-latest">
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
