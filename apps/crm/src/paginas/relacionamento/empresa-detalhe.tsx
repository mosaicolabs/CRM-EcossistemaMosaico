import { useState } from "react";
import { Link, useParams } from "react-router";
import type { ConsultaContatos, ItemContato, ResumoEmpresaDetalhe } from "@mosaico-crm/contracts";
import { BadgeEtapa, EstadoCarregando, EstadoVazio, Tabs, TabsContent, TabsList, TabsTrigger, cn, focoVisivel } from "@mosaico-crm/ui";
import { useContatos } from "../../api/contatos";
import { useEmpresa } from "../../api/empresas";
import { formatarNumero } from "../../componentes/formato";
import { Iniciais } from "../../componentes/iniciais";
import { Pagina } from "../../componentes/pagina";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";
import { ROTULOS, rotulo } from "../configuracao/rotulos";
import { BadgeSituacao } from "../afiliados/badge-situacao";
import { useNomesDaFila } from "../operacao/nomes-da-fila";

type Aba = "visao" | "compradores" | "afiliados" | "clientes";

/**
 * Ficha de uma empresa do portfólio (plano 004, Tarefa H). As abas dependem do que o SERVIDOR
 * devolveu para quem pede (D10): sem `afiliadosInteressados` não há aba Afiliados; a aba Empresas
 * clientes só existe na conta INTERNA. Nenhuma aba chama a API de uma jornada fora do escopo.
 */
