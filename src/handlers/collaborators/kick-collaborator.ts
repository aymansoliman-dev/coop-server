import type { Request, Response, NextFunction } from "express";
import { getAuthenticatedUserId } from "../authentication.ts";
import pool from "../../db/pool.ts";

export async function kickCollaborator(
  request: Request,
  response: Response,
  nextFunction: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId) {
      return response.status(403).json({ error: "Forbidden" });
    }

    const projectId = request.params.id;
    const collaboratorId = request.params.collaboratorId;
    if (
      Array.isArray(projectId) ||
      Array.isArray(collaboratorId) ||
      !projectId ||
      !collaboratorId
    ) {
      return response.status(400).json({ error: "Invalid project or user ID" });
    }

    const access = await pool.query(
      `
        SELECT owner_id
        FROM projects
        WHERE id = $1
      `,
      [projectId],
    );

    if (access.rows.length === 0) {
      return response.status(404).json({ error: "Project not found" });
    }

    if (access.rows[0].owner_id !== authenticatedUserId) {
      return response.status(403).json({ error: "Forbidden" });
    }

    if (collaboratorId === authenticatedUserId) {
      return response
        .status(403)
        .json({ error: "Project owners cannot remove themselves" });
    }

    const result = await pool.query(
      `
        DELETE FROM projects_collaborators AS pc
        USING projects AS p
        WHERE p.id = $1
          AND p.owner_id = $3
          AND pc.project_id = p.id
          AND pc.user_id = $2
          AND pc.role = 'collaborator'
        RETURNING pc.user_id
      `,
      [projectId, collaboratorId, authenticatedUserId],
    );

    if (!result.rowCount) {
      return response.status(404).json({ error: "Collaborator not found" });
    }

    return response.status(204).end();
  } catch (error) {
    nextFunction(error);
  }
}
