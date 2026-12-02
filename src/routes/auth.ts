import { Router } from "express";
import { authenticateToken } from "../handlers/authentication.ts";
import multer from "multer";
import {
  signup,
  login,
  getAuthUser,
  logout,
  onboard,
} from "../handlers/auth/index.ts";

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

const authRouter = Router();

authRouter.post("/signup", signup);
authRouter.post("/login", login);
authRouter.get("/me", authenticateToken, getAuthUser);
authRouter.post("/logout", logout);
authRouter.patch(
  "/onboard",
  authenticateToken,
  upload.single("avatar"),
  onboard,
);

export default authRouter;
