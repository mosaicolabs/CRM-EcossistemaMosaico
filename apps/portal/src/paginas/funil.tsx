import { EstadoCarregando, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@mosaico-crm/ui";
import { usarFunil } from "../api/resumo";
import { ErroTela } from "../componentes/erro-tela";
import { FiltroPeriodo, campanhasDoFunil } from "../componentes/filtro-periodo";
import { GraficoFunilPortal } from "../componentes/grafico-funil";
import { usarFiltrosDaUrl } from "../app/filtros-url";
import { formatarNumero, formatarPercentual } from "../app/formato";

/**
 * Esta tela é carregada sob demanda (`React.lazy` em `rotas.tsx`): o gráfico (recharts) só entra
 * no bundle quando a pessoa abre o funil.
 */
export function Funil() {
  const { filtros, periodo, alterar } = usarFiltrosDaUrl();
  const funil = usarFunil({ ...periodo, ...(filtros.campanhaId ? { campanhaId: filtros.campanhaId } : {}) });
  const todas = usarFunil(periodo);

  if (funil.isPending) return <EstadoCarregando rotulo="Carregando o funil…" />;
  if (funil.isError) return <ErroTela erro={funil.error} aoTentarNovamente={() => void funil.refetch()} />;

  const linhas = funil.data.linhas;

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-texto">Funil</h1>
      <FiltroPeriodo dias={filtros.dias} campanhaId={filtros.campanhaId} campanhas={campanhasDoFunil(todas.data?.linhas)} aoAlterar={alterar} />
      <p className="text-sm text-texto-suave">Os números contam todos os leads do período. A lista de leads mostra só os entregues.</p>
      {linhas.length === 0 ? (
        <p className="text-sm text-texto-suave">Nenhum lead no período.</p>
      ) : (
        <>
          <GraficoFunilPortal linhas={linhas} />
          <Table aria-label="Funil por campanha" className="max-md:block">
            <TableHeader className="max-md:sr-only">
              <TableRow>
                <TableHead scope="col">Campanha</TableHead>
                <TableHead scope="col" className="text-right">Entradas</TableHead>
                <TableHead scope="col" className="text-right">Novos</TableHead>
                <TableHead scope="col" className="text-right">Em andamento</TableHead>
                <TableHead scope="col" className="text-right">Ganhos</TableHead>
                <TableHead scope="col" className="text-right">Perdidos</TableHead>
                <TableHead scope="col" className="text-right">Conversão</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="max-md:block">
              {linhas.map((l) => (
                <TableRow key={l.chave?.id ?? "sem-campanha"} className="max-md:flex max-md:flex-col max-md:border-b max-md:py-2">
                  <TableCell data-label="Campanha" className="max-md:py-1 font-medium">{l.chave?.nome ?? "Sem campanha"}</TableCell>
                  <TableCell data-label="Entradas" className="text-right tabular-nums max-md:justify-between max-md:text-right">{formatarNumero(l.atual.entradas)}</TableCell>
                  <TableCell data-label="Novos" className="text-right tabular-nums">{formatarNumero(l.atual.novos)}</TableCell>
                  <TableCell data-label="Em andamento" className="text-right tabular-nums">{formatarNumero(l.atual.emAndamento)}</TableCell>
                  <TableCell data-label="Ganhos" className="text-right tabular-nums">{formatarNumero(l.atual.ganhos)}</TableCell>
                  <TableCell data-label="Perdidos" className="text-right tabular-nums">{formatarNumero(l.atual.perdidos)}</TableCell>
                  <TableCell data-label="Conversão" className="text-right tabular-nums">{formatarPercentual(l.atual.conversao)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </>
      )}
    </div>
  );
}
