import { del, put } from "@vercel/blob";
import createDOMPurify from "dompurify";
import { JSDOM } from "jsdom";
import "../config/env.ts";

const DOMPurify = createDOMPurify(new JSDOM("").window);

/* -------------------------------------------------------------------------- */
/* Config                                                                     */
/* -------------------------------------------------------------------------- */

// Add a new kind here and it works everywhere (upload path + types).
// Existing logos keep their old path, so nothing already stored moves.
const IMAGE_FOLDERS = {
  logo: "project-logos",
  avatar: "avatars",
} as const;

export type ImageKind = keyof typeof IMAGE_FOLDERS;

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  "image/png": ".png",
  "image/jpeg": ".jpeg",
  "image/jpg": ".jpg",
  "image/gif": ".gif",
  "image/webp": ".webp",
  "image/avif": ".avif",
  "image/svg+xml": ".svg",
};

// Share this with your multer fileFilter so the allowed list lives in one place
export const ALLOWED_IMAGE_MIME_TYPES = Object.keys(EXTENSION_BY_MIME_TYPE);

/* -------------------------------------------------------------------------- */
/* Sanitizing                                                                 */
/* -------------------------------------------------------------------------- */

export function sanitizeSvg(buffer: Buffer): Buffer {
  const clean = DOMPurify.sanitize(buffer.toString("utf-8"), {
    USE_PROFILES: { svg: true, svgFilters: true },
    FORBID_TAGS: ["script", "foreignObject"],
    FORBID_ATTR: ["onload", "onerror", "onclick"],
  });
  return Buffer.from(clean, "utf-8");
}

/* -------------------------------------------------------------------------- */
/* Storage                                                                    */
/* -------------------------------------------------------------------------- */

export async function uploadImageBuffer(
  buffer: Buffer,
  mimetype: string,
  kind: ImageKind,
): Promise<string> {
  const extension = EXTENSION_BY_MIME_TYPE[mimetype] ?? "";

  const blob = await put(
    `${IMAGE_FOLDERS[kind]}/${crypto.randomUUID()}${extension}`,
    buffer,
    {
      access: "public",
      contentType: mimetype,
      token: process.env.BLOB_READ_WRITE_TOKEN,
    },
  );

  return blob.url;
}

export async function deleteImage(url: string | null): Promise<void> {
  if (!url) return;

  await del(url, { token: process.env.BLOB_READ_WRITE_TOKEN });
}

/* -------------------------------------------------------------------------- */
/* Entry point                                                                */
/* -------------------------------------------------------------------------- */

/** Sanitize (if SVG) → upload. Used for logos and avatars. */
export async function processImage(
  file: Express.Multer.File,
  kind: ImageKind,
): Promise<string> {
  const buffer =
    file.mimetype === "image/svg+xml" ? sanitizeSvg(file.buffer) : file.buffer;
  return uploadImageBuffer(buffer, file.mimetype, kind);
}