export function EmpresaDetalhe() {
  const { id = "" } = useParams();
  const consulta = useEmpresa(id);
  const [aba, setAba] = useState<Aba>("visao");

  if (consulta.isPending) return <Pagina titulo="Empresa"><EstadoCarregando rotulo="Carregando a empresa…" /></Pagina>;
  if (consulta.isError) {
    return (
      <Pagina titulo="Empresa">
        <AlertaCarregamento erro={consulta.error} aoTentarNovamente={() => void consulta.refetch()} />
        <Link to="/empresas" className={cn("inline-flex min-h-11 items-center text-sm underline", focoVisivel)}>Voltar às empresas</Link>
      </Pagina>
    );
  }
  const empresa = consulta.data;
  const abas = abasDe(empresa);
  const frente = empresa.codigoFrente ? rotulo(ROTULOS.codigoFrente, empresa.codigoFrente) : null;

  return (
    <Pagina
      titulo={empresa.nome}
      descricao={empresa.tipo === "INTERNA" ? "Conta interna (Mosaico)." : `Parceiro${frente ? ` · frente ${frente}` : ""}`}
    >
      <Tabs value={aba} onValueChange={(v) => setAba(v as Aba)}>
        <TabsList aria-label="Seções da empresa" className="flex-wrap">
          {abas.map((a) => (
            <TabsTrigger key={a.valor} value={a.valor} className="min-h-11">
              {a.rotulo}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="visao" className="mt-4">
          <VisaoGeral empresa={empresa} />
        </TabsContent>
        {empresa.abertosPorJornada.COMPRADOR_PARCEIRO !== undefined ? (
          <TabsContent value="compradores" className="mt-4">
            <ListaPessoas contaId={empresa.contaId} jornada="COMPRADOR_PARCEIRO" vazio="Nenhum comprador captado para esta empresa." />
          </TabsContent>
        ) : null}
        {empresa.afiliadosInteressados !== undefined ? (
          <TabsContent value="afiliados" className="mt-4">
            <AbaAfiliados empresa={empresa} />
          </TabsContent>
        ) : null}
        {empresa.tipo === "INTERNA" && empresa.abertosPorJornada.EMPRESA !== undefined ? (
          <TabsContent value="clientes" className="mt-4">
            <ListaPessoas contaId={empresa.contaId} jornada="EMPRESA" vazio="Nenhuma empresa cliente captada ainda." />
          </TabsContent>
        ) : null}
      </Tabs>
    </Pagina>
  );
}

function abasDe(e: ResumoEmpresaDetalhe): { valor: Aba; rotulo: string }[] {
  const lista: { valor: Aba; rotulo: string }[] = [{ valor: "visao", rotulo: "Visão geral" }];
  if (e.abertosPorJornada.COMPRADOR_PARCEIRO !== undefined) lista.push({ valor: "compradores", rotulo: "Compradores" });
  if (e.afiliadosInteressados !== undefined) lista.push({ valor: "afiliados", rotulo: "Afiliados" });
  if (e.tipo === "INTERNA" && e.abertosPorJornada.EMPRESA !== undefined) lista.push({ valor: "clientes", rotulo: "Empresas clientes" });
  return lista;
}

function VisaoGeral({ empresa }: { empresa: ResumoEmpresaDetalhe }) {
  const semFrente = empresa.tipo === "PARCEIRO" && empresa.codigoFrente === null;
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <section className="flex flex-col gap-2 rounded-xl border p-4" aria-labelledby="ofertas-empresa">
        <h2 id="ofertas-empresa" className="text-base font-semibold text-texto">Ofertas</h2>
        {empresa.ofertas.length > 0 ? (
          <ul className="list-disc pl-5 text-sm">{empresa.ofertas.map((o) => <li key={o}>{o}</li>)}</ul>
        ) : (
          <p className="text-sm text-texto-suave">Nenhuma oferta cadastrada.</p>
        )}
      </section>
      {empresa.campanhas === undefined ? null : (
      <section className="flex flex-col gap-2 rounded-xl border p-4" aria-labelledby="operacao-empresa">
        <h2 id="operacao-empresa" className="text-base font-semibold text-texto">Operação</h2>
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt className="text-texto-suave">Campanhas</dt>
          <dd>{empresa.campanhas.length > 0 ? empresa.campanhas.join(", ") : "Nenhuma"}</dd>
          <dt className="text-texto-suave">Chaves de formulário ativas</dt>
          <dd className="font-mono tabular-nums">{empresa.chavesAtivas ?? 0}</dd>
          {empresa.tipo === "PARCEIRO" ? (
            <>
              <dt className="text-texto-suave">Nível do portal</dt>
              <dd>{empresa.nivelPortal == null ? "Não definido" : ROTULOS.nivelPortal[empresa.nivelPortal]}</dd>
            </>
          ) : null}
        </dl>
      </section>
      )}
      <section className="flex flex-col gap-2 rounded-xl border p-4 md:col-span-2" aria-labelledby="abertos-empresa">
        <h2 id="abertos-empresa" className="text-base font-semibold text-texto">Leads abertos, por jornada</h2>
        <p className="text-xs text-texto-suave">As jornadas ficam separadas: não há total geral.</p>
        <dl className="grid gap-2 sm:grid-cols-3">
          {Object.entries(empresa.abertosPorJornada).map(([jornada, n]) => (
            <div key={jornada} className="flex flex-col">
              <dt className="text-sm text-texto-suave">{ROTULOS.jornada[jornada as keyof typeof ROTULOS.jornada]}</dt>
              <dd className="font-mono text-lg font-semibold tabular-nums">{n}</dd>
            </div>
          ))}
        </dl>
      </section>
      {semFrente ? (
        <p className="rounded-xl border border-dashed p-4 text-sm text-texto md:col-span-2">
          Esta empresa ainda não tem frente da Renda Mosaico ligada, então os afiliados interessados não aparecem aqui. Para ligar,
          o CEO escolhe a frente em Configuração › Contas.
        </p>
      ) : null}
    </div>
  );
}

function AbaAfiliados({ empresa }: { empresa: ResumoEmpresaDetalhe }) {
  return (
    <div className="flex flex-col gap-6">
      {empresa.codigoFrente === null ? (
        <p className="rounded-xl border border-dashed p-4 text-sm">
          Esta empresa ainda não tem frente ligada. Para mostrar os afiliados interessados, escolha a frente em Configuração › Contas.
        </p>
      ) : (
        <ListaPessoas
          contaId={empresa.contaId}
          jornada="AFILIADO"
          frente={empresa.codigoFrente}
          vazio="Nenhum afiliado interessado nesta frente ainda."
          descricao="Interessados pela frente ou que clicaram em “Quero indicar”."
        />
      )}
      <AprovadosDaEmpresa contaId={empresa.contaId} />
    </div>
  );
}

/**
 * Aprovados para esta empresa (Tarefa F): a busca de contatos AFILIADO com `contaDirecionadaId`, no
 * corpo do POST. Lista quem aguarda liberação e quem já foi liberado, com a situação em badge. Sem
 * telefone nem e-mail. Quem não vê a jornada AFILIADO não faz a consulta (o servidor responderia 403).
 */
function AprovadosDaEmpresa({ contaId }: { contaId: string }) {
  const nomes = useNomesDaFila();
  const podeVer = (nomes.rotulos.data?.jornadas ?? []).includes("AFILIADO");
  const consulta = useContatos({ jornada: "AFILIADO", pagina: 1, contaDirecionadaId: contaId }, podeVer);
  if (nomes.rotulos.isPending) return <EstadoCarregando rotulo="Carregando os aprovados…" />;
  if (!podeVer) return null;

  return (
    <section className="flex flex-col gap-3 rounded-xl border p-4" aria-labelledby="aprovados-empresa">
      <h2 id="aprovados-empresa" className="text-base font-semibold text-texto">Aprovados para esta empresa</h2>
      {consulta.isPending ? <EstadoCarregando rotulo="Carregando os aprovados…" /> : null}
      {consulta.isError ? <AlertaCarregamento erro={consulta.error} aoTentarNovamente={() => void consulta.refetch()} /> : null}
      {consulta.isSuccess && consulta.data.itens.length === 0 ? (
        <EstadoVazio
          titulo="Nenhum afiliado aprovado para esta empresa ainda"
          descricao="Aparecem aqui quando a avaliação aprova um afiliado e o direciona para esta empresa. Quem aguarda liberação aparece com essa situação até a liberação ser confirmada."
        />
      ) : null}
      {consulta.isSuccess && consulta.data.itens.length > 0 ? (
        <ul className="flex list-none flex-col gap-2 p-0" aria-label="Afiliados aprovados">
          {consulta.data.itens.map((item) => (
            <LinhaAprovado key={item.leadId} item={item} />
          ))}
        </ul>
      ) : null}
      {consulta.isSuccess && consulta.data.total > consulta.data.itens.length ? (
        <p className="text-sm text-texto-suave">{`Mostrando ${consulta.data.itens.length} de ${consulta.data.total} aprovados.`}</p>
      ) : null}
    </section>
  );
}

/** Um aprovado: nome e cidade/UF, com a situação em badge (aguardando liberação ou liberado). */
function LinhaAprovado({ item }: { item: ItemContato }) {
  return (
    <li className="flex flex-wrap items-center gap-3 rounded-lg border p-3">
      <Iniciais nome={item.nome} />
      <div className="min-w-0 flex-1">
        <Link
          to={`/leads/${encodeURIComponent(item.leadId)}`}
          className={cn("flex min-h-11 items-center font-medium underline-offset-4 hover:underline", focoVisivel)}
          title={item.nome ?? "Sem nome"}
        >
          <span className="truncate">{item.nome ?? "Sem nome"}</span>
        </Link>
        {item.rotuloSecundario ? <p className="truncate text-xs text-texto-suave">{item.rotuloSecundario}</p> : null}
      </div>
      <BadgeSituacao situacao={item.situacaoAvaliacao} />
    </li>
  );
}

/** Pessoas de uma jornada nesta empresa, pela busca de contatos (Tarefa G). Sem telefone nem e-mail na tela. */
function ListaPessoas({
  contaId,
  jornada,
  frente,
  vazio,
  descricao,
}: {
  contaId: string;
  jornada: ConsultaContatos["jornada"];
  frente?: NonNullable<ConsultaContatos["frente"]>;
  vazio: string;
  descricao?: string;
}) {
  const consulta = useContatos(
    {
      jornada,
      pagina: 1,
      ...(frente ? { frente, incluirQueroIndicar: true } : { contaId }),
    },
    true,
  );
  if (consulta.isPending) return <EstadoCarregando rotulo="Carregando as pessoas…" />;
  if (consulta.isError) return <AlertaCarregamento erro={consulta.error} aoTentarNovamente={() => void consulta.refetch()} />;
  const itens = consulta.data.itens;
  if (itens.length === 0) return <EstadoVazio titulo={vazio} />;
  return (
    <section className="flex flex-col gap-3" aria-label="Pessoas">
      {descricao ? <p className="text-sm text-texto-suave">{descricao}</p> : null}
      <ul className="flex list-none flex-col gap-2 p-0">
        {itens.map((item) => (
          <LinhaPessoa key={item.leadId} item={item} />
        ))}
      </ul>
      {consulta.data.total > itens.length ? (
        <p className="text-xs text-texto-suave">Mostrando as primeiras {formatarNumero(itens.length)} de {formatarNumero(consulta.data.total)}.</p>
      ) : null}
    </section>
  );
}

function LinhaPessoa({ item }: { item: ItemContato }) {
  return (
    <li className="flex items-center gap-3 rounded-lg border p-3">
      <Iniciais nome={item.nome} />
      <div className="min-w-0 flex-1">
        <Link
          to={`/leads/${encodeURIComponent(item.leadId)}`}
          className={cn("flex min-h-11 items-center font-medium underline-offset-4 hover:underline", focoVisivel)}
          title={item.nome ?? "Sem nome"}
        >
          <span className="truncate">{item.nome ?? "Sem nome"}</span>
        </Link>
        {item.rotuloSecundario ? <p className="truncate text-xs text-texto-suave">{item.rotuloSecundario}</p> : null}
      </div>
      <BadgeEtapa categoria={item.etapa.categoriaBase} tom={item.etapa.categoriaBase === "PERDIDO" ? "erro" : item.etapa.categoriaBase === "GANHO" ? "sucesso" : "neutro"}>
        {item.etapa.nome}
      </BadgeEtapa>
      <span className="hidden text-xs text-texto-suave sm:inline">{item.responsavel ?? "Sem responsável"}</span>
    </li>
  );
}
