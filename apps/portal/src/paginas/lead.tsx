import { Link, useOutletContext, useParams } from "react-router";
import type { LeadPortalDetalhe, RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { EstadoCarregando } from "@mosaico-crm/ui";
import { usarLead } from "../api/leads";
import { AcoesLead } from "../componentes/acoes-lead";
import { ErroTela } from "../componentes/erro-tela";
import { formatarDataHora } from "../app/formato";
import { NaoEncontrada } from "./nao-encontrada";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Detalhe de um lead entregue. Nível 2 só lê; nível 3 também age (ações só nesse nível). */
export function Lead() {
  const { id = "" } = useParams();
  if (!UUID.test(id)) return <NaoEncontrada />;
  return <DetalheLead leadId={id} />;
}

function DetalheLead({ leadId }: { leadId: string }) {
  const sessao = useOutletContext<RespostaSessaoPortal>();
  const detalhe = usarLead(leadId);

  if (detalhe.isPending) return <EstadoCarregando rotulo="Carregando o lead…" />;
  if (detalhe.isError) return <ErroTela erro={detalhe.error} aoTentarNovamente={() => void detalhe.refetch()} />;

  const lead = detalhe.data;
  const respostas = lead.respostas !== null && typeof lead.respostas === "object" ? Object.values(lead.respostas) : [];

  return (
    <div className="flex flex-col gap-6">
      <Link to="/leads" className="inline-flex min-h-11 items-center text-sm font-medium text-texto underline underline-offset-4">
        Voltar para leads
      </Link>
      <h1 className="text-2xl font-bold text-texto">Lead</h1>
      <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Campo rotulo="Nome" valor={lead.nome ?? "Sem nome"} />
        <Campo rotulo="Telefone" valor={lead.telefone ?? "—"} />
        <Campo rotulo="E-mail" valor={lead.email ?? "—"} />
        <Campo rotulo="Etapa" valor={lead.etapa.nome} />
        <Campo rotulo="Campanha" valor={lead.campanha ?? "—"} />
        <Campo rotulo="Nicho" valor={lead.nicho ?? "—"} />
        <Campo rotulo="Entregue em" valor={formatarDataHora(lead.entregueEm)} />
      </dl>
      {respostas.length > 0 ? (
        <section aria-labelledby="titulo-respostas" className="flex flex-col gap-3">
          <h2 id="titulo-respostas" className="text-lg font-semibold text-texto">
            Respostas do formulário
          </h2>
          <dl className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {/* O contrato não traz rótulos dos campos: a chave técnica nunca aparece na tela. */}
            {respostas.map((valor, indice) => (
              <Campo
                key={indice}
                rotulo="[PENDENTE: rótulo do campo]"
                valor={typeof valor === "string" || typeof valor === "number" ? String(valor) : "—"}
              />
            ))}
          </dl>
        </section>
      ) : null}
      {sessao.nivel === "3_STATUS" ? <Acoes lead={lead} /> : null}
    </div>
  );
}

/** Lead ganho ou perdido não é movido nem vendido pelo portal: a tela só explica. */
function Acoes({ lead }: { lead: LeadPortalDetalhe }) {
  const encerrado = lead.etapa.categoria === "GANHO" || lead.etapa.categoria === "PERDIDO";
  if (encerrado) {
    return (
      <section aria-label="Situação do lead" className="flex flex-col gap-1">
        <p className="text-base font-semibold text-texto">Este lead já foi encerrado</p>
        <p className="text-sm text-texto-suave">Leads ganhos ou perdidos não são reabertos pelo portal. Fale com a Mosaico se precisar mudar.</p>
      </section>
    );
  }
  return <AcoesLead leadId={lead.id} etapaAtualId={lead.etapa.id} etapas={lead.etapas} />;
}

function Campo({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-md border border-divisor bg-superficie p-3">
      <dt className="text-sm text-texto-suave">{rotulo}</dt>
      <dd className="m-0 break-words text-base text-texto">{valor}</dd>
    </div>
  );
}
