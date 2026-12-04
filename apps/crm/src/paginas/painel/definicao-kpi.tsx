import { useId, useRef, useState, type CSSProperties } from "react";
import { InfoIcon } from "@phosphor-icons/react";
import { KPIS_PAINEL, type KpiPainel } from "@mosaico-crm/contracts";
import { cn, focoVisivel } from "@mosaico-crm/ui";

/**
 * Nome do KPI com a definição e a fonte numa dica que abre ao passar o mouse E no foco do
 * teclado (Esc fecha). A dica é a descrição acessível do botão mesmo fechada.
 */
export function DefinicaoKpi({ kpi, rotulo, className }: { kpi: KpiPainel; rotulo?: string; className?: string }) {
  const id = useId();
  const [posicao, setPosicao] = useState<CSSProperties | null>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const def = KPIS_PAINEL[kpi];
  const aberta = posicao !== null;
  // Posição fixa na tela: a dica não é cortada pela rolagem horizontal da tabela.
  const abrir = () => {
    const r = gatilho.current?.getBoundingClientRect();
    const largura = 288;
    const esquerda = r ? Math.max(8, Math.min(r.left, window.innerWidth - largura - 8)) : 8;
    setPosicao({ position: "fixed", top: (r?.bottom ?? 0) + 4, left: esquerda, width: largura });
  };
  const fechar = () => setPosicao(null);
  return (
    <span className={cn("inline-flex", className)}>
      <button
        ref={gatilho}
        type="button"
        aria-describedby={id}
        className={cn(
          "inline-flex min-h-11 min-w-11 items-center gap-1 rounded-padrao px-1 text-left font-semibold text-texto underline decoration-dotted underline-offset-4",
          focoVisivel,
        )}
        onFocus={abrir}
        onBlur={fechar}
        onMouseEnter={abrir}
        onMouseLeave={fechar}
        onKeyDown={(e) => {
          if (e.key === "Escape") fechar();
        }}
      >
        {rotulo ?? def.nome}
        <InfoIcon aria-hidden weight="duotone" className="h-4 w-4 shrink-0 text-marca" />
      </button>
      <span
        id={id}
        role="tooltip"
        hidden={!aberta}
        style={posicao ?? undefined}
        className="z-30 rounded-padrao border border-divisor bg-superficie p-3 text-left text-xs font-normal normal-case text-texto shadow-md"
      >
        <span className="block">{def.definicao}</span>
        <span className="mt-2 block text-texto-suave">Fonte: {def.fonte}</span>
      </span>
    </span>
  );
}
