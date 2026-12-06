import type { Id, Outbox, Relogio, Resultado, Transacao, UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import type { Atribuicao, Recibo, RegistroIdempotencia } from "../dominio/recibo.js";
import type { Jornada } from "../dominio/tipos.js";

/** Recibos, idempotência e atribuição (schema `captacao`). */
export interface RepositorioCaptacao {
  /** Serializa, até o fim da transação, os envios com a mesma chave de idempotência. */
  travarIdempotencia(tx: Transacao, chave: Id): Promise<void>;
  buscarIdempotencia(chave: Id, tx: Transacao): Promise<RegistroIdempotencia | null>;
  salvarRecibo(tx: Transacao, recibo: Recibo): Promise<void>;
  salvarAtribuicao(tx: Transacao, reciboId: Id, leadId: Id, atribuicao: Atribuicao): Promise<void>;
  salvarIdempotencia(tx: Transacao, registro: RegistroIdempotencia): Promise<void>;
}

/** O que a captação precisa saber da chave de formulário (pelo `catalogo`, no adaptador). */
export interface ChaveDaCaptacao {
  chaveId: Id;
  jornada: Jornada;
  contaId: Id;
  ofertaId: Id;
  campanhaId: Id | null;
  nichoId: Id | null;
  filaId: Id;
}

/**
 * Resolve a chave do formulário. Devolve `null` para chave inexistente E para chave inativa: a
 * porta pública não pode servir de oráculo de chaves (uma resposta só para os dois casos).
 */
export interface ChavesDeFormulario {
  resolver(valor: string, tx: Transacao): Promise<ChaveDaCaptacao | null>;
}

export interface ContatoInformado {
  telefone: string | null;
  email: string | null;
}

export type DetalhesInformados =
  | {
      jornada: "AFILIADO";
      nome: string;
      cidade: string;
      uf: string;
      vendas: string;
      segmentos: string[];
      frente: string;
      pagamento: string;
      comoConheceu: string;
      indicacao: string | null;
      interesse: { produto: string; origem: string; em: Date } | null;
    }
  | { jornada: "EMPRESA"; nome: string; empresa: string; servico: string; objetivo: string }
  | { jornada: "COMPRADOR_PARCEIRO"; nome: string; respostas: Record<string, string> | null };

/** Entrada do lead no `atendimento` (pela interface pública dele, no adaptador), na mesma transação. */
export interface AtendimentoDaCaptacao {
  registrarEntrada(
    tx: Transacao,
    entrada: {
      contaId: Id;
      ofertaId: Id;
      campanhaId: Id | null;
      nichoId: Id | null;
      filaId: Id;
      contato: ContatoInformado;
      detalhes: DetalhesInformados;
      referenciaId: Id;
    },
    instante: Date,
    contexto: { requestId: string },
  ): Promise<Resultado<{ leadId: Id; novo: boolean }>>;
}

/**
 * Verificação anti-robô (D8). Adaptador real: Turnstile (antes de qualquer captação real). O de
 * teste só sobe em `development`/`test`.
 */
export interface VerificadorAntiRobo {
  verificar(token: string, ip: string | null): Promise<boolean>;
}

/** Contador do limite de envios (janela fixa). A chave já chega como hash: nada de IP em claro. */
export interface ContadorDeLimite {
  incrementar(chave: string, janelaMs: number, agora: Date): Promise<{ total: number; reiniciaEm: Date }>;
}

export interface PoliticaDeCaptacao {
  /** Aceite com versão `PENDENTE` só em `development`/`test` (D13). */
  aceitaVersaoPendente: boolean;
}

export interface DependenciasCaptacao {
  uow: UnidadeDeTrabalho;
  repo: RepositorioCaptacao;
  chaves: ChavesDeFormulario;
  atendimento: AtendimentoDaCaptacao;
  antiRobo: VerificadorAntiRobo;
  outbox: Outbox;
  relogio: Relogio;
  politica: PoliticaDeCaptacao;
}
