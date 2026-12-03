import { MagnifyingGlassIcon } from "@phosphor-icons/react";
import { useId, type ComponentProps } from "react";
import { cn, focoVisivel } from "../lib/cn";
import { Icone } from "./icone";

export type CampoFiltroProps = Omit<ComponentProps<"input">, "type" | "value"> & {
  /** Rótulo visível ao leitor de tela (e à tela, se `ocultarRotulo` for falso). */
  rotulo: string;
  valor: string;
  ocultarRotulo?: boolean;
};

export function CampoFiltro({ rotulo, valor, ocultarRotulo = true, className, id, ...resto }: CampoFiltroProps) {
  const idGerado = useId();
  const idCampo = id ?? idGerado;
  return (
    <div className={cn("flex flex-col gap-1", className)}>
      <label htmlFor={idCampo} className={cn("text-sm font-medium text-texto", ocultarRotulo && "sr-only")}>
        {rotulo}
      </label>
      <div className="relative">
        <Icone icone={MagnifyingGlassIcon} size={18} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-texto-suave" />
        <input
          id={idCampo}
          type="search"
          value={valor}
          placeholder={rotulo}
          className={cn(
            "h-10 w-full rounded-padrao border border-borda bg-superficie pl-9 pr-3 text-sm text-texto placeholder:text-texto-suave",
            focoVisivel,
          )}
          {...resto}
        />
      </div>
    </div>
  );
}
