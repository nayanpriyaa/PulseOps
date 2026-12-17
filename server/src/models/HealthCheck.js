import mongoose from "mongoose";

const healthCheckSchema = new mongoose.Schema(
  {
    serviceId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "MonitoredService",
      required: true,
    },
    checkedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    statusCode: {
      type: Number,
      default: null,
      min: 100,
      max: 599,
    },
    success: {
      type: Boolean,
      required: true,
    },
    responseTime: {
      type: Number,
      required: true,
      min: 0,
    },
    errorDetails: {
      type: String,
      default: null,
      maxlength: 500,
      trim: true,
    },
  },
  { timestamps: true },
);

healthCheckSchema.index({ serviceId: 1, checkedAt: -1 });

const HealthCheck = mongoose.model("HealthCheck", healthCheckSchema);

export default HealthCheck;
