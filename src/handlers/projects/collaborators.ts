import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getProjectAccess } from "./authorization.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function getProjectCollaborators(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ error: "Forbidden" });

    const projectIdParam = request.params.id;
    if (Array.isArray(projectIdParam)) {
      return response.status(400).json({ error: "Invalid project ID" });
    }

    const projectId = projectIdParam;
    const access = await getProjectAccess(projectId, authenticatedUserId);
    if (!access)
      return response.status(404).json({ error: "Project not found" });
    if (!access.isOwner && !access.isCollaborator) {
      return response.status(403).json({ error: "Forbidden" });
    }

    const result = await pool.query(
      `
            SELECT u.id, u.name, u.role as user_role, u.username, u.avatar, u.country, u.score, pc.role as project_role
            FROM projects_collaborators pc
            JOIN users u ON u.id = pc.user_id
            WHERE pc.project_id = $1
            ORDER BY CASE WHEN pc.role = 'owner' THEN 0 ELSE 1 END, u.name;
        `,
      [projectId],
    );

    return response.status(200).json(result.rows);
  } catch (error) {
    next(error);
  }
}
