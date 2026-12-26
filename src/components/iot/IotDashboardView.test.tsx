import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { test } from "node:test";
import type { AlarmEvent, AttendanceEvent, AutomationRule, IotDevice, TelemetryData } from "../../types/iot";
import { IotDashboardView } from "./IotDashboardView";

const devices: IotDevice[] = [
  {
    id: "sensor-online",
    name: "Online sensor",
    mac_address: "",
    ip_address: "",
    location: "Reception",
    device_type: "weather_station",
    status: "online",
  },
  {
    id: "sensor-offline",
    name: "Offline sensor",
    mac_address: "",
    ip_address: "",
    location: "Server room",
    device_type: "weather_station",
    status: "offline",
  },
];

const alerts: AlarmEvent[] = [
  {
    id: "active-alert",
    time: "10:00",
    title: "Temperature threshold",
    location: "Server room",
    severity: "critical",
    status: "active",
    details: "Temperature is above the configured threshold.",
  },
  {
    id: "resolved-alert",
    time: "09:00",
    title: "Resolved alert",
    location: "Reception",
    severity: "resolved",
    status: "resolved",
    details: "This alert has been resolved.",
  },
];

const automationRules: AutomationRule[] = [
  {
    id: "active-rule",
    name: "Active rule",
    triggerDevice: "sensor-online",
    triggerParam: "temperature",
    operator: ">",
    triggerValue: "30",
    actionDevice: "relay-1",
    actionCommand: "POWER_OFF",
    active: true,
  },
  {
    id: "inactive-rule",
    name: "Inactive rule",
    triggerDevice: "sensor-offline",
    triggerParam: "temperature",
    operator: ">",
    triggerValue: "30",
    actionDevice: "relay-2",
    actionCommand: "POWER_OFF",
    active: false,
  },
];

const attendanceEvents: AttendanceEvent[] = [
  {
    id: 1,
    device_id: "attendance-terminal",
    employee_id: "employee-1",
    employee_name: "Nguyen An",
    method: "face_id",
    confidence: 92,
    snapshot_url: "",
    timestamp: "2026-10-19T10:00:00.000Z",
  },
];

const weather: TelemetryData = {
  device_id: "sensor-online",
  temperature: 24,
  humidity: 50,
  air_quality: 20,
};

const noOp = async () => {};

test("dashboard derives metrics and renders the latest server telemetry and attendance events", () => {
  const markup = renderToStaticMarkup(
    <IotDashboardView
      language="vi"
      devices={devices}
      systemAlerts={alerts}
      automationRules={automationRules}
      attendanceEvents={attendanceEvents}
      weather={weather}
      onMuteAlert={noOp}
      onResolveAlert={noOp}
    />,
  );

  const onlineSection = markup.slice(markup.indexOf("Thiết bị Online"), markup.indexOf("Thiết bị Offline"));
  const offlineSection = markup.slice(markup.indexOf("Thiết bị Offline"), markup.indexOf("Cảnh báo active"));
  const automationSection = markup.slice(markup.indexOf("Quy tắc tự động"), markup.indexOf("Sự kiện chấm công"));
  assert.match(onlineSection, />1<\/p>/);
  assert.match(offlineSection, />1<\/p>/);
  assert.match(automationSection, />1<\/p>/);
  assert.match(markup, /MỚI NHẤT/);
  assert.match(markup, /Temperature threshold/);
  assert.match(markup, /Nguyen An/);
  assert.match(markup, /Tổng mốc/);
});

test("dashboard shows explicit empty states instead of implying data is available", () => {
  const markup = renderToStaticMarkup(
    <IotDashboardView
      language="vi"
      devices={[]}
      systemAlerts={[]}
      automationRules={[]}
      attendanceEvents={[]}
      weather={null}
      onMuteAlert={noOp}
      onResolveAlert={noOp}
    />,
  );

  assert.match(markup, /CHƯA CÓ DỮ LIỆU/);
  assert.match(markup, /Không có cảnh báo active trong dữ liệu hiện có/);
  assert.match(markup, /Chưa ghi nhận hoạt động nào/);
  assert.match(markup, /Chưa có telemetry điện năng/);
});
