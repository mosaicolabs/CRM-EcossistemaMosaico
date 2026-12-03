import { cva, type VariantProps } from "class-variance-authority";
import type { ComponentProps } from "react";
import { cn } from "../lib/cn";

const badgeVariantes = cva("inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold", {
  variants: {
    tom: {
      neutro: "border-divisor bg-superficie text-texto",
      marca: "border-marca-200 bg-marca-100 text-texto",
      sucesso: "border-transparent bg-sucesso-fundo text-sucesso",
      aviso: "border-transparent bg-aviso-fundo text-aviso",
      erro: "border-transparent bg-erro-fundo text-erro",
      info: "border-transparent bg-info-fundo text-info",
    },
  },
  defaultVariants: { tom: "neutro" },
});

export type BadgeEtapaProps = ComponentProps<"span"> & VariantProps<typeof badgeVariantes>;

/** Etiqueta de etapa/status. O significado vem sempre do texto, nunca só da cor. */
export function BadgeEtapa({ className, tom, ...resto }: BadgeEtapaProps) {
  return <span className={cn(badgeVariantes({ tom }), className)} {...resto} />;
}
