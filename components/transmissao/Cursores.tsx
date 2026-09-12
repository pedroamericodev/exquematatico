import type { Cursor, Pessoa } from "@/lib/transmissao";

/** Cursores dos outros participantes, posicionados em % do campo. O próprio cursor não aparece. */
export default function Cursores({ pessoas, cursores, euId }: { pessoas: Pessoa[]; cursores: Cursor[]; euId?: string }) {
  const porId = new Map(pessoas.map((p) => [p.id, p]));
  return (
    <div className="cursores" aria-hidden="true">
      {cursores.map((c) => {
        const pessoa = porId.get(c.id);
        if (!pessoa || c.id === euId || c.x === null || c.y === null) return null;
        return (
          <div
            key={c.id}
            className="cursor-remoto"
            style={{ left: c.x + "%", top: c.y + "%", "--cor": pessoa.cor } as React.CSSProperties}
          >
            <svg width="16" height="18" viewBox="0 0 16 18">
              <path d="M1.5 1.5v14l3.8-3.6 2.6 5.6 2.4-1.1-2.6-5.5h5.3z" fill={pessoa.cor} stroke="#0d100e" strokeWidth="1.3" strokeLinejoin="round" />
            </svg>
            <span>{pessoa.nome}</span>
          </div>
        );
      })}
    </div>
  );
}
