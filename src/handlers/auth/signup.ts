import type { Response, Request, NextFunction } from "express";
import { setAuthCookie } from "../../utils/cookie.ts";
import bcrypt from "bcrypt";
import pool from "../../db/pool.ts";
import {
  generateUsernameCandidates,
  usernameWithSuffix,
} from "./username-generator.ts";

const USERNAME_SUFFIX_ATTEMPTS = 10_000;

async function insertUser(
  name: string,
  email: string,
  passwordHash: string,
  username: string,
) {
  return pool.query(
    `
      INSERT INTO users
        (name, username, email, password_hash, private, score)
      VALUES ($1, $2, $3, $4, false, 0)
      ON CONFLICT ON CONSTRAINT users_username_key DO NOTHING
      RETURNING *;
    `,
    [name, username, email, passwordHash],
  );
}

export async function signup(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  try {
    const { name, email, password } = request.body ?? {};
    if (
      typeof name !== "string" ||
      name.trim().length < 2 ||
      name.length > 100 ||
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return response.status(400).json({ error: "Invalid signup fields" });
    }

    const normalizedName = name.trim();
    const normalizedEmail = email.trim().toLowerCase();

    const existingUser = await pool.query(
      `SELECT id
       FROM users
       WHERE lower(email) = $1`,
      [normalizedEmail],
    );
    if (existingUser.rows[0]) {
      return response.status(409).json({
        error: "An account with this email already exists. Log in instead.",
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const usernameCandidates = generateUsernameCandidates(normalizedName);
    let user;

    for (const username of usernameCandidates) {
      const result = await insertUser(
        normalizedName,
        normalizedEmail,
        passwordHash,
        username,
      );
      if (result.rows[0]) {
        user = result.rows[0];
        break;
      }
    }

    const preferredUsername = usernameCandidates[0] ?? "user";
    for (
      let suffix = 1;
      !user && suffix <= USERNAME_SUFFIX_ATTEMPTS;
      suffix++
    ) {
      const result = await insertUser(
        normalizedName,
        normalizedEmail,
        passwordHash,
        usernameWithSuffix(preferredUsername, suffix),
      );
      if (result.rows[0]) user = result.rows[0];
    }

    if (!user) {
      return response.status(409).json({
        error: "Could not generate an available username. Try a different name.",
      });
    }

    const { password_hash, private_id, ...safeUser } = user;
    setAuthCookie(response, user.id);
    return response.status(201).json(safeUser);
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "23505"
    ) {
      return response.status(409).json({
        error: "An account with this email already exists. Log in instead.",
      });
    }
    next(error);
  }
}
