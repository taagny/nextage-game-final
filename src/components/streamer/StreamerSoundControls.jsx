export default function StreamerSoundControls({ sound, disabled }) {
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
        <button
          type="button"
          className="streamer-button"
          onClick={sound.preview}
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
