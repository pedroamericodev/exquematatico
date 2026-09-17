import { MAX_ETAPAS } from "@/lib/dominio";
import Menu, { type ItemMenu } from "./Menu";

export const nomeDaEtapa = (indice: number) => (indice === 0 ? "Início" : `Etapa ${indice}`);

/** Seletor da etapa em edição; criar e excluir etapa ficam no mesmo menu. */
export default function Etapas({
  total,
  atual,
  reproduzindo,
  aoIr,
  aoNova,
  aoExcluir,
}: {
  total: number;
  atual: number;
  reproduzindo: boolean;
  aoIr: (indice: number) => void;
  aoNova: () => void;
  aoExcluir: () => void;
}) {
  const itens: ItemMenu[] = Array.from({ length: total }, (_, i) => ({
    rotulo: nomeDaEtapa(i),
    ativo: i === atual,
    aoEscolher: () => aoIr(i),
  }));
  itens.push({
    rotulo: "Nova etapa",
    extra: `${total}/${MAX_ETAPAS}`,
    desabilitado: total >= MAX_ETAPAS,
    aoEscolher: aoNova,
  });
  if (atual > 0) itens.push({ rotulo: `Excluir ${nomeDaEtapa(atual).toLowerCase()}`, perigo: true, aoEscolher: aoExcluir });

  return (
    <div className="jogada">
      <span className="jogada-rotulo">Jogada</span>
      <Menu
        itens={itens}
        gatilho={({ aberto, alternar }) => (
          <button
            type="button"
            className={"jogada-seletor" + (aberto ? " jogada-seletor-aberto" : "")}
            aria-haspopup="menu"
            aria-expanded={aberto}
            disabled={reproduzindo}
            onClick={alternar}
          >
            <span>{nomeDaEtapa(atual)}</span>
            {total > 1 && <span className="jogada-total">{atual + 1}/{total}</span>}
            <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M6 9l6 6 6-6" />
            </svg>
          </button>
        )}
      />
    </div>
  );
}
