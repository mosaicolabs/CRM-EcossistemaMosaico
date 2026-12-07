import { InboxIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "../lib/cn";
import { Icone } from "./icone";

export type EstadoVazioProps = {
  titulo: string;
  descricao?: string;
  /** Ação sugerida, por exemplo um `Button`. */
  acao?: ReactNode;
  className?: string;
};

export function EstadoVazio({ titulo, descricao, acao, className }: EstadoVazioProps) {
  return (
    <div role="status" className={cn("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      <Icone icone={InboxIcon} size={40} className="text-texto-suave" />
      <p className="text-base font-semibold text-texto">{titulo}</p>
      {descricao ? <p className="max-w-prose text-sm text-texto-suave">{descricao}</p> : null}
      {acao}
    </div>
  );
}
