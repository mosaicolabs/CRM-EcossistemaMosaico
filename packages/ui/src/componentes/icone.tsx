import type { Icon, IconProps } from "@phosphor-icons/react";

export type IconeProps = IconProps & {
  /** Componente do Phosphor, por exemplo `PlusIcon`. */
  icone: Icon;
};

/** Wrapper do Phosphor: peso `duotone` por padrão; decorativo (oculto ao leitor de tela) salvo se tiver rótulo. */
export function Icone({ icone: Componente, weight = "duotone", ...resto }: IconeProps) {
  const rotulado = resto["aria-label"] !== undefined || resto["aria-labelledby"] !== undefined;
  return <Componente weight={weight} aria-hidden={rotulado ? undefined : true} role={rotulado ? "img" : undefined} {...resto} />;
}
