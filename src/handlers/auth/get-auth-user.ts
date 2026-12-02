import type { Response, Request, NextFunction } from "express";
import { clearAuthCookie } from "../../utils/cookie.ts";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import { selectAuthUser } from "./user-query.ts";

export async function getAuthUser(request: Request, response: Response, next: NextFunction) {
    try {
      const userId = getAuthenticatedUserId(request);
      if (!userId)
        return response.status(401).json({ message: "Not authenticated" });

      const user = await selectAuthUser(pool, userId);
      if (!user) {
        clearAuthCookie(response); // token was valid, but the user is gone
        return response.status(401).json({ message: "User not found" });
      }

      response.status(200).json(user);
    } catch (error) {
      next(error);
    }
  }
