import type { Id } from "@mosaico-crm/kernel";
import {
  Avaliacao,
  AutorizacaoAfiliadosPorAcesso,
  ContasParaDirecionar,
  Criterios,
  Decisoes,
  Entrevistas,
  Liberacoes,
  LeitorDeAfiliadoPorAtendimento,
  Reaberturas,
  RegrasNota,
  SemearCriterios,
  type DependenciasAfiliados,
  type PesosRegraNota,
} from "../../src/modules/afiliados/index.js";
import {
  ContasDeParceiroEmMemoria,
  RepositorioAfiliadosEmMemoria,
  SistemaComercialEmMemoria,
  SituacoesDeAvaliacaoEmMemoria,
} from "../../src/modules/afiliados/testes/index.js";
import { LeitorDeLeads, type DadosAfiliadoLido } from "../../src/modules/atendimento/index.js";
import type { Usuario } from "../../src/modules/acesso/index.js";
import { criarMundoAtendimento, type MundoAtendimento } from "../atendimento/mundo.js";

export const REQUEST_ID = "req-afiliados-1";

/** Pesos de teste (EXEMPLO FICTÍCIO): a regra real é [PENDENTE], cadastrada pelo CEO ou gestor. */
export const PESOS_TESTE: PesosRegraNota = {
  vendas: { atual: 30, passado: 15, nao: 0 },
  segmentos: { comercio: 10, industria: 10, liberais: 5 },
  pagamento: { mei: 20, rpa: 10, indefinido: 0 },
  comoConheceu: { indicacao: 15, instagram: 5, linkedin: 5, evento: 5, outro: 0 },
};

/**
 * Módulo `afiliados` com adaptadores em memória. A leitura do lead é a REAL: a leitura pública do
 * `atendimento` sobre o mundo de teste dele (mesma visibilidade da ficha). Leads e usuários são
 * criados pelo mundo do atendimento (`novoLeadDeTeste`, `acesso.semear`).
 */
export function criarMundoAfiliados(m: MundoAtendimento = criarMundoAtendimento()) {
  const repo = new RepositorioAfiliadosEmMemoria();
  // Porta de situação (Tarefa F) sobre o mesmo repositório: a lista de contatos do HTTP lê daqui.
  const situacoes = new SituacoesDeAvaliacaoEmMemoria(repo);
  const contas = new ContasDeParceiroEmMemoria();
  const sistemaComercial = new SistemaComercialEmMemoria();
  // A unidade de trabalho é a do `acesso`: os eventos confirmados ficam no outbox dela.
  const outbox = m.acesso.outbox;
  const deps: DependenciasAfiliados = {
    uow: m.acesso.uow,
    repo,
    auditoria: m.acesso.auditoria,
    autorizacao: new AutorizacaoAfiliadosPorAcesso(),
    leitor: new LeitorDeAfiliadoPorAtendimento(new LeitorDeLeads(m.deps)),
    outbox,
    contas,
    sistemaComercial,
    relogio: m.acesso.relogio,
  };
  const criterios = new Criterios(deps);
  const avaliacao = new Avaliacao(deps);
  const regras = new RegrasNota(deps);
  const semear = new SemearCriterios(deps);
  const entrevistas = new Entrevistas(deps);
  const decisoes = new Decisoes(deps);
  const reaberturas = new Reaberturas(deps);
  const liberacoes = new Liberacoes(deps);
  const contasParaDirecionar = new ContasParaDirecionar(deps);

  /** Um lead AFILIADO (ou de outra jornada) numa conta nova. */
  async function novoLead(jornada: "AFILIADO" | "EMPRESA" | "COMPRADOR_PARCEIRO", contaId?: Id) {
    return m.novoLeadDeTeste({ jornada, ...(contaId ? { contaId } : {}) });
  }

  /**
   * Um lead AFILIADO com os campos fechados do formulário gravados na jornada. Os pessoais de teste
   * (EXEMPLO FICTÍCIO) entram na linha como no banco; a leitura da nota não pode devolvê-los.
   */
  async function novoAfiliado(dados: DadosDeAfiliadoDeTeste, contaId?: Id) {
    const lead = await novoLead("AFILIADO", contaId);
    m.funisRepo.gravarDadosAfiliado(lead.id, dados);
    return lead;
  }

  return {
    m,
    repo,
    deps,
    contas,
    outbox,
    criterios,
    avaliacao,
    regras,
    semear,
    entrevistas,
    decisoes,
    reaberturas,
    liberacoes,
    contasParaDirecionar,
    sistemaComercial,
    situacoes,
    novoLead,
    novoAfiliado,
  };
}

export type MundoAfiliados = ReturnType<typeof criarMundoAfiliados>;

/** Linha de afiliado de teste: campos fechados mais os pessoais que ficam em `lead_afiliado`/`contato_lead`. */
export type DadosDeAfiliadoDeTeste = DadosAfiliadoLido &
  Partial<{ nome: string; telefone: string; email: string; cidade: string; uf: string; indicacao: string }>;

/** Cria um usuário ATIVO do perfil informado no mundo de acesso de teste. */
export async function usuarioDe(
  mundo: MundoAfiliados,
  perfil: Usuario["perfil"],
  parcial: { estado?: Usuario["estado"]; contas?: Id[] } = {},
): Promise<Usuario> {
  return mundo.m.acesso.semear({ perfil, ...parcial });
}
