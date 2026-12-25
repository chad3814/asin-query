import "server-only";
import { connect, type IncomingHttpHeaders } from "node:http2";

const MAX_REDIRECTS = 3;
const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export interface PageResponse {
  status: number;
  body: string;
  headers?: IncomingHttpHeaders | undefined;
}

export type PageFetcher = (
  url: string,
  headers: Record<string, string>,
  timeoutMs: number,
) => Promise<PageResponse>;

function requestHttp2(
  url: URL,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<{ status: number; headers: IncomingHttpHeaders; body: string }> {
  return new Promise((resolve, reject) => {
    const client = connect(url.origin);
    let settled = false;
    let responseHeaders: IncomingHttpHeaders = {};
    let status = 0;
    let body = "";

    const cleanup = (): void => {
      client.close();
    };

    const fail = (error: Error): void => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      cleanup();
      reject(error);
    };

    const timer = setTimeout(() => {
      fail(new Error("The Amazon request timed out."));
      client.destroy();
    }, timeoutMs);

    client.on("error", fail);

    const request = client.request({
      ":method": "GET",
      ":path": `${url.pathname}${url.search}`,
      ":authority": url.host,
      accept:
        "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8",
      "accept-language": "en-US,en;q=0.9",
      "cache-control": "no-cache",
      pragma: "no-cache",
      "user-agent": headers["user-agent"] ?? "",
    });

    request.setEncoding("utf8");
    request.on("response", (incoming) => {
      responseHeaders = incoming;
      status = Number(incoming[":status"] ?? 0);
    });
    request.on("data", (chunk: string) => {
      body += chunk;
    });
    request.on("end", () => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      cleanup();
      resolve({ status, headers: responseHeaders, body });
    });
    request.on("error", (error) => {
      fail(error);
    });
    request.end();
  });
}

async function requestWithRedirects(
  url: URL,
  headers: Record<string, string>,
  timeoutMs: number,
  redirectsLeft: number,
): Promise<PageResponse> {
  const response = await requestHttp2(url, headers, timeoutMs);

  if (REDIRECT_STATUSES.has(response.status) && response.headers.location && redirectsLeft > 0) {
    return requestWithRedirects(
      new URL(response.headers.location, url),
      headers,
      timeoutMs,
      redirectsLeft - 1,
    );
  }

  return { status: response.status, body: response.body, headers: response.headers };
}

/**
 * Amazon serves full product pages over HTTP/2 but frequently blocks
 * HTTP/1.1 clients with a "continue shopping" interstitial. The serverless
 * Node runtime has HTTP/2 support, so use it for product reads.
 */
export const fetchAmazonPage: PageFetcher = async (url, headers, timeoutMs) => {
  const target = new URL(url);

  if (target.protocol !== "https:") {
    throw new Error("Amazon requests must use HTTPS.");
  }

  return requestWithRedirects(target, headers, timeoutMs, MAX_REDIRECTS);
};
