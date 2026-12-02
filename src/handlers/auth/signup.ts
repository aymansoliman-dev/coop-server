import type { Response, Request, NextFunction } from "express";
import { setAuthCookie } from "../../utils/cookie.ts";
import bcrypt from "bcrypt";
import pool from "../../db/pool.ts";

export async function signup(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const { name, username, email, password } = request.body;
    if (!name || !username || !email || !password) {
      return response.status(400).json({ error: "Missing required fields" });
    }
    const passwordHash = await bcrypt.hash(password, 10);

    const result = await pool.query(
      `INSERT INTO users (name, username, email, password_hash, private, score) VALUES ($1, $2, $3, $4, false, 0) RETURNING *;`,
      [name, username, email, passwordHash],
    );

    if (!result.rows[0])
      return response.status(400).json({ error: "signup failed" });
    const user = result.rows[0];

    const { private_id, password_hash, ...safeUser } = result.rows[0];

    setAuthCookie(response, user.id);
    response.status(201).json(safeUser);
  } catch (error) {
    next(error);
  }
}
