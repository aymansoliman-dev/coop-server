import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

const allowedFields = [
  "title",
  "description",
  "priority",
  "status",
  "category",
  "due_date",
  "assignee",
] as const;

const enumFields: Record<string, readonly string[]> = {
  priority: ["lowest", "low", "medium", "high", "highest"],
  status: ["backlog", "pending", "in progress", "in review", "done"],
  category: [
    "Frontend",
    "UI/UX",
    "Backend",
    "DevOps",
    "Design",
    "CI/CD",
    "Security",
    "other",
  ],
};

// Postgres errors caused by bad input
const badInputCodes = ["22P02", "22007", "22008", "23502", "23514"];

async function isProjectMember(projectId: string, userId: string) {
  const result = await pool.query(
    "SELECT 1 FROM projects_collaborators WHERE project_id = $1 AND user_id = $2",
    [projectId, userId],
  );
  return result.rows.length > 0;
}

export async function updateTask(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) return response.status(401).json({ message: "Unauthorized" });

    const { taskId } = request.params;
    if (!taskId)
      return response.status(400).json({ message: "Missing task ID" });

    const body = request.body ?? {};
    const fields = allowedFields.filter((field) => body[field] !== undefined);
    if (fields.length === 0)
      return response.status(400).json({ message: "No fields to update" });

    for (const [field, values] of Object.entries(enumFields)) {
      if (body[field] !== undefined && !values.includes(body[field])) {
        return response.status(400).json({
          message: `Invalid ${field}. Allowed values: ${values.join(", ")}`,
        });
      }
    }

    const task = await pool.query(
      "SELECT project_id FROM tasks WHERE id = $1",
      [taskId],
    );
    if (task.rows.length === 0)
      return response.status(404).json({ message: "Task not found" });

    const projectId = task.rows[0].project_id;

    if (!(await isProjectMember(projectId, userId)))
      return response.status(403).json({ message: "Forbidden" });

    // null means unassign
    if (
      body.assignee != null &&
      !(await isProjectMember(projectId, body.assignee))
    )
      return response
        .status(400)
        .json({ message: "Assignee must be a project member" });

    // Column names come from allowedFields only, never from user input
    const setClause = fields
      .map((field, i) => `${field} = $${i + 1}`)
      .join(", ");
    const values = fields.map((field) => body[field]);

    const result = await pool.query(
      `UPDATE tasks SET ${setClause} WHERE id = $${fields.length + 1} RETURNING *`,
      [...values, taskId],
    );

    if (result.rows.length === 0)
      return response.status(404).json({ message: "Task not found" });

    return response.status(200).json(result.rows[0]);
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code && badInputCodes.includes(code))
      return response.status(400).json({ message: "Invalid field value" });

    next(error);
  }
}
