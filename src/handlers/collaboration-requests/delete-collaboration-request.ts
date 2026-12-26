import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function deleteCollaborationRequest(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const actorId = getAuthenticatedUserId(request);
    if (!actorId) {
      return response.status(401).json({ error: "Not authenticated" });
    }

    const requestId = request.params.requestId;

    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        requestId as string,
      )
    ) {
      return response.status(400).json({ error: "Invalid request ID" });
    }

    const isAuthenticatedUserTheOwnerOfTheProject = await pool.query(
      `SELECT EXISTS (
          SELECT 1
          FROM collaboration_requests cr
          JOIN projects p ON cr.project_id = p.id
          WHERE cr.id = $1 AND p.owner_id = $2
        ) AS is_owner`,
      [requestId, actorId],
    );

    if (!isAuthenticatedUserTheOwnerOfTheProject.rows[0].is_owner) {
      return response.status(403).json({ error: "Forbidden" });
    }

    await pool.query(
      `DELETE FROM collaboration_requests
         WHERE id = $1`,
      [requestId],
    );

    return response.status(204).end();
  } catch (error) {
    return next(error);
  }
}
