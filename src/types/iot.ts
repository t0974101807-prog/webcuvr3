export interface IotDevice {
  id: string;
  name: string;
  mac_address: string;
  ip_address: string;
  location: string;
  device_type: string;
  status: string; // 'online' | 'offline' | 'warning'
  last_seen?: string | null;
  rssi?: number | null;
  api_key?: string;
}

export interface TelemetryData {
  id?: number;
  device_id: string;
  temperature?: number | null;
  humidity?: number | null;
  air_quality?: number | null;
  pressure?: number | null;
  weather_condition?: string | null;
  created_at?: string;
}

export interface AttendanceEvent {
  id: number;
  device_id: string;
  employee_id: string;
  employee_name: string;
  method: string;
  confidence: number;
  snapshot_url: string;
  timestamp: string;
}

export interface AlarmEvent {
  id: string;
  time: string;
  title: string;
  location: string;
  severity: "critical" | "warning" | "resolved";
  status: "active" | "muted" | "resolved";
  details: string;
}

export interface AutomationRule {
  id: string;
  name: string;
  triggerDevice: string;
  triggerParam: string;
  operator: ">" | "<" | "=" | "changes";
  triggerValue: string;
  actionDevice: string;
  actionCommand: string;
  active: boolean;
}

export const ARDUINO_TEMPLATES = {
  esp32_cam: `/* 
 * ESP32-CAM Smart Attendance & Face Recognition Terminal
 * Legal OS ERP IoT Integration Firmware
 */
#include <WiFi.h>
#include <HTTPClient.h>
#include <ArduinoJson.h>

const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* serverUrl = "http://YOUR_ERP_HOST:3000/api/iot/attendance";
const char* heartbeatUrl = "http://YOUR_ERP_HOST:3000/api/iot/heartbeat";
const char* deviceId = "YOUR_REGISTERED_DEVICE_ID";
const char* deviceApiKey = "PASTE_ONE_TIME_DEVICE_API_KEY_HERE";
const char* employeeSessionToken = "PASTE_EMPLOYEE_SESSION_TOKEN_HERE";

void sendHeartbeat() {
  HTTPClient http;
  http.begin(heartbeatUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", deviceApiKey);
  String body = String("{\\\"device_id\\\":\\\"") + deviceId + "\\\",\\\"firmware_version\\\":\\\"1.0.0\\\",\\\"ip_address\\\":\\\"" + WiFi.localIP().toString() + "\\\",\\\"wifi_status\\\":\\\"connected\\\"}";
  Serial.printf("Heartbeat HTTP %d\\n", http.POST(body));
  http.end();
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) {
    delay(500);
    Serial.print(".");
  }
  Serial.println("\\nWiFi Connected! IP: " + WiFi.localIP().toString());
  sendHeartbeat();
}

void sendFaceRecognitionEvent(String empId, float confidence) {
  if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-api-key", deviceApiKey);
    http.addHeader("Authorization", String("Bearer ") + employeeSessionToken);

    StaticJsonDocument<256> doc;
    doc["device_id"] = deviceId;
    doc["employee_id"] = empId;
    doc["method"] = "face_id";
    doc["confidence"] = confidence;

    String requestBody;
    serializeJson(doc, requestBody);

    int httpResponseCode = http.POST(requestBody);
    Serial.printf("HTTP Response code: %d\\n", httpResponseCode);
    http.end();
  }
}

void loop() {
  // Call sendFaceRecognitionEvent from the actual camera/recognition callback.
  delay(10000);
}`,

  weather: `/* 
 * ESP32 / Arduino DHT22 Weather Station & Environment Monitor
 * Legal OS ERP IoT Integration Firmware
 */
#include <WiFi.h>
#include <HTTPClient.h>
#include <DHT.h>

#define DHTPIN 4
#define DHTTYPE DHT22

DHT dht(DHTPIN, DHTTYPE);
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* serverUrl = "http://YOUR_ERP_HOST:3000/api/iot/telemetry";
const char* heartbeatUrl = "http://YOUR_ERP_HOST:3000/api/iot/heartbeat";
const char* deviceId = "YOUR_REGISTERED_DEVICE_ID";
const char* deviceApiKey = "PASTE_ONE_TIME_DEVICE_API_KEY_HERE";

void sendHeartbeat() {
  HTTPClient http;
  http.begin(heartbeatUrl);
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", deviceApiKey);
  String body = String("{\\\"device_id\\\":\\\"") + deviceId + "\\\",\\\"firmware_version\\\":\\\"1.0.0\\\",\\\"ip_address\\\":\\\"" + WiFi.localIP().toString() + "\\\",\\\"wifi_status\\\":\\\"connected\\\"}";
  Serial.printf("Heartbeat HTTP %d\\n", http.POST(body));
  http.end();
}

void setup() {
  Serial.begin(115200);
  dht.begin();
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  sendHeartbeat();
}

void loop() {
  float temp = dht.readTemperature();
  float hum = dht.readHumidity();

  if (!isnan(temp) && !isnan(hum) && WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(serverUrl);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("x-api-key", deviceApiKey);

    String json = String("{\\\"device_id\\\":\\\"") + deviceId + "\\\",\\\"temperature\\\":" + String(temp, 1) +
            ",\\\"humidity\\\":" + String(hum, 1) + "}";

    int code = http.POST(json);
    Serial.println("Telemetry sent, HTTP code: " + String(code));
    http.end();
  }
  delay(30000); // Update every 30 seconds
}`,

  rfid: `/*
 * ESP8266 RFID RC522 Employee Check-in Reader
 * Set Wi-Fi, server, device ID, API key, and approved tag mappings before use.
 */
#include <SPI.h>
#include <MFRC522.h>
#include <ESP8266WiFi.h>
#include <ESP8266HTTPClient.h>
#include <ArduinoJson.h>

#define SS_PIN 15
#define RST_PIN 16

MFRC522 rfid(SS_PIN, RST_PIN);
const char* ssid = "YOUR_WIFI_SSID";
const char* password = "YOUR_WIFI_PASSWORD";
const char* serverUrl = "http://YOUR_ERP_HOST:3000/api/iot/attendance";
const char* heartbeatUrl = "http://YOUR_ERP_HOST:3000/api/iot/heartbeat";
const char* deviceId = "YOUR_REGISTERED_DEVICE_ID";
const char* deviceApiKey = "PASTE_ONE_TIME_DEVICE_API_KEY_HERE";

String employeeIdForTag(const String& uid) {
  // Add approved UID-to-employee mappings here; unknown cards are not checked in.
  return "";
}

String employeeNameForTag(const String& uid) {
  // Return the staff member's name for the same approved tag mapping.
  return "";
}

void postJson(const char* url, JsonDocument& doc) {
  if (WiFi.status() != WL_CONNECTED) return;
  WiFiClient client;
  HTTPClient http;
  if (!http.begin(client, url)) return;
  http.addHeader("Content-Type", "application/json");
  http.addHeader("x-api-key", deviceApiKey);
  String body;
  serializeJson(doc, body);
  Serial.printf("POST %s -> HTTP %d\\n", url, http.POST(body));
  http.end();
}

void setup() {
  Serial.begin(115200);
  WiFi.begin(ssid, password);
  while (WiFi.status() != WL_CONNECTED) delay(500);
  SPI.begin();
  rfid.PCD_Init();
  StaticJsonDocument<192> heartbeat;
  heartbeat["device_id"] = deviceId;
  heartbeat["firmware_version"] = "1.0.0";
  heartbeat["ip_address"] = WiFi.localIP().toString();
  heartbeat["wifi_status"] = "connected";
  postJson(heartbeatUrl, heartbeat);
}

void loop() {
  if (!rfid.PICC_IsNewCardPresent() || !rfid.PICC_ReadCardSerial()) return;

  String uid = "";
  for (byte i = 0; i < rfid.uid.size; i++) {
    if (rfid.uid.uidByte[i] < 0x10) uid += "0";
    uid += String(rfid.uid.uidByte[i], HEX);
  }
  uid.toUpperCase();
  String employeeId = employeeIdForTag(uid);
  String employeeName = employeeNameForTag(uid);
  if (employeeId.length() == 0 || employeeName.length() == 0) {
    Serial.println("Unmapped RFID card; no attendance was recorded.");
    rfid.PICC_HaltA();
    rfid.PCD_StopCrypto1();
    delay(1000);
    return;
  }

  StaticJsonDocument<256> event;
  event["device_id"] = deviceId;
  event["employee_id"] = employeeId;
  event["employee_name"] = employeeName;
  event["method"] = "rfid";
  event["confidence"] = 100;
  postJson(serverUrl, event);
  rfid.PICC_HaltA();
  rfid.PCD_StopCrypto1();
  delay(2000);
}`
};
