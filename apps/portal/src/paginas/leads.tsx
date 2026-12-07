import { Link } from "react-router";
import { Button, EstadoCarregando, EstadoVazio, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@mosaico-crm/ui";
import { usarListaLeads } from "../api/leads";
import { usarFunil } from "../api/resumo";
import { ErroTela } from "../componentes/erro-tela";
import { FiltroPeriodo, campanhasDoFunil } from "../componentes/filtro-periodo";
import { Paginacao } from "../componentes/paginacao";
import { usarFiltrosDaUrl } from "../app/filtros-url";
import { TAMANHO_PAGINA } from "../app/filtros";
import { formatarDataHora } from "../app/formato";

/** Lista de leads ENTREGUES (níveis 2 e 3). Os números contam todos; a lista, só os entregues. */
export function Leads() {
  const { filtros, periodo, alterar } = usarFiltrosDaUrl();
  const deslocamento = (filtros.pagina - 1) * TAMANHO_PAGINA;
  const lista = usarListaLeads({
    ...periodo,
    ...(filtros.campanhaId ? { campanhaId: filtros.campanhaId } : {}),
    limite: TAMANHO_PAGINA,
    deslocamento,
  });
  const campanhas = usarFunil(periodo);

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-texto">Leads</h1>
      <FiltroPeriodo dias={filtros.dias} campanhaId={filtros.campanhaId} campanhas={campanhasDoFunil(campanhas.data?.linhas)} aoAlterar={alterar} />
      <p className="text-sm text-texto-suave">A lista mostra só os leads entregues à sua empresa. Os números da tela inicial contam todos.</p>
      {lista.isPending ? <EstadoCarregando rotulo="Carregando os leads…" /> : null}
      {lista.isError ? <ErroTela erro={lista.error} aoTentarNovamente={() => void lista.refetch()} /> : null}
      {lista.isSuccess && lista.data.itens.length === 0 ? (
        <EstadoVazio titulo="Nenhum lead entregue no período." />
      ) : null}
      {lista.isSuccess && lista.data.itens.length > 0 ? (
        <>
          <Table aria-label="Leads entregues" className="max-md:block">
            <TableHeader className="max-md:sr-only">
              <TableRow>
                <TableHead scope="col">Nome</TableHead>
                <TableHead scope="col">Telefone</TableHead>
                <TableHead scope="col">E-mail</TableHead>
                <TableHead scope="col">Etapa</TableHead>
                <TableHead scope="col">Campanha</TableHead>
                <TableHead scope="col">Entregue em</TableHead>
                <TableHead scope="col"><span className="sr-only">Ação</span></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody className="max-md:block">
              {lista.data.itens.map((lead) => (
                <TableRow key={lead.id} className="max-md:flex max-md:flex-col max-md:border-b max-md:py-2">
                  <TableCell data-label="Nome" className="font-medium">{lead.nome ?? "Sem nome"}</TableCell>
                  <TableCell data-label="Telefone">{lead.telefone ?? "—"}</TableCell>
                  <TableCell data-label="E-mail" className="break-all">{lead.email ?? "—"}</TableCell>
                  <TableCell data-label="Etapa">{lead.etapa.nome}</TableCell>
                  <TableCell data-label="Campanha">{lead.campanha ?? "—"}</TableCell>
                  <TableCell data-label="Entregue em">{formatarDataHora(lead.entregueEm)}</TableCell>
                  <TableCell>
                    <Button asChild variant="outline" size="sm" className="min-h-11">
                      <Link to={`/leads/${lead.id}`} aria-label={`Abrir ${lead.nome ?? "lead"}`}>
                        Abrir
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Paginacao pagina={filtros.pagina} total={lista.data.total} limite={TAMANHO_PAGINA} aoMudar={(pagina) => alterar({ pagina })} />
        </>
      ) : null}
    </div>
  );
}
