/** Logo oficial (SVG branco transparente, sem alteração). Só sobre fundo grafite ou laranja. */
export function Logo({ className }: { className?: string }) {
  // Dimensões do viewBox do SVG oficial (270.78 × 42.02): o navegador reserva o espaço antes de carregar.
  return <img src="/brand/mosaico-logo.svg" alt="Mosaico" width={271} height={42} className={className} />;
}
