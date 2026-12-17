import { Router } from "express";
import {
  createService,
  deleteService,
  getService,
  getServices,
} from "../controllers/serviceController.js";
import validateRequest from "../middleware/validateRequest.js";
import { createServiceSchema } from "../validators/serviceValidator.js";

const router = Router();

router.post("/", validateRequest(createServiceSchema), createService);
router.get("/", getServices);
router.get("/:id", getService);
router.delete("/:id", deleteService);

export default router;
