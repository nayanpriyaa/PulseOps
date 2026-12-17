import { ZodError } from "zod";

const errorHandler = (error, _req, res, _next) => {
  if (error instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: {
        message: "Request validation failed",
        details: error.issues.map(({ path, message }) => ({
          path: path.join("."),
          message,
        })),
      },
    });
  }

  if (error?.code === 11000) {
    return res.status(409).json({
      success: false,
      error: { message: "A service with this URL already exists" },
    });
  }

  console.error("Request failed:", error.message);
  return res.status(500).json({
    success: false,
    error: { message: "Internal server error" },
  });
};

export default errorHandler;
