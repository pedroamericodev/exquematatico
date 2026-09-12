import type { Metadata } from "next";
import Visor from "@/components/transmissao/Visor";
import { sessaoPorToken } from "@/lib/transmissao";

export const metadata: Metadata = {
  title: "Transmissão · ExquemaTatico",
  // O link é privado de quem recebeu: buscador nenhum indexa, e o token não vaza por Referer.
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Sem conta: quem tem o link assiste, logado ou não.
export default async function PaginaTransmissao({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  return <Visor token={token} ativa={Boolean(sessaoPorToken(token))} />;
}
