import "server-only";

type LogLevel = "info" | "warn" | "error";

export type LogValue = string | number | boolean | null;
export type LogContext = Record<string, LogValue | undefined>;

export interface SerializedError {
  name: string;
  message: string;
  stack?: string;
  code?: string;
  cause?: SerializedError;
}

export interface LogOptions {
  context?: LogContext;
  error?: unknown;
}

interface LogRecord {
  level: LogLevel;
  timestamp: string;
  event: string;
  message: string;
  environment?: string;
  region?: string;
  context?: Record<string, LogValue>;
  error?: SerializedError;
}

const MAX_CAUSE_DEPTH = 4;

function describeUnknownError(error: unknown): string {
  if (typeof error === "string") {
    return error;
  }

  try {
    return String(error);
  } catch {
    return "Unserializable error value";
  }
}

function readErrorCode(error: Error): string | undefined {
  if (!("code" in error)) {
    return undefined;
  }

  const code: unknown = error.code;
  return typeof code === "string" ? code : undefined;
}

/** Serializes an error and its cause chain without including arbitrary properties. */
export function serializeError(error: unknown, depth = 0): SerializedError {
  if (!(error instanceof Error)) {
    return { name: "UnknownError", message: describeUnknownError(error) };
  }

  const serialized: SerializedError = {
    name: error.name,
    message: error.message,
  };

  if (error.stack) {
    serialized.stack = error.stack;
  }

  const code = readErrorCode(error);
  if (code) {
    serialized.code = code;
  }

  if (depth < MAX_CAUSE_DEPTH && error.cause !== undefined) {
    serialized.cause = serializeError(error.cause, depth + 1);
  }

  return serialized;
}

function compactContext(context: LogContext | undefined): Record<string, LogValue> | undefined {
  if (!context) {
    return undefined;
  }

  const compacted: Record<string, LogValue> = {};
  for (const [key, value] of Object.entries(context)) {
    if (value !== undefined) {
      compacted[key] = value;
    }
  }

  return Object.keys(compacted).length > 0 ? compacted : undefined;
}

function writeLog(level: LogLevel, event: string, message: string, options: LogOptions = {}): void {
  const record: LogRecord = {
    level,
    timestamp: new Date().toISOString(),
    event,
    message,
  };

  const environment = process.env.VERCEL_ENV ?? process.env.NODE_ENV;
  if (environment) {
    record.environment = environment;
  }

  if (process.env.VERCEL_REGION) {
    record.region = process.env.VERCEL_REGION;
  }

  const context = compactContext(options.context);
  if (context) {
    record.context = context;
  }

  if (options.error !== undefined) {
    record.error = serializeError(options.error);
  }

  const line = JSON.stringify(record);

  if (level === "error") {
    console.error(line);
  } else if (level === "warn") {
    console.warn(line);
  } else {
    console.info(line);
  }
}

export const logger = {
  info(event: string, message: string, options?: LogOptions): void {
    writeLog("info", event, message, options);
  },
  warn(event: string, message: string, options?: LogOptions): void {
    writeLog("warn", event, message, options);
  },
  error(event: string, message: string, options?: LogOptions): void {
    writeLog("error", event, message, options);
  },
};
