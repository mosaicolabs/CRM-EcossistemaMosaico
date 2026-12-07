import { EstadoCarregando, EstadoVazio, Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@mosaico-crm/ui";
import { usarVendas } from "../api/resumo";
import { ErroTela } from "../componentes/erro-tela";
import { Paginacao } from "../componentes/paginacao";
import { usarFiltrosDaUrl } from "../app/filtros-url";
import { TAMANHO_PAGINA } from "../app/filtros";
import { formatarBrl, formatarDataHora, formatarNumero } from "../app/formato";

/** Rótulos curtos da origem da venda (funcionais: a copy de cada origem ainda não foi aprovada). */
const ORIGEM: Record<string, string> = {
  PORTAL: "Registrada pelo portal",
  GESTOR: "Registrada pela Mosaico",
  CONTRATO_SERVICO: "Contrato de serviço",
  SISTEMA_COMERCIAL: "Sistema comercial",
};

/** Vendas REGISTRADAS da conta no período. Só números e datas: sem lead, nome ou contato. */
export function Vendas() {
  const { filtros, periodo, alterar } = usarFiltrosDaUrl();
  const deslocamento = (filtros.pagina - 1) * TAMANHO_PAGINA;
  const vendas = usarVendas({ ...periodo, limite: TAMANHO_PAGINA, deslocamento });

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-2xl font-bold text-texto">Vendas</h1>
      <p className="text-sm text-texto-suave">{`Período: últimos ${filtros.dias} dias`}</p>
      {vendas.isPending ? <EstadoCarregando rotulo="Carregando as vendas…" /> : null}
      {vendas.isError ? <ErroTela erro={vendas.error} aoTentarNovamente={() => void vendas.refetch()} /> : null}
      {vendas.isSuccess ? (
        <>
          <p className="text-base text-texto">
            {`${formatarNumero(vendas.data.quantidade)} ${vendas.data.quantidade === 1 ? "venda" : "vendas"} · ${formatarBrl(vendas.data.valorCentavos)}`}
          </p>
          {vendas.data.itens.length === 0 ? (
            <EstadoVazio titulo="Nenhuma venda registrada no período." />
          ) : (
            <>
              <Table aria-label="Vendas registradas" className="max-md:block">
                <TableHeader className="max-md:sr-only">
                  <TableRow>
                    <TableHead scope="col">Registrada em</TableHead>
                    <TableHead scope="col">Origem</TableHead>
                    <TableHead scope="col" className="text-right">Valor</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody className="max-md:block">
                  {vendas.data.itens.map((venda) => (
                    <TableRow key={venda.id} className="max-md:flex max-md:flex-col max-md:border-b max-md:py-2">
                      <TableCell data-label="Registrada em">{formatarDataHora(venda.registradaEm)}</TableCell>
                      <TableCell data-label="Origem">{ORIGEM[venda.origem] ?? "Origem não informada"}</TableCell>
                      <TableCell data-label="Valor" className="text-right tabular-nums">{formatarBrl(venda.valorCentavos)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <Paginacao pagina={filtros.pagina} total={vendas.data.total} limite={TAMANHO_PAGINA} aoMudar={(pagina) => alterar({ pagina })} />
            </>
          )}
        </>
      ) : null}
    </div>
  );
}
