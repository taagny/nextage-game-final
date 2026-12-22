// Camadas pequenas, com ataques suaves e caudas curtas, para deixar espaço para a voz da live.
export const STREAM_SOUND_DESIGNS = {
  winWords: {
    echo: 0.11,
    tones: [
      { at: 0, hz: 196, duration: 0.22, level: 0.22, type: "triangle" },
      { at: 0.01, hz: 523.25, duration: 0.4, level: 0.3, bell: true },
      { at: 0.09, hz: 659.25, duration: 0.4, level: 0.26, bell: true },
      { at: 0.18, hz: 783.99, duration: 0.45, level: 0.27, bell: true },
      { at: 0.28, hz: 1046.5, duration: 0.38, level: 0.13, bell: true }
    ],
    noise: [{ at: 0, duration: 0.045, hz: 2600, level: 0.05 }]
  },
  losePoints: {
    echo: 0.04,
    tones: [
      { at: 0, hz: 180, to: 65, duration: 0.16, level: 0.38, type: "sine" },
      { at: 0.03, hz: 440, to: 260, duration: 0.19, level: 0.21, type: "triangle" },
      { at: 0.16, hz: 293.66, to: 164.81, duration: 0.23, level: 0.25, type: "triangle" }
    ],
    noise: [{ at: 0, duration: 0.09, hz: 1000, level: 0.17 }]
  },
  resetSequence: {
    echo: 0.16,
    tones: [
      { at: 0.02, hz: 392, to: 49, duration: 0.86, level: 0.3, type: "triangle" },
      { at: 0.08, hz: 587.33, to: 73.42, duration: 0.78, level: 0.15, type: "sine" },
      { at: 0.68, hz: 100, to: 40, duration: 0.3, level: 0.33, type: "sine" }
    ],
    noise: [{ at: 0, duration: 0.76, hz: 3200, to: 180, attack: 0.22, level: 0.26 }]
  },
  loseRound: {
    echo: 0.06,
    tones: [
      { at: 0, hz: 82.41, to: 55, duration: 0.23, level: 0.22, type: "sine" },
      { at: 0.01, hz: 329.63, duration: 0.2, level: 0.23, type: "triangle" },
      { at: 0.13, hz: 293.66, duration: 0.2, level: 0.23, type: "triangle" },
      { at: 0.27, hz: 196, duration: 0.32, level: 0.27, type: "triangle" },
      { at: 0.27, hz: 246.94, duration: 0.28, level: 0.1, type: "sine" }
    ],
    noise: [{ at: 0, duration: 0.06, hz: 700, level: 0.09 }]
  },
  randomGuess: {
    echo: 0.055,
    tones: [
      { at: 0, hz: 320, to: 520, duration: 0.08, level: 0.23, type: "sine" },
      { at: 0.075, hz: 430, to: 700, duration: 0.08, level: 0.22, type: "sine" },
      { at: 0.15, hz: 550, to: 880, duration: 0.1, level: 0.2, type: "sine" },
      { at: 0.25, hz: 659.25, duration: 0.19, level: 0.19, bell: true }
    ],
    noise: [0, 0.075, 0.15].map((at) => ({ at, duration: 0.03, hz: 1800, level: 0.08 }))
  },
  revealLetters: {
    echo: 0.14,
    tones: [
      { at: 0, hz: 783.99, duration: 0.44, level: 0.23, bell: true },
      { at: 0.07, hz: 1174.66, duration: 0.46, level: 0.2, bell: true },
      { at: 0.17, hz: 1567.98, duration: 0.37, level: 0.12, bell: true }
    ],
    noise: [{ at: 0, duration: 0.18, hz: 4200, attack: 0.035, level: 0.07 }]
  },
  restoreAttempts: {
    echo: 0.09,
    tones: [
      {
        at: 0,
        hz: 164.81,
        to: 659.25,
        attack: 0.16,
        duration: 0.23,
        level: 0.22,
        type: "triangle"
      },
      { at: 0.2, hz: 523.25, duration: 0.28, level: 0.26, bell: true },
      { at: 0.2, hz: 659.25, duration: 0.28, level: 0.16, bell: true }
    ],
    noise: [{ at: 0, duration: 0.2, hz: 600, to: 2400, attack: 0.12, level: 0.12 }]
  },
  blockKey: {
    echo: 0.025,
    tones: [
      { at: 0, hz: 1450, duration: 0.075, level: 0.16, type: "sine" },
      { at: 0.01, hz: 2170, duration: 0.055, level: 0.09, type: "sine" },
      { at: 0.075, hz: 120, to: 75, duration: 0.14, level: 0.35, type: "sine" },
      { at: 0.08, hz: 440, duration: 0.19, level: 0.2, type: "triangle" }
    ],
    noise: [{ at: 0.065, duration: 0.045, hz: 1700, level: 0.22 }]
  }
}
