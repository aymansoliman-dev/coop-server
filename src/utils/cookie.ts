// utils/cookie.js
import jwt from "jsonwebtoken";
import { type Response } from "express";
import { type CookieOptions } from "express";
import "../config/env.ts";

const cookieOptions: CookieOptions = {
  httpOnly: true, // JS can't read it
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax", // use 'none' only if frontend/backend are on different sites
  maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
};

function setAuthCookie(response: Response, userId: string) {
  const token = jwt.sign({ userId }, process.env.JWT_SECRET, {
    expiresIn: "7d",
  });
  response.cookie("token", token, cookieOptions);
}

function clearAuthCookie(response: Response) {
  // maxAge is omitted on purpose; the other options must match
  const { maxAge, ...opts } = cookieOptions;
  response.clearCookie("token", opts);
}

export { setAuthCookie, clearAuthCookie };
