import { Button } from "@mosaico-crm/ui";

interface Props {
  pagina: number;
  total: number;
  limite: number;
  aoMudar: (pagina: number) => void;
}

/** Anterior e próxima. Some quando cabe numa página só. */
export function Paginacao({ pagina, total, limite, aoMudar }: Props) {
  const ultima = Math.max(1, Math.ceil(total / limite));
  if (total <= limite) return null;
  return (
    <nav aria-label="Paginação" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-texto-suave">{`Página ${pagina} de ${ultima}`}</p>
      <div className="flex gap-2">
        <Button variant="outline" size="sm" className="min-h-11" disabled={pagina <= 1} onClick={() => aoMudar(pagina - 1)}>
          Anterior
        </Button>
        <Button variant="outline" size="sm" className="min-h-11" disabled={pagina >= ultima} onClick={() => aoMudar(pagina + 1)}>
          Próxima
        </Button>
      </div>
    </nav>
  );
}
