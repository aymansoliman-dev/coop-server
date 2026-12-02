import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import { getProjectAccess } from "./authorization.ts";

export async function getProjectTasks(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ message: "Forbidden" });

    const projectIdParam = request.params.id;
    if (Array.isArray(projectIdParam)) {
      return response.status(400).json({ message: "Invalid project ID" });
    }

    const projectId = projectIdParam;
    const access = await getProjectAccess(projectId, authenticatedUserId);
    if (!access)
      return response.status(404).json({ message: "Project not found" });
    if (access.project.private && !access.isOwner && !access.isCollaborator) {
      return response.status(403).json({ message: "Forbidden" });
    }

    const result = access.isOwner
      ? await pool.query("SELECT * FROM tasks WHERE project_id = $1", [
          projectId,
        ])
      : // else if isCollaborator, fetch assigned tasks
        await pool.query(
          "SELECT * FROM tasks WHERE project_id = $1 AND assignee = $2",
          [projectId, authenticatedUserId],
        );

    return response.status(200).json(result.rows);
  } catch (error) {
    next(error);
  }
}
