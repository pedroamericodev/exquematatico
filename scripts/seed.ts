// Cria esquemas de exemplo para uma conta: `npm run db:seed -- <email>`. Opcional: rode uma vez
// com o banco já migrado (a app migra ao subir) e a conta criada (`npm run usuario`).
//
// As variações Padrão, Ofensivo e Defensivo saem da formação automaticamente; o seed só
// acrescenta uma personalizada para mostrar o recurso.
import { eq } from "drizzle-orm";
import { conexao, db } from "../lib/db";
import { usuario } from "../lib/db/schema";
import { criarEsquema, criarVariacao, obterEsquema } from "../lib/esquemas";
import { normalizarEmail } from "../lib/usuarios";
import { EsquemaIn, VariacaoIn, validarForma } from "../lib/validacao";

const EXEMPLOS = [
  {
    nome: "4-3-3 pressão alta",
    formacao: "4-3-3",
    tipo: "ofensivo",
    anotacoes: "Pontas abertos na linha lateral; laterais sobem para dar amplitude.",
  },
  {
    nome: "4-2-3-1 bloco médio",
    formacao: "4-2-3-1",
    tipo: "defensivo",
    anotacoes: "Dois volantes protegem a área; o time recua e espera o erro.",
  },
];

// Variação personalizada do primeiro esquema: escanteio com a bola no córner, a área
// marcada como zona e a jogada anotada. Mostra as três camadas táticas de uma vez.
const ESCANTEIO = {
  chave: "custom",
  nome: "Escanteio pela direita",
  bola: { x: 98, y: 2 },
  desenhos: [
    { tipo: "passe", x1: 97, y1: 4, x2: 88, y2: 45 },
    { tipo: "mov", x1: 62, y1: 50, x2: 85, y2: 42 },
  ],
  zonas: [{ time: "casa", x: 83, y: 26, largura: 15, altura: 48 }],
  anotacoes: [{ texto: "Dois na primeira trave", x: 80, y: 18 }],
  casa: [
    { numero: 1, papel: "GOL", em_campo: true, x: 6, y: 50 },
    { numero: 2, papel: "LD", em_campo: true, x: 46, y: 74 },
    { numero: 3, papel: "ZAG", em_campo: true, x: 86, y: 34 },
    { numero: 4, papel: "ZAG", em_campo: true, x: 89, y: 62 },
    { numero: 5, papel: "LE", em_campo: true, x: 46, y: 26 },
    { numero: 6, papel: "VOL", em_campo: true, x: 64, y: 50 },
    { numero: 7, papel: "COBRADOR", em_campo: true, x: 96, y: 6 },
    { numero: 8, papel: "MEI", em_campo: true, x: 76, y: 68 },
    { numero: 9, papel: "ATA", em_campo: true, x: 83, y: 46 },
    { numero: 10, papel: "MEI", em_campo: true, x: 78, y: 22 },
    { numero: 11, papel: "PONTA", em_campo: false, x: null, y: null },
  ],
  visitante: [
    { numero: 1, papel: "GOL", em_campo: true, x: 95, y: 50 },
    { numero: 2, papel: "ZAG", em_campo: true, x: 92, y: 40 },
    { numero: 3, papel: "ZAG", em_campo: true, x: 92, y: 56 },
    { numero: 4, papel: "ZAG", em_campo: true, x: 88, y: 78 },
    { numero: 5, papel: "ZAG", em_campo: true, x: 87, y: 14 },
    { numero: 6, papel: "VOL", em_campo: true, x: 72, y: 82 },
    { numero: 7, papel: "MEI", em_campo: true, x: 70, y: 58 },
    { numero: 8, papel: "MEI", em_campo: true, x: 72, y: 36 },
    { numero: 9, papel: "ATA", em_campo: true, x: 36, y: 50 },
    { numero: 10, papel: "MEI", em_campo: true, x: 56, y: 20 },
    { numero: 11, papel: "PONTA", em_campo: true, x: 56, y: 80 },
  ],
};

async function main() {
  const email = process.argv[2];
  const dono = email && (await db.query.usuario.findFirst({ where: eq(usuario.email, normalizarEmail(email)) }));
  if (!dono) {
    console.error(email ? `Conta ${email} não encontrada.` : "Uso: npm run db:seed -- <email>");
    await conexao.end();
    process.exit(1);
  }
  const criados = [];
  for (const dados of EXEMPLOS) criados.push(await criarEsquema(dono.id, validarForma(EsquemaIn, dados)));
  await criarVariacao(dono.id, criados[0].id, validarForma(VariacaoIn, ESCANTEIO));
  for (const esquema of criados) {
    const atual = await obterEsquema(dono.id, esquema.id);
    const nomes = atual.variacoes.map((v) => v.nome).join(", ");
    console.log(`Criado: ${atual.nome} (${atual.formacao}) - variações: ${nomes}`);
  }
  await conexao.end();
}

main();
