export function isTelephonySimulationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "production" && (env.APP_MODE === "simulation" || env.TELEPHONY_SIMULATION === "true");
}
