import type { Metadata } from "next";
import { cookies } from "next/headers";
import { notFound, redirect } from "next/navigation";
import Painel from "@/components/admin/Painel";
import { COOKIE_SESSAO } from "@/lib/sessao";
import { usuarioDaSessao } from "@/lib/usuarios";
import "./admin.css";

export const metadata: Metadata = {
  title: "Admin · ExquemaTatico",
  robots: { index: false, follow: false },
};

export default async function Admin() {
  const usuario = await usuarioDaSessao((await cookies()).get(COOKIE_SESSAO)?.value);
  if (!usuario) redirect("/login");
  // Para quem não é owner a página não existe; as rotas /api/admin conferem de novo.
  if (usuario.papel !== "owner") notFound();
  return <Painel email={usuario.email} />;
}
