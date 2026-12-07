import { Card, CardContent, CardDescription, CardHeader, CardTitle, EstadoCarregando, EstadoVazio } from "@mosaico-crm/ui";
import { usarLandings } from "../api/resumo";
import { ErroTela } from "../componentes/erro-tela";

/** Landings da conta. Os acessos chegam na Fase 5: até lá, o campo fica pendente. */
export function Landings() {
  const landings = usarLandings();

  if (landings.isPending) return <EstadoCarregando rotulo="Carregando as landings…" />;
  if (landings.isError) return <ErroTela erro={landings.error} aoTentarNovamente={() => void landings.refetch()} />;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-texto">Landings</h1>
      {landings.data.length === 0 ? (
        <EstadoVazio titulo="As landings aparecem aqui quando forem publicadas." />
      ) : (
        <ul className="grid gap-3 md:grid-cols-2">
          {landings.data.map((landing) => (
            <li key={landing.id}>
              <Card>
                <CardHeader>
                  <CardDescription>Landing</CardDescription>
                  <CardTitle>{landing.nome}</CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-2 text-sm">
                  {landing.subdominio ? (
                    <p>
                      <span className="text-texto-suave">Endereço: </span>
                      {landing.subdominio}
                    </p>
                  ) : null}
                  <p>
                    <span className="text-texto-suave">Acessos: </span>
                    <span>[PENDENTE: chega com a Fase 5]</span>
                  </p>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
