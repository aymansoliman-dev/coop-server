import type { Request, Response, NextFunction } from "express";
import { getAuthenticatedUserId } from "../authentication.ts";
import pool from "../../db/pool.ts";

export async function getNotifications(
  request: Request,
  response: Response,
  nextFunction: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ error: "Forbidden" });

    const result = await pool.query(
      `
            SELECT n.id, n.message, n.actor, n.created_at
            FROM notifications n
            WHERE n.receiver = $1
            ORDER BY n.created_at DESC;
        `,
      [authenticatedUserId],
    );

    return response.status(200).json(result.rows);
  } catch (error) {
    nextFunction(error);
  }
}
