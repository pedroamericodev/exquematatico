// Envio transacional pelo Resend, por HTTP. Sem RESEND_API_KEY nada sai: a mensagem vai para o
// log do servidor, que é como o ambiente local e os testes funcionam.
const REMETENTE = "ExquemaTatico <nao-responda@exquematatico.pedronly.com.br>";

export async function enviarEmail(para: string, assunto: string, texto: string): Promise<void> {
  const chave = process.env.RESEND_API_KEY;
  if (!chave) {
    console.warn(`RESEND_API_KEY ausente. Email para ${para} não enviado:\n${assunto}\n${texto}`);
    return;
  }
  const resposta = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { authorization: `Bearer ${chave}`, "content-type": "application/json" },
    body: JSON.stringify({ from: process.env.EMAIL_REMETENTE || REMETENTE, to: para, subject: assunto, text: texto }),
  });
  if (!resposta.ok) throw new Error(`Resend respondeu ${resposta.status}: ${await resposta.text()}`);
}
