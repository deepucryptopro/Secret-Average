/**
 * DeviceStatus (also called DeviceBridge) manages the optional USB Serial
 * connection to the ESP32 hardware (115200 baud, newline-delimited JSON).
 *
 * See docs/DEVICE_PROTOCOL.md for the exact message format.
 * Round 2: Optional hardware only — the app works 100% if no device is attached.
 */

export type DevicePhase = "open" | "waiting" | "result" | "error";

export interface DeviceStateMessage {
  phase: DevicePhase;
  players: number;
  max: number;
  secondsLeft: number;
}

export interface DeviceResultMessage {
  won: boolean;
  average: number;
}

interface WebSerialPort {
  readable: ReadableStream<Uint8Array> | null;
  writable: WritableStream<Uint8Array> | null;
  open(options: { baudRate: number }): Promise<void>;
  setSignals?(signals: { dataTerminalReady?: boolean; requestToSend?: boolean }): Promise<void>;
  close(): Promise<void>;
  addEventListener?(type: string, listener: () => void): void;
  removeEventListener?(type: string, listener: () => void): void;
}

interface NavigatorWithSerial {
  serial?: {
    requestPort(): Promise<WebSerialPort>;
  };
}

const BAUD_RATE = 115200;

export class DeviceStatus {
  private port: WebSerialPort | null = null;
  private writer: WritableStreamDefaultWriter<Uint8Array> | null = null;
  private reader: ReadableStreamDefaultReader<Uint8Array> | null = null;
  private reading = false;
  private encoder = new TextEncoder();

  private connectionListeners = new Set<(connected: boolean) => void>();
  private lineListeners = new Set<(line: string) => void>();

  private lastStateJson = "";
  private lastResultJson = "";
  private lastState: DeviceStateMessage | null = null;
  private lastResult: DeviceResultMessage | null = null;
  private writeQueue: Promise<void> = Promise.resolve();

  private handlePortDisconnect = () => {
    void this.disconnect();
  };

  /** Returns true if this browser supports the Web Serial API (Chrome / Edge desktop). */
  public isSupported(): boolean {
    return typeof navigator !== "undefined" && Boolean((navigator as NavigatorWithSerial).serial);
  }

  /** Returns true while a serial port is currently open. */
  public isConnected(): boolean {
    return this.port !== null;
  }

  /** Prompts the user to select the ESP32 USB serial port and opens it at 115200 baud. */
  public async connect(): Promise<boolean> {
    if (!this.isSupported()) {
      throw new Error("Web Serial is not supported in this browser. Use desktop Chrome or Edge.");
    }
    if (this.port) {
      return true;
    }

    const serial = (navigator as NavigatorWithSerial).serial!;
    let selectedPort: WebSerialPort;
    try {
      selectedPort = await serial.requestPort();
    } catch (err) {
      const name = err instanceof Error ? err.name : "";
      if (name === "NotFoundError") {
        // User closed the port picker without choosing a device
        return false;
      }
      throw err;
    }

    await selectedPort.open({ baudRate: BAUD_RATE });
    // Clear DTR/RTS so ESP32 DevKit V1 auto-reset circuit does not hold the chip in reset.
    try {
      await selectedPort.setSignals?.({ dataTerminalReady: false, requestToSend: false });
    } catch {
      // Ignore if driver does not support setSignals
    }

    this.port = selectedPort;
    this.port.addEventListener?.("disconnect", this.handlePortDisconnect);
    if (selectedPort.writable) {
      this.writer = selectedPort.writable.getWriter();
    }

    this.lastStateJson = "";
    this.lastResultJson = "";
    this.notifyConnection(true);
    void this.startReadLoop(selectedPort);
    this.resendLastState();
    return true;
  }

