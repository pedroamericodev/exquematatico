import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import FormAcesso from "@/components/FormAcesso";
import { COOKIE_SESSAO } from "@/lib/sessao";
import { usuarioDaSessao } from "@/lib/usuarios";
import "./login.css";

export default async function Login() {
  if (await usuarioDaSessao((await cookies()).get(COOKIE_SESSAO)?.value)) redirect("/");
  return <FormAcesso modo="login" />;
}
