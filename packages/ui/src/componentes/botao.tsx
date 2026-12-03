import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn, focoVisivel } from "../lib/cn";

export const botaoVariantes = cva(
  [
    "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-padrao font-medium",
    "transition-colors disabled:pointer-events-none disabled:opacity-50",
    focoVisivel,
  ],
  {
    variants: {
      variante: {
        primario: "bg-marca text-texto-sobre-marca hover:bg-marca-apoio",
        secundario: "border border-borda bg-superficie text-texto hover:bg-marca-50",
        ghost: "bg-transparent text-texto hover:bg-marca-50",
        destrutivo: "bg-erro text-branco hover:bg-erro/90",
      },
      tamanho: {
        sm: "h-8 px-3 text-sm",
        md: "h-10 px-4 text-sm",
      },
    },
    defaultVariants: { variante: "primario", tamanho: "md" },
  },
);

export type BotaoProps = ComponentProps<"button"> & VariantProps<typeof botaoVariantes>;

export function Botao({ className, variante, tamanho, type = "button", ...resto }: BotaoProps) {
  return <button type={type} className={cn(botaoVariantes({ variante, tamanho }), className)} {...resto} />;
}
