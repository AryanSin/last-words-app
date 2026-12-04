import crypto from "crypto";
import { NextFunction, Request, Response } from "express";
import { JOB_SECRET } from "../config/env";
import AppError from "../utils/AppError";

/**
 * Authenticates operator/cron callers via constant-time comparison against
 * the X-Job-Secret header (fails closed if JOB_SECRET is unconfigured).
 */
export const requireJobSecret = (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (!JOB_SECRET) {
    return next(
      new AppError("Operator job secret is not configured on this server.", 503),
    );
  }

  const provided = req.header("x-job-secret") || "";
  const expectedBuf = Buffer.from(JOB_SECRET, "utf8");
  const providedBuf = Buffer.from(provided, "utf8");

  if (
    providedBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(providedBuf, expectedBuf)
  ) {
    return next(
      new AppError("Unauthorized: missing or invalid X-Job-Secret header.", 401),
    );
  }

  req.isOperator = true;
  return next();
};
