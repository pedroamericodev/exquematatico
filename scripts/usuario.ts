// Cria uma conta pela linha de comando: `npm run usuario -- <email> [--premium]`.
// A senha é lida do terminal, não de argumento, para não ficar no histórico do shell.
// Premium não passa por convite; para promover uma conta existente:
//   UPDATE usuario SET plano = 'premium' WHERE email = '<email>';
import { createInterface } from "node:readline/promises";
import { conexao } from "../lib/db";
import { criarUsuario } from "../lib/usuarios";

async function main() {
  const args = process.argv.slice(2);
  const email = args.find((a) => !a.startsWith("--"));
  if (!email) {
    console.error("Uso: npm run usuario -- <email> [--premium]");
    process.exit(1);
  }
  const rl = createInterface({ input: process.stdin, output: process.stdout });
  const senha = await rl.question("Senha: ");
  rl.close();
  const { usuario, adotados } = await criarUsuario(email, senha, args.includes("--premium") ? "premium" : "free");
  console.log(`Conta ${usuario.plano} criada: ${usuario.email} (id ${usuario.id}).`);
  if (adotados) console.log(`${adotados} esquema(s) anterior(es) às contas passaram para esta conta.`);
  await conexao.end();
}

main().catch(async (e) => {
  console.error(e instanceof Error ? e.message : e);
  await conexao.end();
  process.exit(1);
});
