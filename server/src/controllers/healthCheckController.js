import mongoose from "mongoose";
import HealthCheck from "../models/HealthCheck.js";
import MonitoredService from "../models/MonitoredService.js";

const invalidIdResponse = (res) =>
  res.status(400).json({
    success: false,
    error: { message: "Invalid service ID" },
  });

const notFoundResponse = (res) =>
  res.status(404).json({
    success: false,
    error: { message: "Service not found" },
  });

export const getServiceHistory = async (req, res) => {
  const { id } = req.params;
  if (!mongoose.Types.ObjectId.isValid(id)) {
    return invalidIdResponse(res);
  }

  const service = await MonitoredService.findById(id);
  if (!service) {
    return notFoundResponse(res);
  }

  let limit = 20;
  if (req.query.limit !== undefined) {
    const requestedLimit = Number(req.query.limit);
    if (!Number.isInteger(requestedLimit) || requestedLimit < 1) {
      return res.status(400).json({
        success: false,
        error: { message: "History limit must be a positive integer" },
      });
    }
    limit = Math.min(requestedLimit, 100);
  }

  const checks = await HealthCheck.find({ serviceId: service._id })
    .sort({ checkedAt: -1 })
    .limit(limit)
    .lean();

  return res.status(200).json({
    success: true,
    data: { serviceId: String(service._id), checks },
  });
};
