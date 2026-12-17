import { beforeEach, describe, expect, jest, test } from "@jest/globals";
import request from "supertest";

jest.unstable_mockModule("../src/models/MonitoredService.js", () => ({
  default: {
    create: jest.fn(),
    find: jest.fn(),
    findById: jest.fn(),
    findByIdAndDelete: jest.fn(),
  },
}));

const [{ default: app }, { default: MonitoredService }] = await Promise.all([
  import("../src/app.js"),
  import("../src/models/MonitoredService.js"),
]);

const serviceId = "64b000000000000000000001";
const service = {
  _id: serviceId,
  name: "Public API",
  url: "https://api.example.com",
  description: "Production API",
  status: "unknown",
};

beforeEach(() => {
  jest.clearAllMocks();
});

describe("Service Registry API", () => {
  test("registers an HTTP(S) service and returns it", async () => {
    MonitoredService.create.mockResolvedValue(service);

    const response = await request(app)
      .post("/api/services")
      .send({ name: "Public API", url: "https://api.example.com" });

    expect(response.status).toBe(201);
    expect(response.body).toEqual({ success: true, data: { service } });
    expect(MonitoredService.create).toHaveBeenCalledWith({
      name: "Public API",
      url: "https://api.example.com",
      description: "",
    });
  });

  test("rejects URLs that do not use HTTP or HTTPS", async () => {
    const response = await request(app)
      .post("/api/services")
      .send({ name: "Local file", url: "file:///tmp/status" });

    expect(response.status).toBe(400);
    expect(response.body.success).toBe(false);
    expect(response.body.error.details[0].path).toBe("url");
    expect(MonitoredService.create).not.toHaveBeenCalled();
  });

  test("rejects empty names and fields controlled by the server", async () => {
    const response = await request(app)
      .post("/api/services")
      .send({ name: " ", url: "https://api.example.com", status: "up" });

    expect(response.status).toBe(400);
    expect(response.body.error.message).toBe("Request validation failed");
    expect(MonitoredService.create).not.toHaveBeenCalled();
  });

  test("returns all registered services", async () => {
    const query = { sort: jest.fn().mockResolvedValue([service]) };
    MonitoredService.find.mockReturnValue(query);

    const response = await request(app).get("/api/services");

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { services: [service] } });
    expect(query.sort).toHaveBeenCalledWith({ createdAt: -1 });
  });

  test("returns one service by ID", async () => {
    MonitoredService.findById.mockResolvedValue(service);

    const response = await request(app).get(`/api/services/${serviceId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { service } });
  });

  test("returns 400 for a malformed ID and 404 for an unknown service", async () => {
    const invalidId = await request(app).get("/api/services/not-an-id");
    MonitoredService.findById.mockResolvedValue(null);
    const missing = await request(app).get(`/api/services/${serviceId}`);

    expect(invalidId.status).toBe(400);
    expect(invalidId.body.error.message).toBe("Invalid service ID");
    expect(missing.status).toBe(404);
    expect(missing.body.error.message).toBe("Service not found");
    expect(MonitoredService.findById).toHaveBeenCalledTimes(1);
  });

  test("deletes a service and returns its ID", async () => {
    MonitoredService.findByIdAndDelete.mockResolvedValue(service);

    const response = await request(app).delete(`/api/services/${serviceId}`);

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ success: true, data: { deletedId: serviceId } });
  });

  test("returns 409 when MongoDB reports a duplicate service URL", async () => {
    MonitoredService.create.mockRejectedValue({ code: 11000 });

    const response = await request(app)
      .post("/api/services")
      .send({ name: "Public API", url: "https://api.example.com" });

    expect(response.status).toBe(409);
    expect(response.body).toEqual({
      success: false,
      error: { message: "A service with this URL already exists" },
    });
  });
});
