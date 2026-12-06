import type { ReactNode } from "react";
import { XIcon } from "lucide-react";
import { Button, Input } from "@mosaico-crm/ui";
import type { FiltrosTabela } from "./estado-url";
import { FiltroFacetado } from "./filtro-facetado";

/**
 * Busca local da tabela. Fica em estado do componente (ou vai num `POST`): texto livre pode ser nome,
 * e-mail ou telefone, então nunca vai para a URL nem para o log (D8).
 */
export interface BuscaTabela {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
}

/** Busca e filtros à esquerda, ação principal à direita (modelo do Shadcn Admin). */
export function BarraFerramentas({ busca, filtros, acaoPrincipal }: { busca?: BuscaTabela | undefined; filtros?: FiltrosTabela | undefined; acaoPrincipal?: ReactNode }) {
  const facetas = (filtros?.definicoes ?? []).filter((d) => d.opcoes.length > 0);
  if (!busca && facetas.length === 0 && !acaoPrincipal) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div role="search" aria-label="Filtros da tabela" className="flex flex-1 flex-wrap items-center gap-2">
        {busca ? (
          <Input
            type="search"
            aria-label={busca.rotulo}
            placeholder={`${busca.rotulo}…`}
            autoComplete="off"
            value={busca.valor}
            onChange={(e) => busca.aoMudar(e.target.value)}
            className="h-8 w-full sm:w-64"
          />
        ) : null}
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
