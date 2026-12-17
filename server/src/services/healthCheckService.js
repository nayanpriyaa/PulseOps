import HealthCheck from "../models/HealthCheck.js";
import MonitoredService from "../models/MonitoredService.js";
import { safeHttpCheck } from "./safeHttpCheck.js";

const CHECK_ERROR_DETAILS = "Health check failed unexpectedly";

function normalizeResult(result) {
  const statusCode = Number.isInteger(result?.statusCode)
    && result.statusCode >= 100
    && result.statusCode <= 599
    ? result.statusCode
    : null;
  const responseTime = Number.isFinite(result?.responseTime)
    ? Math.max(0, Math.round(result.responseTime))
    : 0;
  const success = result?.success === true;

  return {
    statusCode,
    success,
    responseTime,
    errorDetails: success
      ? null
      : String(result?.errorDetails || "Health check failed").slice(0, 500),
  };
}

export async function runHealthCheck(
  service,
  { signal, checker = safeHttpCheck, now = () => new Date() } = {},
) {
  let result;
  try {
    result = await checker(service.url, { signal });
  } catch {
    result = {
      success: false,
      statusCode: null,
      responseTime: 0,
      errorDetails: CHECK_ERROR_DETAILS,
    };
  }

  const checkedAt = now();
  const check = {
    serviceId: service._id,
    checkedAt,
    ...normalizeResult(result),
  };

  const savedCheck = await HealthCheck.create(check);
  const updatedService = await MonitoredService.findByIdAndUpdate(
    service._id,
    {
      status: check.success ? "up" : "down",
      lastCheckedAt: checkedAt,
      lastResponseTime: check.responseTime,
    },
    { new: true, runValidators: true },
  );

  return { check: savedCheck, service: updatedService };
}
