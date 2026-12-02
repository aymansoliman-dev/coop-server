import type { Response, Request, NextFunction } from "express";
import { clearAuthCookie } from "../../utils/cookie.ts";

export async function logout(request: Request, response: Response, next: NextFunction) {
  try {
    clearAuthCookie(response);
    response.json({ ok: true });
  } catch (error) {
    next(error);
  }
}
