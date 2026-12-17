import mongoose from "mongoose";

const monitoredServiceSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
    },
    url: {
      type: String,
      required: true,
      trim: true,
      unique: true,
    },
    description: {
      type: String,
      default: "",
      trim: true,
    },
    status: {
      type: String,
      enum: ["unknown", "up", "down"],
      default: "unknown",
    },
    lastCheckedAt: {
      type: Date,
      default: null,
    },
    lastResponseTime: {
      type: Number,
      default: null,
      min: 0,
    },
  },
  { timestamps: true },
);

const MonitoredService = mongoose.model(
  "MonitoredService",
  monitoredServiceSchema,
);

export default MonitoredService;
