import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { Button } from "@mosaico-crm/ui";
import { formatarNumero } from "../formato";

/** Navegação de uma lista paginada no servidor. `pagina` começa em 1. */
export function PaginacaoTabela({ total, pagina, limite, aoMudarPagina }: { total: number; pagina: number; limite: number; aoMudarPagina: (pagina: number) => void }) {
  if (total === 0) return null;
  const paginas = Math.max(1, Math.ceil(total / limite));
  const atual = Math.min(pagina, paginas);
  const inicio = (atual - 1) * limite + 1;
  const fim = Math.min(atual * limite, total);
  return (
    <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <p aria-live="polite" className="tabular-nums">
        {formatarNumero(inicio)}–{formatarNumero(fim)} de {formatarNumero(total)}
      </p>
      {paginas > 1 ? (
        <div className="flex items-center gap-2">
          <span className="tabular-nums">
            Página {formatarNumero(atual)} de {formatarNumero(paginas)}
          </span>
          <Button variant="outline" size="sm" disabled={atual <= 1} onClick={() => aoMudarPagina(atual - 1)}>
            <ChevronLeftIcon aria-hidden="true" />
            Anterior
          </Button>
          <Button variant="outline" size="sm" disabled={atual >= paginas} onClick={() => aoMudarPagina(atual + 1)}>
            Próxima
            <ChevronRightIcon aria-hidden="true" />
          </Button>
        </div>
      ) : null}
    </nav>
  );
}
