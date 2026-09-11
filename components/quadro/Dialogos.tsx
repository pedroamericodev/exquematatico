import { useEffect, useRef, useState } from "react";
import type { Esquema } from "@/lib/esquemas";

/** <dialog> modal controlado por `aberto`; Esc e Cancelar avisam por `aoFechar`. */
function Dialogo({
  aberto,
  aoFechar,
  className,
  children,
}: {
  aberto: boolean;
  aoFechar: () => void;
  className: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialogo = ref.current!;
    if (aberto && !dialogo.open) dialogo.showModal();
    if (!aberto && dialogo.open) dialogo.close();
  }, [aberto]);
  return (
    <dialog ref={ref} className={className} onClose={aoFechar}>
      {children}
    </dialog>
  );
}

export type DadosEsquema = { nome: string; formacao: string; tipo: string; anotacoes: string };

const TIPOS: [string, string][] = [
  ["ofensivo", "▲ Ofensivo"],
  ["defensivo", "▼ Defensivo"],
  ["bola_parada", "◆ Bola parada"],
];

const campo = (form: HTMLFormElement, nome: string) =>
  (form.elements.namedItem(nome) as HTMLInputElement | HTMLTextAreaElement).value;

type PropsEsquema = {
  aberto: boolean;
  esquema: Esquema | null;
  erro: string;
  aoFechar: () => void;
  aoSalvar: (dados: DadosEsquema) => void;
};

// Montado a cada abertura: o formulário recomeça com os dados do plano (ou vazio, no novo).
export function DialogoEsquema({ aberto, aoFechar, ...props }: PropsEsquema) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} className="dialogo">
      {aberto && <FormEsquema aoFechar={aoFechar} {...props} />}
    </Dialogo>
  );
}

function FormEsquema({ esquema, erro, aoFechar, aoSalvar }: Omit<PropsEsquema, "aberto">) {
  const [tipo, setTipo] = useState<string>(esquema ? esquema.tipo : "ofensivo");
  return (
    <form
      method="dialog"
      onSubmit={(ev) => {
        ev.preventDefault();
        const form = ev.currentTarget;
        aoSalvar({
          nome: campo(form, "nome").trim(),
          formacao: campo(form, "formacao").trim(),
          tipo,
          anotacoes: campo(form, "anotacoes"),
        });
      }}
    >
      <div className="dialogo-cabecalho">
        <h2>{esquema ? "Dados do plano" : "Novo plano tático"}</h2>
      </div>
      <div className="dialogo-corpo">
        <label>
          <span className="rotulo">Nome do plano</span>
          <input name="nome" type="text" required defaultValue={esquema?.nome ?? ""} />
        </label>
        <div className="dialogo-linha">
          <label className="campo-mono" style={{ flex: "0 0 122px" }}>
            <span className="rotulo">Formação</span>
            <input name="formacao" type="text" required placeholder="4-3-3" defaultValue={esquema?.formacao ?? "4-3-3"} />
          </label>
          <div style={{ flex: "1 1 auto" }}>
            <span className="rotulo">Tipo</span>
            <div className="segmento">
              {TIPOS.map(([valor, rotulo]) => (
                <button key={valor} type="button" className={tipo === valor ? "ativo" : ""} onClick={() => setTipo(valor)}>
                  {rotulo}
                </button>
              ))}
            </div>
          </div>
        </div>
        <label>
          <span className="rotulo">Anotações</span>
          <textarea name="anotacoes" rows={4} defaultValue={esquema?.anotacoes ?? ""}></textarea>
        </label>
        <p className="mensagem erro">{erro}</p>
      </div>
      <div className="dialogo-acoes">
        <button className="btn" type="button" onClick={aoFechar}>
          Cancelar
        </button>
        <button className="btn btn-primario" type="submit">
          {esquema ? "Salvar dados" : "Criar"}
        </button>
      </div>
    </form>
  );
}

export function DialogoConta({
  aberto,
  email,
  plano,
  erro,
  aoFechar,
  aoTrocarSenha,
}: {
  aberto: boolean;
  email: string;
  plano: string;
  erro: string;
  aoFechar: () => void;
  aoTrocarSenha: (atual: string, nova: string) => void;
}) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} className="dialogo dialogo-estreito">
      {aberto && (
        <form
          method="dialog"
          onSubmit={(ev) => {
            ev.preventDefault();
            aoTrocarSenha(campo(ev.currentTarget, "atual"), campo(ev.currentTarget, "nova"));
          }}
        >
          <div className="dialogo-cabecalho">
            <h2>Sua conta</h2>
            <p className="dialogo-nota">
              {email} · plano {plano}
            </p>
          </div>
          <div className="dialogo-corpo">
            <label>
              <span className="rotulo">Senha atual</span>
              <input name="atual" type="password" autoComplete="current-password" required />
            </label>
            <label>
              <span className="rotulo">Senha nova</span>
              <input name="nova" type="password" autoComplete="new-password" minLength={8} required />
            </label>
            <p className="mensagem">A senha nova precisa ter pelo menos 8 caracteres.</p>
            <p className="mensagem erro">{erro}</p>
          </div>
          <div className="dialogo-acoes">
            <button className="btn" type="button" onClick={aoFechar}>
              Cancelar
            </button>
            <button className="btn btn-primario" type="submit">
              Trocar senha
            </button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}

export function DialogoVariacao({
  aberto,
  erro,
  aoFechar,
  aoCriar,
}: {
  aberto: boolean;
  erro: string;
  aoFechar: () => void;
  aoCriar: (nome: string) => void;
}) {
  return (
    <Dialogo aberto={aberto} aoFechar={aoFechar} className="dialogo dialogo-estreito">
      {aberto && (
        <form
          method="dialog"
          onSubmit={(ev) => {
            ev.preventDefault();
            aoCriar(campo(ev.currentTarget, "nome").trim());
          }}
        >
          <div className="dialogo-cabecalho">
            <h2>Nova variação</h2>
            <p className="dialogo-nota">Copia jogadores, bola e marcações da variação Padrão.</p>
          </div>
          <div className="dialogo-corpo">
            <label>
              <span className="rotulo">Nome</span>
              <input name="nome" type="text" required placeholder="Pressão alta" />
            </label>
            <p className="mensagem erro">{erro}</p>
          </div>
          <div className="dialogo-acoes">
            <button className="btn" type="button" onClick={aoFechar}>
              Cancelar
            </button>
            <button className="btn btn-primario" type="submit">
              Criar
            </button>
          </div>
        </form>
      )}
    </Dialogo>
  );
}
