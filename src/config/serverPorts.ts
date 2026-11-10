const DEFAULT_DEVELOPMENT_PORTS = [3000, 3001, 5173];

function validatePort(value: number, label: string): number {
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`${label} must be an integer between 1 and 65535.`);
  }
  return value;
}

export function getServerPorts(
  primaryPort: number,
  configuredPorts: string | undefined,
  isDevelopment: boolean,
): number[] {
  const primary = validatePort(primaryPort, "PORT");
  if (!isDevelopment) return [primary];

  const portValues = configuredPorts?.trim()
    ? configuredPorts.split(",")
    : DEFAULT_DEVELOPMENT_PORTS.map(String);
  const ports = portValues.map((value) => {
    const trimmed = value.trim();
    if (!/^\d+$/.test(trimmed)) {
      throw new Error(`DEV_PORTS contains an invalid port: "${trimmed}".`);
    }
    return validatePort(Number(trimmed), "DEV_PORTS entry");
  });

  return [primary, ...new Set(ports.filter((port) => port !== primary))];
}
