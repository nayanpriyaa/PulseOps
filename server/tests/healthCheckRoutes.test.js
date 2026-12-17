import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../src/models/MonitoredService.js", () => ({
  default: { findById: jest.fn() },
}));
jest.unstable_mockModule("../src/models/HealthCheck.js", () => ({
  default: { find: jest.fn() },
}));

const [
  { default: app },
  { default: MonitoredService },
  { default: HealthCheck },
] = await Promise.all([
  import("../src/app.js"),
  import("../src/models/MonitoredService.js"),
  import("../src/models/HealthCheck.js"),
]);

const serviceId = "64b000000000000000000001";
const service = { _id: serviceId };

function historyQuery(records = []) {
  const query = {
    sort: jest.fn(),
    limit: jest.fn(),
    lean: jest.fn().mockResolvedValue(records),
  };
  query.sort.mockReturnValue(query);
  query.limit.mockReturnValue(query);
  return query;
}

beforeEach(() => jest.clearAllMocks());

describe("service history API", () => {
  test("uses a default limit of 20 and returns newest-first history", async () => {
    const records = [{ success: true }, { success: false }];
    const query = historyQuery(records);
    MonitoredService.findById.mockResolvedValue(service);
    HealthCheck.find.mockReturnValue(query);

    const response = await request(app).get(`/api/services/${serviceId}/history`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      success: true,
      data: { serviceId, checks: records },
    });
    expect(query.sort).toHaveBeenCalledWith({ checkedAt: -1 });
    expect(query.limit).toHaveBeenCalledWith(20);
  });

  test("caps the requested history size at 100", async () => {
    const query = historyQuery();
    MonitoredService.findById.mockResolvedValue(service);
    HealthCheck.find.mockReturnValue(query);

    const response = await request(app)
      .get(`/api/services/${serviceId}/history?limit=500`);

    expect(response.status).toBe(200);
    expect(query.limit).toHaveBeenCalledWith(100);
  });

  test("returns the standard errors for invalid and missing services", async () => {
    const invalid = await request(app).get("/api/services/not-an-id/history");
    MonitoredService.findById.mockResolvedValue(null);
    const missing = await request(app).get(`/api/services/${serviceId}/history`);

    expect(invalid.status).toBe(400);
    expect(invalid.body).toEqual({
      success: false,
      error: { message: "Invalid service ID" },
    });
    expect(missing.status).toBe(404);
    expect(missing.body).toEqual({
      success: false,
      error: { message: "Service not found" },
    });
  });

  test("rejects non-positive or non-integer limits", async () => {
    MonitoredService.findById.mockResolvedValue(service);

    const response = await request(app)
      .get(`/api/services/${serviceId}/history?limit=1.5`);

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("History limit must be a positive integer");
    expect(HealthCheck.find).not.toHaveBeenCalled();
  });
});
