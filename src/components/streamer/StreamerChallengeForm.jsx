import { useState } from "react"
import { validateStreamChallenge } from "../../utils/streamerGame.js"

export default function StreamerChallengeForm({ onStart }) {
  const [error, setError] = useState("")
  const [lossMode, setLossMode] = useState("reset")
  function submit(event) {
    event.preventDefault()
    const data = Object.fromEntries(new FormData(event.currentTarget))
    try {
      onStart(validateStreamChallenge(data))
    } catch (error) {
      setError(error.message)
    }
  }
  return (
    <form className="streamer-form" onSubmit={submit}>
      <p>
        Defina o desafio desta live. As interações configuradas continuam disponíveis nas próximas.
      </p>
      <div className="streamer-form-grid">
        <label>
          Meta de sequência
          <input name="target" type="number" min="1" max="1000000" defaultValue="500" required />
        </label>
        <label>
          Sequência inicial
          <input name="initial" type="number" min="0" max="999999" defaultValue="0" required />
        </label>
        <label>
          Quando houver uma derrota
          <select name="lossMode" value={lossMode} onChange={(e) => setLossMode(e.target.value)}>
            <option value="reset">Zerar a sequência</option>
            <option value="deduct">Descontar pontos</option>
          </select>
        </label>
        <label>
          Desconto por derrota
          <input
            name="penalty"
            type="number"
            min="1"
            max="10000"
            defaultValue="1"
            disabled={lossMode === "reset"}
          />
        </label>
      </div>
      <label>
        Ao atingir a meta
        <select name="goalAction" defaultValue="stop">
          <option value="stop">Concluir o desafio</option>
          <option value="continue">Celebrar e continuar jogando</option>
        </select>
      </label>
      {error && (
        <p role="alert" className="streamer-error">
          {error}
        </p>
      )}
      <button className="streamer-button streamer-primary" type="submit">
        Iniciar desafio
      </button>
    </form>
  )
}
