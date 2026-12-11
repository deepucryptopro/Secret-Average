# Device Protocol (Browser <-> ESP32)

This document defines the optional USB serial communication protocol between the Secret Average browser app and the ESP32 controller.

## Connection Settings

- **Transport:** USB Serial (via browser Web Serial API)
- **Baud Rate:** `115200`
- **Format:** One JSON object per line (newline-delimited JSON, terminated with `\n`)
- **Encoding:** UTF-8

---

## Messages: ESP32 to Browser

### 1. `hello` — Device handshake
Sent when the ESP32 boots or connects so the browser knows what device is attached.
```json
{"type":"hello","device":"secret-avg-knob","version":1}
```

### 2. `guess` — Live knob value
Sent when the player turns the physical knob. `value` must be an integer from `0` to `100`.
```json
{"type":"guess","value":42}
```

### 3. `confirm` — Lock in guess
Sent when the player presses the physical confirm button to lock in their current guess in the browser UI.
```json
{"type":"confirm"}
```

---

## Messages: Browser to ESP32

### 1. `state` — Current round state
Sent by the browser whenever the game phase, player count, or timer updates so the ESP32 screen/LEDs can reflect the game state.
```json
{"type":"state","phase":"open|waiting|result|error","players":3,"max":8,"secondsLeft":120}
```
- `phase`: one of `"open"`, `"waiting"`, `"result"`, or `"error"`
- `players`: current number of players who joined (`0–8`)
- `max`: maximum players allowed in the round (`8`)
- `secondsLeft`: remaining seconds in the current phase (integer `>= 0`)

### 2. `result` — Final round outcome
Sent by the browser when the round finishes and results are decrypted/revealed.
```json
{"type":"result","won":true,"average":27}
```
- `won`: `true` if the connected player won, `false` otherwise
- `average`: revealed round average (or target value) as an integer

---

## Validation & Safety Rules

1. **Strict Input Validation (Browser):**
   - The browser **must ignore** any `guess` whose `value` is outside `0–100` (or is not a finite integer).
   - The browser **must ignore** any unknown `"type"` or malformed JSON line without crashing or disrupting gameplay.
2. **Optional Hardware Only:**
   - All serial messages are optional extras.
   - The web application **must** work identically if no ESP32 is connected, if the user denies serial access, or if the device is unplugged mid-round.
3. **Zero Trust / Zero Crypto on ESP32:**
   - The ESP32 never holds private keys, never performs FHE encryption, and never interacts with the blockchain.
   - Receiving `{"type":"confirm"}` only triggers the browser's normal submit flow (which still requires the browser to encrypt via the Zama SDK and the player to approve/sign with their wallet).
