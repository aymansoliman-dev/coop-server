import type { Pool, PoolClient, QueryResult } from "pg";

type QueryExecutor = Pick<Pool, "query"> | Pick<PoolClient, "query">;

export async function selectAuthUser(
  executor: QueryExecutor,
  userId: string,
): Promise<Record<string, unknown> | undefined> {
  const result: QueryResult = await executor.query(
    `SELECT
       u.id,
       u.name,
       u.username,
       u.email,
       u.onboarded,
       u.role,
       u.country,
       u.avatar,
       u.bio,
       u.score,
       u.private,
       u.profile_theme,
       u.created_at,
       COALESCE(
         json_agg(json_build_object('id', s.id, 'name', s.name)
         ORDER BY s.name) FILTER (WHERE s.id IS NOT NULL),
         '[]'::json
       ) AS stack
     FROM users u
     LEFT JOIN users_stacks us ON us.user_id = u.id
     LEFT JOIN stacks s ON s.id = us.stack_id
     WHERE u.id = $1
     GROUP BY u.id`,
    [userId],
  );

  return result.rows[0] as Record<string, unknown> | undefined;
}
