import { SpinnerGapIcon } from "@phosphor-icons/react";
import { cn } from "../lib/cn";
import { Icone } from "./icone";

export type EstadoCarregandoProps = {
  rotulo?: string;
  className?: string;
};

export function EstadoCarregando({ rotulo = "Carregando…", className }: EstadoCarregandoProps) {
  return (
    <div role="status" aria-busy="true" className={cn("flex items-center justify-center gap-2 px-6 py-12 text-sm text-texto-suave", className)}>
      <Icone icone={SpinnerGapIcon} size={20} className="motion-safe:animate-spin" />
      <span>{rotulo}</span>
    </div>
  );
}
