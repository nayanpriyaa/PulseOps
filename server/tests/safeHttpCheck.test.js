import { afterEach, describe, expect, jest, test } from "@jest/globals";
import http from "node:http";
import HealthCheck from "../src/models/HealthCheck.js";
import {
  HealthCheckError,
  MAX_RESPONSE_BODY_BYTES,
  createPinnedRequestOptions,
  isPublicAddress,
  requestPinnedToAddress,
  resolveValidatedAddresses,
  safeHttpCheck,
} from "../src/services/safeHttpCheck.js";

const publicV4 = "93.184.216.34";
const publicV6 = "2606:4700:4700::1111";
const servers = new Set();

async function listen(handler) {
  const server = http.createServer(handler);
  servers.add(server);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return {
    server,
    port: server.address().port,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}

afterEach(async () => {
  await Promise.all([...servers].map((server) => new Promise((resolve) => {
    if (!server.listening) return resolve();
    server.close(resolve);
  })));
  servers.clear();
});

describe("SSRF address policy", () => {
  test.each([
    "0.0.0.0",
    "10.0.0.1",
    "100.100.100.200",
    "100.64.0.1",
    "127.0.0.1",
    "169.254.169.254",
    "172.16.0.1",
    "192.0.2.1",
    "192.168.1.1",
    "224.0.0.1",
    "255.255.255.255",
    "::",
    "::1",
    "::ffff:127.0.0.1",
    "::ffff:169.254.169.254",
    "64:ff9b::a9fe:a9fe",
    "2001:db8::1",
    "2002::1",
    "fd00::1",
    "fe80::1",
    "ff02::1",
    "3fff::1",
  ])("blocks non-public address %s", (address) => {
    expect(isPublicAddress(address)).toBe(false);
  });

  test.each([publicV4, "1.1.1.1", publicV6])("allows public unicast address %s", (address) => {
    expect(isPublicAddress(address)).toBe(true);
  });

  test("rejects a hostname when any DNS answer is non-public", async () => {
    const lookupDns = jest.fn().mockResolvedValue([
      { address: publicV4, family: 4 },
      { address: "10.2.3.4", family: 4 },
    ]);

    await expect(resolveValidatedAddresses("mixed.example", lookupDns))
      .rejects.toMatchObject({ code: "BLOCKED_DESTINATION" });
    expect(lookupDns).toHaveBeenCalledWith("mixed.example", { all: true, verbatim: true });
  });

  test("does not resolve localhost aliases or non-HTTP protocols", async () => {
    const lookupDns = jest.fn();
    const request = jest.fn();

    const local = await safeHttpCheck("http://service.localhost/", { lookupDns, request });
    const file = await safeHttpCheck("file:///etc/passwd", { lookupDns, request });

    expect(local.success).toBe(false);
    expect(file.success).toBe(false);
    expect(lookupDns).not.toHaveBeenCalled();
    expect(request).not.toHaveBeenCalled();
  });

  test("rejects credential-bearing URLs", async () => {
    const result = await safeHttpCheck("https://user:password@example.test/");
    expect(result.success).toBe(false);
    expect(result.errorDetails).toContain("credentials");
  });
});

describe("safeHttpCheck policy", () => {
  test("records 2xx as success and returns metadata only", async () => {
    const lookupDns = jest.fn().mockResolvedValue([{ address: publicV4, family: 4 }]);
    const request = jest.fn().mockResolvedValue({ statusCode: 204, location: null });
    const now = jest.fn().mockReturnValueOnce(100).mockReturnValueOnce(126);

    const result = await safeHttpCheck("https://status.example/check", { lookupDns, request, now });

    expect(request).toHaveBeenCalledWith(expect.any(URL), publicV4, expect.objectContaining({
      maxResponseBytes: MAX_RESPONSE_BODY_BYTES,
    }));
    expect(result).toEqual({
      statusCode: 204,
      success: true,
      responseTime: 26,
      errorDetails: null,
    });
    expect(result).not.toHaveProperty("body");
    expect(result).not.toHaveProperty("responseBody");
  });

  test.each([301, 400, 404, 500, 503])("treats non-2xx status %s as failure", async (statusCode) => {
    const result = await safeHttpCheck("https://status.example/check", {
      lookupDns: async () => [{ address: publicV4, family: 4 }],
      request: async () => ({ statusCode, location: null }),
    });

    expect(result.success).toBe(false);
    expect(result.statusCode).toBe(statusCode);
  });

  test("returns timeout and network errors as failures", async () => {
    const lookupDns = async () => [{ address: publicV4, family: 4 }];
    const timedOut = await safeHttpCheck("https://status.example/check", {
      lookupDns,
      request: async () => { throw new HealthCheckError("TIMEOUT", "Health check timed out"); },
    });
    const networkFailure = await safeHttpCheck("https://status.example/check", {
      lookupDns,
      request: async () => { throw Object.assign(new Error("private socket detail"), { code: "ECONNREFUSED" }); },
    });

    expect(timedOut).toMatchObject({ success: false, errorDetails: "Health check timed out" });
    expect(networkFailure).toMatchObject({ success: false, errorDetails: "Network request failed" });
    expect(networkFailure.errorDetails).not.toContain("private socket detail");
  });

  test("re-resolves and rejects an unsafe redirect before making another request", async () => {
    const lookupDns = jest.fn(async (hostname) => (
      hostname === "status.example"
        ? [{ address: publicV4, family: 4 }]
        : [{ address: "169.254.169.254", family: 4 }]
    ));
    const request = jest.fn().mockResolvedValue({
      statusCode: 302,
      location: "http://metadata.example/latest",
    });

    const result = await safeHttpCheck("https://status.example/check", { lookupDns, request });

    expect(result).toMatchObject({ success: false, statusCode: 302 });
    expect(lookupDns).toHaveBeenCalledTimes(2);
    expect(request).toHaveBeenCalledTimes(1);
  });

  test("follows a validated redirect and succeeds only on the final 2xx", async () => {
    const lookupDns = jest.fn().mockResolvedValue([{ address: publicV4, family: 4 }]);
    const request = jest.fn()
      .mockResolvedValueOnce({ statusCode: 301, location: "https://next.example/health" })
      .mockResolvedValueOnce({ statusCode: 200, location: null });

    const result = await safeHttpCheck("https://status.example/health", { lookupDns, request });

    expect(result.success).toBe(true);
    expect(result.statusCode).toBe(200);
    expect(request).toHaveBeenCalledTimes(2);
    expect(lookupDns).toHaveBeenCalledTimes(2);
  });

  test("stops after the configured redirect bound", async () => {
    const request = jest.fn().mockResolvedValue({
      statusCode: 302,
      location: "https://status.example/again",
    });
    const result = await safeHttpCheck("https://status.example/start", {
      lookupDns: async () => [{ address: publicV4, family: 4 }],
      request,
      maxRedirects: 1,
    });

    expect(result).toMatchObject({ success: false, statusCode: 302, errorDetails: "Redirect limit exceeded" });
    expect(request).toHaveBeenCalledTimes(2);
  });
});

describe("pinned HTTP transport", () => {
  test("connects the real socket to the pinned address and preserves the URL Host header", async () => {
    let observed;
    const local = await listen((request, response) => {
      observed = {
        host: request.headers.host,
        remoteAddress: request.socket.remoteAddress,
      };
      response.writeHead(200, { "content-length": "2" });
      response.end("ok");
    });

    const result = await requestPinnedToAddress(
      new URL("http://probe.example:" + local.port + "/health"),
      "127.0.0.1",
    );

    expect(result).toEqual({ statusCode: 200, location: null });
    expect(observed).toEqual({
      host: "probe.example:" + local.port,
      remoteAddress: "127.0.0.1",
    });
    expect(result).not.toHaveProperty("body");
  });

  test("sets the original HTTPS hostname and keeps certificate verification enabled", () => {
    const options = createPinnedRequestOptions(new URL("https://probe.example/health"), publicV4);

    expect(options).toMatchObject({
      method: "GET",
      servername: "probe.example",
      rejectUnauthorized: true,
    });
    expect(options.headers).toBeUndefined();
    expect(options.proxy).toBeUndefined();
  });

  test("aborts oversized response bodies without returning or storing their contents", async () => {
    let responseClosed;
    const closed = new Promise((resolve) => { responseClosed = resolve; });
    const local = await listen((_request, response) => {
      response.once("close", responseClosed);
      response.writeHead(200, { "content-length": String(MAX_RESPONSE_BODY_BYTES + 1) });
      response.end(Buffer.alloc(MAX_RESPONSE_BODY_BYTES + 1, "x"));
    });

    await expect(requestPinnedToAddress(
      new URL("http://probe.example:" + local.port + "/large"),
      "127.0.0.1",
    )).rejects.toMatchObject({ code: "RESPONSE_TOO_LARGE" });
    await closed;

    expect(HealthCheck.schema.path("responseBody")).toBeUndefined();
  });

  test("aborts a request that exceeds its timeout", async () => {
    const local = await listen((_request, response) => {
      response.writeHead(200);
      response.flushHeaders();
    });

    await expect(requestPinnedToAddress(
      new URL("http://probe.example:" + local.port + "/slow"),
      "127.0.0.1",
      { timeoutMs: 30 },
    )).rejects.toMatchObject({ code: "TIMEOUT" });
  });
});
