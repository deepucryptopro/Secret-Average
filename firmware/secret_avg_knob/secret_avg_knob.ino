/*
 * Secret Average — Optional ESP32 Input & Display Controller
 * Board: ESP32 DevKit V1
 *
 * Security rules:
 * - NO WiFi, NO Bluetooth, NO private keys, NO encryption, NO blockchain calls.
 * - Talks ONLY over USB Serial at 115200 baud (one JSON object per line).
 * - See docs/DEVICE_PROTOCOL.md for the exact message format.
 *
 * Libraries required (install from Arduino IDE Library Manager):
 * - Adafruit SSD1306
 * - Adafruit GFX Library
 * - ArduinoJson (version 7.x)
 *
 * IMPORTANT BOOT PIN WARNING:
 * - GPIO15 (UP button) and GPIO2 (DOWN button) are ESP32 boot-strapping pins.
 * - Do NOT press or hold the UP or DOWN buttons while uploading code or
 *   pressing the EN/RESET button on the ESP32, or upload/boot may fail.
 */

#include <Wire.h>
#include <Adafruit_GFX.h>
#include <Adafruit_SSD1306.h>
#include <ArduinoJson.h>

// -----------------------------------------------------------------------------
// Pin & Hardware Configuration
// -----------------------------------------------------------------------------
static const uint8_t PIN_UP = 15;    // Push button to GND (boot-strapping pin!)
static const uint8_t PIN_DOWN = 2;   // Push button to GND (boot-strapping pin!)
static const uint8_t PIN_LOCK = 4;   // Push button to GND (confirm / lock guess)

static const uint8_t SCREEN_WIDTH = 128;
static const uint8_t SCREEN_HEIGHT = 64;
static const uint32_t SERIAL_BAUD = 115200;

// Button debounce & hold-to-repeat timings (in milliseconds)
static const unsigned long DEBOUNCE_MS = 35;
static const unsigned long REPEAT_DELAY_MS = 400;
static const unsigned long REPEAT_RATE_MS = 90;

Adafruit_SSD1306 display(SCREEN_WIDTH, SCREEN_HEIGHT, &Wire, -1);
bool oledReady = false;
uint8_t detectedOledAddr = 0;

// -----------------------------------------------------------------------------
// Button State Helper (with debounce + optional hold-to-repeat)
// -----------------------------------------------------------------------------
struct ButtonState {
  uint8_t pin;
  bool lastRawReading;
  bool stablePressed;
  unsigned long lastBounceTime;
  unsigned long pressedStartTime;
  unsigned long lastRepeatTime;
};

ButtonState btnUp = {PIN_UP, false, false, 0, 0, 0};
ButtonState btnDown = {PIN_DOWN, false, false, 0, 0, 0};
ButtonState btnLock = {PIN_LOCK, false, false, 0, 0, 0};

// -----------------------------------------------------------------------------
// Game & Display State
// -----------------------------------------------------------------------------
int currentGuess = 50;
bool isLocked = false;

char currentPhase[16] = "open";  // "open", "waiting", "result", "error"
int playerCount = 0;
int maxPlayers = 8;
int secondsLeft = 0;

bool hasResult = false;
bool playerWon = false;
int revealedAverage = 0;

bool screenDirty = true;

// Fixed buffer for incoming newline-delimited JSON lines
static const size_t RX_BUF_SIZE = 256;
char rxBuffer[RX_BUF_SIZE];
size_t rxLen = 0;

// -----------------------------------------------------------------------------
// Serial Outgoing Helpers (ESP32 -> Browser)
// -----------------------------------------------------------------------------
void sendHello() {
  JsonDocument doc;
  doc["type"] = "hello";
  doc["device"] = "secret-avg-knob";
  doc["version"] = 1;
  serializeJson(doc, Serial);
  Serial.println();
}

void sendGuess(int value) {
  JsonDocument doc;
  doc["type"] = "guess";
  doc["value"] = value;
  serializeJson(doc, Serial);
  Serial.println();
}

void sendConfirm() {
  JsonDocument doc;
  doc["type"] = "confirm";
  serializeJson(doc, Serial);
  Serial.println();
}

void sendDebugStatus() {
  JsonDocument doc;
  doc["type"] = "debug";
  if (detectedOledAddr == 0x3C) {
    doc["oled"] = "0x3C";
  } else if (detectedOledAddr == 0x3D) {
    doc["oled"] = "0x3D";
  } else {
    doc["oled"] = "not_found";
  }
  doc["up"] = digitalRead(PIN_UP);
  doc["down"] = digitalRead(PIN_DOWN);
  doc["lock"] = digitalRead(PIN_LOCK);
  serializeJson(doc, Serial);
  Serial.println();
}

