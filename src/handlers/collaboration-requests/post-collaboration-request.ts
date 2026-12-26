import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function postCollaborationRequest(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const actorId = getAuthenticatedUserId(request);
    if (!actorId) {
      return response.status(401).json({ error: "Not authenticated" });
    }

    const { projectId, targetId } = request.body;
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        targetId as string,
      )
    ) {
      return response.status(400).json({ error: "Invalid user ID" });
    }

    const isAuthenticatedUserTheOwnerOfTheProject = await pool.query(
      `SELECT EXISTS (
          SELECT 1
          FROM projects
          WHERE id = $1 AND owner_id = $2
        ) AS is_owner`,
      [projectId, actorId],
    );

    if (!isAuthenticatedUserTheOwnerOfTheProject.rows[0].is_owner) {
      return response.status(403).json({ error: "Forbidden" });
    }

    const {
      rows: [collaborationRequest],
    } = await pool.query(
      `INSERT INTO collaboration_requests (project_id, actor_id, target_id, status)
         VALUES ($1, $2, $3, 'pending')
         RETURNING id, project_id, status, created_at`,
      [projectId, actorId, targetId],
    );

    return response.status(201).json(collaborationRequest);
  } catch (error) {
    return next(error);
  }
}
