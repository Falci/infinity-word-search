/** Environment configuration. Keep it small — this is a single-process deploy (ADR-0006). */
export interface Config {
  readonly port: number;
  readonly redisUrl: string | null;
  readonly jwtSecret: string;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const jwtSecret = env.JWT_SECRET ?? "dev-insecure-secret-change-me";
  return {
    port: Number(env.PORT ?? 8787),
    redisUrl: env.REDIS_URL ?? null,
    jwtSecret,
  };
}
