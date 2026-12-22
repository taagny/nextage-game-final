import { useState } from "react"
import { validateStreamChallenge } from "../../utils/streamerGame.js"

export default function StreamerChallengeForm({ onStart }) {
  const [error, setError] = useState("")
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
          Vitórias descontadas por derrota
          <input name="penalty" type="number" min="1" max="10000" defaultValue="1" required />
        </label>
      </div>
      <p className="streamer-small">
        Derrotas jogando ou provocadas por presentes descontam esse valor do progresso, sem ficar
        negativo. Para zerar tudo, configure uma interação com a ação “Zerar a sequência”, como a
        Galáxia.
      </p>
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
