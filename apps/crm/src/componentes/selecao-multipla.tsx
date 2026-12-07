import { useId } from "react";
import { Checkbox, Label } from "@mosaico-crm/ui";
import type { OpcaoSelecao } from "./campos";

/** Grupo de caixas de marcação (ex.: as contas de uma fila ou da carteira de um gestor). */
export function SelecaoMultipla({
  legenda,
  opcoes,
  marcados,
  aoMudar,
  erro,
  vazio = "Nenhuma opção cadastrada.",
}: {
  legenda: string;
  opcoes: readonly OpcaoSelecao[];
  marcados: readonly string[];
  aoMudar: (marcados: string[]) => void;
  erro?: string | undefined;
  vazio?: string;
}) {
  const idErro = useId();
  return (
    <fieldset
      className="flex flex-col gap-2"
      {...(erro ? { "aria-invalid": true, "aria-describedby": idErro } : {})}
    >
      <legend className="mb-1 text-sm font-medium">{legenda}</legend>
      {opcoes.length === 0 ? <p className="text-sm text-muted-foreground">{vazio}</p> : null}
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {opcoes.map((o) => {
          const id = `${idErro}-${o.valor}`;
          return (
            <div key={o.valor} className="flex min-h-9 items-center gap-2 pointer-coarse:min-h-11">
              <Checkbox
                id={id}
                checked={marcados.includes(o.valor)}
                onCheckedChange={(marcado) => aoMudar(marcado === true ? [...marcados, o.valor] : marcados.filter((v) => v !== o.valor))}
              />
              <Label htmlFor={id} className="font-normal">
                {o.rotulo}
              </Label>
            </div>
          );
        })}
      </div>
      {erro ? (
        <p id={idErro} role="alert" className="text-xs font-medium text-destructive">
          {erro}
        </p>
      ) : null}
    </fieldset>
  );
}
