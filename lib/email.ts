// Envio transacional pelo Resend, por HTTP. Sem RESEND_API_KEY nada sai: a mensagem vai para o
// log do servidor, que é como o ambiente local e os testes funcionam.
const REMETENTE = "ExquemaTatico <nao-responda@exquematatico.pedronly.com.br>";

/** O provedor recusou ou não respondeu. */
export class FalhaNoEnvio extends Error {}

export async function enviarEmail(para: string, assunto: string, texto: string): Promise<void> {
  const chave = process.env.RESEND_API_KEY;
  if (!chave) {
    console.warn(`RESEND_API_KEY ausente. Email para ${para} não enviado:\n${assunto}\n${texto}`);
    return;
  }
  let resposta: Response;
  try {
    resposta = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" },
      body: JSON.stringify({ from: process.env.EMAIL_REMETENTE || REMETENTE, to: para, subject: assunto, text: texto }),
    });
  } catch (e) {
    throw new FalhaNoEnvio(`Resend inacessível: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!resposta.ok) throw new FalhaNoEnvio(`Resend respondeu ${resposta.status}: ${await resposta.text()}`);
}

// Links vão por email: derivar a base do Host da requisição deixaria um atacante apontar o link
// do token para o domínio dele. Em produção o endereço é configuração.
export function enderecoDaApp(origemDaRequisicao: string): string {
  const configurado = process.env.APP_URL;
  if (configurado) return configurado.replace(/\/$/, "");
  if (process.env.NODE_ENV === "production") throw new Error("APP_URL não definida.");
  return origemDaRequisicao;
}
