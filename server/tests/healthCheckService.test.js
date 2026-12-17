import { beforeEach, describe, expect, jest, test } from "@jest/globals";

jest.unstable_mockModule("../src/models/HealthCheck.js", () => ({
  default: { create: jest.fn() },
}));
jest.unstable_mockModule("../src/models/MonitoredService.js", () => ({
  default: { findByIdAndUpdate: jest.fn() },
}));
jest.unstable_mockModule("../src/services/safeHttpCheck.js", () => ({
  safeHttpCheck: jest.fn(),
}));

const [
  { default: HealthCheck },
  { default: MonitoredService },
  { safeHttpCheck },
  { runHealthCheck },
] = await Promise.all([
  import("../src/models/HealthCheck.js"),
  import("../src/models/MonitoredService.js"),
  import("../src/services/safeHttpCheck.js"),
  import("../src/services/healthCheckService.js"),
]);

const service = { _id: "64b000000000000000000001", url: "https://api.example.com" };
const checkedAt = new Date("2026-01-02T03:04:05.000Z");

beforeEach(() => {
  jest.clearAllMocks();
  HealthCheck.create.mockImplementation(async (record) => record);
  MonitoredService.findByIdAndUpdate.mockResolvedValue({ ...service, status: "up" });
});

describe("runHealthCheck", () => {
  test("persists successful metadata and updates the monitored service", async () => {
    safeHttpCheck.mockResolvedValue({
      statusCode: 204,
      success: true,
      responseTime: 12.4,
      errorDetails: null,
    });

    const result = await runHealthCheck(service, { now: () => checkedAt });

    expect(HealthCheck.create).toHaveBeenCalledWith({
      serviceId: service._id,
      checkedAt,
      statusCode: 204,
      success: true,
      responseTime: 12,
      errorDetails: null,
    });
    expect(MonitoredService.findByIdAndUpdate).toHaveBeenCalledWith(
      service._id,
      { status: "up", lastCheckedAt: checkedAt, lastResponseTime: 12 },
      { new: true, runValidators: true },
    );
    expect(result.check).not.toHaveProperty("responseBody");
  });

  test("records failed checks and marks the service down", async () => {
    safeHttpCheck.mockResolvedValue({
      statusCode: 503,
      success: false,
      responseTime: 37,
      errorDetails: "HTTP 503",
    });

    await runHealthCheck(service, { now: () => checkedAt });

    expect(HealthCheck.create).toHaveBeenCalledWith(expect.objectContaining({
      statusCode: 503,
      success: false,
      errorDetails: "HTTP 503",
    }));
    expect(MonitoredService.findByIdAndUpdate).toHaveBeenCalledWith(
      service._id,
      { status: "down", lastCheckedAt: checkedAt, lastResponseTime: 37 },
      { new: true, runValidators: true },
    );
  });

  test("stores an unexpected checker failure as a failed check", async () => {
    safeHttpCheck.mockRejectedValue(new Error("secret internal detail"));

    await runHealthCheck(service, { now: () => checkedAt });

    expect(HealthCheck.create).toHaveBeenCalledWith(expect.objectContaining({
      success: false,
      errorDetails: "Health check failed unexpectedly",
    }));
  });
});