// -----------------------------------------------------------------------------
// I2C OLED Auto-Detection (checks 0x3C and 0x3D)
// -----------------------------------------------------------------------------
bool i2cDeviceResponds(uint8_t addr) {
  Wire.beginTransmission(addr);
  return (Wire.endTransmission() == 0);
}

void initOled() {
  Wire.begin();
  Wire.setTimeOut(100);

  if (i2cDeviceResponds(0x3C)) {
    detectedOledAddr = 0x3C;
  } else if (i2cDeviceResponds(0x3D)) {
    detectedOledAddr = 0x3D;
  } else {
    detectedOledAddr = 0;
  }

  if (detectedOledAddr != 0 && display.begin(SSD1306_SWITCHCAPVCC, detectedOledAddr)) {
    oledReady = true;
    screenDirty = true;
  } else {
    oledReady = false;
  }
}

// -----------------------------------------------------------------------------
// Button Polling
// -----------------------------------------------------------------------------
// Returns true on initial press, and (if allowRepeat is true) while held down.
bool pollButton(ButtonState &btn, bool allowRepeat, unsigned long now) {
  bool raw = (digitalRead(btn.pin) == LOW);  // INPUT_PULLUP: LOW means pressed

  if (raw != btn.lastRawReading) {
    btn.lastBounceTime = now;
    btn.lastRawReading = raw;
  }

  if ((now - btn.lastBounceTime) < DEBOUNCE_MS) {
    return false;
  }

  if (raw && !btn.stablePressed) {
    btn.stablePressed = true;
    btn.pressedStartTime = now;
    btn.lastRepeatTime = now;
    return true;
  }

  if (!raw && btn.stablePressed) {
    btn.stablePressed = false;
    return false;
  }

  if (allowRepeat && btn.stablePressed) {
    if ((now - btn.pressedStartTime) >= REPEAT_DELAY_MS &&
        (now - btn.lastRepeatTime) >= REPEAT_RATE_MS) {
      btn.lastRepeatTime = now;
      return true;
    }
  }

  return false;
}

// -----------------------------------------------------------------------------
// Serial Incoming Parser (Browser -> ESP32)
// -----------------------------------------------------------------------------
void handleIncomingLine(const char *line) {
  if (line[0] == '\0') {
    return;
  }

  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, line);
  if (err) {
    return;
  }

  const char *msgType = doc["type"];
  if (!msgType) {
    return;
  }

  if (strcmp(msgType, "state") == 0) {
    const char *nextPhase = doc["phase"] | "open";
    int nextPlayers = doc["players"] | 0;
    int nextMax = doc["max"] | 8;
    int nextSeconds = doc["secondsLeft"] | 0;

    if (nextPlayers < 0) nextPlayers = 0;
    if (nextMax < 1) nextMax = 8;
    if (nextSeconds < 0) nextSeconds = 0;

    bool phaseChanged = (strcmp(currentPhase, nextPhase) != 0);

    if (strcmp(nextPhase, "open") == 0 && (phaseChanged || nextPlayers == 0)) {
      isLocked = false;
      hasResult = false;
    } else if (strcmp(nextPhase, "error") == 0) {
      isLocked = false;
    } else if (strcmp(nextPhase, "waiting") == 0) {
      isLocked = true;
    }

    strncpy(currentPhase, nextPhase, sizeof(currentPhase) - 1);
    currentPhase[sizeof(currentPhase) - 1] = '\0';
    playerCount = nextPlayers;
    maxPlayers = nextMax;
    secondsLeft = nextSeconds;
    screenDirty = true;
    return;
  }

  if (strcmp(msgType, "result") == 0) {
    if (!doc["won"].is<bool>() || !doc["average"].is<int>()) {
      return;
    }
    playerWon = doc["won"].as<bool>();
    revealedAverage = doc["average"].as<int>();
    hasResult = true;
    isLocked = true;
    strncpy(currentPhase, "result", sizeof(currentPhase) - 1);
    currentPhase[sizeof(currentPhase) - 1] = '\0';
    screenDirty = true;
    return;
  }

  if (strcmp(msgType, "round") == 0) {
    isLocked = false;
    hasResult = false;
    strncpy(currentPhase, "open", sizeof(currentPhase) - 1);
    currentPhase[sizeof(currentPhase) - 1] = '\0';
    screenDirty = true;
  }
}

void readSerialLines() {
  while (Serial.available() > 0) {
    char c = (char)Serial.read();
    if (c == '\r') {
      continue;
    }
    if (c == '\n') {
      rxBuffer[rxLen] = '\0';
      handleIncomingLine(rxBuffer);
      rxLen = 0;
    } else if (rxLen < RX_BUF_SIZE - 1) {
      rxBuffer[rxLen++] = c;
    } else {
      rxLen = 0;
    }
  }
}

