import { useMemo, type ReactNode } from "react";
import { createColumnHelper, tableFeatures, useTable, type RowData } from "@tanstack/react-table";
import { Button, EstadoVazio, Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow, cn } from "@mosaico-crm/ui";
import { AcoesLinha, type AcaoLinha } from "./acoes-linha";
import { BarraFerramentas } from "./barra-ferramentas";
import type { FiltrosTabela } from "./estado-url";
import { PaginacaoTabela } from "./paginacao";

export interface ColunaDados<T> {
  id: string;
  cabecalho: string;
  /** Texto da célula; também vira o `title` quando `truncar`. */
  texto?: (item: T) => string;
  /** Conteúdo rico (link, badge). Sem ele, usa `texto`. */
  celula?: (item: T) => ReactNode;
  /** Números: algarismos de largura fixa e alinhados à direita. */
  numerico?: boolean;
  /** Códigos e protocolos: Geist Mono. */
  codigo?: boolean;
  /** Texto longo: corta com reticências e mostra o texto inteiro no `title`. Com `celula`, informe também `texto` (ele vira o `title`). */
  truncar?: boolean;
}

export interface TabelaDadosProps<T extends RowData> {
  /** Nome da tabela (legenda acessível). */
  rotulo: string;
  colunas: readonly ColunaDados<T>[];
  dados: readonly T[];
  idDe: (item: T) => string;
  total: number;
  /** Página atual, a partir de 1. */
  pagina: number;
  limite: number;
  aoMudarPagina: (pagina: number) => void;
  /** Filtros facetados (sem dado pessoal), sincronizados com a URL por `useTabelaNaUrl`. */
  filtros?: FiltrosTabela;
  /** Ação principal (ex.: "Nova conta"). Fica no topo; com a lista vazia, vai para o estado vazio. */
  acaoPrincipal?: ReactNode;
  acoesLinha?: (item: T) => readonly AcaoLinha[];
  /** Como a linha se chama nos rótulos ("Ações de Conta X"). */
  rotuloLinha?: (item: T) => string;
  vazio: { titulo: string; descricao?: string };
}

const features = tableFeatures({});
const ID_ACOES = "__acoes";

function Conteudo<T>({ coluna, item }: { coluna: ColunaDados<T>; item: T }) {
  const texto = coluna.texto?.(item);
  const conteudo = coluna.celula ? coluna.celula(item) : (texto ?? "—");
  if (coluna.truncar) {
    // O `title` leva o texto completo também quando o conteúdo é uma célula customizada.
    return (
      <span className="block max-w-[28ch] truncate" title={texto}>
        {conteudo}
      </span>
    );
  }
  if (coluna.numerico) return <span className="tabular-nums">{conteudo}</span>;
  if (coluna.codigo) return <code className="font-mono text-xs">{conteudo}</code>;
  return <>{conteudo}</>;
}

/** Tabela de dados no padrão Shadcn Admin, sobre TanStack Table; paginação no servidor. */
export function TabelaDados<T extends RowData>(p: TabelaDadosProps<T>) {
  const { colunas, acoesLinha, rotuloLinha, idDe } = p;
  const definicoes = useMemo(() => {
    const ajudante = createColumnHelper<typeof features, T>();
    const base = colunas.map((c) =>
      ajudante.display({
        id: c.id,
        header: c.cabecalho,
        cell: (info) => <Conteudo coluna={c} item={info.row.original} />,
      }),
    );
    if (!acoesLinha) return base;
    return [
      ...base,
      ajudante.display({
        id: ID_ACOES,
        header: "Ações",
        cell: (info) => <AcoesLinha rotuloItem={rotuloLinha ? rotuloLinha(info.row.original) : "este item"} acoes={acoesLinha(info.row.original)} />,
      }),
    ];
  }, [colunas, acoesLinha, rotuloLinha]);

  const tabela = useTable({ features, columns: definicoes, data: p.dados, getRowId: (item) => idDe(item) });
  const numerica = new Set(colunas.filter((c) => c.numerico).map((c) => c.id));

  const vazia = p.dados.length === 0;
  const porFiltro = vazia && (p.filtros?.ativos ?? 0) > 0;

  return (
    <div className="flex flex-col gap-3">
      <BarraFerramentas filtros={p.filtros} acaoPrincipal={vazia && !porFiltro ? undefined : p.acaoPrincipal} />
      {vazia ? (
        porFiltro ? (
          <EstadoVazio
            className="rounded-lg border border-dashed"
            titulo="Nenhum resultado com esses filtros."
            descricao="Mude ou limpe os filtros para ver mais."
            acao={
              <Button variant="outline" onClick={p.filtros?.limpar}>
                Limpar filtros
              </Button>
            }
          />
        ) : (
          <EstadoVazio className="rounded-lg border border-dashed" titulo={p.vazio.titulo} {...(p.vazio.descricao ? { descricao: p.vazio.descricao } : {})} acao={p.acaoPrincipal} />
        )
      ) : (
        <>
          <div className="rounded-lg border bg-card">
            <Table>
              <TableCaption className="sr-only">{p.rotulo}</TableCaption>
              <TableHeader>
                {tabela.getHeaderGroups().map((grupo) => (
                  <TableRow key={grupo.id}>
                    {grupo.headers.map((h) => (
                      <TableHead key={h.id} scope="col" className={cn("px-3", numerica.has(h.column.id) && "text-right", h.column.id === ID_ACOES && "w-12")}>
                        {h.column.id === ID_ACOES ? <span className="sr-only">Ações</span> : h.isPlaceholder ? null : <tabela.FlexRender header={h} />}
                      </TableHead>
                    ))}
                  </TableRow>
                ))}
              </TableHeader>
              <TableBody>
                {tabela.getRowModel().rows.map((linha) => (
                  <TableRow key={linha.id}>
                    {linha.getAllCells().map((celula) => (
                      <TableCell key={celula.id} className={cn("px-3", numerica.has(celula.column.id) && "text-right", celula.column.id === ID_ACOES && "text-right")}>
                        <tabela.FlexRender cell={celula} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          <PaginacaoTabela total={p.total} pagina={p.pagina} limite={p.limite} aoMudarPagina={p.aoMudarPagina} />
        </>
      )}
    </div>
  );
}
