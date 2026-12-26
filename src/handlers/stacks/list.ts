import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function getStacks(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ error: "Forbidden" });

    const result = await pool.query(`
            SELECT id, name
            FROM stacks
            ORDER BY name
        `);

    return response.status(200).json(result.rows);
  } catch (error) {
    next(error);
  }
}