  /** Cleanly closes the serial reader, writer, and port. */
  public async disconnect(): Promise<void> {
    this.reading = false;

    const activeReader = this.reader;
    this.reader = null;
    if (activeReader) {
      try {
        await activeReader.cancel();
      } catch {
        // Ignore cancel errors on unplugged cables
      }
      try {
        activeReader.releaseLock();
      } catch {
        // Ignore lock release errors
      }
    }

    const activeWriter = this.writer;
    this.writer = null;
    if (activeWriter) {
      try {
        activeWriter.releaseLock();
      } catch {
        // Ignore lock release errors
      }
    }

    const activePort = this.port;
    this.port = null;
    if (activePort) {
      activePort.removeEventListener?.("disconnect", this.handlePortDisconnect);
      try {
        await activePort.close();
      } catch {
        // Ignore close errors if device was already unplugged
      }
    }

    this.notifyConnection(false);
  }

  /** Subscribes to connection state changes (connected / disconnected). */
  public onConnectionChange(callback: (connected: boolean) => void): () => void {
    this.connectionListeners.add(callback);
    return () => {
      this.connectionListeners.delete(callback);
    };
  }

  /** Subscribes to each incoming newline-delimited line from the ESP32. */
  public onLine(callback: (line: string) => void): () => void {
    this.lineListeners.add(callback);
    return () => {
      this.lineListeners.delete(callback);
    };
  }

  /** Sends current round phase, player count, and countdown to the ESP32 OLED. */
  public updateState(state: DeviceStateMessage): void {
    this.lastState = state;
    if (state.phase !== "result") {
      this.lastResult = null;
      this.lastResultJson = "";
    }

    const payload = JSON.stringify({
      type: "state",
      phase: state.phase,
      players: state.players,
      max: state.max,
      secondsLeft: Math.max(0, Math.round(state.secondsLeft)),
    });

    if (payload === this.lastStateJson) {
      return;
    }
    this.lastStateJson = payload;
    this.sendLine(payload);
  }

  /** Sends final round outcome (won + average) to the ESP32 OLED. */
  public sendResult(result: DeviceResultMessage): void {
    this.lastResult = result;
    const payload = JSON.stringify({
      type: "result",
      won: Boolean(result.won),
      average: Math.round(result.average),
    });

    if (payload === this.lastResultJson) {
      return;
    }
    this.lastResultJson = payload;
    this.sendLine(payload);
  }

  /** Re-sends the most recent cached state/result (e.g. right after ESP32 sends hello). */
  public resendLastState(): void {
    if (!this.port) return;
    if (this.lastState) {
      this.lastStateJson = "";
      this.updateState(this.lastState);
    }
    if (this.lastResult) {
      this.lastResultJson = "";
      this.sendResult(this.lastResult);
    }
  }

  private sendLine(jsonLine: string): void {
    if (!this.writer) {
      return;
    }
    const bytes = this.encoder.encode(`${jsonLine}\n`);
    this.writeQueue = this.writeQueue
      .then(async () => {
        if (!this.writer) return;
        await this.writer.write(bytes);
      })
      .catch(() => {
        void this.disconnect();
      });
  }

  private async startReadLoop(port: WebSerialPort): Promise<void> {
    if (!port.readable) {
      return;
    }

    this.reading = true;
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      const reader = port.readable.getReader();
      this.reader = reader;

      while (this.reading) {
        const { value, done } = await reader.read();
        if (done) {
          break;
        }
        if (value) {
          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split("\n");
          buffer = lines.pop() ?? "";
          for (const raw of lines) {
            const trimmed = raw.replace(/\r/g, "").trim();
            if (trimmed) {
              this.lineListeners.forEach((listener) => listener(trimmed));
            }
          }
        }
      }
    } catch {
      // Unplugged or port read error: shut down gracefully without breaking the web app
    } finally {
      if (this.port === port) {
        await this.disconnect();
      }
    }
  }

  private notifyConnection(connected: boolean): void {
    this.connectionListeners.forEach((listener) => listener(connected));
  }
}

export const deviceStatus = new DeviceStatus();
export { DeviceStatus as DeviceBridge };
