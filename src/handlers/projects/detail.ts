import type { Request, Response, NextFunction } from "express";
import { getAuthenticatedUserId } from "../authentication.ts";
import { getProjectAccess } from "./authorization.ts";
import pool from "../../db/pool.ts";

export async function getProject(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const authenticatedUserId = getAuthenticatedUserId(request);
    if (!authenticatedUserId)
      return response.status(403).json({ error: "Forbidden" });

    const projectIdParam = request.params.id;
    if (Array.isArray(projectIdParam)) {
      return response.status(400).json({ error: "Invalid project ID" });
    }

    const access = await getProjectAccess(projectIdParam, authenticatedUserId);
    if (!access)
      return response.status(404).json({ error: "Project not found" });

    const canViewProject =
      access.project.public || access.isOwner || access.isCollaborator;
    if (!canViewProject && !access.isPendingInvite) {
      return response.status(403).json({ error: "Forbidden" });
    }

    const ownerResult = await pool.query(
      `
            SELECT u.id, u.name, u.country, pc.role, u.avatar
            FROM projects_collaborators pc
            JOIN users u ON u.id = pc.user_id
            WHERE pc.project_id = $1 AND pc.role = 'owner'
        `,
      [projectIdParam],
    );
    const owner = ownerResult.rows[0];
    if (!owner) throw new Error("Project owner not found");

    if (canViewProject) {
      const project = access.isPendingInvite
        ? {
            ...access.project,
            owner,
            collaboration_request_id: access.collaborationRequestId,
          }
        : { ...access.project, owner };
      return response.status(200).json(project);
    }

    if (access.isPendingInvite) {
      return response.status(200).json({
        id: access.project.id,
        name: access.project.name,
        logo: access.project.logo,
        statement: access.project.statement,
        owner,
        is_owner: false,
        is_collaborator: false,
        is_pending_invite: true,
        collaboration_request_id: access.collaborationRequestId,
      });
    }

    return response.status(403).json({ error: "Forbidden" });
  } catch (error) {
    next(error);
  }
}
