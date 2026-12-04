import { useId } from "react";
import { cn, focoVisivel, type OpcaoSelecao } from "@mosaico-crm/ui";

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
      <legend className="mb-1 text-sm font-medium text-texto">{legenda}</legend>
      {opcoes.length === 0 ? <p className="text-sm text-texto-suave">{vazio}</p> : null}
      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {opcoes.map((o) => (
          <label key={o.valor} className="flex items-center gap-2 text-sm text-texto">
            <input
              type="checkbox"
              className={cn("size-4 accent-marca", focoVisivel)}
              checked={marcados.includes(o.valor)}
              onChange={(e) =>
                aoMudar(e.target.checked ? [...marcados, o.valor] : marcados.filter((v) => v !== o.valor))
              }
            />
            {o.rotulo}
          </label>
        ))}
      </div>
      {erro ? (
        <p id={idErro} role="alert" className="text-xs font-medium text-erro">
          {erro}
        </p>
      ) : null}
    </fieldset>
  );
}
