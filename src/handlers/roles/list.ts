import type { Request, Response, NextFunction } from 'express'
import pool from '../../db/pool.ts'

export async function getRoles(request: Request, response: Response, next: NextFunction) {
    try {
        const result = await pool.query(
            `
            SELECT array_agg(role_name::text) AS enum_array
            FROM unnest(enum_range(NULL::user_role)) AS role_name;
            `
        )

        return response.status(200).json(result.rows[0])
    }
    catch (error) { next(error) }
}