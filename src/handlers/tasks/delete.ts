import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import { getProjectAccess } from "../projects/authorization.ts";

export async function deleteTask(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ error: "Forbidden" });

    const taskId = request.params.taskId;
    if (!taskId)
      return response
        .status(400)
        .json({ error: "Bad request! Missing task ID" });

    const task = await pool.query(
      "SELECT project_id FROM tasks WHERE id = $1",
      [taskId],
    );

    if (task.rows.length === 0) {
      return response
        .status(404)
        .json({
          error: "Task not found or you do not have permission to delete it",
        });
    }

    const projectId = task.rows[0].project_id;
    const access = await getProjectAccess(projectId, authenticatedUserId);
    if (!access)
      return response.status(404).json({ error: "Project not found" });
    if (!access.isOwner) {
      return response.status(403).json({ error: "Forbidden" });
    }

    const result = await pool.query(
      "DELETE FROM tasks WHERE id = $1 AND project_id = $2",
      [taskId, projectId],
    );

    if (result.rowCount === 0) {
      return response
        .status(404)
        .json({
          error: "Task not found or you do not have permission to delete it",
        });
    }

    return response.status(204).end();
  } catch (error) {
    next(error);
  }
}
