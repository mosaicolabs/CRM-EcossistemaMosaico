import { CirclePlusIcon, XIcon } from "lucide-react";
import {
  Badge,
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@mosaico-crm/ui";
import type { DefFiltro } from "./estado-url";

/** Filtro de uma faceta (escolha única, como a API aceita), no modelo do Shadcn Admin. */
export function FiltroFacetado({ def, valor, aoMudar }: { def: DefFiltro; valor: string | undefined; aoMudar: (valor: string | null) => void }) {
  const selecionado = def.opcoes.find((o) => o.valor === valor);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="border-dashed">
          <CirclePlusIcon aria-hidden="true" />
          {def.rotulo}
          {selecionado ? (
            <Badge variant="secondary" className="max-w-40 truncate rounded-sm px-1 font-normal" title={selecionado.rotulo}>
              {selecionado.rotulo}
            </Badge>
          ) : null}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-56">
        <DropdownMenuLabel>{def.rotulo}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={valor ?? ""} onValueChange={(v) => aoMudar(v)}>
          {def.opcoes.map((o) => (
            <DropdownMenuRadioItem key={o.valor} value={o.valor}>
              <span className="truncate" title={o.rotulo}>
                {o.rotulo}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {selecionado ? (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem onSelect={() => aoMudar(null)}>
              <XIcon aria-hidden="true" />
              Limpar filtro
            </DropdownMenuItem>
          </>
        ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
