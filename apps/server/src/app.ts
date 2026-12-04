import cors from "cors";
import express, { Request, Response } from "express";
import { CORS_ORIGIN } from "./config/env";
import swaggerRouter from "./docs/swagger";
import { authenticateToken } from "./middleware/authMiddleware";
import {
  globalErrorHandler,
  prismaErrorHandler,
} from "./middleware/errorMiddleware";
import { requireJobSecret } from "./middleware/operatorAuthMiddleware";
import globalRateLimiter from "./middleware/rateLimiter/globalRateLimiter";
import { addRequestTime } from "./middleware/requestBodyModificationMiddleWare";
import authRouter from "./routes/authRouter";
import jobRouter from "./routes/jobRouter";
import messageRouter from "./routes/messageRouter";
import metricsRouter from "./routes/metricRouter";
import userRouter from "./routes/userRouter";
import { catchAsync } from "./utils/catchAsync";
import { httpLogger } from "./utils/logger";

const app = express();

// Trust first reverse proxy hop when computing req.ip for IP rate limiters
app.set("trust proxy", 1);

const allowedOrigins = CORS_ORIGIN.split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.use(
  cors(
    allowedOrigins.length > 0
      ? { origin: allowedOrigins }
      : process.env.NODE_ENV === "production"
        ? { origin: false }
        : undefined,
  ),
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(httpLogger);
app.use(addRequestTime);
app.use(globalRateLimiter);

if (process.env.NODE_ENV !== "production" || process.env.ENABLE_SWAGGER === "true") {
  app.use("/docs", swaggerRouter);
}

app.get("/", (req: Request, res: Response) => {
  res.json({
    name: "Last Words API",
    status: "healthy",
    timestamp: new Date().toISOString(),
  });
});

app.get("/health", (req: Request, res: Response) => {
  res.json({ status: "healthy", uptime: process.uptime() });
});

app.use("/jobs", requireJobSecret, jobRouter);
app.use("/auth", authRouter);

app.use(catchAsync(authenticateToken));

app.use("/metrics", metricsRouter);
app.use("/users", userRouter);
app.use("/messages", messageRouter);

app.use(prismaErrorHandler, globalErrorHandler);

export default app;
