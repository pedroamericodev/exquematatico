import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Quadro from "@/components/quadro/Quadro";
import { COOKIE_SESSAO } from "@/lib/sessao";
import { usuarioDaSessao } from "@/lib/usuarios";

export default async function Home() {
  const usuario = await usuarioDaSessao((await cookies()).get(COOKIE_SESSAO)?.value);
  if (!usuario) redirect("/login");
  return <Quadro plano={usuario.plano} papel={usuario.papel} email={usuario.email} />;
}
