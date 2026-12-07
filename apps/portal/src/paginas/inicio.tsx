import { Card, CardContent, CardDescription, CardHeader, CardTitle, EstadoCarregando } from "@mosaico-crm/ui";
import { usarFunil, usarResumo } from "../api/resumo";
import { FiltroPeriodo, campanhasDoFunil } from "../componentes/filtro-periodo";
import { ErroTela } from "../componentes/erro-tela";
import { usarFiltrosDaUrl } from "../app/filtros-url";
import { formatarBrl, formatarNumero, formatarPercentual } from "../app/formato";

/** Números do período: todos os leads da conta (inclusive os que a Mosaico ainda qualifica). */
export function Inicio() {
  const { filtros, periodo, alterar } = usarFiltrosDaUrl();
  const resumo = usarResumo({ ...periodo, ...(filtros.campanhaId ? { campanhaId: filtros.campanhaId } : {}) });
  const funil = usarFunil(periodo);

  if (resumo.isPending) return <EstadoCarregando rotulo="Carregando os números…" />;
  if (resumo.isError) return <ErroTela erro={resumo.error} aoTentarNovamente={() => void resumo.refetch()} />;

  const atual = resumo.data.funil[0]?.atual ?? null;
  const cartoes: { rotulo: string; valor: string }[] = [
    { rotulo: "Entradas", valor: atual ? formatarNumero(atual.entradas) : "—" },
    { rotulo: "Novos", valor: atual ? formatarNumero(atual.novos) : "—" },
    { rotulo: "Em andamento", valor: atual ? formatarNumero(atual.emAndamento) : "—" },
    { rotulo: "Ganhos", valor: atual ? formatarNumero(atual.ganhos) : "—" },
    { rotulo: "Perdidos", valor: atual ? formatarNumero(atual.perdidos) : "—" },
    { rotulo: "Conversão", valor: formatarPercentual(atual?.conversao ?? null) },
  ];

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-texto">Início</h1>
      <FiltroPeriodo dias={filtros.dias} campanhaId={filtros.campanhaId} campanhas={campanhasDoFunil(funil.data?.linhas)} aoAlterar={alterar} />
      <p className="text-sm text-texto-suave">Os números contam todos os leads do período. A lista de leads mostra só os entregues.</p>
      <section aria-label="Números do período" className="grid grid-cols-2 gap-3 md:grid-cols-3">
        {cartoes.map((c) => (
          <Card key={c.rotulo}>
            <CardHeader>
              <CardDescription>{c.rotulo}</CardDescription>
              <CardTitle className="text-2xl tabular-nums">{c.valor}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </section>
      <section aria-labelledby="titulo-vendas" className="flex flex-col gap-3">
        <h2 id="titulo-vendas" className="text-lg font-semibold text-texto">
          Vendas registradas
        </h2>
        <Card>
          <CardContent className="grid grid-cols-2 gap-3">
            <div>
              <p className="text-sm text-texto-suave">Quantidade</p>
              <p className="text-2xl font-semibold tabular-nums">{formatarNumero(resumo.data.vendas.quantidade)}</p>
            </div>
            <div>
              <p className="text-sm text-texto-suave">Valor total</p>
              <p className="text-2xl font-semibold tabular-nums">{formatarBrl(resumo.data.vendas.valorCentavos)}</p>
            </div>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
