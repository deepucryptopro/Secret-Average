import { deviceStatus, type DeviceStatus } from "../device/DeviceStatus";
import type { InputSource } from "./InputSource";

/**
 * SerialInputSource reads optional USB serial messages from the ESP32
 * (via DeviceStatus) and implements the InputSource interface.
 *
 * Security & validation rules (docs/DEVICE_PROTOCOL.md):
 * - Ignores any guess outside integer 0..100.
 * - Ignores any unknown message type or malformed JSON line.
 * - Never holds private keys or touches encryption/blockchain.
 */
export class SerialInputSource implements InputSource {
  private guess: number;
  private guessListeners = new Set<(guess: number) => void>();
  private confirmListeners = new Set<() => void>();
  private unsubLine: () => void;
  private bridge: DeviceStatus;

  constructor(bridge: DeviceStatus = deviceStatus, initialGuess = 50) {
    this.bridge = bridge;
    this.guess = initialGuess;
    this.unsubLine = this.bridge.onLine((line) => this.handleLine(line));
  }

  public getGuess(): number {
    return this.guess;
  }

  public onChange(callback: (guess: number) => void): () => void {
    this.guessListeners.add(callback);
    return () => {
      this.guessListeners.delete(callback);
    };
  }

  public onConfirm(callback: () => void): () => void {
    this.confirmListeners.add(callback);
    return () => {
      this.confirmListeners.delete(callback);
    };
  }

  public destroy(): void {
    this.unsubLine();
    this.guessListeners.clear();
    this.confirmListeners.clear();
  }

  private handleLine(line: string): void {
    let parsed: unknown;
    try {
      parsed = JSON.parse(line);
    } catch {
      // Ignore malformed JSON lines safely
      return;
    }

    if (!parsed || typeof parsed !== "object") {
      return;
    }

    const msg = parsed as Record<string, unknown>;
    if (msg.type === "hello") {
      this.bridge.resendLastState();
      return;
    }

    if (msg.type === "guess") {
      const value = msg.value;
      if (typeof value !== "number" || !Number.isInteger(value) || value < 0 || value > 100) {
        return;
      }
      this.guess = value;
      this.guessListeners.forEach((listener) => listener(this.guess));
      return;
    }

    if (msg.type === "confirm") {
      this.confirmListeners.forEach((listener) => listener());
    }
  }
}
