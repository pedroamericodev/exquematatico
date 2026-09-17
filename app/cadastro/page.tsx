import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import FormAcesso from "@/components/FormAcesso";
import { COOKIE_SESSAO } from "@/lib/sessao";
import { usuarioDaSessao } from "@/lib/usuarios";
import "../login/login.css";

// `?convite=` vem do link copiado no painel admin e já preenche o código.
export default async function Cadastro({ searchParams }: { searchParams: Promise<{ convite?: string }> }) {
  if (await usuarioDaSessao((await cookies()).get(COOKIE_SESSAO)?.value)) redirect("/");
  const { convite } = await searchParams;
  return <FormAcesso modo="cadastro" convite={convite} />;
}
