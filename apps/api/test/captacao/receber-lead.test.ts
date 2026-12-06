import { describe, expect, it } from "vitest";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { TOKEN_ANTIROBO_DE_TESTE } from "@mosaico-crm/contracts";
import { LEAD_ATRIBUIDO } from "../../src/modules/atendimento/index.js";
import {
  LEAD_RECEBIDO,
  VerificadorAntiRoboDeTeste,
  criarVerificadorAntiRobo,
} from "../../src/modules/captacao/index.js";
import { criarMundoCaptacao, dadosAfiliadoExemplo, dadosEmpresaExemplo, valorDeChave } from "./mundo.js";

const CTX = { requestId: "req-captacao-1", ip: "203.0.113.10" };

describe("captacao.receber-lead", () => {
  it("reenvio_mesma_idempotencia_nao_duplica", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const cmd = m.comando(valor, dadosEmpresaExemplo());
    const r1 = await m.receberLead.executar(cmd, CTX);
    // Mesmo conteúdo, mesma idempotência, token anti-robô novo (ele não entra no hash).
    const r2 = await m.receberLead.executar({ ...cmd, antiRobo: { token: TOKEN_ANTIROBO_DE_TESTE } }, CTX);
    if (!r1.ok || !r2.ok) throw new Error("falhou");
    expect(r2.valor.protocolo).toBe(r1.valor.protocolo);
    expect(m.repo.recibos).toHaveLength(1);
    expect(m.entradaDeLeads).toBeDefined();
    expect(m.atendimento.entradasRepo.contatos).toHaveLength(1);
    expect(m.atendimento.outbox.eventos.filter((e) => e.tipo === LEAD_RECEBIDO)).toHaveLength(1);
  });

  it("mesma_idempotencia_conteudo_diferente_conflito", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const cmd = m.comando(valor, dadosEmpresaExemplo());
    expect((await m.receberLead.executar(cmd, CTX)).ok).toBe(true);
    const r = await m.receberLead.executar({ ...cmd, dados: dadosEmpresaExemplo({ objetivo: "Outro objetivo bem diferente." }) }, CTX);
    expect(r).toEqual({
      ok: false,
      erro: expect.objectContaining({ codigo: "CONFLITO", detalhes: { campo: "idempotencia", motivo: "IDEMPOTENCIA_REUTILIZADA" } }),
    });
    expect(m.repo.recibos).toHaveLength(1);
  });

  it("reenvio_mesma_jornada_e_conta_vira_historico", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const r1 = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo({ contato: "(24) 99999-0001" })), CTX);
    // Idempotência nova, mesmo telefone em outro formato.
    const r2 = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo({ contato: "5524999990001" })), CTX);
    if (!r1.ok || !r2.ok) throw new Error("falhou");
    expect(r2.valor.protocolo).not.toBe(r1.valor.protocolo);
    expect(m.atendimento.entradasRepo.contatos).toHaveLength(1);
    const leadId = m.atendimento.entradasRepo.contatos[0]!.leadId;
    const historico = await m.entradaDeLeads.historico(leadId);
    expect(historico.map((h) => h.tipo)).toEqual(["RECEBIDO", "REENVIO"]);
    expect(m.repo.recibos.map((r) => [r.leadId, r.novoLead])).toEqual([
      [leadId, true],
      [leadId, false],
    ]);
    // Uma distribuição só: um LeadAtribuido; dois LeadRecebido.
    expect(m.atendimento.outbox.eventos.filter((e) => e.tipo === LEAD_ATRIBUIDO)).toHaveLength(1);
    expect(m.atendimento.outbox.eventos.filter((e) => e.tipo === LEAD_RECEBIDO)).toHaveLength(2);
  });

  it("telefone_com_zero_de_tronco_nao_duplica_o_lead", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const r1 = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo({ contato: "(021) 99999-9999" })), CTX);
    const r2 = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo({ contato: "21 99999-9999" })), CTX);
    if (!r1.ok || !r2.ok) throw new Error("falhou");
    expect(m.atendimento.entradasRepo.contatos).toHaveLength(1);
    expect(m.atendimento.entradasRepo.contatos[0]?.telefone).toBe("5521999999999");
    const leadId = m.atendimento.entradasRepo.contatos[0]!.leadId;
    expect((await m.entradaDeLeads.historico(leadId)).map((h) => h.tipo)).toEqual(["RECEBIDO", "REENVIO"]);
  });

  it("mesmo_email_telefone_diferente_vira_historico", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("AFILIADO");
    const r1 = await m.receberLead.executar(m.comando(valor, dadosAfiliadoExemplo()), CTX);
    const r2 = await m.receberLead.executar(
      m.comando(valor, dadosAfiliadoExemplo({ whatsapp: "(21) 98888-7777", email: "  pessoa.exemplo@exemplo.TEST " })),
      CTX,
    );
    if (!r1.ok || !r2.ok) throw new Error("falhou");
    expect(m.atendimento.entradasRepo.contatos).toHaveLength(1);
    const leadId = m.atendimento.entradasRepo.contatos[0]!.leadId;
    expect((await m.entradaDeLeads.historico(leadId)).map((h) => h.tipo)).toEqual(["RECEBIDO", "REENVIO"]);
  });

  it("mesmo_telefone_outra_jornada_cria_outro_registro_com_aviso", async () => {
    const m = await criarMundoCaptacao();
    const afiliado = await m.chaveAtiva("AFILIADO");
    const empresa = await m.chaveAtiva("EMPRESA");
    await m.receberLead.executar(m.comando(afiliado.valor, dadosAfiliadoExemplo({ whatsapp: "(24) 99999-0001" })), CTX);
    await m.receberLead.executar(m.comando(empresa.valor, dadosEmpresaExemplo({ contato: "24 99999-0001" })), CTX);
    const contatos = m.atendimento.entradasRepo.contatos;
    expect(contatos.map((c) => c.jornada).sort()).toEqual(["AFILIADO", "EMPRESA"]);
    const [a, b] = contatos.map((c) => c.leadId) as [Id, Id];
    expect(a).not.toBe(b);
    expect(await m.entradaDeLeads.possiveisMesmoContato(a)).toEqual([b]);
    expect(await m.entradaDeLeads.possiveisMesmoContato(b)).toEqual([a]);
  });

  it("interesse_morno_gravado_separado_da_frente", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("AFILIADO");
    const em = "2026-12-03T11:59:00.000Z";
    const r = await m.receberLead.executar(
      m.comando(valor, dadosAfiliadoExemplo({ frente: "sem-preferencia", interesse: { produto: "canella", origem: "seu-produto", em } })),
      CTX,
    );
    if (!r.ok) throw new Error(r.erro.mensagem);
    const leadId = m.atendimento.entradasRepo.contatos[0]!.leadId;
    expect(m.atendimento.entradasRepo.detalhes.get(leadId)).toMatchObject({
      jornada: "AFILIADO",
      frente: "sem-preferencia",
      interesse: { produto: "canella", origem: "seu-produto", em: new Date(em) },
    });
  });

  it("atribuicao_gravada", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const landingId = novoId();
    const r = await m.receberLead.executar(
      m.comando(valor, dadosEmpresaExemplo(), {
        atribuicao: {
          origem: "site-para-empresas",
          utm: { source: "meta", medium: "cpc", campaign: "exemplo", content: "anuncio-a", term: "vendas" },
          fbclid: "fb.exemplo",
          gclid: "g.exemplo",
          landingId,
        },
      }),
      CTX,
    );
    if (!r.ok) throw new Error(r.erro.mensagem);
    expect(m.repo.atribuicoes).toEqual([
      {
        reciboId: m.repo.recibos[0]!.id,
        leadId: m.repo.recibos[0]!.leadId,
        origem: "site-para-empresas",
        utm: { source: "meta", medium: "cpc", campaign: "exemplo", content: "anuncio-a", term: "vendas" },
        fbclid: "fb.exemplo",
        gclid: "g.exemplo",
        landingId,
      },
    ]);
  });

  it("chave_invalida_ou_inativa_rejeitada", async () => {
    const m = await criarMundoCaptacao();
    const { chave } = await m.chaveAtiva("EMPRESA");
    const inativa = valorDeChave();
    m.chaves.adicionar(inativa, chave, false);
    const rInativa = await m.receberLead.executar(m.comando(inativa, dadosEmpresaExemplo()), CTX);
    const rInexistente = await m.receberLead.executar(m.comando(valorDeChave(), dadosEmpresaExemplo()), CTX);
    const rLixo = await m.receberLead.executar(m.comando("nao-e-chave", dadosEmpresaExemplo()), CTX);
    expect(rInativa).toEqual({ ok: false, erro: { codigo: "CHAVE_INVALIDA", mensagem: "Formulário indisponível." } });
    // Uma resposta só para inativa, inexistente e malformada (sem oráculo de chaves).
    expect(rInexistente).toEqual(rInativa);
    expect(rLixo).toEqual(rInativa);
    expect(m.repo.recibos).toHaveLength(0);
  });

  it("antirobo_reprovado_rejeitado", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    const r = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo(), { antiRobo: { token: "qualquer" } }), CTX);
    expect(r).toEqual({ ok: false, erro: expect.objectContaining({ codigo: "VALIDACAO", detalhes: { campo: "antiRobo" } }) });
    expect(m.repo.recibos).toHaveLength(0);
    expect(m.atendimento.outbox.eventos).toHaveLength(0);
  });

  it("aceite_pendente_recusado_em_producao", async () => {
    const m = await criarMundoCaptacao({ politica: { aceitaVersaoPendente: false } });
    const { valor } = await m.chaveAtiva("EMPRESA");
    const pendente = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo()), CTX);
    expect(pendente).toEqual({
      ok: false,
      erro: expect.objectContaining({ codigo: "VALIDACAO", detalhes: { campo: "aceite.versao" } }),
    });
    const versionado = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo(), { aceite: { versao: "2026-12-v1" } }), CTX);
    expect(versionado.ok).toBe(true);
    expect(m.repo.recibos[0]!.aceiteVersao).toBe("2026-12-v1");
  });

  it("contato_empresa_detecta_email_ou_telefone", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo({ contato: "  Contato@Empresa-Exemplo.TEST " })), CTX);
    await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo({ contato: "(24) 3333-4444" })), CTX);
    expect(m.atendimento.entradasRepo.contatos.map((c) => ({ telefone: c.telefone, email: c.email }))).toEqual([
      { telefone: null, email: "contato@empresa-exemplo.test" },
      { telefone: "552433334444", email: null },
    ]);
    const invalido = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo({ contato: "nem um nem outro" })), CTX);
    expect(invalido).toEqual({
      ok: false,
      erro: expect.objectContaining({ codigo: "VALIDACAO", detalhes: { campo: "dados.contato" } }),
    });
  });

  it("dados_validados_pelo_esquema_da_jornada_da_chave", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("AFILIADO");
    // Dados de empresa numa chave de afiliado: recusados, só com o nome do campo.
    const r = await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo()), CTX);
    expect(r).toEqual({ ok: false, erro: expect.objectContaining({ codigo: "VALIDACAO" }) });
    expect(JSON.stringify(r)).not.toContain("Empresa Exemplo");
  });

  it("sucesso_so_apos_commit", async () => {
    const m = await criarMundoCaptacao();
    const { valor } = await m.chaveAtiva("EMPRESA");
    m.repo.falharEm = "salvarIdempotencia";
    await expect(m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo()), CTX)).rejects.toThrow();
    // Nada ficou: nem lead, nem contato, nem recibo, nem atribuição, nem evento.
    expect(m.atendimento.entradasRepo.contatos).toHaveLength(0);
    expect(m.atendimento.entradasRepo.historico).toHaveLength(0);
    expect(m.atendimento.funisRepo.linhasDeJornada.size).toBe(0);
    expect(m.repo.recibos).toHaveLength(0);
    expect(m.repo.atribuicoes).toHaveLength(0);
    expect(m.atendimento.outbox.eventos).toHaveLength(0);
  });

  it("lead_recebido_so_com_ids", async () => {
    const m = await criarMundoCaptacao();
    const { valor, chave } = await m.chaveAtiva("EMPRESA");
    await m.receberLead.executar(m.comando(valor, dadosEmpresaExemplo()), CTX);
    const evento = m.atendimento.outbox.eventos.find((e) => e.tipo === LEAD_RECEBIDO)!;
    expect(Object.keys(evento.dados as object).sort()).toEqual(
      ["chaveId", "contaId", "jornada", "leadId", "novoLead", "ofertaId", "reciboId"].sort(),
    );
    expect(evento.dados).toMatchObject({ chaveId: chave.chaveId, jornada: "EMPRESA", novoLead: true });
    expect(JSON.stringify(m.atendimento.outbox.eventos)).not.toMatch(/exemplo\.test|Pessoa Exemplo|99999/);
  });

  it("adaptador_antirobo_de_teste_recusado_em_producao", () => {
    expect(() => new VerificadorAntiRoboDeTeste("production")).toThrow(/recusado/);
    expect(() => criarVerificadorAntiRobo("production")).toThrow(/recusado/);
    expect(() => criarVerificadorAntiRobo("development")).not.toThrow();
    expect(() => criarVerificadorAntiRobo("test")).not.toThrow();
  });
});
