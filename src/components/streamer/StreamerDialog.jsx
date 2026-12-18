import { useEffect, useRef } from "react"
import Modal from "../Modal"

export default function StreamerDialog({ title, onClose, children }) {
  const panel = useRef(null)
  useEffect(() => {
    const previous = document.activeElement
    panel.current?.focus()
    return () => previous?.focus()
  }, [])
  function trapFocus(event) {
    if (event.key !== "Tab") return
    const elements = [
      ...panel.current.querySelectorAll(
        "button:not(:disabled), input:not(:disabled), select:not(:disabled), [tabindex='0']"
      )
    ]
    const first = elements[0]
    const last = elements.at(-1)
    if (
      event.shiftKey &&
      (document.activeElement === first || document.activeElement === panel.current)
    ) {
      event.preventDefault()
      last?.focus()
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault()
      first?.focus()
    }
  }
  return (
    <Modal isOpen onClose={onClose}>
      <section
        className="streamer-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="streamer-dialog-title"
        tabIndex={-1}
        ref={panel}
        onKeyDown={trapFocus}
      >
        <div className="streamer-dialog-heading">
          <h2 id="streamer-dialog-title">{title}</h2>
          <button type="button" className="streamer-close" aria-label="Fechar" onClick={onClose}>
            ×
          </button>
        </div>
        {children}
      </section>
    </Modal>
  )
}
