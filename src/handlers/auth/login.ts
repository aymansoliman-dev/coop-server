import type { Response, Request, NextFunction } from "express";
import { setAuthCookie } from "../../utils/cookie.ts";
import bcrypt from "bcrypt";
import pool from "../../db/pool.ts";

export async function login(request: Request, response: Response, next: NextFunction) {
  try {
    const { email, password } = request.body;
    if (!email || !password) {
      return response
        .status(400)
        .json({ error: "Bad request! Missing email or password" });
    }

    const result = await pool.query(
      `SELECT * FROM users WHERE lower(email) = lower($1) OR username = $1`,
      [email],
    );
    const user = result.rows[0];
    if (!user)
      return response
        .status(401)
        .json({ error: "Unauthorized! Invalid email or password" });

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch)
      return response
        .status(401)
        .json({ error: "Unauthorized! Invalid email or password" });

    setAuthCookie(response, user.id);
    const safeUser = { ...user };
    delete safeUser.password_hash;
    delete safeUser.private_id;
    response.status(200).json(safeUser);
  } catch (error) {
    next(error);
  }
}
