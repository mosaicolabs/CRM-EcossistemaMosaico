import { Botao } from "@mosaico-crm/ui";

/** Navegação entre páginas de uma lista paginada no servidor, com a contagem de resultados. */
export function Paginacao({
  total,
  limite,
  deslocamento,
  aoMudar,
}: {
  total: number;
  limite: number;
  deslocamento: number;
  aoMudar: (deslocamento: number) => void;
}) {
  if (total === 0) return null;
  const fim = Math.min(deslocamento + limite, total);
  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-4 text-sm text-texto-suave">
      <p aria-live="polite">
        {deslocamento + 1}–{fim} de {total}
      </p>
      {total > limite ? (
        <div className="flex gap-2">
          <Botao variante="secundario" tamanho="sm" disabled={deslocamento === 0} onClick={() => aoMudar(Math.max(0, deslocamento - limite))}>
            Anterior
          </Botao>
          <Botao variante="secundario" tamanho="sm" disabled={fim >= total} onClick={() => aoMudar(deslocamento + limite)}>
            Próxima
          </Botao>
        </div>
      ) : null}
    </nav>
  );
}
