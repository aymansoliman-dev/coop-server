import { Router } from "express";
import { deleteTask } from "../handlers/tasks/delete.ts";
import { updateTask } from "../handlers/tasks/update.ts";

const tasksRouter = Router();

tasksRouter.patch("/:taskId", updateTask);
tasksRouter.delete("/:taskId", deleteTask);

export default tasksRouter;
