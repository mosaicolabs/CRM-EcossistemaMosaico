/**
 * Critérios da avaliação de afiliados (plano 005, D6). Testes em memória, com a leitura real do
 * `atendimento` por baixo. EXEMPLO FICTÍCIO: nomes de teste, sem dado real.
 */
import { describe, expect, it } from "vitest";
import { CRITERIOS_EXEMPLO_FICTICIO } from "../../src/modules/afiliados/index.js";
import { criarMundoAfiliados, REQUEST_ID, usuarioDe } from "./mundo.js";

describe("criterios", () => {
  it("so_gestor_afiliados_ou_ceo_edita_criterios", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const gestor = await usuarioDe(mundo, "GESTOR_AFILIADOS");
    const atendente = await usuarioDe(mundo, "ATENDENTE");
    const parceiro = await usuarioDe(mundo, "GESTOR_PARCEIRO", { contas: [] });
    const inativo = await usuarioDe(mundo, "GESTOR_AFILIADOS", { estado: "INATIVO" });

    for (const quem of [ceo, gestor]) {
      const r = await mundo.criterios.salvar(quem, { nome: "Critério de teste", requestId: REQUEST_ID });
      expect(r.ok).toBe(true);
    }
    for (const quem of [atendente, parceiro, inativo]) {
      const criar = await mundo.criterios.salvar(quem, { nome: "Não deveria", requestId: REQUEST_ID });
      expect(criar).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
      const listar = await mundo.criterios.listar(quem, { incluirInativos: true });
      expect(listar).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    }

    const alvo = await mundo.criterios.salvar(ceo, { nome: "Outro", requestId: REQUEST_ID });
    if (!alvo.ok) throw new Error("setup");
    const negado = await mundo.criterios.desativar(atendente, alvo.valor.id, REQUEST_ID);
    expect(negado).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    const permitido = await mundo.criterios.desativar(gestor, alvo.valor.id, REQUEST_ID);
    expect(permitido).toMatchObject({ ok: true, valor: { ativo: false } });
  });

  it("critério_desativado_nao_aparece_em_nova_avaliacao_mas_fica_no_historico", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const criterio = await mundo.criterios.salvar(ceo, { nome: "Tem rede de contatos", requestId: REQUEST_ID });
    if (!criterio.ok) throw new Error("setup");
    const outro = await mundo.criterios.salvar(ceo, { nome: "Tem disponibilidade", requestId: REQUEST_ID });
    if (!outro.ok) throw new Error("setup");

    const primeiroLead = await mundo.novoLead("AFILIADO");
    const primeira = await mundo.avaliacao.abrir(ceo, primeiroLead.id, REQUEST_ID);
    if (!primeira.ok) throw new Error(primeira.erro.mensagem);
    const marcada = await mundo.avaliacao.marcar(primeiroLead.id, criterio.valor.id, "ATENDE", ceo, "Observação de teste");
    expect(marcada.ok).toBe(true);

    const desligado = await mundo.criterios.desativar(ceo, criterio.valor.id, REQUEST_ID);
    expect(desligado).toMatchObject({ ok: true, valor: { ativo: false } });

    // Lista padrão: o critério desligado some; com incluirInativos, ele ainda aparece.
    const ligados = await mundo.criterios.listar(ceo, { incluirInativos: false });
    if (!ligados.ok) throw new Error("setup");
    expect(ligados.valor.map((c) => c.id)).toEqual([outro.valor.id]);

    // Nova avaliação de outro lead: o critério desligado não entra e não pode ser marcado.
    const segundoLead = await mundo.novoLead("AFILIADO");
    const nova = await mundo.avaliacao.abrir(ceo, segundoLead.id, REQUEST_ID);
    if (!nova.ok) throw new Error(nova.erro.mensagem);
    expect(nova.valor.marcacoes).toEqual([]);
    const tentativa = await mundo.avaliacao.marcar(segundoLead.id, criterio.valor.id, "ATENDE", ceo);
    expect(tentativa).toMatchObject({ ok: false, erro: { codigo: "CONFLITO", detalhes: { motivo: "CRITERIO_INATIVO" } } });

    // A avaliação antiga continua legível: a marcação antiga aponta para o critério desligado.
    const antiga = await mundo.avaliacao.obter(ceo, primeiroLead.id);
    if (!antiga.ok || !antiga.valor) throw new Error("setup");
    expect(antiga.valor.marcacoes).toEqual([
      expect.objectContaining({ criterioId: criterio.valor.id, criterioAtivo: false, valor: "ATENDE", observacao: "Observação de teste" }),
    ]);
  });

  it("seed_de_criterios_so_exemplo_ficticio_desligado", async () => {
    const mundo = criarMundoAfiliados();
    const primeira = await mundo.semear.executar();
    expect(primeira).toEqual({ ok: true, valor: { criados: CRITERIOS_EXEMPLO_FICTICIO.length } });

    const ceo = await usuarioDe(mundo, "CEO");
    const todos = await mundo.criterios.listar(ceo, { incluirInativos: true });
    if (!todos.ok) throw new Error("setup");
    expect(todos.valor).toHaveLength(CRITERIOS_EXEMPLO_FICTICIO.length);
    for (const c of todos.valor) {
      expect(c.ativo).toBe(false);
      expect(c.nome).toContain("EXEMPLO FICTÍCIO");
      expect(c.descricao ?? "").toContain("EXEMPLO FICTÍCIO");
    }

    // Segunda execução não mexe em nada: a tabela já tem critérios.
    const segunda = await mundo.semear.executar();
    expect(segunda).toEqual({ ok: true, valor: { criados: 0 } });
  });

  it("criterio_novo_sem_ordem_vai_para_o_fim", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const primeiro = await mundo.criterios.salvar(ceo, { nome: "Critério A", requestId: REQUEST_ID });
    const segundo = await mundo.criterios.salvar(ceo, { nome: "Critério B", requestId: REQUEST_ID });
    const explicito = await mundo.criterios.salvar(ceo, { nome: "Critério C", ordem: 5, requestId: REQUEST_ID });
    const quarto = await mundo.criterios.salvar(ceo, { nome: "Critério D", requestId: REQUEST_ID });
    if (!primeiro.ok || !segundo.ok || !explicito.ok || !quarto.ok) throw new Error("setup");

    // Sem nenhum critério, a primeira ordem é 10; depois, max(ordem) + 10. A ordem informada é respeitada.
    expect(primeiro.valor.ordem).toBe(10);
    expect(segundo.valor.ordem).toBe(20);
    expect(explicito.valor.ordem).toBe(5);
    expect(quarto.valor.ordem).toBe(30);

    // Desativado também conta: o maior critério (ordem 30) desligado não faz a próxima voltar ao topo.
    const desligado = await mundo.criterios.desativar(ceo, quarto.valor.id, REQUEST_ID);
    expect(desligado).toMatchObject({ ok: true, valor: { ativo: false } });
    const ultimo = await mundo.criterios.salvar(ceo, { nome: "Critério E", requestId: REQUEST_ID });
    if (!ultimo.ok) throw new Error("setup");
    expect(ultimo.valor.ordem).toBe(40);
  });

  it("salvar_valida_nome_e_limites", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const semNome = await mundo.criterios.salvar(ceo, { nome: "   ", requestId: REQUEST_ID });
    expect(semNome).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
    const longo = await mundo.criterios.salvar(ceo, { nome: "x".repeat(121), requestId: REQUEST_ID });
    expect(longo).toMatchObject({ ok: false, erro: { codigo: "VALIDACAO" } });
  });
});
