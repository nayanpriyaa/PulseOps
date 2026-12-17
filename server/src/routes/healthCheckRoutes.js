import { Router } from "express";
import { getServiceHistory } from "../controllers/healthCheckController.js";

const router = Router();

router.get("/:id/history", getServiceHistory);

export default router;
