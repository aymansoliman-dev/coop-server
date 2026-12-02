import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import {
  processImage,
  randomThemeColor,
} from "../../services/image.service.ts";

export async function createProject(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ error: "Forbidden" });

    const { name, privacy } = request.body;
    if (
      !name?.trim() ||
      !["public", "private"].includes((privacy ?? "").toLowerCase())
    ) {
      return response.status(400).json({ error: "Invalid request body" });
    }

    const { url: logoUrl, theme } = request.file
      ? await processImage(request.file, "logo")
      : { url: null, theme: randomThemeColor() };

    const { statement } = request.body;

    const result = await pool.query(
      "INSERT INTO projects (name, statement, private, logo, theme, owner_id) VALUES ($1, $2, $3, $4, $5, $6) RETURNING *",
      [
        name,
        statement,
        privacy.toLowerCase() === "private",
        logoUrl,
        theme,
        authenticatedUserId,
      ],
    );

    const { id, owner_id } = result.rows[0];

    if (id)
      await pool.query(
        `
      INSERT INTO projects_collaborators (project_id, user_id, role) VALUES ($1, $2, $3);
    `,
        [id, owner_id, "owner"],
      );

    return response.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
}
