import { lookup as dnsLookup } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { isIP } from "node:net";
import { performance } from "node:perf_hooks";
import ipaddr from "ipaddr.js";

export const MAX_RESPONSE_BODY_BYTES = 64 * 1024;
export const MAX_REDIRECTS = 3;
export const DEFAULT_CHECK_TIMEOUT_MS = 5_000;
const MAX_URL_LENGTH = 2_048;
const REDIRECT_STATUSES = new Set([300, 301, 302, 303, 307, 308]);
const CLOUD_METADATA_IPS = new Set([
  "100.100.100.200",
  "168.63.129.16",
  "169.254.169.254",
]);
const IPV6_GLOBAL_UNICAST = ipaddr.IPv6.parseCIDR("2000::/3");
const IPV6_BLOCKED_CIDRS = [
  "2001::/23",
  "2002::/16",
  "3fff::/20",
  "5f00::/16",
  "64:ff9b::/96",
  "64:ff9b:1::/48",
  "100::/64",
].map((cidr) => ipaddr.IPv6.parseCIDR(cidr));

export class HealthCheckError extends Error {
  constructor(code, publicMessage, statusCode = null) {
    super(publicMessage);
    this.name = "HealthCheckError";
    this.code = code;
    this.publicMessage = publicMessage;
    this.statusCode = statusCode;
  }
}

const normalizeHostname = (hostname) =>
  hostname.toLowerCase().replace(/^\[|\]$/g, "").replace(/\.$/, "");

export function parseHttpUrl(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > MAX_URL_LENGTH) {
    throw new HealthCheckError("INVALID_URL", "Invalid service URL");
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new HealthCheckError("INVALID_URL", "Invalid service URL");
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new HealthCheckError("INVALID_URL", "Only HTTP and HTTPS URLs are allowed");
  }
  if (url.username || url.password) {
    throw new HealthCheckError("INVALID_URL", "URLs containing credentials are not allowed");
  }

  const hostname = normalizeHostname(url.hostname);
  if (
    !hostname ||
    hostname === "localhost" ||
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local")
  ) {
    throw new HealthCheckError("BLOCKED_DESTINATION", "Destination is not publicly routable");
  }

  return url;
}

function matchesAny(address, cidrs) {
  return cidrs.some((cidr) => address.match(cidr));
}

export function isPublicAddress(value) {
  if (typeof value !== "string" || value.includes("%") || !ipaddr.isValid(value)) {
    return false;
  }

  const address = ipaddr.parse(value);
  if (address.kind() === "ipv4") {
    const canonicalAddress = address.toString();
    return address.range() === "unicast" && !CLOUD_METADATA_IPS.has(canonicalAddress);
  }

  if (
    address.range() !== "unicast" ||
    !address.match(IPV6_GLOBAL_UNICAST) ||
    matchesAny(address, IPV6_BLOCKED_CIDRS)
  ) {
    return false;
  }

  return !CLOUD_METADATA_IPS.has(address.toString().toLowerCase());
}

export async function resolveValidatedAddresses(hostname, lookupDns = dnsLookup) {
  const normalizedHostname = normalizeHostname(hostname);
  let answers;

  if (isIP(normalizedHostname)) {
    answers = [{ address: normalizedHostname, family: isIP(normalizedHostname) }];
  } else {
    try {
      answers = await lookupDns(normalizedHostname, { all: true, verbatim: true });
    } catch {
      throw new HealthCheckError("DNS_FAILED", "Hostname could not be resolved");
    }
  }

  if (!Array.isArray(answers) || answers.length === 0) {
    throw new HealthCheckError("DNS_FAILED", "Hostname could not be resolved");
  }

  const validated = answers.map(({ address, family }) => {
    const parsedFamily = isIP(address);
    if (!parsedFamily || !isPublicAddress(address)) {
      throw new HealthCheckError("BLOCKED_DESTINATION", "Destination is not publicly routable");
    }

    return {
      address: ipaddr.parse(address).toString(),
      family: family === 4 || family === 6 ? family : parsedFamily,
    };
  });

  return validated;
}

function createPinnedLookup(hostname, pinnedAddress, family = isIP(pinnedAddress)) {
  const expectedHostname = normalizeHostname(hostname);

  return (requestedHostname, options, callback) => {
    if (typeof options === "function") {
      callback = options;
      options = {};
    }

    if (normalizeHostname(requestedHostname) !== expectedHostname) {
      const error = new Error("Unexpected hostname in pinned lookup");
      error.code = "ERR_DNS_PIN_HOST_MISMATCH";
      callback(error);
      return;
    }

    if (options?.all) {
      callback(null, [{ address: pinnedAddress, family }]);
      return;
    }

    callback(null, pinnedAddress, family);
  };
}

export function createPinnedRequestOptions(url, pinnedAddress) {
  const hostname = normalizeHostname(url.hostname);
  const options = {
    method: "GET",
    agent: false,
    lookup: createPinnedLookup(hostname, pinnedAddress),
  };

  if (url.protocol === "https:") {
    options.rejectUnauthorized = true;
    if (!isIP(hostname)) options.servername = hostname;
  }

  return options;
}

