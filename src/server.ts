import express from "express";
import type { Response, Request, NextFunction } from "express";
import "./config/env.ts";
import cookieParser from "cookie-parser";
import cors from "cors";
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
} from "./routes/index.ts";
// import http from 'http'
// import { Server } from 'socket.io'

const PORT = process.env.PORT;

const app = express();

app.set("trust proxy", 1); // needed behind Render/Heroku/nginx so secure cookies work

app.use(express.json());
app.use(cookieParser());
app.use(
  cors({
    origin: process.env.CLIENT_URL, // must be a specific origin, not '*'
    credentials: true, // lets the browser send/receive cookies
  }),
);

app.get("/", (request: Request, response: Response) => {
  response.status(200).json({ connection: `listening in PORT:${PORT}` });
});

////////////////////////////////////////////////////////////////////////////////////////////////////////

app.use("/auth", authRouter);
app.use("/users", authenticateToken, usersRouter);
app.use("/projects", authenticateToken, projectsRouter);
app.use("/tasks", authenticateToken, tasksRouter);
app.use("/stacks", authenticateToken, stacksRouter);
app.use("/notifications", authenticateToken, notificationsRouter);
app.use("/roles", rolesRouter);
app.use("/usernames", usernamesRouter);

// Error-Handling Middleware
// postgresql error codes
app.use(
  (error: any, request: Request, response: Response, next: NextFunction) => {
    if (error.code === "22P02") {
      return response.status(400).json({ error: "Invalid ID format" });
    }

    // if (error.code === '23505') {
    //     return response.status(409).json({ error: 'Duplicate entry' })
    // }

    if (error.code === "23503") {
      return response
        .status(400)
        .json({ error: "Referenced record does not exist" });
    }

    if (error.code === "23502") {
      return response
        .status(400)
        .json({ error: error.message, constraint: "NOT NULL CONSTRAINT" });
    }

    if (error.code === "23505") {
      return response
        .status(409)
        .json({ error: "Email or username already taken" });
    }

    response.status(500).json({
      error: error.message,
      code: error.code,
    });
    // response.status(500).json({ error: 'Something went wrong' })
  },
);

app.listen(PORT, () => {
  console.log(`✅ Server is listening at http://localhost:${PORT}/`);
});
