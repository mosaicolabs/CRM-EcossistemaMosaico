import type { ReactNode } from "react";
import { XIcon } from "lucide-react";
import { Button } from "@mosaico-crm/ui";
import type { FiltrosTabela } from "./estado-url";
import { FiltroFacetado } from "./filtro-facetado";

/**
 * Filtros facetados à esquerda, ação principal à direita (modelo do Shadcn Admin).
 * Não há busca por texto aqui: a busca por nome, e-mail ou telefone (D8) fica na tela, em estado local, e vai por POST.
 */
export function BarraFerramentas({ filtros, acaoPrincipal }: { filtros?: FiltrosTabela | undefined; acaoPrincipal?: ReactNode }) {
  const facetas = (filtros?.definicoes ?? []).filter((d) => d.opcoes.length > 0);
  if (facetas.length === 0 && !acaoPrincipal) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="search" aria-label="Filtros da tabela" className="flex flex-1 flex-wrap items-center gap-2">
        {filtros
          ? facetas.map((def) => <FiltroFacetado key={def.chave} def={def} valor={filtros.valores[def.chave]} aoMudar={(v) => filtros.definir(def.chave, v)} />)
          : null}
        {filtros && filtros.ativos > 0 ? (
          <Button variant="ghost" size="sm" onClick={filtros.limpar}>
            Limpar filtros
            <XIcon aria-hidden="true" />
          </Button>
        ) : null}
      </div>
      {acaoPrincipal ? <div className="flex items-center gap-2">{acaoPrincipal}</div> : null}
    </div>
  );
}
