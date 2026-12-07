/**
 * Nota automática explicável e regra versionada (plano 005, Tarefa B, D7). Funções puras e casos de
 * uso em memória. EXEMPLO FICTÍCIO: pesos e nomes de teste; a regra real é [PENDENTE].
 */
import { ORIGENS_AFILIADO, PAGAMENTOS_AFILIADO, SEGMENTOS_AFILIADO, VENDAS_AFILIADO } from "@mosaico-crm/contracts";
import { describe, expect, it } from "vitest";
import {
  Nota,
  VALORES_DO_FORMULARIO,
  validarRegraNota,
  type DadosAfiliadoParaNota,
} from "../../src/modules/afiliados/index.js";
import { PESOS_TESTE, REQUEST_ID, criarMundoAfiliados, usuarioDe } from "./mundo.js";

const REGRA = { versao: 1, pesos: PESOS_TESTE, bonusMorno: 12 };
const BASE: DadosAfiliadoParaNota = {
  vendas: "atual",
  segmentos: ["comercio"],
  pagamento: "mei",
  comoConheceu: "indicacao",
  interesse: false,
};

describe("nota (função pura)", () => {
  it("morno_soma_bonus_configurado", () => {
    const semMorno = Nota.calcular(BASE, REGRA);
    const comMorno = Nota.calcular({ ...BASE, interesse: true }, REGRA);
    expect(comMorno.total).toBe(semMorno.total + 12);
    expect(comMorno.parcelas).toContainEqual({ campo: "interesse", valor: "morno", pontos: 12 });
    expect(semMorno.parcelas).toContainEqual({ campo: "interesse", valor: "sem sinal", pontos: 0 });
  });

  it("nota_decomposta_soma_total", () => {
    const nota = Nota.calcular(
      {
        vendas: "passado",
        segmentos: ["comercio", "industria"],
        pagamento: "rpa",
        comoConheceu: "instagram",
        interesse: true,
      },
      REGRA,
    );
    // vendas 15 + comércio 10 + indústria 10 + rpa 10 + instagram 5 + morno 12
    expect(nota.total).toBe(62);
    expect(nota.parcelas.reduce((soma, p) => soma + p.pontos, 0)).toBe(nota.total);
    expect(nota.versaoRegra).toBe(1);
  });

  it("valor_fora_da_regra_vale_zero_e_aparece_na_parcela", () => {
    const regraSemNao = { ...REGRA, pesos: { ...PESOS_TESTE, vendas: { atual: 30, passado: 15 } } };
    const nota = Nota.calcular({ ...BASE, vendas: "nao" }, regraSemNao);
    expect(nota.parcelas).toContainEqual({ campo: "vendas", valor: "nao", pontos: 0 });
    // Resposta ausente (lead antigo, sem captação) também vale zero e aparece como sem resposta.
    const semResposta = Nota.calcular({ ...BASE, vendas: null, segmentos: [] }, REGRA);
    expect(semResposta.parcelas).toContainEqual({ campo: "vendas", valor: "sem resposta", pontos: 0 });
    expect(semResposta.parcelas).toContainEqual({ campo: "segmentos", valor: "sem resposta", pontos: 0 });
  });

  it("regra_so_aceita_valores_do_contrato_do_formulario", async () => {
    // A lista do domínio é a do contrato do formulário (drift quebra este teste).
    expect(VALORES_DO_FORMULARIO.vendas).toEqual(VENDAS_AFILIADO);
    expect(VALORES_DO_FORMULARIO.segmentos).toEqual(SEGMENTOS_AFILIADO);
    expect(VALORES_DO_FORMULARIO.pagamento).toEqual(PAGAMENTOS_AFILIADO);
    expect(VALORES_DO_FORMULARIO.comoConheceu).toEqual(ORIGENS_AFILIADO);

    const valor = (pesos: typeof PESOS_TESTE, bonusMorno = 0) => validarRegraNota({ pesos, bonusMorno });
    expect(valor(PESOS_TESTE)).toMatchObject({ ok: true });
    expect(valor({ ...PESOS_TESTE, vendas: { ...PESOS_TESTE.vendas, inventado: 5 } })).toMatchObject({
      ok: false,
      erro: { codigo: "VALIDACAO" },
    });
    expect(valor({ ...PESOS_TESTE, segmentos: { ...PESOS_TESTE.segmentos, "outro-setor": 5 } })).toMatchObject({
      ok: false,
      erro: { codigo: "VALIDACAO" },
    });
    expect(valor({ ...PESOS_TESTE, vendas: { atual: 101 } })).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    expect(valor({ ...PESOS_TESTE, vendas: { atual: -1 } })).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    expect(valor({ ...PESOS_TESTE, vendas: { atual: 1.5 } })).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    expect(valor(PESOS_TESTE, 101)).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    expect(valor(PESOS_TESTE, -1)).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
  });

  it("nota_nao_usa_dado_pessoal", () => {
    // A entrada da nota só tem campos fechados e o sinal morno: nenhum nome, contato, cidade ou indicação.
    expect(Object.keys(BASE).sort()).toEqual(["comoConheceu", "interesse", "pagamento", "segmentos", "vendas"]);
    const nota = Nota.calcular({ ...BASE, interesse: true }, REGRA);
    for (const parcela of nota.parcelas) {
      expect(Object.keys(parcela).sort()).toEqual(["campo", "pontos", "valor"]);
      expect(["vendas", "segmentos", "pagamento", "comoConheceu", "interesse"]).toContain(parcela.campo);
    }
  });
});

