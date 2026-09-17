import { useEffect, useRef, useState } from "react";

export type ItemMenu = {
  rotulo: string;
  aoEscolher: () => void;
  ativo?: boolean;
  perigo?: boolean;
  desabilitado?: boolean;
  /** Atalho ou detalhe alinhado à direita. */
  extra?: string;
};

/**
 * Menu suspenso ancorado ao gatilho. Fecha em clique fora, Esc e ao escolher um item.
 * O gatilho recebe `aberto` para marcar o estado; o menu abre alinhado à `borda` do gatilho.
 */
export default function Menu({
  gatilho,
  itens,
  cabecalho,
  borda = "esquerda",
  className = "",
}: {
  gatilho: (props: { aberto: boolean; alternar: () => void }) => React.ReactNode;
  itens: ItemMenu[];
  cabecalho?: React.ReactNode;
  borda?: "esquerda" | "direita";
  className?: string;
}) {
  const [aberto, setAberto] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!aberto) return;
    const fora = (ev: PointerEvent) => {
      if (!raiz.current?.contains(ev.target as Node)) setAberto(false);
    };
    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") {
        ev.stopPropagation();
        setAberto(false);
      }
    };
    window.addEventListener("pointerdown", fora);
    window.addEventListener("keydown", tecla, true);
    return () => {
      window.removeEventListener("pointerdown", fora);
      window.removeEventListener("keydown", tecla, true);
    };
  }, [aberto]);

  return (
    <div ref={raiz} className={"menu-raiz " + className}>
      {gatilho({ aberto, alternar: () => setAberto((a) => !a) })}
      {aberto && (
        <div className={"menu menu-" + borda} role="menu">
          {cabecalho && <div className="menu-cabecalho">{cabecalho}</div>}
          {itens.map((item) => (
            <button
              key={item.rotulo}
              type="button"
              role="menuitem"
              className={"menu-item" + (item.ativo ? " menu-item-ativo" : "") + (item.perigo ? " menu-item-perigo" : "")}
              disabled={item.desabilitado}
              onClick={() => {
                setAberto(false);
                item.aoEscolher();
              }}
            >
              <span className="menu-item-rotulo">{item.rotulo}</span>
              {item.extra && <span className="menu-item-extra">{item.extra}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
