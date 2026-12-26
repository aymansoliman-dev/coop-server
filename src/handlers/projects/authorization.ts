import pool from "../../db/pool.ts";

export async function getProjectAccess(projectId: string, userId: string) {
  const result = await pool.query(
    `
		SELECT
			p.*,
			(NOT p.private) AS public,
			(p.owner_id = $2) AS is_owner,
			EXISTS (
				SELECT 1
				FROM projects_collaborators pc
				WHERE pc.project_id = p.id AND pc.user_id = $2
			) AS is_collaborator,
			(
				SELECT cr.id
				FROM collaboration_requests cr
				WHERE cr.project_id = p.id
					AND cr.actor_id = p.owner_id
					AND cr.target_id = $2
					AND cr.status = 'pending'
				LIMIT 1
			) AS collaboration_request_id,
			EXISTS (
				SELECT 1
				FROM collaboration_requests cr
				WHERE cr.project_id = p.id
					AND cr.actor_id = p.owner_id
					AND cr.target_id = $2
					AND cr.status = 'pending'
			) AS is_pending_invite
		FROM projects p
		WHERE p.id = $1;
	`,
    [projectId, userId],
  );

  const row = result.rows[0];
  if (!row) return null;

  const { collaboration_request_id, ...project } = row;

  return {
    project,
    isOwner: row.is_owner,
    isCollaborator: row.is_collaborator,
    isPendingInvite: row.is_pending_invite,
    collaborationRequestId: collaboration_request_id,
  };
}
