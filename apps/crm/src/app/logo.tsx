/** Logo oficial (SVG branco transparente, sem alteração). Só sobre fundo escuro ou laranja. */
export function Logo({ className }: { className?: string }) {
  // Dimensões do viewBox do SVG oficial (270.78 × 42.02): o navegador reserva o espaço antes de carregar.
  return <img src="/brand/mosaico-logo.svg" alt="Mosaico" width={271} height={42} className={className} />;
}

/** Símbolo oficial sobre laranja (`marca/logotipos/mosaico-icon_bg.svg`, cópia sem alteração). Decorativo: o texto vizinho dá o nome. */
export function LogoIcone({ className }: { className?: string }) {
  // viewBox 440 × 440 do SVG oficial.
  return <img src="/brand/mosaico-icon_bg.svg" alt="" width={440} height={440} className={className} />;
}
