import { useEffect, useId, useRef, useState, type CSSProperties } from "react";
import { InfoIcon } from "@phosphor-icons/react";
import { KPIS_PAINEL, type KpiPainel } from "@mosaico-crm/contracts";
import { cn, focoVisivel } from "@mosaico-crm/ui";

/**
 * Nome do KPI com a definição e a fonte numa dica (WCAG 1.4.13):
 * - abre ao passar o mouse, no foco do teclado e no toque/clique (que alterna);
 * - continua aberta enquanto o ponteiro está no botão OU na própria dica (dá para ler e
 *   selecionar o texto);
 * - Esc fecha de qualquer lugar da página enquanto está aberta.
 * A dica é a descrição acessível do botão mesmo fechada.
 */
export function DefinicaoKpi({ kpi, rotulo, className }: { kpi: KpiPainel; rotulo?: string; className?: string }) {
  const id = useId();
  const [posicao, setPosicao] = useState<CSSProperties | null>(null);
  const gatilho = useRef<HTMLButtonElement>(null);
  const tipoPonteiro = useRef<string>("");
  const def = KPIS_PAINEL[kpi];
  const aberta = posicao !== null;
  // Posição fixa na tela: a dica não é cortada pela rolagem horizontal da tabela. Encostada no
  // botão (sem vão), para o ponteiro passar de um para o outro sem a dica fechar.
  const abrir = () => {
    const r = gatilho.current?.getBoundingClientRect();
    const largura = 320;
    const esquerda = r ? Math.max(8, Math.min(r.left, window.innerWidth - largura - 8)) : 8;
    setPosicao({ position: "fixed", top: r?.bottom ?? 0, left: esquerda, width: largura });
  };
  const fechar = () => setPosicao(null);

  useEffect(() => {
    if (!aberta) return;
    const aoTeclar = (e: KeyboardEvent) => {
      if (e.key === "Escape") setPosicao(null);
    };
    document.addEventListener("keydown", aoTeclar);
    return () => document.removeEventListener("keydown", aoTeclar);
  }, [aberta]);

  return (
    <span className={cn("inline-flex", className)} onMouseEnter={abrir} onMouseLeave={fechar}>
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
        onPointerDown={(e) => {
          tipoPonteiro.current = e.pointerType;
        }}
        onClick={() => {
          // Mouse: o hover já abriu; o clique mantém aberta. Toque, caneta e Safari (que não
          // foca o botão no clique): o clique alterna.
          if (tipoPonteiro.current === "mouse") abrir();
          else if (aberta) fechar();
          else abrir();
          tipoPonteiro.current = "";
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
        className="z-30 pt-1"
      >
        <span className="block rounded-padrao border border-divisor bg-superficie p-3 text-left text-sm font-normal normal-case text-texto shadow-md">
          <span className="block">{def.definicao}</span>
          <span className="mt-2 block text-texto-suave">Fonte: {def.fonte}</span>
        </span>
      </span>
    </span>
  );
}