// -----------------------------------------------------------------------------
// OLED Drawing (128x64)
// -----------------------------------------------------------------------------
void drawScreen() {
  if (!oledReady) {
    return;
  }

  display.clearDisplay();
  display.setTextColor(SSD1306_WHITE);

  // --- Top line: current phase ---
  display.setTextSize(1);
  display.setCursor(0, 0);
  if (strcmp(currentPhase, "open") == 0) {
    display.print(isLocked ? "OPEN - LOCKED" : "PHASE: OPEN");
  } else if (strcmp(currentPhase, "waiting") == 0) {
    display.print("PHASE: WAITING");
  } else if (strcmp(currentPhase, "result") == 0) {
    display.print("PHASE: RESULT");
  } else if (strcmp(currentPhase, "error") == 0) {
    display.print("PHASE: ERROR");
  } else {
    display.print("PHASE: ");
    display.print(currentPhase);
  }
  display.drawLine(0, 10, SCREEN_WIDTH - 1, 10, SSD1306_WHITE);

  // --- Middle area: guess / lock / waiting / result ---
  if (strcmp(currentPhase, "result") == 0 && hasResult) {
    display.setTextSize(2);
    display.setCursor(10, 18);
    display.print(playerWon ? "YOU WON!" : "Round over");

    display.setTextSize(1);
    display.setCursor(10, 40);
    display.print("Average: ");
    display.print(revealedAverage);
  } else if (strcmp(currentPhase, "waiting") == 0) {
    display.setTextSize(2);
    display.setCursor(10, 22);
    display.print("Guess");
    display.setCursor(10, 40);
    display.print("locked");
  } else if (strcmp(currentPhase, "error") == 0) {
    display.setTextSize(1);
    display.setCursor(0, 26);
    display.print("Check browser wallet");
    display.setCursor(0, 38);
    display.print("and try again.");
  } else if (isLocked) {
    display.setTextSize(2);
    display.setCursor(26, 22);
    display.print("LOCKED");
    display.setTextSize(1);
    display.setCursor(22, 42);
    display.print("Confirm in Chrome");
  } else {
    display.setTextSize(4);
    int digits = (currentGuess >= 100) ? 3 : (currentGuess >= 10 ? 2 : 1);
    int textWidth = digits * 24;
    int x = (SCREEN_WIDTH - textWidth) / 2;
    display.setCursor(x, 18);
    display.print(currentGuess);
  }

  // --- Bottom line: players joined & countdown ---
  display.drawLine(0, 53, SCREEN_WIDTH - 1, 53, SSD1306_WHITE);
  display.setTextSize(1);
  display.setCursor(0, 56);

  int mins = secondsLeft / 60;
  int secs = secondsLeft % 60;
  char footer[32];
  snprintf(footer, sizeof(footer), "P:%d/%d   T:%02d:%02d", playerCount, maxPlayers, mins, secs);
  display.print(footer);

  display.display();
}

// -----------------------------------------------------------------------------
// Arduino Setup & Main Loop
// -----------------------------------------------------------------------------
void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(400);

  pinMode(PIN_UP, INPUT_PULLUP);
  pinMode(PIN_DOWN, INPUT_PULLUP);
  pinMode(PIN_LOCK, INPUT_PULLUP);

  // Sync initial button state so a stuck pin on boot doesn't auto-trigger immediately
  btnUp.lastRawReading = (digitalRead(PIN_UP) == LOW);
  btnUp.stablePressed = btnUp.lastRawReading;
  btnDown.lastRawReading = (digitalRead(PIN_DOWN) == LOW);
  btnDown.stablePressed = btnDown.lastRawReading;
  btnLock.lastRawReading = (digitalRead(PIN_LOCK) == LOW);
  btnLock.stablePressed = btnLock.lastRawReading;

  sendHello();
  initOled();
  sendDebugStatus();
  drawScreen();
}

void loop() {
  unsigned long now = millis();

  readSerialLines();

  if (!isLocked) {
    int prevGuess = currentGuess;

    if (pollButton(btnUp, true, now)) {
      if (currentGuess < 100) {
        currentGuess++;
      }
    }
    if (pollButton(btnDown, true, now)) {
      if (currentGuess > 0) {
        currentGuess--;
      }
    }

    if (currentGuess != prevGuess) {
      sendGuess(currentGuess);
      screenDirty = true;
    }

    if (pollButton(btnLock, false, now)) {
      isLocked = true;
      sendConfirm();
      screenDirty = true;
    }
  } else {
    pollButton(btnUp, false, now);
    pollButton(btnDown, false, now);
    pollButton(btnLock, false, now);
  }

  if (screenDirty) {
    drawScreen();
    screenDirty = false;
  }

  delay(10);
}
