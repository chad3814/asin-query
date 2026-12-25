import { AmazonBookProvider } from "../src/lib/books/amazon/provider";
import { logger } from "../src/lib/logger";
import { readWorkerRuntimeConfig } from "./config";
import { createAcquisitionWorkerServer } from "./server";

const AMAZON_REQUEST_TIMEOUT_MS = 10_000;
const SHUTDOWN_GRACE_MS = 15_000;

async function main(): Promise<void> {
  const config = readWorkerRuntimeConfig();
  const provider = new AmazonBookProvider({
    requestTimeoutMs: AMAZON_REQUEST_TIMEOUT_MS,
    maxAttempts: 1,
  });
  const server = createAcquisitionWorkerServer({
    provider,
    token: config.token,
    workerId: config.workerId,
  });

  await new Promise<void>((resolve, reject) => {
    const onError = (error: Error): void => {
      reject(error);
    };

    server.once("error", onError);
    server.listen(config.port, config.host, () => {
      server.off("error", onError);
      resolve();
    });
  });

  logger.info("worker.listening", "Acquisition worker is listening", {
    context: {
      host: config.host,
      port: config.port,
      workerId: config.workerId,
    },
  });

  let stopping = false;

  const shutdown = (signal: string): void => {
    if (stopping) {
      return;
    }

    stopping = true;
    logger.info("worker.stopping", "Acquisition worker is shutting down", {
      context: { signal },
    });

    const forceExit = setTimeout(() => {
      logger.error("worker.shutdown_timeout", "Acquisition worker did not shut down in time");
      process.exit(1);
    }, SHUTDOWN_GRACE_MS);
    forceExit.unref();

    server.close((error) => {
      clearTimeout(forceExit);
      if (error) {
        logger.error("worker.shutdown_failed", "Acquisition worker shutdown failed", {
          error,
        });
        process.exitCode = 1;
      }
    });
  };

  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}

void main().catch((error: unknown) => {
  logger.error("worker.startup_failed", "Acquisition worker failed to start", { error });
  process.exitCode = 1;
});
