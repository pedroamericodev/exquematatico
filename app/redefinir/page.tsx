import { redirect } from "next/navigation";
import FormSenha from "@/components/FormSenha";
import "../login/login.css";

export default async function Redefinir({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  // Link sem token não é link de email: quem chega assim pede outro.
  if (!token) redirect("/recuperar");
  return <FormSenha modo="redefinir" token={token} />;
}
