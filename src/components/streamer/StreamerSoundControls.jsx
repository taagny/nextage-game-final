import { useState } from "react"
import { STREAM_EFFECTS } from "../../utils/streamerRules.js"

export default function StreamerSoundControls({ sound, disabled }) {
  const [previewEffect, setPreviewEffect] = useState("winWords")
  return (
    <div className="streamer-sound-controls">
      <label className="streamer-sound-toggle">
        <input
          type="checkbox"
          checked={sound.enabled}
          onChange={sound.toggle}
          disabled={disabled}
        />
        Som dos efeitos
      </label>
      <div className="streamer-sound-volume">
        <label htmlFor="streamer-effect-volume">
          Volume <span>{sound.volume}%</span>
        </label>
        <input
          id="streamer-effect-volume"
          type="range"
          min="0"
          max="100"
          value={sound.volume}
          onChange={(event) => sound.changeVolume(event.target.value)}
          disabled={disabled}
        />
      </div>
      <div className="streamer-sound-preview">
        <label htmlFor="streamer-sound-preview">Ouvir ação</label>
        <select
          id="streamer-sound-preview"
          value={previewEffect}
          onChange={(event) => setPreviewEffect(event.target.value)}
          disabled={disabled}
        >
          {Object.entries(STREAM_EFFECTS).map(([value, effect]) => (
            <option key={value} value={value}>
              {effect.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          className="streamer-button"
          onClick={() => sound.preview(previewEffect)}
          disabled={disabled || !sound.enabled || sound.volume === 0}
        >
          Testar som
        </button>
      </div>
      {sound.error && (
        <p className="streamer-small streamer-error" role="status">
          {sound.error}
        </p>
      )}
    </div>
  )
}
