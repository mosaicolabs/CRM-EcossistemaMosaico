import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

/** Primitivos estilizados de tabela. O TanStack Table entra na Fase 1. */
export function Tabela({ className, ...resto }: ComponentProps<"table">) {
  return (
    <div className="w-full overflow-x-auto rounded-padrao border border-divisor bg-superficie">
      <table className={cn("w-full caption-top border-collapse text-left text-sm", className)} {...resto} />
    </div>
  );
}

export function TabelaLegenda({ className, ...resto }: ComponentProps<"caption">) {
  return <caption className={cn("px-4 py-3 text-left text-sm font-semibold text-texto", className)} {...resto} />;
}

export function TabelaCabecalho({ className, ...resto }: ComponentProps<"thead">) {
  return <thead className={cn("border-b border-divisor bg-fundo", className)} {...resto} />;
}

export function TabelaCorpo({ className, ...resto }: ComponentProps<"tbody">) {
  return <tbody className={cn("[&>tr:last-child]:border-0", className)} {...resto} />;
}

export function TabelaLinha({ className, ...resto }: ComponentProps<"tr">) {
  return <tr className={cn("border-b border-divisor hover:bg-marca-50", className)} {...resto} />;
}

export function TabelaCabecalhoCelula({ className, scope = "col", ...resto }: ComponentProps<"th">) {
  return <th scope={scope} className={cn("px-4 py-2.5 text-sm font-semibold text-texto-suave", className)} {...resto} />;
}

export function TabelaCelula({ className, ...resto }: ComponentProps<"td">) {
  return <td className={cn("px-4 py-3 align-middle text-texto", className)} {...resto} />;
}
