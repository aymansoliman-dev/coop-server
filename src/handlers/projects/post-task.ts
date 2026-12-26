import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import { getProjectAccess } from "./authorization.ts";

export async function postTask(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);

    if (!authenticatedUserId) {
      return response.status(403).json({ error: "Forbidden" });
    }

    const projectId = request.params.id;
    if (Array.isArray(projectId)) {
      return response.status(400).json({ error: "Invalid project ID" });
    }

    const projectAccess = await getProjectAccess(
      projectId,
      authenticatedUserId,
    );
    if (!projectAccess) {
      return response.status(404).json({ error: "Project not found" });
    }
    if (!projectAccess.isOwner) {
      return response.status(403).json({ error: "Forbidden" });
    }

    const { title, description, priority, stack, assignee, due_date } =
      request.body;

    // Validate required fields
    if (
      typeof title !== "string" ||
      !title.trim() ||
      typeof priority !== "string" ||
      !["lowest", "low", "medium", "high", "highest"].includes(
        priority.toLowerCase(),
      )
    ) {
      console.error("Task validation failed:", {
        titleValid: typeof title === "string" && !!title.trim(),
        priorityValid:
          typeof priority === "string" &&
          ["lowest", "low", "medium", "high", "highest"].includes(
            priority.toLowerCase(),
          ),
      });

      return response.status(400).json({ error: "Invalid request body" });
    }

    // Validate due_date (PostgreSQL DATE: YYYY-MM-DD)
    if (due_date != null) {
      if (
        typeof due_date !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(due_date) ||
        Number.isNaN(Date.parse(`${due_date}T00:00:00Z`)) ||
        new Date(`${due_date}T00:00:00Z`).toISOString().slice(0, 10) !==
          due_date
      ) {
        console.error("Invalid due_date:", due_date);

        return response.status(400).json({
          error: "Invalid due_date. Expected YYYY-MM-DD",
        });
      }
    }

    if (assignee != null) {
      if (typeof assignee !== "string") {
        return response
          .status(400)
          .json({ error: "Assignee must be a project member" });
      }

      const assigneeAccess = await getProjectAccess(projectId, assignee);
      if (
        !assigneeAccess ||
        (!assigneeAccess.isOwner && !assigneeAccess.isCollaborator)
      ) {
        return response
          .status(400)
          .json({ error: "Assignee must be a project member" });
      }
    }

    // Clean and deduplicate stack names
    const stackNames: string[] = Array.isArray(stack)
      ? [
          ...new Set(
            stack
              .filter((s): s is string => typeof s === "string")
              .map((s) => s.trim())
              .filter(Boolean),
          ),
        ]
      : [];

    const client = await pool.connect();

    try {
      await client.query("BEGIN");

      // Insert task
      const {
        rows: [task],
      } = await client.query(
        `INSERT INTO tasks (
           title,
           description,
           priority,
           assignee,
           due_date,
           project_id
         )
         VALUES ($1, $2, $3, $4, $5, $6)
         RETURNING *`,
        [
          title.trim(),
          description ?? null,
          priority.toLowerCase(),
          assignee,
          due_date ?? null,
          projectId,
        ],
      );

      // Insert missing stacks and link them to the task
      if (stackNames.length > 0) {
        await client.query(
          `WITH s AS (
             INSERT INTO stacks (name)
             SELECT unnest($2::text[])
             ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
             RETURNING id
           )
           INSERT INTO tasks_stacks (task_id, stack_id)
           SELECT $1, id FROM s`,
          [task.id, stackNames],
        );
      }

      await client.query("COMMIT");

      return response.status(201).json({ ...task, stack: stackNames });
    } catch (error) {
      await client.query("ROLLBACK");
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    next(error);
  }
}
