import { NavLink } from "react-router";
import { cn, focoVisivel, Icone } from "@mosaico-crm/ui";
import { Logo } from "./logo";
import type { GrupoMenu } from "./navegacao";

export function MenuLateral({ grupos }: { grupos: readonly GrupoMenu[] }) {
  return (
    <aside className="flex w-60 shrink-0 flex-col gap-8 bg-grafite px-4 py-6 text-branco max-md:w-52">
      <Logo className="h-8 w-auto self-start" />
      <nav aria-label="Menu principal" className="flex flex-col gap-6">
        {grupos.map((grupo) => (
          <div key={grupo.titulo ?? "principal"} className="flex flex-col gap-1">
            {grupo.titulo ? (
              <h2 id={`menu-${grupo.titulo}`} className="px-3 pb-1 text-xs font-semibold text-branco/70">
                {grupo.titulo}
              </h2>
            ) : null}
            <ul className="flex flex-col gap-1" {...(grupo.titulo ? { "aria-labelledby": `menu-${grupo.titulo}` } : {})}>
              {grupo.itens.map((item) => (
                <li key={item.caminho}>
                  <NavLink
                    to={item.caminho}
                    className={({ isActive }) =>
                      cn(
                        "flex items-center gap-3 rounded-padrao px-3 py-2 text-sm font-medium",
                        isActive ? "bg-marca text-texto-sobre-marca" : "text-branco hover:bg-branco/10",
                        focoVisivel,
                      )
                    }
                  >
                    <Icone icone={item.icone} size={20} />
                    {item.rotulo}
                  </NavLink>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  );
}
