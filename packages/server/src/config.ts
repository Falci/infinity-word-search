/** Environment configuration. Keep it small — this is a single-process deploy (ADR-0006). */
export interface Config {
  readonly host: string;
  readonly port: number;
  readonly redisUrl: string | null;
  readonly jwtSecret: string;
  readonly trustedProxyHops: number;
  /**
   * Directory of the built client to serve as static files. When set, the process
   * serves the SPA at `/` and mounts the API under `/api` (single-origin deploy, e.g.
   * the Docker image). When unset, the process is API-only at the root (local dev,
   * where Vite serves the client and proxies `/api`).
   */
  readonly clientDir: string | null;
}

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  const jwtSecret = env.JWT_SECRET ?? "dev-insecure-secret-change-me";
  return {
    // Bind to localhost by default so the reverse proxy is the only ingress (ADR-0013):
    // the X-Forwarded-For trust is sound only when an attacker can't reach the process
    // directly to forge the header. Override (e.g. 0.0.0.0) only in isolated networks.
    host: env.HOST ?? "127.0.0.1",
    port: Number(env.PORT ?? 8787),
    redisUrl: env.REDIS_URL ?? null,
    jwtSecret,
    // Number of trusted proxies in front of the process. 1 = the single local reverse
    // proxy of ADR-0006. Must match the deployment or per-IP limiting is spoofable.
    trustedProxyHops: Number(env.TRUSTED_PROXY_HOPS ?? 1),
    clientDir: env.CLIENT_DIR ?? null,
  };
}