describe("regras e notas (casos de uso, em memória)", () => {
  it("sem_regra_ativa_nota_fica_pendente", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const lead = await mundo.novoAfiliado({ vendas: "atual", segmentos: ["comercio"], pagamento: "mei", comoConheceu: "indicacao", interesse: false });

    expect(await mundo.regras.ativa(ceo)).toEqual({ ok: true, valor: null });
    const aberta = await mundo.avaliacao.abrir(ceo, lead.id);
    if (!aberta.ok) throw new Error("setup");
    expect(aberta.valor.notas).toEqual([]);

    const recalculo = await mundo.avaliacao.recalcularNota(ceo, lead.id);
    expect(recalculo).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "NOTA_SEM_REGRA_ATIVA" } } });
    expect(mundo.repo.notas.size).toBe(0);
  });

  it("mudar_regra_nao_altera_notas_antigas", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const dados = { vendas: "atual", segmentos: ["comercio"], pagamento: "mei", comoConheceu: "indicacao", interesse: true };
    const leadA = await mundo.novoAfiliado({ ...dados });
    const leadB = await mundo.novoAfiliado({ ...dados });

    const v1 = await mundo.regras.publicarNovaVersao(ceo, PESOS_TESTE, 12, REQUEST_ID);
    if (!v1.ok) throw new Error("setup");
    const avaliacaoA = await mundo.avaliacao.abrir(ceo, leadA.id);
    if (!avaliacaoA.ok) throw new Error("setup");
    const notaA = avaliacaoA.valor.notas[0];
    expect(notaA).toMatchObject({ regraVersao: 1, total: 30 + 10 + 20 + 15 + 12 });

    const pesosNovos = { ...PESOS_TESTE, vendas: { atual: 1, passado: 1, nao: 0 } };
    const v2 = await mundo.regras.publicarNovaVersao(ceo, pesosNovos, 0, REQUEST_ID);
    if (!v2.ok) throw new Error("setup");
    expect(v2.valor).toMatchObject({ versao: 2, ativa: true });

    // A regra antiga ficou inativa; a nota gravada com ela continua intacta.
    const historico = await mundo.regras.historico(ceo);
    if (!historico.ok) throw new Error("setup");
    expect(historico.valor.map((r) => [r.versao, r.ativa])).toEqual([
      [2, true],
      [1, false],
    ]);

    const avaliacaoB = await mundo.avaliacao.abrir(ceo, leadB.id);
    if (!avaliacaoB.ok) throw new Error("setup");
    expect(avaliacaoB.valor.notas[0]).toMatchObject({ regraVersao: 2, total: 1 + 10 + 20 + 15 });

    const releitura = await mundo.avaliacao.obter(ceo, leadA.id);
    if (!releitura.ok || !releitura.valor) throw new Error("setup");
    expect(releitura.valor.notas).toEqual([notaA]);

    // Recalcular com a regra atual cria nota nova e mantém a antiga no histórico.
    const recalculada = await mundo.avaliacao.recalcularNota(ceo, leadA.id);
    if (!recalculada.ok) throw new Error("setup");
    expect(recalculada.valor.notas.map((n) => n.regraVersao)).toEqual([1, 2]);
    expect(recalculada.valor.notas[0]).toEqual(notaA);
  });

  it("publicar_regra_invalida_nao_cria_versao", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const invalida = await mundo.regras.publicarNovaVersao(
      ceo,
      { ...PESOS_TESTE, vendas: { ...PESOS_TESTE.vendas, inventado: 5 } },
      0,
      REQUEST_ID,
    );
    expect(invalida).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    expect(mundo.repo.regras.size).toBe(0);
  });

  it("atendente_nao_publica_regra_nem_le_historico", async () => {
    const mundo = criarMundoAfiliados();
    const atendente = await usuarioDe(mundo, "ATENDENTE");
    expect(await mundo.regras.publicarNovaVersao(atendente, PESOS_TESTE, 0, REQUEST_ID)).toMatchObject({
      ok: false,
      erro: { codigo: "SEM_PERMISSAO" },
    });
    expect(await mundo.regras.ativa(atendente)).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    expect(await mundo.regras.historico(atendente)).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    expect(mundo.repo.regras.size).toBe(0);
  });
});
