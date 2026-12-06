import { describe, expect, it } from "vitest";
import {
  comandoReceberLead,
  contatoEhEmail,
  contatoEhTelefone,
  dadosAfiliado,
  dadosComprador,
  dadosEmpresa,
  TOKEN_ANTIROBO_DE_TESTE,
} from "../src/index.js";

/**
 * Exemplo de corpo do contrato público (EXEMPLO FICTÍCIO). O plano 007 do Site-Mosaico copia este
 * formato no teste de contrato dele (C5): divergência vira falha de teste lá.
 */
const EXEMPLO_CORPO_AFILIADO = {
  chaveFormulario: "cf_EXEMPLOexemploEXEMPLOexemplo0001",
  idempotencia: "6f1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b",
  dados: {
    nome: "Pessoa Exemplo",
    whatsapp: "(24) 99999-0001",
    email: "pessoa@exemplo.test",
    cidade: "Cidade Exemplo",
    uf: "RJ",
    vendas: "atual",
    segmentos: ["comercio", "saude"],
    frente: "sem-preferencia",
    pagamento: "mei",
    origem: "instagram",
    interesse: { produto: "canella", origem: "seu-produto", em: "2026-12-03T12:00:00.000Z" },
  },
  atribuicao: { origem: "site-renda-mosaico", utm: { source: "instagram", medium: "social" } },
  aceite: { versao: "PENDENTE" },
  antiRobo: { token: TOKEN_ANTIROBO_DE_TESTE },
};

describe("contracts.captacao", () => {
  it("corpo_de_exemplo_valido_e_estrito", () => {
    expect(comandoReceberLead.safeParse(EXEMPLO_CORPO_AFILIADO).success).toBe(true);
    expect(dadosAfiliado.safeParse(EXEMPLO_CORPO_AFILIADO.dados).success).toBe(true);
    expect(comandoReceberLead.safeParse({ ...EXEMPLO_CORPO_AFILIADO, extra: 1 }).success).toBe(false);
    expect(dadosAfiliado.safeParse({ ...EXEMPLO_CORPO_AFILIADO.dados, aceite: true }).success).toBe(false);
    expect(
      dadosAfiliado.safeParse({ ...EXEMPLO_CORPO_AFILIADO.dados, interesse: { produto: "canella", origem: "outra", em: "x" } })
        .success,
    ).toBe(false);
  });

  it("empresa_aceita_email_ou_telefone_no_contato", () => {
    const base = { nome: "Pessoa", empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de exemplo." };
    expect(dadosEmpresa.safeParse({ ...base, contato: "a@exemplo.test" }).success).toBe(true);
    expect(dadosEmpresa.safeParse({ ...base, contato: "(24) 3333-4444" }).success).toBe(true);
    expect(dadosEmpresa.safeParse({ ...base, contato: "123" }).success).toBe(false);
    expect(contatoEhEmail("a@exemplo.test")).toBe(true);
    expect(contatoEhTelefone("+55 (24) 99999-0001")).toBe(true);
    expect(contatoEhTelefone("abc 2499999000")).toBe(false);
  });

  it("telefone_com_zero_de_tronco_vale_como_o_sem_zero", () => {
    const base = { nome: "Pessoa", empresa: "Empresa Exemplo", servico: "nao-sei", objetivo: "Objetivo de exemplo." };
    expect(contatoEhTelefone("(024) 99999-0001")).toBe(true);
    expect(dadosEmpresa.safeParse({ ...base, contato: "(024) 99999-0001" }).success).toBe(true);
    expect(dadosEmpresa.safeParse({ ...base, contato: "(024) 3333-4444" }).success).toBe(true);
    expect(dadosAfiliado.safeParse({ ...EXEMPLO_CORPO_AFILIADO.dados, whatsapp: "(024) 99999-0001" }).success).toBe(true);
    expect(dadosComprador.safeParse({ nome: "Pessoa", telefone: "024999990001" }).success).toBe(true);
    // sem DDD (só o zero e 9 dígitos) continua recusado
    expect(contatoEhTelefone("0 99999-0001")).toBe(false);
  });

  it("comprador_exige_telefone_ou_email", () => {
    expect(dadosComprador.safeParse({ nome: "Pessoa" }).success).toBe(false);
    expect(dadosComprador.safeParse({ nome: "Pessoa", telefone: "24999990001", respostas: { ramo: "x" } }).success).toBe(true);
  });
});
