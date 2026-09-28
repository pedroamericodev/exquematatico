import { useEffect, useRef, useState } from "react";
import { ARQUETIPOS_POR_CLASSE, MAX_NOME_JOGADOR } from "@/lib/dominio";
import type { Time, Variacao } from "@/lib/quadro/estado";
import IconeArquetipo from "./arquetipos";

export type AcoesFicha = {
  definirArquetipo: (valor: string | null) => void;
  definirNumero: (valor: number) => void;
  definirPapel: (valor: string) => void;
  definirNome: (valor: string) => void;
  aoBanco: () => void;
  excluir: () => void;
  fechar: () => void;
};

type PropsEntrada = Omit<React.InputHTMLAttributes<HTMLInputElement>, "defaultValue" | "onChange" | "onBlur"> & {
  valor: string;
  gravar: (valor: string) => void;
};

/**
 * Campo de texto que grava ao sair dele, no Enter e também quando o painel fecha no meio da
 * digitação: o clique fora fecha o painel no pointerdown, antes do blur, e o texto se perderia.
 */
function Entrada({ valor, gravar, ...props }: PropsEntrada) {
  const rascunho = useRef<string | null>(null);
  const gravarAtual = useRef(gravar);

  useEffect(() => {
    gravarAtual.current = gravar;
  });

  useEffect(
    () => () => {
      if (rascunho.current !== null) gravarAtual.current(rascunho.current);
    },
    [],
  );

  return (
    <input
      {...props}
      // Muda o valor gravado (outro jogador, desfazer), o campo recomeça dele.
      key={valor}
      defaultValue={valor}
      onChange={(ev) => {
        rascunho.current = ev.target.value;
      }}
      onBlur={(ev) => {
        rascunho.current = null;
        gravar(ev.target.value);
      }}
      onKeyDown={(ev) => {
        if (ev.key === "Enter") ev.currentTarget.blur();
      }}
    />
  );
}

/**
 * Edição do jogador num painel no canto do campo, do lado oposto ao da ficha, para não cobrir a
 * jogada. O nome se edita no próprio título; número e papel, que quase nunca mudam, em Avançado.
 */
export default function FichaPopover({
  jogador,
  time,
  proClubs,
  lado,
  acoes,
}: {
  jogador: Variacao["casa"][number];
  time: Time;
  proClubs: boolean;
  lado: "esquerda" | "direita";
  acoes: AcoesFicha;
}) {
  const [avancado, setAvancado] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fora = (ev: PointerEvent) => {
      const alvo = ev.target as HTMLElement;
      // Clique na própria ficha não fecha: quem trata é a seleção do campo.
      if (!raiz.current?.contains(alvo) && !alvo.closest(".ficha")) acoes.fechar();
    };
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") acoes.fechar();
    };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla);
    return () => {
      window.removeEventListener("pointerdown", fora);
      window.removeEventListener("keydown", tecla);
    };
  }, [acoes]);

  return (
    <div
      ref={raiz}
      className={"ficha-popover ficha-popover-" + lado}
      // O painel fica por cima do campo: sem isto o clique aqui limparia a seleção.
      onPointerDown={(ev) => ev.stopPropagation()}
    >
      <div className="popover-topo">
        <span className={`popover-disco banco-disco-${time}`}>{jogador.numero}</span>
        <Entrada
          className="popover-nome"
          aria-label="Nome do jogador"
          title="Nome que aparece sob a ficha"
          placeholder={jogador.papel}
          maxLength={MAX_NOME_JOGADOR}
          valor={jogador.nome ?? ""}
          gravar={acoes.definirNome}
        />
        <button type="button" className="popover-fechar" aria-label="Fechar" onClick={acoes.fechar}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
      </div>

      {proClubs && (
        <div className="popover-grade">
          {Object.entries(ARQUETIPOS_POR_CLASSE).map(([classe, nomes]) => (
            <div key={classe} className="popover-classe">
              <span className="popover-classe-nome">{classe}</span>
              <div className="popover-icones">
                {nomes.map((nome) => (
                  <button
                    key={nome}
                    type="button"
                    className={"popover-icone" + (jogador.arquetipo === nome ? " popover-icone-ativo" : "")}
                    title={nome}
                    aria-label={nome}
                    aria-pressed={jogador.arquetipo === nome}
                    onClick={() => acoes.definirArquetipo(jogador.arquetipo === nome ? null : nome)}
                  >
                    <IconeArquetipo arquetipo={nome} tamanho={17} />
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      {avancado && (
        <div className="popover-avancado">
          <label className="campo-numero">
            <span className="rotulo">Número</span>
            <Entrada type="number" min="1" max="99" valor={String(jogador.numero)} gravar={(v) => acoes.definirNumero(Number(v))} />
          </label>
          <label className="campo-papel">
            <span className="rotulo">Papel</span>
            <Entrada type="text" maxLength={12} valor={jogador.papel} gravar={acoes.definirPapel} />
          </label>
        </div>
      )}

      <div className="popover-acoes">
        <button type="button" className="btn btn-fantasma btn-mini" onClick={acoes.aoBanco}>
          Ao banco
        </button>
        <button
          type="button"
          className={"btn btn-fantasma btn-mini" + (avancado ? " btn-ligado" : "")}
          aria-expanded={avancado}
          onClick={() => setAvancado((v) => !v)}
        >
          Avançado
        </button>
        <button
          type="button"
          className="btn btn-fantasma btn-mini btn-icone popover-excluir"
          title="Excluir jogador"
          aria-label="Excluir jogador"
          onClick={acoes.excluir}
        >
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
            <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
          </svg>
        </button>
      </div>
    </div>
  );
}
