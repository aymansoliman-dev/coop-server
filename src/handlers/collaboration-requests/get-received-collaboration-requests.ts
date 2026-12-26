import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

export async function getReceivedCollaborationRequests(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const targetId = getAuthenticatedUserId(request);
    if (!targetId) {
      return response.status(401).json({ error: "Not authenticated" });
    }

    const result = await pool.query(
      `SELECT cr.id, cr.project_id, cr.actor_id, cr.target_id, cr.status, cr.created_at,
              p.name AS project_name, p.logo AS project_logo,
              p.statement AS project_statement,
              u.id AS owner_id, u.name AS owner_name, u.avatar AS owner_avatar,
              u.bio AS owner_bio, u.country AS owner_country, u.role AS owner_role
       FROM collaboration_requests cr
       JOIN projects p ON p.id = cr.project_id
       JOIN users u ON u.id = p.owner_id
       WHERE cr.target_id = $1 AND cr.status = 'pending'
       ORDER BY cr.created_at DESC`,
      [targetId],
    );

    return response.status(200).json(result.rows);
  } catch (error) {
    return next(error);
  }
}
