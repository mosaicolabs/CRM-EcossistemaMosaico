import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MemoryRouter, useLocation } from "react-router";
import { vi } from "vitest";
import type { RespostaSessaoPortal } from "@mosaico-crm/contracts";
import { ErroApi, type ClientePortal, type Requisicao } from "../src/api/cliente";
import { ClientePortalProvider } from "../src/api/contexto";
import { Rotas } from "../src/app/rotas";
import { sessaoNivel } from "./ajudas";

/** Dados fictícios: nenhum id, nome, telefone ou e-mail de parceiro real. */
export const IDS = {
  conta: "00000000-0000-4000-8000-000000000001",
  campanha: "00000000-0000-4000-8000-0000000000c1",
  lead: "00000000-0000-4000-8000-0000000000a1",
  leadOutro: "00000000-0000-4000-8000-0000000000a2",
  etapaContato: "00000000-0000-4000-8000-0000000000e1",
  etapaGanho: "00000000-0000-4000-8000-0000000000e2",
  etapaPerdido: "00000000-0000-4000-8000-0000000000e3",
  aviso: "00000000-0000-4000-8000-0000000000b1",
  avisoLido: "00000000-0000-4000-8000-0000000000b2",
  landing: "00000000-0000-4000-8000-0000000000d1",
  venda: "00000000-0000-4000-8000-0000000000f1",
};

export { sessaoNivel };

export const PERIODO = { inicio: "2026-11-08", fim: "2026-12-07" };
const PERIODO_ANTERIOR = { inicio: "2026-10-09", fim: "2026-11-07" };

export const numerosFix = { entradas: 12, novos: 3, emAndamento: 5, ganhos: 2, perdidos: 4, conversao: 0.1667 };

export const resumoFix = {
  periodo: PERIODO,
  anterior: PERIODO_ANTERIOR,
  funil: [{ chave: null, atual: numerosFix, anterior: numerosFix }],
  vendas: { quantidade: 7, valorCentavos: 150000 },
  landings: [],
};

export const funilFix = {
  periodo: PERIODO,
  anterior: PERIODO_ANTERIOR,
  agrupamento: "campanha",
  linhas: [{ chave: { id: IDS.campanha, nome: "Campanha Exemplo" }, atual: numerosFix, anterior: numerosFix }],
};

export const leadItemFix = {
  id: IDS.lead,
  nome: "Pessoa Exemplo",
  telefone: "+55 11 90000-0001",
  email: "pessoa@example.com",
  etapa: { id: IDS.etapaContato, nome: "Em contato", categoria: "EM_ANDAMENTO" as const },
  campanha: "Campanha Exemplo",
  nicho: null,
  entregueEm: "2026-12-01T12:00:00.000Z",
};

export const listaLeadsFix = { itens: [leadItemFix], total: 1, limite: 20, deslocamento: 0 };

/** Etapas do funil do lead, em ordem (o detalhe da API traz essa lista). */
export const etapasFunilFix = [
  { id: IDS.etapaContato, nome: "Em contato", categoria: "EM_ANDAMENTO" as const },
  { id: IDS.etapaGanho, nome: "Venda fechada", categoria: "GANHO" as const },
  { id: IDS.etapaPerdido, nome: "Sem interesse", categoria: "PERDIDO" as const },
];

export const leadDetalheFix = { ...leadItemFix, respostas: { cidade: "Cidade Exemplo" }, etapas: etapasFunilFix };

export const landingsVaziasFix = { itens: [] };
export const landingsComUmaFix = {
  itens: [{ id: IDS.landing, nome: "Landing Exemplo", subdominio: "exemplo", acessos: null }],
};

export const vendasFix = {
  periodo: PERIODO,
  quantidade: 1,
  valorCentavos: 50000,
  itens: [{ id: IDS.venda, origem: "PORTAL", valorCentavos: 50000, registradaEm: "2026-12-02T15:00:00.000Z" }],
  total: 1,
  limite: 20,
  deslocamento: 0,
};

export const avisosFix = {
  itens: [{ id: IDS.aviso, tipo: "LEAD_NOVO", criadoEm: "2026-12-01T10:00:00.000Z", lidoEm: null }],
  total: 1,
  naoLidos: 1,
  limite: 20,
  deslocamento: 0,
};

/**
 * Cliente falso que responde por rota (`"GET /resumo"`). Rota sem resposta falha alto, para que um
 * teste não passe por engano. Resposta de função recebe a requisição (útil para ver a consulta).
 */
export type RespostaFalsa = unknown | Error | ((req: Requisicao) => unknown);

export function clienteDeRotas(sessao: RespostaSessaoPortal, rotas: Record<string, RespostaFalsa>): ClientePortal {
  const requisitar = vi.fn(async (req: Requisicao) => {
    const chave = `${req.metodo} ${req.caminho}`;
    if (!(chave in rotas)) throw new Error(`rota não mockada: ${chave}`);
    const resposta = rotas[chave];
    if (resposta instanceof Error) throw resposta;
    if (typeof resposta === "function") return (resposta as (r: Requisicao) => unknown)(req);
    return resposta;
  });
  return { buscarSessao: vi.fn(async () => sessao), requisitar };
}

/** Mostra o caminho e a busca atuais: os testes conferem que a URL não leva dado pessoal. */
function LocalAtual() {
  const local = useLocation();
  return <output data-testid="local">{`${local.pathname}${local.search}`}</output>;
}

/** Renderiza as rotas do portal (com o Clerk mockado pelo teste) e expõe a URL atual. */
export function renderizarNaRota(cliente: ClientePortal, rota: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={queryClient}>
      <ClientePortalProvider cliente={cliente}>
        <MemoryRouter initialEntries={[rota]}>
          <Rotas />
          <LocalAtual />
        </MemoryRouter>
      </ClientePortalProvider>
    </QueryClientProvider>,
  );
}

export function localAtual(): string {
  return document.querySelector("[data-testid='local']")?.textContent ?? "";
}

/** Erro de API com `requestId`: a mensagem do servidor é um texto que a tela nunca pode mostrar. */
export function erroDoServidor(status: number, codigo: string, requestId: string): ErroApi {
  return new ErroApi({ status, codigo, mensagem: "SQL secreta do servidor", requestId });
}
