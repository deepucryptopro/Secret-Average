import type { InputSource } from "./InputSource";

/**
 * ManualInputSource stores the player's guess from the UI slider / number box.
 * Always clamps values to an integer from 0 to 100.
 */
export class ManualInputSource implements InputSource {
  private guess: number;
  private listeners = new Set<(guess: number) => void>();

  constructor(initialGuess = 50) {
    this.guess = ManualInputSource.clamp(initialGuess);
  }

  public getGuess(): number {
    return this.guess;
  }

  public setGuess(nextValue: number): void {
    const clamped = ManualInputSource.clamp(nextValue);
    if (clamped === this.guess) {
      return;
    }
    this.guess = clamped;
    this.listeners.forEach((listener) => listener(this.guess));
  }

  public onChange(callback: (guess: number) => void): () => void {
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  public destroy(): void {
    this.listeners.clear();
  }

  private static clamp(value: number): number {
    if (!Number.isFinite(value)) {
      return 0;
    }
    return Math.max(0, Math.min(100, Math.round(value)));
  }
}
