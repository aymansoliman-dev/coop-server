import type { Request, Response, NextFunction } from "express"
import pool from "../../db/pool.ts"

export async function verifyUsername(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const username = request.query.username

    if (typeof username !== "string" || !/^[a-z0-9_-]{3,20}$/.test(username)) {
      return response.status(400).json({
        error: "Invalid username",
      })
    }

    const result = await pool.query(
      `
        SELECT NOT EXISTS (
          SELECT 1
          FROM users
          WHERE username = $1
        ) AS available;
      `,
      [username],
    )

    return response.status(200).json({
      available: result.rows[0].available,
    })
  } catch (error) {
    next(error)
  }
}