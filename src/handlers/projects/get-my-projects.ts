import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function getMyProjects(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const userId = getAuthenticatedUserId(request);
    if (!userId) return response.status(403).json({ message: "Forbidden" });

    const result = await pool.query(
      `SELECT p.id, p.name, p.logo, p.theme, p.private, p.statement,
              p.created_at,
              CASE WHEN p.owner_id = $1 THEN 'owner' ELSE pc.role::text END AS role
       FROM projects p
       LEFT JOIN projects_collaborators pc
              ON pc.project_id = p.id AND pc.user_id = $1
       WHERE p.owner_id = $1 OR pc.user_id = $1
       ORDER BY p.created_at ASC`,
      [userId],
    );

    return response.status(200).json(result.rows);
  } catch (error) {
    next(error);
  }
}
