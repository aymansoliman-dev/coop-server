import pool from '../../db/pool.ts'

export async function getProjectAccess(projectId: string, userId: string) {
	const result = await pool.query(`
		SELECT
			p.*,
			(NOT p.private) AS public,
			(p.owner_id = $2) AS is_owner,
			EXISTS (
				SELECT 1
				FROM projects_collaborators pc
				WHERE pc.project_id = p.id AND pc.user_id = $2
			) AS is_collaborator
		FROM projects p
		WHERE p.id = $1;
	`, [projectId, userId])

	const row = result.rows[0]
	if (!row) return null

	return {
		project: row,
		isOwner: row.is_owner,
		isCollaborator: row.is_collaborator,
	}
}
