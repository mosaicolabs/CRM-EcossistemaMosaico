import type { LucideIcon, LucideProps } from "lucide-react";

export type IconeProps = LucideProps & {
  /** Componente do Lucide, por exemplo `PlusIcon`. */
  icone: LucideIcon;
};

/** Wrapper do Lucide: decorativo (oculto ao leitor de tela) salvo se tiver rótulo. */
export function Icone({ icone: Componente, ...resto }: IconeProps) {
  const rotulado = resto["aria-label"] !== undefined || resto["aria-labelledby"] !== undefined;
  return <Componente aria-hidden={rotulado ? undefined : true} role={rotulado ? "img" : undefined} {...resto} />;
}
