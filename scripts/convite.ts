// Gera códigos de convite de uso único: `npm run convite -- [quantidade]`.
import { conexao } from "../lib/db";
import { criarConvite } from "../lib/usuarios";

async function main() {
  const quantidade = Number(process.argv[2] ?? 1);
  for (let i = 0; i < quantidade; i++) console.log(await criarConvite());
  await conexao.end();
}

main();
