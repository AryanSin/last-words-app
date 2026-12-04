import express from "express";
import { getSystemMetrics } from "../controllers/metricsController";
import { requireJobSecret } from "../middleware/operatorAuthMiddleware";
import metricsRateLimiter from "../middleware/rateLimiter/metricsRateLimiter";
import { catchAsync } from "../utils/catchAsync";

const metricsRouter = express.Router();

metricsRouter.use(metricsRateLimiter);

metricsRouter.route("/messages").get(requireJobSecret, catchAsync(getSystemMetrics));

export default metricsRouter;
