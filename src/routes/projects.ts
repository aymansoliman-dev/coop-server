import { Router } from "express";
import { getMyProjects } from "../handlers/projects/get-my-projects.ts";
import { getProject } from "../handlers/projects/detail.ts";
import { getProjectCollaborators } from "../handlers/projects/collaborators.ts";
import { getProjectTasks } from "../handlers/projects/tasks.ts";
import { getProjectAssets } from "../handlers/projects/assets.ts";
import { getProjectStack } from "../handlers/projects/stack.ts";
import { createProject } from "../handlers/projects/create.ts";
import { updateProject } from "../handlers/projects/update.ts";
import { deleteProject } from "../handlers/projects/delete.ts";
import { postTask } from "../handlers/projects/post-task.ts";
import { kickCollaborator } from "../handlers/collaborators/kick-collaborator.ts";

import multer from "multer";
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const allowed = [
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/gif",
      "image/svg+xml",
    ];
    if (!allowed.includes(file.mimetype))
      return cb(new Error("Unsupported file type"));
    cb(null, true);
  },
});

const projectsRouter = Router();

projectsRouter.get("/", getMyProjects);
projectsRouter.get("/:id", getProject);
projectsRouter.get("/:id/collaborators", getProjectCollaborators);
projectsRouter.delete("/:id/collaborators/:collaboratorId", kickCollaborator);
projectsRouter.get("/:id/tasks", getProjectTasks);
projectsRouter.get("/:id/assets", getProjectAssets);
projectsRouter.get("/:id/stack", getProjectStack);

projectsRouter.post("/create", upload.single("logo"), createProject);
projectsRouter.post("/:id/tasks", postTask);

projectsRouter.patch("/:id", updateProject);

projectsRouter.delete("/:id", deleteProject);

export default projectsRouter;
