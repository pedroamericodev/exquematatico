import path from "node:path";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { db } from ".";

export async function migrar() {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL não definida.");
  await migrate(db, { migrationsFolder: path.join(process.cwd(), "drizzle") });
}
