import { falha, ok, type Id, type Relogio, type Resultado } from "@mosaico-crm/kernel";

export const LIMITE_NOME_CRITERIO = 120;
export const LIMITE_DESCRICAO_CRITERIO = 500;

/**
 * Critério da avaliação (plano 005, D6). Os critérios reais são [PENDENTE]: quem os cadastra é o
 * gestor de afiliados ou o CEO. Desativar não apaga: as marcações antigas continuam apontando para
 * ele e o critério deixa de entrar nas avaliações novas.
 */
export interface Criterio {
  id: Id;
  nome: string;
  descricao: string | null;
  ativo: boolean;
  ordem: number;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface DadosCriterio {
  nome: string;
  descricao?: string | null;
  ordem?: number;
  ativo?: boolean;
}

/**
 * Exemplos para desenvolvimento e teste. Todos com a marca EXEMPLO FICTÍCIO e DESLIGADOS: não são
 * critérios aprovados pela Mosaico. O seed só os grava quando a tabela está vazia.
 */
export const CRITERIOS_EXEMPLO_FICTICIO: readonly { nome: string; descricao: string; ordem: number }[] = [
  { nome: "EXEMPLO FICTÍCIO: tem experiência com vendas", descricao: "EXEMPLO FICTÍCIO: critério de demonstração, desligado.", ordem: 10 },
  { nome: "EXEMPLO FICTÍCIO: tem rede de relacionamento", descricao: "EXEMPLO FICTÍCIO: critério de demonstração, desligado.", ordem: 20 },
  { nome: "EXEMPLO FICTÍCIO: disponibilidade para atender", descricao: "EXEMPLO FICTÍCIO: critério de demonstração, desligado.", ordem: 30 },
];

function validar(dados: DadosCriterio): Resultado<void> {
  const nome = dados.nome.trim();
  if (nome.length === 0 || nome.length > LIMITE_NOME_CRITERIO) {
    return falha("VALIDACAO", `O nome do critério precisa ter de 1 a ${LIMITE_NOME_CRITERIO} caracteres.`);
  }
  if (dados.descricao && dados.descricao.length > LIMITE_DESCRICAO_CRITERIO) {
    return falha("VALIDACAO", `A descrição passa de ${LIMITE_DESCRICAO_CRITERIO} caracteres.`);
  }
  if (dados.ordem !== undefined && (!Number.isInteger(dados.ordem) || dados.ordem < 0)) {
    return falha("VALIDACAO", "A ordem precisa ser um número inteiro maior ou igual a zero.");
  }
  return ok(undefined);
}

/** Cria um critério novo. Sem `ativo` informado, ele nasce LIGADO (critério real, não exemplo). */
export function criarCriterio(dados: DadosCriterio, id: Id, relogio: Relogio): Resultado<Criterio> {
  const v = validar(dados);
  if (!v.ok) return v;
  const agora = relogio.agora();
  return ok({
    id,
    nome: dados.nome.trim(),
    descricao: dados.descricao ? dados.descricao : null,
    ativo: dados.ativo ?? true,
    ordem: dados.ordem ?? 0,
    criadoEm: agora,
    atualizadoEm: agora,
  });
}

/** Altera um critério existente. Só os campos informados mudam. */
export function alterarCriterio(atual: Criterio, dados: Partial<DadosCriterio>, relogio: Relogio): Resultado<Criterio> {
  const juntos: DadosCriterio = {
    nome: dados.nome ?? atual.nome,
    descricao: dados.descricao !== undefined ? dados.descricao : atual.descricao,
    ordem: dados.ordem ?? atual.ordem,
    ativo: dados.ativo ?? atual.ativo,
  };
  const v = validar(juntos);
  if (!v.ok) return v;
  return ok({
    ...atual,
    nome: juntos.nome.trim(),
    descricao: juntos.descricao ? juntos.descricao : null,
    ordem: juntos.ordem ?? atual.ordem,
    ativo: juntos.ativo ?? atual.ativo,
    atualizadoEm: relogio.agora(),
  });
}
