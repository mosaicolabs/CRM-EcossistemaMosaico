/** Logo oficial (SVG branco transparente, sem alteração). Só sobre fundo escuro ou laranja. */
export function Logo({ className }: { className?: string }) {
  return <img src="/brand/mosaico-logo.svg" alt="Mosaico" className={className} />;
}

/** Símbolo oficial sobre laranja (`marca/logotipos/mosaico-icon_bg.svg`, cópia sem alteração). Decorativo: o texto vizinho dá o nome. */
export function LogoIcone({ className }: { className?: string }) {
  return <img src="/brand/mosaico-icon_bg.svg" alt="" className={className} />;
}
