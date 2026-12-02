import { Pool } from "pg";
import "../config/env.ts";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not defined");
}

const pool = new Pool({
  connectionString,
});

// Set the schema on every new PostgreSQL connection.
pool.on("connect", (client) => {
  client.query("SET search_path TO public").catch((error) => {
    console.error("Failed to set PostgreSQL search_path:", error);
  });
});

export default pool;
