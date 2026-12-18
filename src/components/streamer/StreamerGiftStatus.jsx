const explanations = {
  "no-challenge": "Recebido, mas é preciso iniciar um desafio para executar o efeito.",
  ended: "Recebido, mas o desafio já está encerrado ou concluído.",
  paused:
    "Recebido com as interações pausadas. Feche a configuração e clique em Retomar interações.",
  "no-rule":
    "Nenhuma regra corresponde a este presente. Use o ID acima para evitar diferenças de idioma no nome.",
  "disabled-rule": "A regra deste presente está desativada. Ative-a na configuração.",
  "waiting-combo": "Aguardando o fim do combo, conforme a regra configurada.",
  cooldown: "Recebido durante o intervalo mínimo da regra; este efeito foi ignorado.",
  duplicate: "Mensagem repetida: o presente não foi contado novamente.",
  "already-counted": "A quantidade desta etapa do combo já foi considerada.",
  "queue-full": "A fila está cheia. Este efeito foi descartado; aumente o intervalo das regras.",
  queued: "Presente reconhecido: efeito enviado para a fila."
}

export default function StreamerGiftStatus({ gift }) {
  return (
    <div className="streamer-gift-status" role="status">
      <h4>Último presente recebido</h4>
      {gift ? (
        <>
          <p>
            <strong>{gift.giftName || "Presente sem nome"}</strong>
            {gift.giftId && (
              <>
                {" "}
                · ID <code>{gift.giftId}</code>
              </>
            )}
          </p>
          <p className="streamer-small">{explanations[gift.outcome]}</p>
          <time dateTime={new Date(gift.at).toISOString()}>
            Recebido às {new Date(gift.at).toLocaleTimeString("pt-BR")}
          </time>
        </>
      ) : (
        <p className="streamer-small">
          Nenhum presente reconhecido nesta página desde a abertura. Confira a conexão com a live no
          TikFinity. O simulador não preenche este recebimento.
        </p>
      )}
    </div>
  )
}
