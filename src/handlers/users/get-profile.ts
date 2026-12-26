import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function getProfile(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const viewerId = getAuthenticatedUserId(request);
    if (!viewerId) return response.status(403).json({ error: "Forbidden" });

    const targetId: string = request.params.id as string;
    if (!targetId || !UUID_RE.test(targetId)) {
      return response.status(400).json({ error: "Invalid user id" });
    }

    const isMe = targetId === viewerId;

    const userResult = await pool.query(
      `SELECT id, name, username, role, country, avatar, bio, score, private,
              profile_theme, created_at,
              CASE WHEN id = $2 THEN email END AS email
       FROM users
       WHERE id = $1`,
      [targetId, viewerId],
    );

    const user = userResult.rows[0];
    if (!user) return response.status(404).json({ error: "User not found" });

    if (!isMe && user.private) {
      return response.json({
        id: user.id,
        name: user.name,
        username: user.username,
        avatar: user.avatar,
        country: user.country,
        role: user.role,
        private: true,
      });
    }

    const [stacks, links, rating, projects, tasksCompleted] = await Promise.all(
      [
        pool.query(
          `SELECT s.id, s.name
           FROM users_stacks us
           JOIN stacks s ON s.id = us.stack_id
           WHERE us.user_id = $1
           ORDER BY s.name`,
          [targetId],
        ),
        pool.query(
          `SELECT platform, url FROM user_social_links WHERE user_id = $1`,
          [targetId],
        ),
        pool.query(
          `SELECT COALESCE(TO_CHAR(AVG(rate), 'FM999999990.0'), '0.0') AS average,
                  COUNT(*)::int AS count
           FROM ratings
           WHERE ratee_id = $1`,
          [targetId],
        ),
        pool.query(
          `SELECT p.id, p.name, p.logo, p.theme, p.private, p.statement,
                  p.created_at,
                  COALESCE(pc.role, 'owner') AS role,
                  (SELECT COUNT(*)::int FROM project_stars ps WHERE ps.project_id = p.id) AS stars
           FROM projects p
           LEFT JOIN projects_collaborators pc
                  ON pc.project_id = p.id AND pc.user_id = $1
           WHERE (p.owner_id = $1 OR pc.user_id IS NOT NULL)
             AND (
               p.private = false
               OR p.owner_id = $2
               OR EXISTS (
                 SELECT 1 FROM projects_collaborators v
                 WHERE v.project_id = p.id AND v.user_id = $2
               )
             )
           ORDER BY p.created_at ASC`,
          [targetId, viewerId],
        ),
        pool.query(
          `SELECT COUNT(*)::int AS count
           FROM tasks
           WHERE assignee = $1 AND status = 'done'`,
          [targetId],
        ),
      ],
    );

    return response.json({
      ...user,
      isMe,
      stacks: stacks.rows,
      socialLinks: links.rows,
      rating: rating.rows[0],
      projects: projects.rows,
      tasksCompleted: tasksCompleted.rows[0].count,
    });
  } catch (error) {
    next(error);
  }
}
