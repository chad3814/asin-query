import { describe, expect, it } from "vitest";
import { DEFAULT_WORKER_PORT, readWorkerRuntimeConfig } from "./config";

const VALID_TOKEN = "t".repeat(32);

describe("readWorkerRuntimeConfig", () => {
  it("reads token, host, port, and worker id from the environment", () => {
    const config = readWorkerRuntimeConfig({
      ACQUISITION_WORKER_TOKEN: ` ${VALID_TOKEN} `,
      ACQUISITION_WORKER_HOST: "0.0.0.0",
      ACQUISITION_WORKER_PORT: "9000",
      ACQUISITION_WORKER_ID: "basement",
    });

    expect(config).toEqual({
      token: VALID_TOKEN,
      host: "0.0.0.0",
      port: 9000,
      workerId: "basement",
    });
  });

  it("defaults to localhost and the worker port", () => {
    const config = readWorkerRuntimeConfig({ ACQUISITION_WORKER_TOKEN: VALID_TOKEN });

    expect(config.host).toBe("127.0.0.1");
    expect(config.port).toBe(DEFAULT_WORKER_PORT);
    expect(config.workerId).toContain(String(DEFAULT_WORKER_PORT));
  });

  it("uses PORT as a fallback for ACQUISITION_WORKER_PORT", () => {
    const config = readWorkerRuntimeConfig({
      ACQUISITION_WORKER_TOKEN: VALID_TOKEN,
      PORT: "8080",
    });

    expect(config.port).toBe(8080);
  });

  it("requires a sufficiently long token", () => {
    expect(() => readWorkerRuntimeConfig({})).toThrow(/ACQUISITION_WORKER_TOKEN/);
    expect(() =>
      readWorkerRuntimeConfig({ ACQUISITION_WORKER_TOKEN: "too-short" }),
    ).toThrow(/ACQUISITION_WORKER_TOKEN/);
  });

  it("rejects invalid ports", () => {
    for (const port of ["0", "65536", "abc", "8787.5", "-1"]) {
      expect(() =>
        readWorkerRuntimeConfig({
          ACQUISITION_WORKER_TOKEN: VALID_TOKEN,
          ACQUISITION_WORKER_PORT: port,
        }),
      ).toThrow(/ACQUISITION_WORKER_PORT/);
    }
  });
});
