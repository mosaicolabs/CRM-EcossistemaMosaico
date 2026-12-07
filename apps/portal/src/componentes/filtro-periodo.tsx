import { Button, Label } from "@mosaico-crm/ui";
import { DIAS_PERIODO, type DiasPeriodo, type FiltrosPortal } from "../app/filtros";

export interface CampanhaOpcao {
  id: string;
  nome: string;
}

interface Props {
  dias: DiasPeriodo;
  campanhaId: string | undefined;
  /** Campanhas que a conta tem no período (vêm do funil). Sem lista, o filtro de campanha não aparece. */
  campanhas?: CampanhaOpcao[];
  aoAlterar: (mudanca: Partial<FiltrosPortal>) => void;
}

/** Período (7, 30 ou 90 dias) e campanha. Os controles são nativos: funcionam bem no celular e no teclado. */
export function FiltroPeriodo({ dias, campanhaId, campanhas, aoAlterar }: Props) {
  return (
    <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <fieldset className="flex flex-col gap-2 border-0 p-0">
        <legend className="mb-1 text-sm font-medium text-texto-suave">Período</legend>
        <div className="flex flex-wrap gap-2">
          {DIAS_PERIODO.map((opcao) => {
            const ativo = opcao === dias;
            return (
              <Button
                key={opcao}
                type="button"
                variant={ativo ? "default" : "outline"}
                size="sm"
                aria-pressed={ativo}
                className="min-h-11 min-w-20"
                onClick={() => aoAlterar({ dias: opcao, pagina: 1 })}
              >
                {`${opcao} dias`}
              </Button>
            );
          })}
        </div>
      </fieldset>
      {campanhas && campanhas.length > 0 ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor="filtro-campanha" className="text-sm font-medium text-texto-suave">
            Campanha
          </Label>
          <select
            id="filtro-campanha"
            name="campanha"
            value={campanhaId ?? ""}
            onChange={(e) => aoAlterar({ campanhaId: e.target.value || undefined, pagina: 1 })}
            className="h-11 min-w-56 rounded-md border border-input bg-transparent px-3 text-base text-texto shadow-xs focus-visible:ring-2 focus-visible:ring-anel-foco focus-visible:outline-none md:text-sm"
          >
            <option value="">Todas as campanhas</option>
            {campanhas.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nome}
              </option>
            ))}
          </select>
        </div>
      ) : null}
    </div>
  );
}

/** Campanhas da conta no período, tiradas do funil (linhas com campanha; sem campanha não entra no filtro). */
export function campanhasDoFunil(linhas: { chave: { id: string; nome: string } | null }[] | undefined): CampanhaOpcao[] {
  return (linhas ?? []).flatMap((l) => (l.chave ? [{ id: l.chave.id, nome: l.chave.nome }] : []));
}
