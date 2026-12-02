import type { NextFunction, Request, Response } from "express";
import pool from "../../db/pool.ts";
import { getAuthenticatedUserId } from "../authentication.ts";
import { processImage } from "../../services/image.service.ts";
import { selectAuthUser } from "./user-query.ts";

type OnboardingData = {
  role?: string | null;
  country?: string | null;
  bio?: string | null;
  stack?: string[] | null;
};

function parseOnboardingData(value: unknown): OnboardingData {
  if (value === undefined || value === null || value === "") return {};

  const parsed = typeof value === "string" ? JSON.parse(value) : value;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Invalid onboarding data");
  }

  const data = parsed as Record<string, unknown>;
  if (data.stack !== undefined && data.stack !== null) {
    if (
      !Array.isArray(data.stack) ||
      data.stack.some(
        (name) => typeof name !== "string" || name.trim().length === 0,
      )
    ) {
      throw new Error("Invalid stack data");
    }
  }

  return {
    role: data.role === undefined ? undefined : (data.role as string | null),
    country:
      data.country === undefined ? undefined : (data.country as string | null),
    bio: data.bio === undefined ? undefined : (data.bio as string | null),
    stack:
      data.stack === undefined
        ? undefined
        : data.stack === null
          ? null
          : [...new Set((data.stack as string[]).map((name) => name.trim()))],
  };
}

export async function onboard(
  request: Request,
  response: Response,
  next: NextFunction,
) {
  const userId = getAuthenticatedUserId(request);
  if (!userId) return response.status(401).json({ message: "Not authenticated" });

  const client = await pool.connect();
  let transactionStarted = false;
  try {
    const data = parseOnboardingData(request.body?.data);
    const hasAvatar = Boolean(request.file);
    const image = hasAvatar
      ? await processImage(request.file!, "avatar")
      : undefined;

    await client.query("BEGIN");
    transactionStarted = true;

    const updates = ["onboarded = true"];
    const values: unknown[] = [];
    const addUpdate = (column: string, value: unknown) => {
      values.push(value);
      updates.push(`${column} = $${values.length}`);
    };

    if (data.role !== undefined) addUpdate("role", data.role);
    if (data.country !== undefined) addUpdate("country", data.country);
    if (data.bio !== undefined) addUpdate("bio", data.bio);
    if (image) {
      addUpdate("avatar", image.url);
      addUpdate("profile_theme", image.theme);
    }

    values.push(userId);
    await client.query(
      `UPDATE users SET ${updates.join(", ")}
       WHERE id = $${values.length}`,
      values,
    );

    if (data.stack !== undefined && data.stack !== null) {
      await client.query("DELETE FROM users_stacks WHERE user_id = $1", [userId]);

      for (const name of data.stack) {
        const stack = await client.query(
          `INSERT INTO stacks (name) VALUES ($1)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
           RETURNING id`,
          [name],
        );
        await client.query(
          `INSERT INTO users_stacks (user_id, stack_id)
           VALUES ($1, $2)
           ON CONFLICT (user_id, stack_id) DO NOTHING`,
          [userId, stack.rows[0].id],
        );
      }
    }

    const user = await selectAuthUser(client, userId);
    if (!user) {
      await client.query("ROLLBACK");
      return response.status(401).json({ message: "User not found" });
    }

    await client.query("COMMIT");
    return response.status(200).json(user);
  } catch (error) {
    if (transactionStarted) await client.query("ROLLBACK");
    if (error instanceof SyntaxError || (error instanceof Error && error.message === "Invalid onboarding data")) {
      return response.status(400).json({ error: "Invalid onboarding data" });
    }
    if (error instanceof Error && error.message === "Invalid stack data") {
      return response.status(400).json({ error: "Invalid stack data" });
    }
    return next(error);
  } finally {
    client.release();
  }
}
