import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function getSentCollaborationRequests(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const actorId = getAuthenticatedUserId(request);
    if (!actorId) {
      return response.status(401).json({ error: "Not authenticated" });
    }

    const targetId = request.params.targetId;
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        targetId as string,
      )
    ) {
      return response.status(400).json({ error: "Invalid user ID" });
    }

    const result = await pool.query(
      `SELECT id, project_id, status, created_at
         FROM collaboration_requests
         WHERE actor_id = $1 AND target_id = $2
         ORDER BY created_at DESC`,
      [actorId, targetId],
    );

    return response.status(200).json(result.rows);
  } catch (error) {
    return next(error);
  }
}
