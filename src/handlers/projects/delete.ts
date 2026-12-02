import type { Request, Response, NextFunction } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import { deleteImage } from "../../services/image.service.ts";

export async function deleteProject(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ message: "Forbidden" });

    const projectId = request.params.id;
    if (!projectId)
      return response
        .status(400)
        .json({ message: "Bad request! Missing project ID" });

    const result = await pool.query(
      "DELETE FROM projects WHERE id = $1 AND owner_id = $2 RETURNING logo",
      [projectId, authenticatedUserId],
    );
    if (result.rowCount === 0) {
      return response.status(404).json({
        message: "Project not found or you do not have permission to delete it",
      });
    }

    await deleteImage(result.rows[0].logo);

    return response
      .status(200)
      .json({ message: "Project deleted successfully" });
  } catch (error) {
    next(error);
  }
}
