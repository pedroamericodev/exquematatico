import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

// postgres.js só conecta na primeira query: importar sem DATABASE_URL (no build) não falha.
// Em dev o hot reload reavalia o módulo; sem guardar o cliente, cada reload abre um pool novo.
const cache = globalThis as unknown as { conexao?: postgres.Sql };
export const conexao = cache.conexao ?? postgres(process.env.DATABASE_URL as string);
if (process.env.NODE_ENV !== "production") cache.conexao = conexao;

export const db = drizzle(conexao, { schema });
export type Transacao = Parameters<Parameters<typeof db.transaction>[0]>[0];