export function requestPinnedToAddress(
  inputUrl,
  pinnedAddress,
  {
    timeoutMs = DEFAULT_CHECK_TIMEOUT_MS,
    maxResponseBytes = MAX_RESPONSE_BODY_BYTES,
    signal,
  } = {},
) {
  const url = inputUrl instanceof URL ? inputUrl : parseHttpUrl(inputUrl);
  const client = url.protocol === "https:" ? https : http;

  return new Promise((resolve, reject) => {
    let settled = false;
    let receivedBytes = 0;
    let timer;
    let request;

    const settle = (callback, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      signal?.removeEventListener("abort", abortRequest);
      callback(value);
    };
    const abortRequest = () => {
      request?.destroy(new HealthCheckError("ABORTED", "Health check was cancelled"));
    };

    if (signal?.aborted) {
      reject(new HealthCheckError("ABORTED", "Health check was cancelled"));
      return;
    }

    request = client.request(url, {
      ...createPinnedRequestOptions(url, pinnedAddress),
      ...(signal ? { signal } : {}),
    });

    timer = setTimeout(() => {
      request.destroy(new HealthCheckError("TIMEOUT", "Health check timed out"));
    }, timeoutMs);
    signal?.addEventListener("abort", abortRequest, { once: true });

    request.once("response", (response) => {
      const statusCode = response.statusCode ?? null;
      const contentLength = Number(response.headers["content-length"]);
      const location = response.headers.location ?? null;

      if (Number.isFinite(contentLength) && contentLength > maxResponseBytes) {
        response.destroy();
        const error = new HealthCheckError(
          "RESPONSE_TOO_LARGE",
          "Response exceeded the configured size limit",
          statusCode,
        );
        settle(reject, error);
        request.destroy(error);
        return;
      }

      response.on("data", (chunk) => {
        receivedBytes += chunk.length;
        if (receivedBytes > maxResponseBytes) {
          const error = new HealthCheckError(
            "RESPONSE_TOO_LARGE",
            "Response exceeded the configured size limit",
            statusCode,
          );
          response.destroy();
          settle(reject, error);
          request.destroy(error);
        }
      });
      response.once("error", (error) => settle(reject, error));
      response.once("end", () => settle(resolve, { statusCode, location }));
      response.resume();
    });

    request.once("error", (error) => settle(reject, error));
    request.end();
  });
}

function publicErrorMessage(error) {
  if (error instanceof HealthCheckError) return error.publicMessage;
  if (error?.code === "ERR_TLS_CERT_ALTNAME_INVALID" || error?.code?.startsWith("ERR_SSL")) {
    return "TLS certificate validation failed";
  }
  if (error?.name === "AbortError" || error?.code === "ABORT_ERR") {
    return "Health check was cancelled";
  }
  return "Network request failed";
}

export async function safeHttpCheck(
  inputUrl,
  {
    lookupDns = dnsLookup,
    request = requestPinnedToAddress,
    timeoutMs = DEFAULT_CHECK_TIMEOUT_MS,
    maxResponseBytes = MAX_RESPONSE_BODY_BYTES,
    maxRedirects = MAX_REDIRECTS,
    now = () => performance.now(),
    signal,
  } = {},
) {
  const startedAt = now();
  let currentUrl;
  let lastStatusCode = null;
  let redirects = 0;

  try {
    currentUrl = parseHttpUrl(inputUrl);
    while (true) {
      if (signal?.aborted) {
        throw new HealthCheckError("ABORTED", "Health check was cancelled", lastStatusCode);
      }

      const addresses = await resolveValidatedAddresses(currentUrl.hostname, lookupDns);
      const result = await request(currentUrl, addresses[0].address, {
        timeoutMs,
        maxResponseBytes,
        signal,
      });
      lastStatusCode = result.statusCode ?? null;

      if (REDIRECT_STATUSES.has(lastStatusCode) && result.location) {
        if (redirects >= maxRedirects) {
          throw new HealthCheckError(
            "TOO_MANY_REDIRECTS",
            "Redirect limit exceeded",
            lastStatusCode,
          );
        }
        currentUrl = parseHttpUrl(new URL(result.location, currentUrl).toString());
        redirects += 1;
        continue;
      }

      const success = lastStatusCode >= 200 && lastStatusCode <= 299;
      return {
        statusCode: lastStatusCode,
        success,
        responseTime: Math.max(0, Math.round(now() - startedAt)),
        errorDetails: success
          ? null
          : REDIRECT_STATUSES.has(lastStatusCode)
            ? "Redirect response did not include a valid destination"
            : "HTTP " + lastStatusCode,
      };
    }
  } catch (error) {
    if (error?.statusCode) lastStatusCode = error.statusCode;
    return {
      statusCode: lastStatusCode,
      success: false,
      responseTime: Math.max(0, Math.round(now() - startedAt)),
      errorDetails: publicErrorMessage(error).slice(0, 500),
    };
  }
}
