import dotenv from "dotenv";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const envPath = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "../../.env.local",
);

dotenv.config({ path: envPath });
