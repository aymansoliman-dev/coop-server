import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import { getProjectAccess } from "../projects/authorization.ts";

// Columns on the tasks table only. Stack lives in tasks_stacks.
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

// Only these enum fields may be cleared with null
const nullableEnumFields = ["category"];

// Postgres errors caused by bad input
const badInputCodes = ["22P02", "22007", "22008", "23502", "23514"];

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
    const hasStack = body.stack !== undefined;

    if (fields.length === 0 && !hasStack)
      return response.status(400).json({ message: "No fields to update" });

    for (const [field, values] of Object.entries(enumFields)) {
      const value = body[field];
      if (value === undefined) continue;

      const isClearing = value === null && nullableEnumFields.includes(field);
      if (!isClearing && !values.includes(value)) {
        return response.status(400).json({
          message: `Invalid ${field}. Allowed values: ${values.join(", ")}`,
        });
      }
    }

    if (
      hasStack &&
      !(
        Array.isArray(body.stack) &&
        body.stack.every((item: unknown) => typeof item === "string")
      )
    ) {
      return response
        .status(400)
        .json({ message: "stack must be an array of strings" });
    }

    const task = await pool.query(
      "SELECT project_id FROM tasks WHERE id = $1",
      [taskId],
    );
    if (task.rows.length === 0)
      return response.status(404).json({ message: "Task not found" });

    const projectId = task.rows[0].project_id;
    const access = await getProjectAccess(projectId, userId);

    if (!access)
      return response.status(404).json({ message: "Project not found" });
    if (!access.isOwner && !access.isCollaborator)
      return response.status(403).json({ message: "Forbidden" });

    // null means unassign
    if (body.assignee != null) {
      if (typeof body.assignee !== "string")
        return response
          .status(400)
          .json({ message: "Assignee must be a project member" });

      const assigneeAccess = await getProjectAccess(projectId, body.assignee);
      if (
        !assigneeAccess ||
        (!assigneeAccess.isOwner && !assigneeAccess.isCollaborator)
      )
        return response
          .status(400)
          .json({ message: "Assignee must be a project member" });
    }

    // Same cleaning as postTask: trim, drop empties, dedupe
    const stackNames: string[] = hasStack
      ? [
          ...new Set<string>(
            body.stack.map((s: string) => s.trim()).filter(Boolean),
          ),
        ]
      : [];

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      let updated;
      if (fields.length > 0) {
        // Column names come from allowedFields only, never from user input
        const setClause = fields
          .map((field, i) => `${field} = $${i + 1}`)
          .join(", ");
        const values = fields.map((field) => body[field]);

        const result = await client.query(
          `UPDATE tasks SET ${setClause} WHERE id = $${fields.length + 1} RETURNING *`,
          [...values, taskId],
        );
        updated = result.rows[0];
      } else {
        const result = await client.query("SELECT * FROM tasks WHERE id = $1", [
          taskId,
        ]);
        updated = result.rows[0];
      }

      if (!updated) {
        await client.query("ROLLBACK");
        return response.status(404).json({ message: "Task not found" });
      }

      if (hasStack) {
        await client.query("DELETE FROM tasks_stacks WHERE task_id = $1", [
          taskId,
        ]);

        if (stackNames.length > 0) {
          // Create any missing stacks, then link all of them to the task
          await client.query(
            `WITH s AS (
               INSERT INTO stacks (name)
               SELECT unnest($2::text[])
               ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
               RETURNING id
             )
             INSERT INTO tasks_stacks (task_id, stack_id)
             SELECT $1, id FROM s`,
            [taskId, stackNames],
          );
        }
      }

      await client.query("COMMIT");

      const stackResult = await pool.query(
        `SELECT s.name
         FROM tasks_stacks ts
         JOIN stacks s ON s.id = ts.stack_id
         WHERE ts.task_id = $1
         ORDER BY s.name`,
        [taskId],
      );

      return response.status(200).json({
        ...updated,
        stack: stackResult.rows.map((row) => row.name),
      });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code && badInputCodes.includes(code))
      return response.status(400).json({ message: "Invalid field value" });

    next(error);
  }
}
