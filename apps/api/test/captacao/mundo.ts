import { novoId, type Id } from "@mosaico-crm/kernel";
import { TOKEN_ANTIROBO_DE_TESTE, VERSAO_ACEITE_PENDENTE } from "@mosaico-crm/contracts";
import { EntradaDeLeads } from "../../src/modules/atendimento/index.js";
import {
  AtendimentoPorModulo,
  ReceberLead,
  VerificadorAntiRoboDeTeste,
  type ChaveDaCaptacao,
  type ComandoReceberLead,
  type PoliticaDeCaptacao,
} from "../../src/modules/captacao/index.js";
import {
  ChavesDeFormularioEmMemoria,
  ContadorDeLimiteEmMemoria,
  RepositorioCaptacaoEmMemoria,
} from "../../src/modules/captacao/testes/index.js";
import { criarMundoAtendimento, REQUEST_ID, SEG_A_SEX_8_18 } from "../atendimento/mundo.js";

/** Valor de chave no formato do catálogo (`cf_` + 32). EXEMPLO FICTÍCIO. */
export function valorDeChave(): string {
  return `cf_${novoId().replace(/-/g, "")}`;
}

/** EXEMPLO FICTÍCIO: dados do formulário da Renda Mosaico. */
export function dadosAfiliadoExemplo(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nome: "Pessoa Exemplo Ficticia",
    whatsapp: "(24) 99999-0001",
    email: "Pessoa.Exemplo@Exemplo.test",
    cidade: "Cidade Exemplo",
    uf: "RJ",
    vendas: "atual",
    segmentos: ["comercio"],
    frente: "sem-preferencia",
    pagamento: "mei",
    origem: "instagram",
    ...parcial,
  };
}

/** EXEMPLO FICTÍCIO: dados do formulário /para-empresas. */
export function dadosEmpresaExemplo(parcial: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    nome: "Pessoa Exemplo",
    empresa: "Empresa Exemplo Ltda",
    contato: "contato@empresa-exemplo.test",
    servico: "diagnostico-de-vendas",
    objetivo: "Entender onde as negociações param.",
    ...parcial,
  };
}

/**
 * Captação com o `atendimento` em memória de verdade (funil padrão, fila ATIVA com atendente) e
 * chaves em memória. `politica` padrão: aceite PENDENTE aceito (ambiente de teste).
 */
export async function criarMundoCaptacao(opcoes: { politica?: PoliticaDeCaptacao } = {}) {
  const atendimento = criarMundoAtendimento();
  const { acesso } = atendimento;
  const ceo = await acesso.semear({ perfil: "CEO" });
  const semeado = await atendimento.semear.executar({ requestId: REQUEST_ID, exemploFicticio: true });
  if (!semeado.ok) throw new Error(semeado.erro.mensagem);
  const atendente = await acesso.semear({ perfil: "ATENDENTE" });
  // EXEMPLO FICTÍCIO (D4): expediente 8h–18h seg–sex; interruptor ligado.
  const h = await atendimento.atendentes.definirHorarioTrabalho(ceo, {
    usuarioId: atendente.id,
    intervalos: SEG_A_SEX_8_18,
    requestId: REQUEST_ID,
  });
  if (!h.ok) throw new Error(h.erro.mensagem);
  const d = await atendimento.atendentes.alterarDisponibilidade(atendente, { disponivel: true, requestId: REQUEST_ID });
  if (!d.ok) throw new Error(d.erro.mensagem);
  const repo = new RepositorioCaptacaoEmMemoria();
  const chaves = new ChavesDeFormularioEmMemoria();
  const entradaDeLeads = new EntradaDeLeads(atendimento.deps);
  const receberLead = new ReceberLead({
    uow: atendimento.uow,
    repo,
    chaves,
    atendimento: new AtendimentoPorModulo(entradaDeLeads),
    antiRobo: new VerificadorAntiRoboDeTeste("test"),
    outbox: atendimento.outbox,
    relogio: atendimento.relogio,
    politica: opcoes.politica ?? { aceitaVersaoPendente: true },
  });

  /** Fila ATIVA da jornada (com o atendente disponível) e uma chave ATIVA apontando para ela. */
  async function chaveAtiva(
    jornada: ChaveDaCaptacao["jornada"] = "EMPRESA",
    contaId?: Id,
  ): Promise<{ valor: string; chave: ChaveDaCaptacao }> {
    const { filaId, contas } = await atendimento.filaPronta(ceo, {
      jornada,
      membros: [atendente],
      ...(contaId ? { contas: [contaId] } : {}),
    });
    const chave: ChaveDaCaptacao = {
      chaveId: novoId(),
      jornada,
      contaId: contas[0]!,
      ofertaId: novoId(),
      campanhaId: null,
      nichoId: null,
      filaId,
    };
    const valor = valorDeChave();
    chaves.adicionar(valor, chave);
    return { valor, chave };
  }

  function comando(valor: string, dados: Record<string, unknown>, parcial: Partial<ComandoReceberLead> = {}): ComandoReceberLead {
    return {
      chaveFormulario: valor,
      idempotencia: novoId(),
      dados,
      aceite: { versao: VERSAO_ACEITE_PENDENTE },
      antiRobo: { token: TOKEN_ANTIROBO_DE_TESTE },
      ...parcial,
    };
  }

  return { atendimento, acesso, ceo, atendente, repo, chaves, receberLead, entradaDeLeads, chaveAtiva, comando, contador: new ContadorDeLimiteEmMemoria() };
}
