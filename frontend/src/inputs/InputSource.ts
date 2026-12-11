/**
 * InputSource provides the player's current guess (0-100).
 *
 * Round 1 uses ManualInputSource (on-screen slider and number box).
 * Round 2 will add SerialInputSource (ESP32 knob over Web Serial)
 * without changing any contract or encryption code.
 */
export interface InputSource {
  /** Returns the current integer guess in the range 0..100. */
  getGuess(): number;

  /** Registers a listener whenever the guess changes. Returns an unsubscribe function. */
  onChange(callback: (guess: number) => void): () => void;

  /** Optional cleanup hook when switching input sources. */
  destroy?(): void;
}
