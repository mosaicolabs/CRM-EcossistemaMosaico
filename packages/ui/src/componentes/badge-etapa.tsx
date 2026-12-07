import { cva, type VariantProps } from "class-variance-authority";
import { CircleCheckIcon, CircleDotIcon, CircleXIcon, ClockIcon, type LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "../lib/cn";
import { Icone } from "./icone";

const badgeVariantes = cva("inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold", {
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

/** Categoria base da etapa (`categoriaBase` da API). Cada uma tem um ícone além da cor. */
export type CategoriaEtapa = "NOVO" | "EM_ANDAMENTO" | "GANHO" | "PERDIDO";

const ICONE_POR_CATEGORIA: Record<CategoriaEtapa, LucideIcon> = {
  NOVO: CircleDotIcon,
  EM_ANDAMENTO: ClockIcon,
  GANHO: CircleCheckIcon,
  PERDIDO: CircleXIcon,
};

export type BadgeEtapaProps = ComponentProps<"span"> &
  VariantProps<typeof badgeVariantes> & {
    /** Com a categoria, o badge ganha um ícone decorativo: o significado não depende só da cor. */
    categoria?: CategoriaEtapa;
  };

/** Etiqueta de etapa/status. O significado vem sempre do texto (e do ícone, com `categoria`), nunca só da cor. */
export function BadgeEtapa({ className, tom, categoria, children, ...resto }: BadgeEtapaProps) {
  return (
    <span className={cn(badgeVariantes({ tom }), className)} {...resto}>
      {categoria ? <Icone icone={ICONE_POR_CATEGORIA[categoria]} size={14} /> : null}
      {children}
    </span>
  );
}
