import mongoose from "mongoose";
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

export const createService = async (req, res) => {
  const service = await MonitoredService.create(req.body);
  return res.status(201).json({ success: true, data: { service } });
};

export const getServices = async (_req, res) => {
  const services = await MonitoredService.find().sort({ createdAt: -1 });
  return res.status(200).json({ success: true, data: { services } });
};

export const getService = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return invalidIdResponse(res);
  }

  const service = await MonitoredService.findById(req.params.id);
  if (!service) {
    return notFoundResponse(res);
  }

  return res.status(200).json({ success: true, data: { service } });
};

export const deleteService = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    return invalidIdResponse(res);
  }

  const service = await MonitoredService.findByIdAndDelete(req.params.id);
  if (!service) {
    return notFoundResponse(res);
  }

  return res.status(200).json({
    success: true,
    data: { deletedId: service._id },
  });
};
