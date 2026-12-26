import React, { useState, useEffect, useMemo } from "react";
import {
  Cpu, Wifi, Thermometer, Droplets, Wind, Sun, Camera, Code, Terminal,
  RefreshCw, Plus, CheckCircle2, AlertTriangle, Copy, Check, Send, Zap,
  HardDrive, LayoutDashboard, Activity, Map, Settings,
  AlertOctagon, Power, Bell, Layers, Eye, Users, ChevronRight, X, Binary
} from "lucide-react";
import { api } from "../lib/api";
import { IotDevice, TelemetryData, AttendanceEvent, AlarmEvent, AutomationRule } from "../types/iot";
import { ATTENDANCE_DEVICE_TYPE_SET } from "../modules/iot/attendanceDeviceTypes";
import { IotDigitalTwin } from "./IotDigitalTwin";
import { IotCodeGenerator } from "./IotCodeGenerator";
import { PersonTrackingView } from "./iot/PersonTrackingView";
import { FaceRecognitionView, type FaceScanLog } from "./iot/FaceRecognitionView";
import { getIotDashboardIndicators, type IotApiStatus, type IotMqttStatus } from "./iot/dashboardStatus";
import { DeviceInventoryView } from "./iot/DeviceInventoryView";
import { GpioConfigurationForm as GpioConfigurationFormView } from "./iot/GpioConfigurationForm";
import { GpioPinoutView } from "./iot/GpioPinoutView";
import { IotDashboardView } from "./iot/IotDashboardView";
import { McpToolPlayground, type McpToolOption } from "./iot/McpToolPlayground";
import { McpAccessAuditView } from "./iot/McpAccessAuditView";
import { AutomationRulesView } from "./iot/AutomationRulesView";
import type { FaceSdkLanguage } from "./iot/FaceSdkCodePlayground";
import {
  extractGpioPinConfigs,
  toGpioConfigurationArgs,
  type GpioConfigurationForm,
  type GpioPinConfig,
} from "./iot/gpioConfig";

type IotMcpStatus = "checking" | "available" | "unavailable";

