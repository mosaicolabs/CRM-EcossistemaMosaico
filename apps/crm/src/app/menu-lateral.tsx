import type { Icon } from "@phosphor-icons/react";
import { cn, focoVisivel, Icone } from "@mosaico-crm/ui";
import { Logo } from "./logo";

export type Destino = {
  id: string;
  rotulo: string;
  icone: Icon;
};

type Props = {
  destinos: readonly Destino[];
  atual: string;
  aoSelecionar: (id: string) => void;
};

export function MenuLateral({ destinos, atual, aoSelecionar }: Props) {
  return (
    <aside className="flex w-60 shrink-0 flex-col gap-8 bg-grafite px-4 py-6 text-branco max-md:w-52">
      <Logo className="h-8 w-auto self-start" />
      <nav aria-label="Menu principal">
        <ul className="flex flex-col gap-1">
          {destinos.map((destino) => {
            const ativo = destino.id === atual;
            return (
              <li key={destino.id}>
                <a
                  href={`#${destino.id}`}
                  aria-current={ativo ? "page" : undefined}
                  onClick={(evento) => {
                    evento.preventDefault();
                    aoSelecionar(destino.id);
                  }}
                  className={cn(
                    "flex items-center gap-3 rounded-padrao px-3 py-2 text-sm font-medium",
                    ativo ? "bg-marca text-texto-sobre-marca" : "text-branco hover:bg-branco/10",
                    focoVisivel,
                  )}
                >
                  <Icone icone={destino.icone} size={20} />
                  {destino.rotulo}
                </a>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );
}
