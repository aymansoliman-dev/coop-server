import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";

declare global {
  namespace Express {
    interface Request {
      user?: { id: string };
    }
  }
}

export function authenticateToken(
  req: Request,
  res: Response,
  next: NextFunction,
) {
  const jwtSecret = process.env.JWT_SECRET;
  if (!jwtSecret) {
    return res
      .status(500)
      .json({ message: "Server authentication is misconfigured" });
  }

  const token = req.cookies?.token;
  if (typeof token !== "string" || token.length === 0) {
    return res.status(401).json({ message: "Not authenticated" });
  }

  try {
    const payload = jwt.verify(token, jwtSecret);

    if (
      typeof payload !== "object" ||
      payload === null ||
      typeof payload.userId !== "string" ||
      payload.userId.length === 0
    ) {
      return res.status(401).json({ message: "Invalid token" });
    }

    req.user = { id: payload.userId };
    return next();
  } catch {
    return res.status(401).json({ message: "Invalid or expired token" });
  }
}

export function getAuthenticatedUserId(request: Request): string | undefined {
  return request.user?.id;
}
