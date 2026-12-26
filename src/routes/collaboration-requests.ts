import { Router } from "express";
import { getSentCollaborationRequests } from "../handlers/collaboration-requests/get-sent-collaboration-requests.ts";
import { getReceivedCollaborationRequests } from "../handlers/collaboration-requests/get-received-collaboration-requests.ts";
import { postCollaborationRequest } from "../handlers/collaboration-requests/post-collaboration-request.ts";
import { patchCollaborationRequest } from "../handlers/collaboration-requests/patch-collaboration-request.ts";
import { deleteCollaborationRequest } from "../handlers/collaboration-requests/delete-collaboration-request.ts";

const requestsRouter = Router();

requestsRouter.get("/sent/:targetId", getSentCollaborationRequests);
requestsRouter.get("/received", getReceivedCollaborationRequests);
requestsRouter.post("/", postCollaborationRequest);
requestsRouter.patch("/", patchCollaborationRequest);
requestsRouter.delete("/:requestId", deleteCollaborationRequest);

export default requestsRouter;
