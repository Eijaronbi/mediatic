import pino, { type Logger } from "pino";

export interface LoggerOptions {
  level: string;
  pretty?: boolean;
  service?: string;
  base?: Record<string, unknown>;
}

const REDACTED_PATHS = [
  "req.headers.authorization",
  "req.headers.cookie",
  "req.headers['x-api-key']",
  "res.headers['set-cookie']",
  "*.password",
  "*.secret",
  "*.access_token",
  "*.refresh_token",
  "*.api_key",
  "*.apiKey",
  "*.client_secret",
  "*.accessToken",
  "*.refreshToken",
  "*.encryption_key",
  "*.provider_token",
];

export function createLogger(options: LoggerOptions): Logger {
  const base = { service: options.service ?? "mediatic", ...options.base };

  if (options.pretty) {
    return pino({
      level: options.level,
      base,
      redact: { paths: REDACTED_PATHS, censor: "[redacted]" },
      transport: {
        target: "pino-pretty",
        options: { colorize: true, translateTime: "SYS:standard", ignore: "pid,hostname" },
      },
    });
  }

  return pino({
    level: options.level,
    base,
    redact: { paths: REDACTED_PATHS, censor: "[redacted]" },
    timestamp: pino.stdTimeFunctions.isoTime,
  });
}

export type { Logger };
