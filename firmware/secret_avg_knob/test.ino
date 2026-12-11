#define UP 15
#define DOWN 2
#define LOCK 4

void setup() {
  Serial.begin(115200);

  pinMode(UP, INPUT_PULLUP);
  pinMode(DOWN, INPUT_PULLUP);
  pinMode(LOCK, INPUT_PULLUP);

  Serial.println("Button test started");
}

void loop() {
  Serial.print("UP: ");
  Serial.print(digitalRead(UP));

  Serial.print(" | DOWN: ");
  Serial.print(digitalRead(DOWN));

  Serial.print(" | LOCK: ");
  Serial.println(digitalRead(LOCK));

  delay(500);
}