import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Quadro from "@/components/quadro/Quadro";
import { COOKIE_SESSAO } from "@/lib/sessao";
import { usuarioDaSessao } from "@/lib/usuarios";

export default async function Home() {
  // O cookie vem antes do teste: lê-lo deixa a página dinâmica, senão o build (sem banco) a
  // pré-renderizaria no modo local.
  const sessao = (await cookies()).get(COOKIE_SESSAO)?.value;
  // Sem banco não há contas: o quadro roda no navegador e grava no localStorage.
  if (!process.env.DATABASE_URL) return <Quadro plano="local" papel="usuario" email="" />;
  const usuario = await usuarioDaSessao(sessao);
  if (!usuario) redirect("/login");
  return <Quadro plano={usuario.plano} papel={usuario.papel} email={usuario.email} />;
}
