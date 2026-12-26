export function isPaymentSimulationEnabled(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.NODE_ENV !== "production" && (env.APP_MODE === "simulation" || env.PAYMENT_SIMULATION === "true");
}
