"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import Marca from "@/components/Marca";
import type { ContaAdmin, ConviteAdmin, RegistroAuditoria } from "@/lib/admin";
import { apiAdmin, SessaoExpirada } from "@/lib/api";
import { PLANOS } from "@/lib/dominio";

type Dados = { usuarios: ContaAdmin[]; convites: ConviteAdmin[]; auditoria: RegistroAuditoria[] };

const quando = (iso: string) => new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const mensagemDe = (e: unknown) => (e instanceof Error ? e.message : String(e));

async function buscar(): Promise<Dados> {
  const [usuarios, convites, auditoria] = await Promise.all([
    apiAdmin.usuarios(),
    apiAdmin.convites(),
    apiAdmin.auditoria(),
  ]);
  return { usuarios, convites, auditoria };
}

export default function Painel({ email }: { email: string }) {
  const router = useRouter();
  const [dados, setDados] = useState<Dados | null>(null);
  const [aviso, setAviso] = useState({ texto: "", erro: false });
  const [ocupado, setOcupado] = useState(false);
  const [quantidade, setQuantidade] = useState(1);
  const [recentes, setRecentes] = useState<string[]>([]);

  const falhou = useCallback(
    (e: unknown) => {
      if (e instanceof SessaoExpirada) router.replace("/login");
      else setAviso({ texto: mensagemDe(e), erro: true });
    },
    [router],
  );

  useEffect(() => {
    buscar().then(setDados, falhou);
  }, [falhou]);

  /** Roda a ação, recarrega tudo (a auditoria inclusive) e mostra o resultado. */
  async function executar(acao: () => Promise<string>) {
    if (ocupado) return;
    setOcupado(true);
    setAviso({ texto: "", erro: false });
    try {
      const texto = await acao();
      setDados(await buscar());
      setAviso({ texto, erro: false });
    } catch (e) {
      falhou(e);
    } finally {
      setOcupado(false);
    }
  }

  async function copiarLink(codigo: string) {
    const link = `${location.origin}/cadastro?convite=${codigo}`;
    try {
      await navigator.clipboard.writeText(link);
      setAviso({ texto: `Link de cadastro copiado: ${link}`, erro: false });
    } catch {
      prompt("Link de cadastro:", link);
    }
  }

  function excluir(conta: ContaAdmin) {
    const digitado = prompt(
      `Excluir a conta ${conta.email} e ${conta.planos === 1 ? "o plano salvo" : `os ${conta.planos} planos salvos`}? ` +
        "Não tem volta.\n\nDigite o email da conta para confirmar:",
    );
    if (digitado === null) return;
    executar(async () => {
      await apiAdmin.excluirUsuario(conta.id, digitado);
      return `Conta ${conta.email} excluída.`;
    });
  }

  return (
    <>
      <header className="topo">
        <Marca />
        <span className="plano-tag">Admin</span>
        <div className="topo-acoes">
          <span className="admin-email">{email}</span>
          <Link className="btn" href="/">
            Voltar ao quadro
          </Link>
        </div>
      </header>

      <main className="admin">
        {aviso.texto && (
          <p className={"admin-aviso" + (aviso.erro ? " admin-aviso-erro" : "")} role="status">
            {aviso.texto}
          </p>
        )}

        {!dados ? (
          !aviso.erro && <p className="estado">Carregando…</p>
        ) : (
          <>
            <section className="admin-secao">
              <div className="admin-secao-cabecalho">
                <h2>
                  Convites<span>{dados.convites.filter((c) => !c.usado_em).length} pendentes</span>
                </h2>
                <form
                  className="admin-gerar"
                  onSubmit={(ev) => {
                    ev.preventDefault();
                    executar(async () => {
                      const { codigos } = await apiAdmin.gerarConvites(quantidade);
                      setRecentes(codigos);
                      return codigos.length === 1 ? "Convite gerado." : `${codigos.length} convites gerados.`;
                    });
                  }}
                >
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={quantidade}
                    aria-label="Quantidade de convites"
                    onChange={(ev) => setQuantidade(Number(ev.target.value))}
                  />
                  <button className="btn btn-primario" type="submit" disabled={ocupado}>
                    Gerar convite
                  </button>
                </form>
              </div>
              <div className="admin-rolagem">
                <table className="admin-tabela">
                  <thead>
                    <tr>
                      <th>Código</th>
                      <th>Criado</th>
                      <th>Situação</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.convites.map((c) => (
                      <tr key={c.codigo} className={recentes.includes(c.codigo) ? "admin-novo" : ""}>
                        <td className="admin-codigo">{c.codigo}</td>
                        <td>{quando(c.criado_em)}</td>
                        <td>
                          {c.usado_em ? `Usado por ${c.email ?? "conta excluída"} em ${quando(c.usado_em)}` : "Pendente"}
                        </td>
                        <td>
                          {!c.usado_em && (
                            <div className="admin-acoes">
                              <button className="btn btn-mini" type="button" onClick={() => copiarLink(c.codigo)}>
                                Copiar link
                              </button>
                              <button
                                className="btn btn-mini btn-perigo"
                                type="button"
                                disabled={ocupado}
                                onClick={() =>
                                  confirm(`Revogar o convite ${c.codigo}? Ele deixa de valer.`) &&
                                  executar(async () => {
                                    await apiAdmin.revogarConvite(c.codigo);
                                    return `Convite ${c.codigo} revogado.`;
                                  })
                                }
                              >
                                Revogar
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                    {!dados.convites.length && (
                      <tr>
                        <td colSpan={4} className="admin-vazio">
                          Nenhum convite gerado.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="admin-secao">
              <div className="admin-secao-cabecalho">
                <h2>
                  Contas<span>{dados.usuarios.length}</span>
                </h2>
              </div>
              <div className="admin-rolagem">
                <table className="admin-tabela">
                  <thead>
                    <tr>
                      <th>Email</th>
                      <th>Plano</th>
                      <th>Planos salvos</th>
                      <th>Criada</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.usuarios.map((u) => (
                      <tr key={u.id}>
                        <td className="admin-forte">
                          {u.email}
                          {u.papel === "owner" && <span className="admin-tag">owner</span>}
                        </td>
                        <td>
                          <select
                            value={u.plano}
                            disabled={ocupado}
                            aria-label={`Plano de ${u.email}`}
                            onChange={(ev) => {
                              const plano = ev.target.value;
                              executar(async () => {
                                await apiAdmin.definirPlano(u.id, plano);
                                return `${u.email} agora é ${plano}.`;
                              });
                            }}
                          >
                            {PLANOS.map((p) => (
                              <option key={p} value={p}>
                                {p}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="admin-numero">{u.planos}</td>
                        <td>{quando(u.criado_em)}</td>
                        <td>
                          <div className="admin-acoes">
                            <button
                              className="btn btn-mini"
                              type="button"
                              disabled={ocupado}
                              onClick={() =>
                                confirm(`Mandar para ${u.email} um link para escolher senha nova?`) &&
                                executar(async () => {
                                  await apiAdmin.enviarRedefinicao(u.id);
                                  return `Link de redefinição enviado para ${u.email}.`;
                                })
                              }
                            >
                              Redefinir senha
                            </button>
                            {u.papel !== "owner" && (
                              <button
                                className="btn btn-mini btn-perigo"
                                type="button"
                                disabled={ocupado}
                                onClick={() => excluir(u)}
                              >
                                Excluir
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="admin-secao">
              <div className="admin-secao-cabecalho">
                <h2>Auditoria</h2>
              </div>
              <div className="admin-rolagem">
                <table className="admin-tabela">
                  <thead>
                    <tr>
                      <th>Quando</th>
                      <th>Quem</th>
                      <th>Ação</th>
                      <th>Alvo</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dados.auditoria.map((r) => (
                      <tr key={r.id}>
                        <td>{quando(r.criado_em)}</td>
                        <td>{r.ator}</td>
                        <td className="admin-forte">{r.acao}</td>
                        <td>{r.alvo}</td>
                      </tr>
                    ))}
                    {!dados.auditoria.length && (
                      <tr>
                        <td colSpan={4} className="admin-vazio">
                          Nenhuma ação registrada.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  );
}