export const IotSmartGateway: React.FC<{ language: "vi" | "en" }> = ({ language }) => {
  const [activeTab, setActiveTab] = useState<
    "dashboard" | "devices" | "digital_twin" | "camera" | "person_tracking" | "automation" | "firmware" | "tester" | "mcp"
  >("dashboard");

  // Faceplugin Face Recognition SDK states
  const [sdkMinFaceSize, setSdkMinFaceSize] = useState(40);
  const [sdkConfidenceThreshold, setSdkConfidenceThreshold] = useState(75);
  const [sdkLivenessThreshold, setSdkLivenessThreshold] = useState(85);
  const [sdkPlaygroundLang, setSdkPlaygroundLang] = useState<FaceSdkLanguage>("wasm");
  const [sdkLogs, setSdkLogs] = useState<FaceScanLog[]>([]);

  const [devices, setDevices] = useState<IotDevice[]>([]);
  const [weather, setWeather] = useState<TelemetryData | null>(null);
  const [attendanceEvents, setAttendanceEvents] = useState<AttendanceEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [apiStatus, setApiStatus] = useState<IotApiStatus>("checking");
  const [mqttStatus, setMqttStatus] = useState<IotMqttStatus>("checking");

  useEffect(() => {
    if (attendanceEvents.length > 0) {
      const realLogs = attendanceEvents.filter(evt => evt.method === "face_id").map((evt, idx) => {
        const timeStr = (() => {
          try {
            const d = new Date(evt.timestamp);
            if (isNaN(d.getTime())) {
              return evt.timestamp || "Just now";
            }
            return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
          } catch (e) {
            return "Just now";
          }
        })();

        return {
          id: `L-${evt.id || idx}`,
          time: timeStr,
          name: evt.employee_name,
          location: evt.device_id === "DEV-ESP32-CAM-01" ? "Cổng Chính (Lễ tân Tầng 1)" : "Cổng Phụ Tầng 2",
          match: evt.confidence ?? null,
          liveness: null,
          status: "PASS"
        };
      });
      setSdkLogs(realLogs);
    }
  }, [attendanceEvents]);

  // Custom UI-driven states
  const [systemAlerts, setSystemAlerts] = useState<AlarmEvent[]>([]);

  const [automationRules, setAutomationRules] = useState<AutomationRule[]>([]);

  // Add/Edit device form state
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingDevice, setEditingDevice] = useState<any | null>(null);
  const [deviceProvisioningKey, setDeviceProvisioningKey] = useState("");
  const [deviceKeyCopied, setDeviceKeyCopied] = useState(false);
  const [newDevice, setNewDevice] = useState({
    id: "",
    name: "",
    mac_address: "",
    ip_address: "",
    location: "",
    device_type: "esp32_cam",
    api_key: ""
  });

  // Automation Rule form state
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [editingRule, setEditingRule] = useState<AutomationRule | null>(null);
  const [ruleForm, setRuleForm] = useState<Omit<AutomationRule, "active">>({
    id: "",
    name: "",
    triggerDevice: "",
    triggerParam: "occupancy",
    operator: "=",
    triggerValue: "0",
    actionDevice: "",
    actionCommand: "POWER_OFF"
  });

  // Simulator state
  const [simDevice, setSimDevice] = useState("");
  const [simTelemetryDevice, setSimTelemetryDevice] = useState("");
  const [simConfidence, setSimConfidence] = useState(98.5);
  const [simTemp, setSimTemp] = useState(29.2);
  const [simHumid, setSimHumid] = useState(62.0);
  const [simWeather, setSimWeather] = useState("Nắng rực rỡ");
  const [simApiKey, setSimApiKey] = useState("");
  const [simStatusMsg, setSimStatusMsg] = useState("");

  // MCP States
  const [mcpAuditLogs, setMcpAuditLogs] = useState<any[]>([]);
  const [mcpPermissions, setMcpPermissions] = useState<any[]>([]);
  const [mcpToolsList, setMcpToolsList] = useState<McpToolOption[]>([]);
  const [mcpStatus, setMcpStatus] = useState<IotMcpStatus>("checking");
  const [selectedMcpDevice, setSelectedMcpDevice] = useState<string>("");
  const [selectedMcpTool, setSelectedMcpTool] = useState<string>("discover_devices");
  const [mcpToolArgs, setMcpToolArgs] = useState<string>("{}");
  const [mcpToolResult, setMcpToolResult] = useState<any>(null);
  const [mcpExecuting, setMcpExecuting] = useState<boolean>(false);
  const [simulateMcpFault, setSimulateMcpFault] = useState<boolean>(false);
  const [iotSimulatorEnabled, setIotSimulatorEnabled] = useState<boolean>(false);
  const [gpioConfigList, setGpioConfigList] = useState<GpioPinConfig[]>([]);
  const [gpioConfigError, setGpioConfigError] = useState("");
  const [gpioForm, setGpioForm] = useState<GpioConfigurationForm>({
    pin: "2",
    type: "relay",
    name: "Đèn trần",
    mode: "OUTPUT"
  });

  const fetchGpioConfig = async (devId: string) => {
    setGpioConfigList([]);
    setGpioConfigError("");
    if (!devId) return;
    try {
      const res = await api.req("/api/iot/mcp/execute", {
        method: "POST",
        body: JSON.stringify({
          toolName: "get_gpio_config",
          args: { device_id: devId }
        })
      });
      const pins = extractGpioPinConfigs(res);
      if (!pins) {
        throw new Error(res.message || res.error || "Phản hồi cấu hình GPIO không hợp lệ.");
      }
      setGpioConfigList(pins);
    } catch (e) {
      console.error("Error fetching GPIO config:", e);
      setGpioConfigError(e instanceof Error ? e.message : "Không thể tải cấu hình GPIO.");
    }
  };

  useEffect(() => {
    void api.req("/api/iot/simulation-status").then((result) => {
      setIotSimulatorEnabled(result?.success === true && result.enabled === true);
    }).catch(() => setIotSimulatorEnabled(false));
  }, []);

  useEffect(() => {
    if (devices.length > 0 && !selectedMcpDevice) {
      setSelectedMcpDevice(devices[0].id);
    }
  }, [devices]);

  useEffect(() => {
    if (selectedMcpDevice) {
      fetchGpioConfig(selectedMcpDevice);
    }
  }, [selectedMcpDevice]);

  useEffect(() => {
    const templates: Record<string, string> = {
      discover_devices: "{}",
      get_device: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      register_device: '{\n  "device_id": "DEV-ESP32-CAM-02",\n  "name": "Cửa Phòng Pháp Lý",\n  "model": "ESP32",\n  "mac_address": "AA:BB:CC:DD:EE:FF",\n  "ip_address": "192.168.1.151",\n  "location": "Phòng Pháp Lý"\n}',
      update_device: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "name": "Cổng Chính (Lễ tân Tầng 1) Đã cập nhật"\n}',
      remove_device: '{\n  "device_id": "DEV-ESP32-CAM-02"\n}',
      get_device_status: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      ping_device: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      get_device_config: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      configure_device: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "config": {\n    "reporting_interval": 30\n  }\n}',
      configure_gpio: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "pin": "2",\n  "type": "RELAY",\n  "name": "Đèn trần",\n  "mode": "OUTPUT"\n}',
      get_gpio_config: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      get_relay_status: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "pin": "2"\n}',
      set_relay: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "pin": "2",\n  "state": "ON"\n}',
      toggle_relay: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "pin": "2"\n}',
      get_sensor_data: '{\n  "device_id": "DEV-WEATHER-01",\n  "pin": "4"\n}',
      get_sensor_status: '{\n  "device_id": "DEV-WEATHER-01",\n  "pin": "4"\n}',
      configure_sensor: '{\n  "device_id": "DEV-WEATHER-01",\n  "pin": "4",\n  "sensor_type": "DHT22"\n}',
      get_mqtt_status: "{}",
      configure_mqtt: "{}",
      test_mqtt_connection: "{}",
      diagnose_device: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      get_device_health: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      get_device_logs: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "limit": 10\n}',
      restart_device: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      get_firmware_version: "{}",
      check_firmware_update: "{}",
      update_firmware: '{\n  "device_id": "DEV-ESP32-CAM-01",\n  "target_version": "v1.2.1"\n}',
      rollback_firmware: '{\n  "device_id": "DEV-ESP32-CAM-01"\n}',
      create_automation: '{\n  "name": "Bật đèn khi có người",\n  "trigger_device_id": "DEV-ESP32-CAM-01",\n  "trigger_param": "occupancy",\n  "operator": ">",\n  "trigger_value": "0",\n  "action_device_id": "DEV-ESP32-CAM-01",\n  "action_command": "RELAY_ON_2"\n}',
      update_automation: '{\n  "automation_id": "R-01",\n  "name": "Cập nhật kịch bản"\n}',
      delete_automation: '{\n  "automation_id": "R-01"\n}',
      get_automations: "{}"
    };
    if (templates[selectedMcpTool]) {
      setMcpToolArgs(templates[selectedMcpTool]);
    }
  }, [selectedMcpTool]);

  const handleExecuteMcpToolPlayground = async () => {
    setMcpExecuting(true);
    setMcpToolResult(null);
    try {
      if (simulateMcpFault) {
        throw new Error("ERR_CONNECTION_TIMEOUT: Mất kết nối đến ESP Gateway (Simulated Fault)");
      }
      let parsedArgs: Record<string, unknown> = {};
      try {
        parsedArgs = JSON.parse(mcpToolArgs);
      } catch (err) {
        throw new Error("Lỗi cú pháp JSON đối số!");
      }

      const selectedTool = mcpToolsList.find((tool) => tool.name === selectedMcpTool);
      if (selectedTool?.dangerous && !window.confirm("Thao tác này có thể thay đổi thiết bị hoặc dữ liệu phần cứng. Bạn có xác nhận thực hiện?")) {
        setMcpToolResult({ success: false, canceled: true, error: "Người dùng đã hủy thao tác nguy hiểm." });
        setMcpExecuting(false);
        return;
      }

      const res = await api.req("/api/iot/mcp/execute", {
        method: "POST",
        body: JSON.stringify({
          toolName: selectedMcpTool,
          args: parsedArgs
        })
      });
      setMcpToolResult(res);
      
      // Re-fetch audits and permissions
      const [auditRes, permRes] = await Promise.all([
        api.req("/api/iot/mcp/audit-logs"),
        api.req("/api/iot/mcp/permissions")
      ]);
      if (auditRes && auditRes.success) setMcpAuditLogs(auditRes.logs);
      if (permRes && permRes.success) setMcpPermissions(permRes.permissions);
      
      if (selectedMcpDevice) {
        fetchGpioConfig(selectedMcpDevice);
      }
      fetchData();
    } catch (err: any) {
      setMcpToolResult({ success: false, error: err.message });
    } finally {
      setMcpExecuting(false);
    }
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      const [devRes, wRes, attRes, rulesRes, alertsRes, auditRes, permRes, toolsRes, mqttRes] = await Promise.all([
        api.req("/api/iot/devices"),
        api.req("/api/iot/weather"),
        api.req("/api/iot/attendance-events"),
        api.req("/api/iot/rules"),
        api.req("/api/iot/alerts"),
        api.req("/api/iot/mcp/audit-logs"),
        api.req("/api/iot/mcp/permissions"),
        api.req("/api/iot/mcp/tools"),
        api.req("/api/iot/mqtt/status")
      ]);
      if (devRes?.success && Array.isArray(devRes.devices)) {
        setDevices(devRes.devices);
        setApiStatus("responding");
      } else {
        setApiStatus("unverified");
      }
      setWeather(wRes?.success ? wRes.weather || null : null);
      if (attRes.success) setAttendanceEvents(attRes.events);
      if (rulesRes && rulesRes.success) setAutomationRules(rulesRes.rules);
      if (alertsRes && alertsRes.success) setSystemAlerts(alertsRes.alerts);
      if (auditRes && auditRes.success) setMcpAuditLogs(auditRes.logs);
      if (permRes && permRes.success) setMcpPermissions(permRes.permissions);
      if (toolsRes?.success && Array.isArray(toolsRes.tools)) {
        setMcpToolsList(toolsRes.tools);
        setMcpStatus("available");
      } else {
        setMcpToolsList([]);
        setMcpStatus("unavailable");
      }
      const mqttState = mqttRes?.mqtt?.state;
      setMqttStatus(
        ["not_configured", "misconfigured", "disconnected", "connecting", "connected", "degraded"].includes(mqttState)
          ? mqttState as IotMqttStatus
          : "unverified"
      );
    } catch (err) {
      setApiStatus("unverified");
      setMqttStatus("unverified");
      setMcpStatus("unavailable");
      console.error("Error fetching IoT data:", err);
    } finally {
      setLoading(false);
    }
  };

  const openAddDeviceModal = () => {
    setEditingDevice(null);
    setDeviceProvisioningKey("");
    setNewDevice({ id: "", name: "", mac_address: "", ip_address: "", location: "", device_type: "esp32_cam", api_key: "" });
    setShowAddModal(true);
  };

  useEffect(() => {
    fetchData();
    const interval = setInterval(fetchData, 8000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (devices.length === 0) {
      setSimDevice("");
      setSimTelemetryDevice("");
      return;
    }
    setSimDevice(current => devices.some(device => device.id === current) ? current : devices[0].id);
    setSimTelemetryDevice(current => devices.some(device => device.id === current) ? current : devices[0].id);
  }, [devices]);

  const handleAddDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newDevice.id || !newDevice.name) return;
    try {
      const result = await api.req("/api/iot/devices", {
        method: "POST",
        body: JSON.stringify(newDevice)
      });
      if (!editingDevice && result.api_key) {
        setDeviceProvisioningKey(result.api_key);
        setDeviceKeyCopied(false);
        setNewDevice({
          id: "",
          name: "",
          mac_address: "",
          ip_address: "",
          location: "",
          device_type: "esp32_cam",
          api_key: ""
        });
        fetchData();
        return;
      }
      setShowAddModal(false);
      setEditingDevice(null);
      setDeviceProvisioningKey("");
      setNewDevice({
        id: "",
        name: "",
        mac_address: "",
        ip_address: "",
        location: "",
        device_type: "esp32_cam",
        api_key: ""
      });
      fetchData();
    } catch (err) {
      alert("Lỗi đăng ký thiết bị");
    }
  };

  const handleDeleteDevice = async (id: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa thiết bị ${id}?`)) return;
    try {
      await api.req(`/api/iot/devices/${id}`, {
        method: "DELETE"
      });
      fetchData();
    } catch (err) {
      alert("Lỗi khi xóa thiết bị");
    }
  };

  const handleStartEditDevice = (dev: any) => {
    setEditingDevice(dev);
    setNewDevice({
      id: dev.id,
      name: dev.name,
      mac_address: dev.mac_address || "",
      ip_address: dev.ip_address || "",
      location: dev.location || "",
      device_type: dev.device_type,
      api_key: dev.api_key || ""
    });
    setShowAddModal(true);
  };

  // Rule CRUD handlers
  const handleOpenAddRuleModal = () => {
    setEditingRule(null);
    setRuleForm({
      id: `R-0${automationRules.length + 1}`,
      name: "",
      triggerDevice: devices[0]?.id || "",
      triggerParam: "occupancy",
      operator: "=",
      triggerValue: "0",
      actionDevice: devices[1]?.id || devices[0]?.id || "",
      actionCommand: "POWER_OFF"
    });
    setShowRuleModal(true);
  };

  const handleStartEditRule = (rule: AutomationRule) => {
    setEditingRule(rule);
    setRuleForm({
      id: rule.id,
      name: rule.name,
      triggerDevice: rule.triggerDevice,
      triggerParam: rule.triggerParam,
      operator: rule.operator,
      triggerValue: rule.triggerValue,
      actionDevice: rule.actionDevice,
      actionCommand: rule.actionCommand
    });
    setShowRuleModal(true);
  };

  const handleDuplicateRule = (rule: AutomationRule) => {
    setEditingRule(null);
    setRuleForm({
      id: `R-0${automationRules.length + 1}_COPY`,
      name: `${rule.name} (Copy)`,
      triggerDevice: rule.triggerDevice,
      triggerParam: rule.triggerParam,
      operator: rule.operator,
      triggerValue: rule.triggerValue,
      actionDevice: rule.actionDevice,
      actionCommand: rule.actionCommand
    });
    setShowRuleModal(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleForm.id || !ruleForm.name) return;

    try {
      const isDuplicateId = automationRules.some(r => r.id === ruleForm.id);
      const finalId = editingRule ? ruleForm.id : (isDuplicateId ? `${ruleForm.id}_${Date.now().toString().slice(-4)}` : ruleForm.id);
      
      const ruleToSave = {
        ...ruleForm,
        id: finalId,
        active: editingRule ? editingRule.active : true
      };

      await api.req("/api/iot/rules", {
        method: "POST",
        body: ruleToSave
      });

      fetchData();
    } catch (err: any) {
      console.error("Error saving rule:", err);
      alert(`Lỗi lưu kịch bản: ${err.message}`);
    }

    setShowRuleModal(false);
    setEditingRule(null);
  };

  const handleDeleteRule = async (id: string) => {
    if (!window.confirm(`Bạn có chắc chắn muốn xóa kịch bản ${id}?`)) return;
    try {
      await api.req(`/api/iot/rules/${id}`, {
        method: "DELETE"
      });
      fetchData();
    } catch (err: any) {
      console.error("Error deleting rule:", err);
      alert(`Lỗi xóa kịch bản: ${err.message}`);
    }
  };

  const handleExecuteRule = async (rule: AutomationRule) => {
    try {
      await api.req(`/api/iot/devices/${rule.actionDevice}/action`, {
        method: "POST",
        body: { action: rule.actionCommand }
      });
      fetchData();
      alert(`⚡ [TEST TRIGGER] Đã thực thi kịch bản "${rule.name}" thành công!\nHành động: Gửi lệnh ${rule.actionCommand} đến thiết bị ${rule.actionDevice}.`);
    } catch (err: any) {
      console.error("Error executing rule:", err);
      alert(`Lỗi thực thi kịch bản: ${err.message}`);
    }
  };

  const handleSimulateAttendance = async () => {
    setSimStatusMsg("Đang gửi attendance cho tài khoản nhân viên hiện đăng nhập...");
    try {
      const targetDev = devices.find(d => d.id === simDevice);
      if (!targetDev) throw new Error("Chọn thiết bị đã đăng ký trước khi gửi thử.");
      if (!ATTENDANCE_DEVICE_TYPE_SET.has(targetDev.device_type)) {
        throw new Error("Chỉ thiết bị chấm công đã đăng ký mới có thể gửi dữ liệu thử.");
      }
      const devApiKey = simApiKey.trim();
      if (!devApiKey) throw new Error("Nhập khóa thiết bị được cấp một lần để gửi gói thử.");
      const res = await api.req("/api/iot/attendance", {
        method: "POST",
        headers: {
          "x-api-key": devApiKey
        },
        body: JSON.stringify({
          device_id: simDevice,
          method: "face_id",
          confidence: parseFloat(simConfidence.toString()),
          snapshot_url:
            "https://images.unsplash.com/photo-1534528741775-53994a69daeb?auto=format&fit=crop&w=150&q=80"
        })
      });
      setSimStatusMsg(`✅ ${res.message}`);
      fetchData();
    } catch (err: any) {
      setSimStatusMsg(`❌ Lỗi: ${err.message}`);
    }
  };

  const handleSimulateTelemetry = async () => {
    setSimStatusMsg("Đang gửi telemetry từ trạm cảm biến môi trường...");
    try {
      const targetDev = devices.find(d => d.id === simTelemetryDevice);
      if (!targetDev) throw new Error("Chọn thiết bị đã đăng ký trước khi gửi thử.");
      const devApiKey = simApiKey.trim();
      if (!devApiKey) throw new Error("Nhập khóa thiết bị được cấp một lần để gửi gói thử.");
      const res = await api.req("/api/iot/telemetry", {
        method: "POST",
        headers: {
          "x-api-key": devApiKey
        },
        body: JSON.stringify({
          device_id: simTelemetryDevice,
          temperature: parseFloat(simTemp.toString()),
          humidity: parseFloat(simHumid.toString()),
          air_quality: 38,
          pressure: 1012.8,
          weather_condition: simWeather
        })
      });
      setSimStatusMsg(`✅ ${res.message}`);

      // If simulated temperature exceeds 35, dynamically trigger high temperature alarm
      if (simTemp > 35) {
        const hasServerAlarm = systemAlerts.some(a => a.id === "AL-SERVER-TEMP-HIGH");
        if (!hasServerAlarm) {
          setSystemAlerts(prev => [
            {
              id: "AL-SERVER-TEMP-HIGH",
              time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
              title: `Cảnh báo quá nhiệt mô phỏng (${simTemp}°C)`,
              location: targetDev ? targetDev.location : "Trạm Weather-01",
              severity: "critical",
              status: "active",
              details: `Telemetry nhận tín hiệu nhiệt độ vượt ngưỡng báo động.`
            },
            ...prev
          ]);
        }
      }
      fetchData();
    } catch (err: any) {
      setSimStatusMsg(`❌ Lỗi: ${err.message}`);
    }
  };

  const handleMuteAlert = async (id: string) => {
    try {
      await api.req(`/api/iot/alerts/${id}/mute`, {
        method: "POST"
      });
      fetchData();
    } catch (err: any) {
      console.error("Error muting alert:", err);
    }
  };

  const handleResolveAlert = async (id: string) => {
    try {
      await api.req(`/api/iot/alerts/${id}/resolve`, {
        method: "POST"
      });
      fetchData();
    } catch (err: any) {
      console.error("Error resolving alert:", err);
    }
  };

  const handleToggleRule = async (id: string) => {
    try {
      await api.req(`/api/iot/rules/${id}/toggle`, {
        method: "POST"
      });
      fetchData();
    } catch (err: any) {
      console.error("Error toggling rule:", err);
    }
  };

  const handleCreateRuleForDevice = (device: IotDevice) => {
    setEditingRule(null);
    setRuleForm({
      id: `R-0${automationRules.length + 1}`,
      name: `Kịch bản tự động cho ${device.name}`,
      triggerDevice: device.id,
      triggerParam: device.device_type === "esp32_cam" ? "occupancy" : "temperature",
      operator: "=",
      triggerValue: "1",
      actionDevice: devices.find((candidate) => candidate.id !== device.id)?.id || "",
      actionCommand: "ACTIVATE",
    });
    setShowRuleModal(true);
    setActiveTab("automation");
  };

  const dashboardIndicators = getIotDashboardIndicators(devices, apiStatus, mqttStatus);
  const mcpStatusLabel = mcpStatus === "checking"
    ? language === "vi" ? "MCP API: ĐANG KIỂM TRA" : "MCP API: CHECKING"
    : mcpStatus === "available"
      ? language === "vi" ? `MCP API: SẴN SÀNG (${mcpToolsList.length} công cụ)` : `MCP API: AVAILABLE (${mcpToolsList.length} tools)`
      : language === "vi" ? "MCP API: CHƯA XÁC MINH" : "MCP API: UNVERIFIED";
  const mcpStatusTone = mcpStatus === "available"
    ? "text-emerald-400"
    : mcpStatus === "checking" ? "text-amber-300" : "text-slate-400";

  return (
    <div className="theme-light iot-smart-gateway min-w-0 max-w-full overflow-hidden bg-[#f7fbfa] text-slate-800 min-h-screen p-3 sm:p-5 font-sans select-none">
      {/* Enterprise Title & Connectivity HUD Indicators */}
      <div className="flex min-w-0 flex-col xl:flex-row justify-between items-start xl:items-center bg-[#fffdfb] p-3 sm:p-5 rounded-2xl border border-[#d6e7e5] shadow-sm gap-4 text-[#123447]">
        <div>
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-[#edf7f5] text-[#0f766e] rounded-xl border border-[#cfe3e1]">
              <Cpu className="w-7 h-7 animate-pulse" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#123447] flex min-w-0 flex-wrap items-center gap-2">
                Enterprise IoT Center
                <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-[#edf7f5] text-[#0f766e] border border-[#cfe3e1] tracking-wider">
                  ENTERPRISE EDITION
                </span>
              </h1>
              <p className="text-xs text-[#5d7380] mt-0.5">
                Nền tảng Quản trị Thiết bị vật lý, Chấm công FaceID, Camera AI, Giám sát phòng máy chủ & Văn phòng thông minh
              </p>
            </div>
          </div>
        </div>

        <div id="iot-date-red-box" className="max-w-full min-w-0 border border-[#d6e7e5] bg-[#edf7f5] text-[#123447] px-4 py-2.5 rounded-xl font-bold font-mono text-xs sm:text-sm shadow-sm flex flex-wrap items-center gap-2 select-none">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-300 animate-pulse inline-block" />
          <span className="min-w-0 break-words">
            {(() => {
              const daysVi = ["Chủ Nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
              const daysEn = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
              const date = new Date();
              const dayName = language === 'vi' ? daysVi[date.getDay()] : daysEn[date.getDay()];
              const dd = String(date.getDate()).padStart(2, '0');
              const mm = String(date.getMonth() + 1).padStart(2, '0');
              const yyyy = date.getFullYear();
              return `${dayName}, ${dd}/${mm}/${yyyy}`;
            })()}
          </span>
        </div>

        {/* Connectivity Status Badges */}
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px] font-mono font-bold select-none">
          <div className="flex items-center gap-2 bg-white/90 px-3.5 py-1.5 rounded-xl border border-white/60 text-slate-700 shadow-sm">
            <ServerStateIndicator state={dashboardIndicators.gateway.connection} />
            <span className="iot-status-label">GATEWAY:</span>
            <span className={getConnectionTextColor(dashboardIndicators.gateway.connection)}>{dashboardIndicators.gateway.label}</span>
          </div>
          <div className="flex items-center gap-2 bg-white/90 px-3.5 py-1.5 rounded-xl border border-white/60 text-slate-700 shadow-sm">
            <ServerStateIndicator state={dashboardIndicators.mqtt.connection} />
            <span className="iot-status-label">MQTT BROKER:</span>
            <span className={getConnectionTextColor(dashboardIndicators.mqtt.connection)}>{dashboardIndicators.mqtt.label}</span>
          </div>
          <div className="flex items-center gap-2 bg-white/90 px-3.5 py-1.5 rounded-xl border border-white/60 text-slate-700 shadow-sm">
            <ServerStateIndicator state={dashboardIndicators.api.connection} />
            <span className="iot-status-label">IOT API:</span>
            <span className={getConnectionTextColor(dashboardIndicators.api.connection)}>{dashboardIndicators.api.label}</span>
          </div>
          <div className="flex items-center gap-2 bg-white/90 px-3.5 py-1.5 rounded-xl border border-white/60 text-slate-700 shadow-sm">
            <ServerStateIndicator state={dashboardIndicators.database.connection} />
            <span className="iot-status-label">DB:</span>
            <span className={getConnectionTextColor(dashboardIndicators.database.connection)}>{dashboardIndicators.database.label}</span>
          </div>
          <div className="flex items-center gap-2 bg-white/90 px-3.5 py-1.5 rounded-xl border border-white/60 text-slate-700 shadow-sm">
            <ServerStateIndicator state={dashboardIndicators.ai.connection} />
            <span className="iot-status-label">AI ENGINE:</span>
            <span className={getConnectionTextColor(dashboardIndicators.ai.connection)}>{dashboardIndicators.ai.label}</span>
          </div>
        </div>
      </div>

      {/* Primary Dashboard Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto border-b border-[#d6e7e5] my-5 py-2 select-none scrollbar-none">
        <TabButton active={activeTab === "dashboard"} onClick={() => setActiveTab("dashboard")} icon={<LayoutDashboard />} label="Dashboard" />
        <TabButton active={activeTab === "devices"} onClick={() => setActiveTab("devices")} icon={<HardDrive />} label={`Thiết bị (${devices.length})`} />
        <TabButton active={activeTab === "mcp"} onClick={() => setActiveTab("mcp")} icon={<Cpu />} label="MCP & ESP Controller" />
        <TabButton active={activeTab === "digital_twin"} onClick={() => setActiveTab("digital_twin")} icon={<Map />} label="Digital Twin Map" />
        <TabButton active={activeTab === "camera"} onClick={() => setActiveTab("camera")} icon={<Camera />} label="Camera AI Live" />
        <TabButton active={activeTab === "person_tracking"} onClick={() => setActiveTab("person_tracking")} icon={<Users />} label="Theo dõi người" />
        <TabButton active={activeTab === "automation"} onClick={() => setActiveTab("automation")} icon={<Zap />} label="Automation Engine" />
        <TabButton active={activeTab === "firmware"} onClick={() => setActiveTab("firmware")} icon={<Code />} label="C++ Firmware" />
        <TabButton active={activeTab === "tester"} onClick={() => setActiveTab("tester")} icon={<Terminal />} label="Mô phỏng (API Sandbox)" />
      </div>

      {/* MAIN CONTAINER CONTENT VIEW */}
      <div className="space-y-6">
        {/* VIEW 1: ENTERPRISE DASHBOARD METRICS & FEED */}
        {activeTab === "dashboard" && (
          <IotDashboardView
            language={language}
            devices={devices}
            weather={weather}
            attendanceEvents={attendanceEvents}
            systemAlerts={systemAlerts}
            automationRules={automationRules}
            onMuteAlert={handleMuteAlert}
            onResolveAlert={handleResolveAlert}
          />
        )}

        {activeTab === "devices" && (
          <DeviceInventoryView
            devices={devices}
            onAddDevice={openAddDeviceModal}
            onEditDevice={handleStartEditDevice}
            onCreateRule={handleCreateRuleForDevice}
            onDeleteDevice={handleDeleteDevice}
          />
        )}

        {/* VIEW: MCP SERVER & ESP DEVICE MANAGEMENT */}
        {activeTab === "mcp" && (
          <div className="space-y-6">
            {/* Header info about MCP integration */}
            <div className="bg-[#fffdfb] border border-[#d6e7e5] p-5 rounded-2xl flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm">
              <div>
                <div className="flex items-center gap-2">
                  <span className="px-2.5 py-0.5 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 text-[10px] font-extrabold rounded-md uppercase tracking-wider">
                    Model Context Protocol (MCP) Integrated
                  </span>
                  <span
                    aria-hidden="true"
                    className={`w-2 h-2 rounded-full ${mcpStatus === "available" ? "bg-emerald-500" : mcpStatus === "checking" ? "bg-amber-400" : "bg-slate-500"}`}
                  />
                  <span role="status" aria-live="polite" className={`text-xs font-mono font-bold ${mcpStatusTone}`}>
                    {mcpStatusLabel}
                  </span>
                </div>
                <h3 className="font-bold text-[#123447] text-lg mt-1">Hệ thống IoT Agent - Quản lý Thiết bị ESP</h3>
                <p className="text-xs text-[#5d7380] mt-1">
                  MCP hoạt động như lớp trung gian bảo mật giữa AI Agent và phần cứng. Mọi thao tác đều được kiểm tra quyền thực tế (VIEW, CONTROL, CONFIG, ADMIN) và ghi Audit Log.
                </p>
              </div>
            </div>

            {/* Split layout: Interactive Hardware & MCP Tools Playground */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              
              {/* Left Column (8 cols): ESP Hardware & Pins */}
              <div className="lg:col-span-7 space-y-6">
                
                {/* 1. Interactive Pinout Board */}
                <GpioPinoutView
                  devices={devices}
                  selectedDeviceId={selectedMcpDevice}
                  pins={gpioConfigList}
                  error={gpioConfigError}
                  mqttConnected={mqttStatus === "connected"}
                  onDeviceChange={setSelectedMcpDevice}
                  onSetRelay={async (gpio, state) => {
                    if (!window.confirm(`Xác nhận ${state === "ON" ? "bật" : "tắt"} relay tại chân GPIO ${gpio.pin}?`)) return;
                    try {
                      const res = await api.req("/api/iot/mcp/execute", {
                        method: "POST",
                        body: JSON.stringify({
                          toolName: "set_relay",
                          args: { device_id: selectedMcpDevice, pin: gpio.pin, state },
                        }),
                      });
                      if (res.success) {
                        fetchGpioConfig(selectedMcpDevice);
                      } else {
                        alert(`Lỗi: ${res.message || res.error}`);
                      }
                    } catch (error: unknown) {
                      alert(`Lỗi thực thi: ${error instanceof Error ? error.message : "Không thể gửi lệnh relay."}`);
                    }
                  }}
                />

                {/* 2. Configure GPIO Form */}
                <GpioConfigurationFormView
                  deviceSelected={Boolean(selectedMcpDevice)}
                  form={gpioForm}
                  onChange={setGpioForm}
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (!selectedMcpDevice) return;
                    if (!window.confirm(`Xác nhận lưu cấu hình chân GPIO ${gpioForm.pin} vào thiết bị đã chọn?`)) return;
                    try {
                      const args = toGpioConfigurationArgs(selectedMcpDevice, gpioForm);
                      const res = await api.req("/api/iot/mcp/execute", {
                        method: "POST",
                        body: JSON.stringify({ toolName: "configure_gpio", args }),
                      });
                      if (res.success) {
                        alert(`✅ ${res.message || `Đã lưu cấu hình chân G${gpioForm.pin}.`}`);
                        fetchGpioConfig(selectedMcpDevice);
                      } else {
                        alert(`Lỗi: ${res.message || res.error}`);
                      }
                    } catch (err: unknown) {
                      alert(`Lỗi: ${err instanceof Error ? err.message : "Không thể lưu cấu hình GPIO."}`);
                    }
                  }}
                />
              </div>

              {/* Right Column (5 cols): MCP Playground & Exec */}
              <div className="lg:col-span-5 space-y-6">
                <McpToolPlayground
                  tools={mcpToolsList}
                  selectedTool={selectedMcpTool}
                  argumentsJson={mcpToolArgs}
                  executing={mcpExecuting}
                  simulateFault={simulateMcpFault}
                  result={mcpToolResult}
                  onToolChange={setSelectedMcpTool}
                  onArgumentsChange={setMcpToolArgs}
                  onSimulateFaultChange={setSimulateMcpFault}
                  onExecute={handleExecuteMcpToolPlayground}
                />
              </div>
            </div>

            <McpAccessAuditView permissions={mcpPermissions} auditLogs={mcpAuditLogs} />
          </div>
        )}

        {/* VIEW 3: DIGITAL TWIN INTERACTIVE OFFICE MAP */}
        {activeTab === "digital_twin" && (
          <div className="h-[500px]">
            <IotDigitalTwin devices={devices} />
          </div>
        )}

        {activeTab === "person_tracking" && <PersonTrackingView language={language} />}

        {/* VIEW 4: LIVE AI CAMERA VIEWER & FACEPLUGIN SDK CONTROLLERS */}
        {activeTab === "camera" && (
          <FaceRecognitionView
            language={language}
            minFaceSize={sdkMinFaceSize}
            confidenceThreshold={sdkConfidenceThreshold}
            livenessThreshold={sdkLivenessThreshold}
            sdkLanguage={sdkPlaygroundLang}
            logs={sdkLogs}
            onMinFaceSizeChange={setSdkMinFaceSize}
            onConfidenceThresholdChange={setSdkConfidenceThreshold}
            onLivenessThresholdChange={setSdkLivenessThreshold}
            onSdkLanguageChange={setSdkPlaygroundLang}
          />
        )}

        {activeTab === "automation" && (
          <AutomationRulesView
            rules={automationRules}
            onAdd={handleOpenAddRuleModal}
            onExecute={handleExecuteRule}
            onEdit={handleStartEditRule}
            onDuplicate={handleDuplicateRule}
            onDelete={handleDeleteRule}
            onToggle={handleToggleRule}
          />
        )}

        {/* VIEW 6: C++ HARDWARE FIRMWARE */}
        {activeTab === "firmware" && (
          <div className="h-[600px]">
            <IotCodeGenerator />
          </div>
        )}

        {/* VIEW 7: API SIMULATOR TESTING TOOL */}
        {activeTab === "tester" && (iotSimulatorEnabled ? (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 select-none">
            {/* Simulation Attendance Packet Form */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl space-y-4">
              <div className="flex items-center gap-2 text-indigo-700 font-bold border-b border-[#d6e7e5] pb-3">
                <Camera className="w-5 h-5" />
                <h4>Mô phỏng Quét FaceID / RFID (POST Packet)</h4>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1.5">Mã nguồn thiết bị phát tín hiệu</label>
                  <select
                    value={simDevice}
                    onChange={(e) => setSimDevice(e.target.value)}
                    className="w-full p-3 bg-slate-950 border border-slate-800 text-white rounded-xl font-mono focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">
                      {devices.some((dev) => ATTENDANCE_DEVICE_TYPE_SET.has(dev.device_type))
                        ? "Chọn thiết bị chấm công đã đăng ký"
                        : "Chưa có thiết bị chấm công đã đăng ký"}
                    </option>
                    {devices.filter((dev) => ATTENDANCE_DEVICE_TYPE_SET.has(dev.device_type)).map((dev) => (
                      <option key={dev.id} value={dev.id} className="bg-slate-900">
                        {dev.name} ({dev.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1.5">Khóa tạm để gửi thử
                    <input type="password" autoComplete="off" value={simApiKey} onChange={event => setSimApiKey(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-white" />
                  </label>
                </div>

                <div className="rounded-xl border border-amber-900/60 bg-amber-950/30 p-3 text-amber-200">
                  Danh tính lấy từ phiên đăng nhập nhân viên đang hoạt động; công cụ này không thể chấm công thay cho người khác.
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1.5">Tỷ lệ chính xác (% Match)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={simConfidence}
                    onChange={(e) => setSimConfidence(parseFloat(e.target.value))}
                    className="w-full p-3 bg-slate-950 border border-slate-800 text-white rounded-xl"
                  />
                </div>

                <button
                  onClick={handleSimulateAttendance}
                  className="w-full py-3 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow-lg transition flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  Gửi dữ liệu qua `/api/iot/attendance`
                </button>
              </div>
            </div>

            {/* Simulation Telemetry sensors */}
            <div className="bg-slate-900 border border-slate-800 p-6 rounded-2xl shadow-xl space-y-4">
              <div className="flex items-center gap-2 text-amber-700 font-bold border-b border-[#d6e7e5] pb-3">
                <Sun className="w-5 h-5" />
                <h4>Mô phỏng Gửi Dữ liệu cảm biến DHT22 (Telemetry POST)</h4>
              </div>

              <div className="space-y-4 text-xs">
                <div>
                  <label className="block text-slate-400 font-semibold mb-1.5">Mã nguồn thiết bị phát tín hiệu</label>
                  <select
                    value={simTelemetryDevice}
                    onChange={(e) => setSimTelemetryDevice(e.target.value)}
                    className="w-full p-3 bg-slate-950 border border-slate-800 text-white rounded-xl font-mono focus:border-indigo-500 focus:outline-none"
                  >
                    <option value="">Chọn thiết bị đã đăng ký</option>
                    {devices.map((dev) => (
                      <option key={dev.id} value={dev.id} className="bg-slate-900">
                        {dev.name} ({dev.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-slate-400 font-semibold mb-1.5">Khóa tạm để gửi thử
                    <input type="password" autoComplete="off" value={simApiKey} onChange={event => setSimApiKey(event.target.value)} className="mt-1 w-full rounded-xl border border-slate-800 bg-slate-950 p-3 font-mono text-white" />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1.5">Nhiệt độ phòng họp (°C)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={simTemp}
                      onChange={(e) => setSimTemp(parseFloat(e.target.value))}
                      className="w-full p-3 bg-slate-950 border border-slate-800 text-white rounded-xl"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1.5">Độ ẩm tương đối (%)</label>
                    <input
                      type="number"
                      step="0.1"
                      value={simHumid}
                      onChange={(e) => setSimHumid(parseFloat(e.target.value))}
                      className="w-full p-3 bg-slate-950 border border-slate-800 text-white rounded-xl"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1.5">Trạng thái thời tiết tổng hợp</label>
                  <input
                    type="text"
                    value={simWeather}
                    onChange={(e) => setSimWeather(e.target.value)}
                    className="w-full p-3 bg-slate-950 border border-slate-800 text-white rounded-xl"
                  />
                </div>

                <button
                  onClick={handleSimulateTelemetry}
                  className="w-full py-3 bg-amber-600 hover:bg-amber-500 text-white font-bold rounded-xl shadow-lg transition flex items-center justify-center gap-2"
                >
                  <Send className="w-4 h-4" />
                  Gửi telemetry qua `/api/iot/telemetry`
                </button>

                {simStatusMsg && (
                  <div className="p-3 bg-emerald-50 text-emerald-800 font-mono text-xs rounded-xl border border-emerald-200 leading-relaxed">
                    {simStatusMsg}
                  </div>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div role="status" className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-800">
            Công cụ mô phỏng IoT chỉ khả dụng trong môi trường <code className="font-mono">APP_MODE=simulation</code>. Dữ liệu chấm công và telemetry không được phép gửi giả lập trong môi trường hiện tại.
          </div>
        ))}
      </div>

      {/* MODAL: REGISTER/EDIT DEVICE */}
      {showAddModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 select-none">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[#d6e7e5] space-y-4">
            <div className="flex items-center justify-between border-b border-[#d6e7e5] pb-3">
              <h3 className="font-bold text-[#123447] text-base">
                {editingDevice ? `Chỉnh sửa Thiết bị IoT: ${editingDevice.id}` : "Đăng ký thiết bị IoT mới"}
              </h3>
              <button onClick={() => { setShowAddModal(false); setDeviceProvisioningKey(""); }} className="text-slate-400 hover:text-white">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddDevice} className="space-y-4 text-xs text-slate-700">
              <div>
                <label className="block text-slate-600 font-semibold mb-1.5">ID thiết bị (Unique ID)</label>
                <input
                  type="text"
                  placeholder="VD: DEV-ESP32-CAM-02"
                  value={newDevice.id}
                  onChange={(e) => setNewDevice({ ...newDevice, id: e.target.value })}
                  className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white disabled:opacity-50 disabled:cursor-not-allowed"
                  disabled={!!editingDevice}
                  required
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1.5">Tên thiết bị</label>
                <input
                  type="text"
                  placeholder="VD: Cửa từ Phòng Hành chính"
                  value={newDevice.name}
                  onChange={(e) => setNewDevice({ ...newDevice, name: e.target.value })}
                  className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-slate-600 font-semibold mb-1.5">Loại phần cứng</label>
                  <select
                    value={newDevice.device_type}
                    onChange={(e) => setNewDevice({ ...newDevice, device_type: e.target.value })}
                    className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  >
                    <option value="esp32_cam">ESP32-CAM (FaceID)</option>
                    <option value="weather_station">Trạm Môi trường</option>
                    <option value="rfid_reader">RFID Reader</option>
                    <option value="arduino_mega">Arduino Controller</option>
                  </select>
                </div>

                <div>
                  <label className="block text-slate-600 font-semibold mb-1.5">Vị trí lắp đặt</label>
                  <input
                    type="text"
                    placeholder="VD: Tầng 3 Sảnh chính"
                    value={newDevice.location}
                    onChange={(e) => setNewDevice({ ...newDevice, location: e.target.value })}
                    className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1.5">Địa chỉ IP / MAC</label>
                <input
                  type="text"
                  placeholder="192.168.1.150"
                  value={newDevice.ip_address}
                  onChange={(e) => setNewDevice({ ...newDevice, ip_address: e.target.value })}
                  className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
                />
              </div>

              <div>
                <label className="block text-slate-600 font-semibold mb-1.5">Khóa bảo mật API Key</label>
                <input
                  type="text"
                  placeholder="Để trống để tạo khóa ngẫu nhiên an toàn"
                  value={newDevice.api_key}
                  onChange={(e) => setNewDevice({ ...newDevice, api_key: e.target.value })}
                  className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white font-mono"
                  minLength={newDevice.api_key ? 32 : undefined}
                />
              </div>

              {deviceProvisioningKey && (
                <div className="space-y-2 rounded-lg border border-amber-400/30 bg-amber-400/10 p-3" role="status">
                  <p className="font-bold text-amber-200">Khóa thiết bị chỉ hiển thị lần này</p>
                  <p className="text-[11px] text-slate-300">Sao chép khóa vào firmware hoặc nơi lưu bí mật an toàn. Máy chủ chỉ lưu bản băm; không thể xem lại sau khi đóng hộp thoại.</p>
                  <div className="flex gap-2">
                    <input aria-label="Khóa thiết bị mới" readOnly value={deviceProvisioningKey} className="min-w-0 flex-1 rounded-md border border-slate-700 bg-slate-950 px-2 py-2 font-mono text-[11px] text-white" />
                    <button type="button" onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(deviceProvisioningKey);
                        setDeviceKeyCopied(true);
                      } catch {
                        alert("Không thể truy cập clipboard. Hãy chọn và sao chép khóa thủ công.");
                      }
                    }} className="inline-flex shrink-0 items-center gap-1 rounded-md border border-slate-600 px-2 py-2 text-xs font-semibold text-white">
                      {deviceKeyCopied ? <Check size={14} /> : <Copy size={14} />}
                      {deviceKeyCopied ? "Đã sao chép" : "Sao chép"}
                    </button>
                  </div>
                  <p className="text-[11px] text-slate-400">Firmware gửi `POST /api/iot/heartbeat` hoặc `/api/iot/telemetry` với header `x-api-key` và `device_id` trong JSON.</p>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => { setShowAddModal(false); setDeviceProvisioningKey(""); }}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow"
                >
                  {editingDevice ? "Cập nhật" : "Đăng ký"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: RULE BUILDER */}
      {showRuleModal && (
        <div className="fixed inset-0 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center z-50 p-4 select-none">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-[#d6e7e5] space-y-4">
            <div className="flex items-center justify-between border-b border-[#d6e7e5] pb-3">
              <h3 className="font-bold text-[#123447] text-base">
                {editingRule ? `Chỉnh sửa kịch bản: ${editingRule.id}` : "Thêm kịch bản tự động mới"}
              </h3>
              <button onClick={() => setShowRuleModal(false)} className="text-slate-600 hover:text-[#123447]">
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSaveRule} className="space-y-4 text-xs text-slate-700">
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="block text-slate-600 font-semibold mb-1.5">Mã kịch bản</label>
                  <input
                    type="text"
                    placeholder="VD: R-04"
                    value={ruleForm.id}
                    onChange={(e) => setRuleForm({ ...ruleForm, id: e.target.value })}
                    className="w-full p-3 bg-white border border-[#d6e7e5] rounded-xl text-[#123447] font-mono"
                    required
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-slate-600 font-semibold mb-1.5">Tên kịch bản mô tả</label>
                  <input
                    type="text"
                    placeholder="VD: Tự động bật quạt sảnh..."
                    value={ruleForm.name}
                    onChange={(e) => setRuleForm({ ...ruleForm, name: e.target.value })}
                    className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white"
                    required
                  />
                </div>
              </div>

              {/* IF STATEMENT */}
              <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-indigo-400 font-bold">
                  <span className="px-2 py-0.5 bg-indigo-500/10 rounded text-[10px]">ĐIỀU KIỆN (IF)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1.5">Thiết bị cảm biến</label>
                    <select
                      value={ruleForm.triggerDevice}
                      onChange={(e) => setRuleForm({ ...ruleForm, triggerDevice: e.target.value })}
                      className="w-full p-3 bg-slate-900 border border-slate-800 rounded-xl text-white"
                      required
                    >
                      <option value="">Chọn thiết bị đã đăng ký</option>
                      {devices.map(d => (
                        <option key={d.id} value={d.id}>{d.name} ({d.id})</option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1.5">Thông số theo dõi</label>
                    <select
                      value={ruleForm.triggerParam}
                      onChange={(e) => setRuleForm({ ...ruleForm, triggerParam: e.target.value })}
                      className="w-full p-3 bg-slate-900 border border-slate-800 rounded-xl text-white"
                    >
                      <option value="temperature">Nhiệt độ (°C)</option>
                      <option value="humidity">Độ ẩm (%)</option>
                      <option value="occupancy">Số người hiện diện</option>
                      <option value="access">Lượt quét RFID / FaceID</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1.5">Phép so sánh</label>
                      <select
                        value={ruleForm.operator}
                        onChange={(e) => setRuleForm({ ...ruleForm, operator: e.target.value as any })}
                        className="w-full p-3 bg-white border border-[#d6e7e5] rounded-xl text-[#123447] font-bold"
                      >
                        <option value=">">&gt;</option>
                        <option value="<">&lt;</option>
                        <option value="=">=</option>
                        <option value="changes">Thay đổi</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-600 font-semibold mb-1.5">Giá trị ngưỡng</label>
                      <input
                        type="text"
                        placeholder="35"
                        value={ruleForm.triggerValue}
                        onChange={(e) => setRuleForm({ ...ruleForm, triggerValue: e.target.value })}
                        className="w-full p-3 bg-white border border-[#d6e7e5] rounded-xl text-[#123447] font-mono"
                        required
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* THEN STATEMENT */}
              <div className="p-4 bg-slate-950/50 rounded-xl border border-slate-800 space-y-3">
                <div className="flex items-center gap-2 text-emerald-400 font-bold">
                  <span className="px-2 py-0.5 bg-emerald-500/10 rounded text-[10px]">HÀNH ĐỘNG (THEN)</span>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-600 font-semibold mb-1.5">Thiết bị chấp hành</label>
                    <select
                      value={ruleForm.actionDevice}
                      onChange={(e) => setRuleForm({ ...ruleForm, actionDevice: e.target.value })}
                      className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl text-white"
                      required
                    >
                      <option value="">Chọn thiết bị đã đăng ký</option>
                      {devices.map(device => <option key={device.id} value={device.id}>{device.name} ({device.id})</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-600 font-semibold mb-1.5">Lệnh điều khiển gửi đi</label>
                    <input
                      type="text"
                      placeholder="VD: POWER_OFF, FAN_ON_100%, PLAY_ALARM"
                      value={ruleForm.actionCommand}
                      onChange={(e) => setRuleForm({ ...ruleForm, actionCommand: e.target.value })}
                      className="w-full p-3 bg-slate-950 border border-slate-800 rounded-xl font-mono text-white"
                      required
                    />
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowRuleModal(false)}
                  className="px-4 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold rounded-xl"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-500 text-white font-bold rounded-xl shadow"
                >
                  {editingRule ? "Lưu kịch bản" : "Tạo kịch bản"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

// Auxiliary Small Sub-Components (Internal scoped to keep clean layout)
const ServerStateIndicator: React.FC<{ state: "online" | "offline" | "unknown" }> = ({ state }) => (
  <span className="relative flex h-2 w-2">
    {state === "online" && <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />}
    <span className={`relative inline-flex rounded-full h-2 w-2 ${
      state === "online" ? "bg-emerald-500" : state === "offline" ? "bg-rose-500" : "bg-slate-500"
    }`} />
  </span>
);

const getConnectionTextColor = (state: "online" | "offline" | "unknown") =>
  state === "online" ? "text-emerald-400" : state === "offline" ? "text-rose-400" : "text-slate-500";

interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
}

const TabButton: React.FC<TabButtonProps> = ({ active, onClick, icon, label }) => (
  <button
    onClick={onClick}
    className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold transition whitespace-nowrap border ${
      active
        ? "bg-[#0f766e] text-white border-[#0d625b] shadow-md"
        : "bg-white/90 text-[#0f766e] border-[#cfe3e1] hover:bg-[#edf7f5] hover:border-[#9dcfc7]"
    }`}
  >
    {React.cloneElement(icon as React.ReactElement, { className: "w-4 h-4" })}
    {label}
  </button>
);
