
import express from "express";
import cors from "cors";
import serviceRoutes from "./routes/serviceRoutes.js";
import healthCheckRoutes from "./routes/healthCheckRoutes.js";
import errorHandler from "./middleware/errorHandler.js";

const app = express();

app.use(cors());
app.use(express.json());

app.get("/", (req, res) => {
  res.status(200).json({
    success: true,
    message: "Welcome to PulseOps API"
  });
});

app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    service: "PulseOps API",
    status: "healthy",
    timestamp: new Date().toISOString()
  });
});

app.use("/api/services", serviceRoutes);
app.use("/api/services", healthCheckRoutes);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: { message: "Route not found" },
  });
});

app.use(errorHandler);

export default app;
