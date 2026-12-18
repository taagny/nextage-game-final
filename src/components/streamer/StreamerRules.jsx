import { useState } from "react"
import { STREAM_EFFECTS, STREAM_EVENTS, validateStreamRule } from "../../utils/streamerRules.js"
import StreamerGiftStatus from "./StreamerGiftStatus"

function RuleEditor({ rule, catalog, onSave, onCancel }) {
  const [draft, setDraft] = useState(
    rule ?? {
      name: "",
      event: "gift",
      effect: "winWords",
      quantity: 10,
      gift: "",
      command: "!ajuda",
      threshold: 100,
      cooldown: 0,
      combo: "unit",
      enabled: true
    }
  )
  const [error, setError] = useState("")
  const effect = STREAM_EFFECTS[draft.effect]
  function change(key, value) {
    setDraft((old) => ({ ...old, [key]: value }))
  }
  function submit(event) {
    event.preventDefault()
    try {
      onSave(validateStreamRule({ ...draft, id: draft.id || crypto.randomUUID() }))
    } catch (error) {
      setError(error.message)
    }
  }
  return (
    <form className="streamer-form streamer-rule-editor" onSubmit={submit}>
      <h3>{rule ? "Editar interação" : "Adicionar interação"}</h3>
      <label>
        Nome da interação
        <input
          value={draft.name}
          maxLength={60}
          placeholder="Ex.: ajuda do público"
          onChange={(e) => change("name", e.target.value)}
        />
      </label>
      <div className="streamer-form-grid">
        <label>
          Quando acontecer
          <select value={draft.event} onChange={(e) => change("event", e.target.value)}>
            {Object.entries(STREAM_EVENTS).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        {draft.event === "gift" && (
          <label>
            Nome exato ou ID do presente
            <input
              list="streamer-gifts"
              value={draft.gift}
              maxLength={100}
              required
              onChange={(e) => change("gift", e.target.value)}
              placeholder="Digite o nome ou escolha um recebido"
            />
            <datalist id="streamer-gifts">
              {catalog.map((gift) => (
                <option key={gift.id} value={gift.id}>
                  {gift.name}
                </option>
              ))}
            </datalist>
          </label>
        )}
        {draft.event === "like" && (
          <label>
            A cada quantas curtidas
            <input
              type="number"
              min={1}
              max={100000}
              value={draft.threshold}
              onChange={(e) => change("threshold", e.target.value)}
              required
            />
          </label>
        )}
        {draft.event === "chat" && (
          <label>
            Comando exato
            <input
              value={draft.command}
              maxLength={80}
              required
              onChange={(e) => change("command", e.target.value)}
              placeholder="!ajuda"
            />
          </label>
        )}
        <label>
          Executar
          <select
            value={draft.effect}
            onChange={(e) =>
              setDraft((old) => ({
                ...old,
                effect: e.target.value,
                quantity: Math.min(Number(old.quantity) || 1, STREAM_EFFECTS[e.target.value].max)
              }))
            }
          >
            {[
              ["good", "Do bem — ajudar"],
              ["bad", "Do mal — sabotar"]
            ].map(([kind, label]) => (
              <optgroup key={kind} label={label}>
                {Object.entries(STREAM_EFFECTS)
                  .filter(([, effect]) => effect.kind === kind)
                  .map(([id, effect]) => (
                    <option key={id} value={id}>
                      {effect.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </label>
        {effect.max > 1 && (
          <label>
            {effect.unit}
            <input
              type="number"
              min={1}
              max={effect.max}
              value={draft.quantity}
              onChange={(e) => change("quantity", e.target.value)}
              required
            />
          </label>
        )}
        <label>
          Intervalo mínimo entre ativações (s)
          <input
            type="number"
            min={0}
            max={300}
            value={draft.cooldown}
            onChange={(e) => change("cooldown", e.target.value)}
            required
          />
        </label>
        {draft.event === "gift" && (
          <label>
            Combo de presentes
            <select value={draft.combo} onChange={(e) => change("combo", e.target.value)}>
              <option value="unit">Uma ativação por unidade</option>
              <option value="end">Uma ativação ao terminar o combo</option>
            </select>
          </label>
        )}
      </div>
      {(draft.effect === "winWords" || draft.effect === "losePoints") && (
        <div className="streamer-presets" aria-label="Quantidades sugeridas">
          {[1, 10, 25, 50].map((n) => (
            <button
              key={n}
              type="button"
              aria-pressed={Number(draft.quantity) === n}
              onClick={() => change("quantity", n)}
            >
              {n}
            </button>
          ))}
        </div>
      )}
      <p className="streamer-small">
        O nome precisa ser igual ao enviado pelo TikFinity e pode estar em outro idioma. Prefira o
        ID da lista de presentes recebidos. Por exemplo, a rosa pode chegar como “Rose”.
      </p>
      <p className="streamer-small">
        Presentes recebidos aparecem na lista enquanto o TikFinity estiver conectado. Se mais de uma
        regra combinar com o evento, todas serão executadas na ordem da lista.
      </p>
      {error && (
        <p className="streamer-error" role="alert">
          {error}
        </p>
      )}
      <div className="streamer-actions">
        <button type="submit" className="streamer-button streamer-primary">
          Salvar interação
        </button>
        <button type="button" className="streamer-button" onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </form>
  )
}

export default function StreamerRules({ state, send, simulate }) {
  const [editor, setEditor] = useState(null)
  return (
    <div className="streamer-rules">
      {state.lastGift && <StreamerGiftStatus gift={state.lastGift} />}
      <p>Escolha como o público ajuda ou atrapalha. As alterações ficam salvas neste navegador.</p>
      <p className="streamer-small">
        As interações reais estão pausadas durante a edição. Ao fechar, use “Retomar interações”.
      </p>
      {state.rules.length > 0 && !state.rules.some((rule) => rule.enabled) && (
        <p className="streamer-alert" role="status">
          Todas as regras estão desativadas. Clique em Ativar nas interações que deseja receber na
          live.
        </p>
      )}
      <div className="streamer-rule-list">
        {state.rules.length === 0 && (
          <p className="streamer-empty">
            Nenhuma interação criada. Comece escolhendo um presente do bem ou do mal.
          </p>
        )}
        {state.rules.map((rule) => (
          <article key={rule.id} className="streamer-rule">
            <div>
              <div className="streamer-rule-badges">
                <span className={`streamer-kind ${STREAM_EFFECTS[rule.effect].kind}`}>
                  {STREAM_EFFECTS[rule.effect].kind === "good" ? "+ Do bem" : "− Do mal"}
                </span>
                <span className={`streamer-rule-state${rule.enabled ? " enabled" : ""}`}>
                  {rule.enabled ? "Ativa" : "Desativada"}
                </span>
              </div>
              <h3>{rule.name}</h3>
              <p>
                {STREAM_EVENTS[rule.event]}
                {rule.event === "gift"
                  ? `: ${rule.gift}`
                  : rule.event === "like"
                    ? `: a cada ${rule.threshold}`
                    : rule.event === "chat"
                      ? `: ${rule.command}`
                      : ""}{" "}
                → {STREAM_EFFECTS[rule.effect].label}
                {STREAM_EFFECTS[rule.effect].max > 1 ? ` (${rule.quantity})` : ""}
              </p>
            </div>
            <div className="streamer-actions">
              <button
                className="streamer-button"
                aria-label={`${rule.enabled ? "Desativar" : "Ativar"} interação ${rule.name}`}
                onClick={() =>
                  send({ type: "save-rule", rule: { ...rule, enabled: !rule.enabled } })
                }
              >
                {rule.enabled ? "Desativar" : "Ativar"}
              </button>
              <button className="streamer-button" onClick={() => setEditor(rule)}>
                Editar
              </button>
              <button
                className="streamer-button"
                disabled={!rule.enabled || state.challenge?.status !== "running"}
                onClick={() => simulate(rule)}
              >
                Simular evento
              </button>
              <button
                className="streamer-button streamer-danger"
                onClick={() => send({ type: "delete-rule", id: rule.id })}
              >
                Excluir
              </button>
            </div>
          </article>
        ))}
      </div>
      {editor !== null ? (
        <RuleEditor
          key={editor.id || "new"}
          rule={editor.id ? editor : null}
          catalog={state.catalog}
          onSave={(rule) => {
            send({ type: "save-rule", rule })
            setEditor(null)
          }}
          onCancel={() => setEditor(null)}
        />
      ) : (
        <button
          className="streamer-button streamer-primary"
          disabled={state.rules.length >= 30}
          onClick={() => setEditor({})}
        >
          Adicionar interação
        </button>
      )}
      <p className="streamer-small">
        Simular evento altera o desafio atual, inclusive com as interações pausadas, e testa todas
        as regras correspondentes. Os testes aparecem identificados no histórico. Limite: 30 regras.
      </p>
    </div>
  )
}
