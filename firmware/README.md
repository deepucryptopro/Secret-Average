# Secret Average — ESP32 Firmware Guide

This folder contains the Arduino sketch for the optional **ESP32 DevKit V1** controller (`secret_avg_knob.ino`).

- **Security:** The ESP32 **never** uses WiFi, Bluetooth, private keys, encryption, or blockchain RPCs. It only sends button inputs (`0–100` and `confirm`) over USB and shows game status from your browser.
- **Optional Hardware:** The browser game remains 100% playable even if no ESP32 is connected.

---

## 1. Wiring Table (ESP32 DevKit V1)

| Component | Pin on Component | Connect to ESP32 Pin | Notes |
| :--- | :--- | :--- | :--- |
| **UP Button** | Leg 1 | **GPIO 15** | Uses `INPUT_PULLUP` |
| **UP Button** | Leg 2 | **GND** | |
| **DOWN Button** | Leg 1 | **GPIO 2** | Uses `INPUT_PULLUP` |
| **DOWN Button** | Leg 2 | **GND** | |
| **LOCK Button** | Leg 1 | **GPIO 4** | Uses `INPUT_PULLUP` |
| **LOCK Button** | Leg 2 | **GND** | |
| **SSD1306 OLED (128x64)** | `VCC` | **3V3** | Do **not** plug into `5V`/`VIN` unless your OLED is 5V-tolerant |
| **SSD1306 OLED (128x64)** | `GND` | **GND** | |
| **SSD1306 OLED (128x64)** | `SDA` | **GPIO 21** | Default ESP32 I2C SDA |
| **SSD1306 OLED (128x64)** | `SCL` | **GPIO 22** | Default ESP32 I2C SCL |

> **IMPORTANT BOOT PIN WARNING:**
> **GPIO 15** (UP) and **GPIO 2** (DOWN) are ESP32 boot-strapping pins.
> **Do NOT press or hold the UP or DOWN buttons while uploading code or pressing the EN/RESET button**, or the ESP32 may fail to upload or boot properly.

---

## 2. Install Arduino IDE & Libraries

1. Download and install **Arduino IDE 2.x** from [arduino.cc](https://www.arduino.cc/en/software).
2. **Add ESP32 Board Support:**
   - Open Arduino IDE → **File** → **Preferences**.
   - In **Additional Boards Manager URLs**, paste:
     ```text
     https://espressif.github.io/arduino-esp32/package_esp32_index.json
     ```
   - Click **OK**, then open **Tools** → **Board** → **Boards Manager**, search for **esp32** (by Espressif Systems), and click **Install**.
3. **Install the 3 Required Libraries:**
   - Click the **Library Manager** icon on the left sidebar (stack of books).
   - Search and install each of these:
     1. **Adafruit SSD1306** (if asked to install dependencies like `Adafruit BusIO`, click **Install all**)
     2. **Adafruit GFX Library**
     3. **ArduinoJson** (version **7.x**)

---

## 3. Upload the Sketch (Step by Step)

1. Plug your **ESP32 DevKit V1** into your PC using a **data-capable** USB cable (some charging-only cables have no data wires).
2. Open [secret_avg_knob.ino](secret_avg_knob/secret_avg_knob.ino) in Arduino IDE (`File` → `Open`).
3. Select the board: **Tools** → **Board** → **esp32** → **DOIT ESP32 DEVKIT V1** (or **ESP32 Dev Module**).
4. Select the port: **Tools** → **Port** → pick your `COMx` port.
5. Make sure you are **NOT holding UP (GPIO15) or DOWN (GPIO2)**.
6. Click the **Upload** (`→`) button at the top left.
   - *(Tip: If Arduino says `Connecting........_____`, hold down the **BOOT** button on the ESP32 board until upload starts, then let go.)*

---

## 4. Test with the Arduino Serial Monitor (No Browser Needed!)

1. Close nothing else using the COM port, then open **Tools** → **Serial Monitor** in Arduino IDE.
2. Set the baud rate dropdown (right side) to **`115200 baud`** and the line ending dropdown to **`Newline`**.
3. Press the **EN / RST** button on your ESP32. You should see:
   ```json
   {"type":"hello","device":"secret-avg-knob","version":1}
   ```
4. **Test the buttons:**
   - Press **UP**: Serial Monitor prints `{"type":"guess","value":51}` and the OLED shows `51`.
   - Press **DOWN**: Serial Monitor prints `{"type":"guess","value":50}` and the OLED shows `50`.
   - Press **LOCK**: Serial Monitor prints `{"type":"confirm"}` and the OLED shows `LOCKED` (ignoring UP/DOWN until a new round arrives).
5. **Test the OLED with fake messages from the browser:**
   Type any of these lines into the Serial Monitor message box and press **Enter**:
   - Open round:
     ```json
     {"type":"state","phase":"open","players":3,"max":8,"secondsLeft":120}
     ```
     *(Unlocks controls on a fresh round and shows `3/8` and `02:00`.)*
   - Waiting phase:
     ```json
     {"type":"state","phase":"waiting","players":4,"max":8,"secondsLeft":45}
     ```
     *(OLED shows `Guess locked`.)*
   - Winner result:
     ```json
     {"type":"result","won":true,"average":27}
     ```
     *(OLED shows `YOU WON!` and `Average: 27`.)*
   - Non-winner result:
     ```json
     {"type":"result","won":false,"average":27}
     ```
     *(OLED shows `Round over` and `Average: 27`.)*
   - Bad/unknown message test (should be ignored with no crash):
     ```text
     not valid json
     ```

---

## 5. Troubleshooting

- **OLED stays completely black:**
  - Check `VCC` → `3V3`, `GND` → `GND`, `SDA` → `GPIO21`, `SCL` → `GPIO22`.
  - Some SSD1306 boards use I2C address `0x3D` instead of `0x3C`. Change `OLED_I2C_ADDR` to `0x3D` in `secret_avg_knob.ino` and re-upload.
- **Upload fails or ESP32 won't boot:**
  - Make sure you are **not** holding **UP (GPIO15)** or **DOWN (GPIO2)** while uploading or resetting.
  - Hold the board's **BOOT** button while `Connecting...` appears.
- **No COM port shows up in Tools → Port:**
  - Try a different USB cable (many micro-USB cables are power-only).
  - Install the **CP210x** or **CH340** USB-to-Serial driver for Windows depending on the small square chip near your ESP32's USB port.
- **Garbled/weird symbols in Serial Monitor:**
  - Make sure Serial Monitor baud rate is set to **`115200 baud`** and line ending is **`Newline`**.
- **Web Serial won't connect later in Chrome:**
  - Make sure you **closed** the Arduino Serial Monitor first — only one program can talk to a COM port at a time.
