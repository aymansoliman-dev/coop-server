import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function patchCollaborationRequest(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const targetId = getAuthenticatedUserId(request);
    if (!targetId) {
      return response.status(401).json({ error: "Not authenticated" });
    }

    const { requestId, status } = request.body ?? {};
    if (
      typeof requestId !== "string" ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        requestId,
      )
    ) {
      return response.status(400).json({ error: "Invalid request ID" });
    }

    if (status !== "accepted" && status !== "rejected") {
      return response.status(400).json({ error: "Invalid request status" });
    }

    const client = await pool.connect();
    let transactionStarted = false;

    try {
      await client.query("BEGIN");
      transactionStarted = true;

      const result = await client.query(
        `UPDATE collaboration_requests
         SET status = $1
         WHERE id = $2 AND target_id = $3 AND status = 'pending'
         RETURNING project_id`,
        [status, requestId, targetId],
      );

      if (result.rows.length === 0) {
        await client.query("ROLLBACK");
        transactionStarted = false;
        return response
          .status(404)
          .json({ error: "Collaboration request not found" });
      }

      if (status === "accepted") {
        await client.query(
          `INSERT INTO projects_collaborators (project_id, user_id, role)
           VALUES ($1, $2, 'collaborator')
           ON CONFLICT (project_id, user_id) DO NOTHING`,
          [result.rows[0].project_id, targetId],
        );
      }

      await client.query("COMMIT");
      transactionStarted = false;
      return response.status(204).end();
    } catch (error) {
      if (transactionStarted) {
        await client.query("ROLLBACK");
      }
      throw error;
    } finally {
      client.release();
    }
  } catch (error) {
    return next(error);
  }
}
