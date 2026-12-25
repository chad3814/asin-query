import { hostname } from "node:os";
import { MIN_WORKER_TOKEN_LENGTH } from "../src/lib/books/acquisition/contract";

export const DEFAULT_WORKER_PORT = 8787;
const MIN_PORT = 1;
const MAX_PORT = 65_535;

export interface WorkerRuntimeConfig {
  token: string;
  host: string;
  port: number;
  workerId: string;
}

function readPort(raw: string | undefined): number {
  const value = raw ?? String(DEFAULT_WORKER_PORT);
  const port = Number(value);

  if (!Number.isInteger(port) || port < MIN_PORT || port > MAX_PORT) {
    throw new Error(`ACQUISITION_WORKER_PORT (or PORT) must be an integer between ${MIN_PORT} and ${MAX_PORT}.`);
  }

  return port;
}

export function readWorkerRuntimeConfig(
  env: Record<string, string | undefined> = process.env,
): WorkerRuntimeConfig {
  const token = env.ACQUISITION_WORKER_TOKEN?.trim() ?? "";

  if (token.length < MIN_WORKER_TOKEN_LENGTH) {
    throw new Error(
      `ACQUISITION_WORKER_TOKEN must be set to at least ${MIN_WORKER_TOKEN_LENGTH} characters.`,
    );
  }

  const host = env.ACQUISITION_WORKER_HOST?.trim() || "127.0.0.1";
  const port = readPort(env.ACQUISITION_WORKER_PORT ?? env.PORT);
  const workerId = env.ACQUISITION_WORKER_ID?.trim() || `${hostname()}-${port}`;

  return { token, host, port, workerId };
}
