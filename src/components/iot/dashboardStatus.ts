import type { IotDevice } from "../../types/iot";

export type IotApiStatus = "checking" | "responding" | "unverified";
export type IotMqttStatus = "checking" | "not_configured" | "misconfigured" | "disconnected" | "connecting" | "connected" | "degraded" | "unverified";
type ConnectionState = "online" | "offline" | "unknown";

interface Indicator {
  label: string;
  connection: ConnectionState;
}

export function getIotDashboardIndicators(
  devices: Pick<IotDevice, "status">[],
  apiStatus: IotApiStatus,
  mqttStatus: IotMqttStatus = "unverified"
) {
  const unknown: Indicator = { label: "NOT VERIFIED", connection: "unknown" };
  const mqtt: Indicator = mqttStatus === "connected"
    ? { label: "CONNECTED", connection: "online" }
    : mqttStatus === "checking"
      ? { label: "CHECKING", connection: "unknown" }
      : mqttStatus === "not_configured"
        ? { label: "NOT CONFIGURED", connection: "unknown" }
        : mqttStatus === "unverified"
          ? unknown
          : { label: mqttStatus.toUpperCase(), connection: "offline" };
  const gateway: Indicator = apiStatus !== "responding"
    ? {
        label: apiStatus === "checking" ? "CHECKING" : "NOT VERIFIED",
        connection: "unknown"
      }
    : devices.length === 0
      ? { label: "NO DEVICES", connection: "unknown" }
      : devices.some((device) => device.status.toLowerCase() === "online")
        ? { label: "ONLINE", connection: "online" }
        : { label: "NO DEVICE ONLINE", connection: "offline" };

  return {
    gateway,
    mqtt,
    api: apiStatus === "responding"
      ? { label: "RESPONDING", connection: "online" as const }
      : {
          label: apiStatus === "checking" ? "CHECKING" : "NOT VERIFIED",
          connection: "unknown" as const
        },
    database: unknown,
    ai: unknown
  };
}
