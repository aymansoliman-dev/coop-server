import express from "express";
import type { Response, Request, NextFunction } from "express";
import "./config/env.ts";
import cookieParser from "cookie-parser";
import cors, { type CorsOptions } from "cors";
import { authenticateToken } from "./handlers/authentication.ts";
import {
  authRouter,
  usersRouter,
  projectsRouter,
  tasksRouter,
  stacksRouter,
  rolesRouter,
  usernamesRouter,
  notificationsRouter,
  collaborationRequestsRouter,
} from "./routes/index.ts";

const rawPort = process.env.PORT;
const PORT = rawPort ? Number(rawPort) : 3000;

if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  throw new Error(`Invalid PORT value: ${rawPort}`);
}

const CLIENT_URL = process.env.CLIENT_URL?.trim().replace(/\/+$/, "");

if (!CLIENT_URL) {
  throw new Error("CLIENT_URL environment variable is required");
}

const app = express();

app.set("trust proxy", 1);

const corsOptions: CorsOptions = {
  origin(origin, callback) {
    // Requests from server-side tools and health checks have no Origin header.
    if (!origin || origin === CLIENT_URL) {
      callback(null, true);
      return;
    }

    callback(new Error("Origin is not allowed by CORS"));
  },
  credentials: true,
};

app.use(cors(corsOptions));
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());

app.get("/", (_request: Request, response: Response) => {
  response.status(200).json({
    status: "ok",
    port: PORT,
  });
});

app.use("/auth", authRouter);
app.use("/users", authenticateToken, usersRouter);
app.use("/projects", authenticateToken, projectsRouter);
app.use("/tasks", authenticateToken, tasksRouter);
app.use("/stacks", authenticateToken, stacksRouter);
app.use("/notifications", authenticateToken, notificationsRouter);
app.use("/roles", authenticateToken, rolesRouter);
app.use("/usernames", authenticateToken, usernamesRouter);
app.use(
  "/collaboration-requests",
  authenticateToken,
  collaborationRequestsRouter,
);

interface HttpError extends Error {
  code?: string;
  status?: number;
}

app.use(
  (
    error: HttpError,
    _request: Request,
    response: Response,
    _next: NextFunction,
  ) => {
    if (error.code === "22P02") {
      return response.status(400).json({ error: "Invalid ID format" });
    }

    if (error.code === "23503") {
      return response
        .status(400)
        .json({ error: "Referenced record does not exist" });
    }

    if (error.code === "23502") {
      return response.status(400).json({
        error: error.message,
        constraint: "NOT NULL CONSTRAINT",
      });
    }

    if (error.code === "23505") {
      return response
        .status(409)
        .json({ error: "Email or username already taken" });
    }

    if (error.message === "Origin is not allowed by CORS") {
      return response.status(403).json({ error: error.message });
    }

    if (error instanceof SyntaxError) {
      return response.status(400).json({ error: "Invalid JSON payload" });
    }

    console.error(error);
    return response.status(error.status ?? 500).json({
      error: "Something went wrong",
    });
  },
);

const server = app.listen(PORT, () => {
  console.log(`✅ Server is listening on port ${PORT}`);
});

const shutdown = (signal: NodeJS.Signals) => {
  console.log(`Received ${signal}; shutting down gracefully`);
  server.close((error) => {
    if (error) {
      console.error("Error while closing the server", error);
      process.exit(1);
    }

    process.exit(0);
  });
};

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

export default app;
