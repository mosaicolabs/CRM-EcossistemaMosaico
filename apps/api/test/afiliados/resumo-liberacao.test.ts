/**
 * O resumo da avaliação traz a liberação (plano 005, Tarefa E): nula antes de confirmar; depois, quem
 * confirmou e quando. A observação (texto livre) não sai pela API. EXEMPLO FICTÍCIO: textos de teste.
 */
import { describe, expect, it } from "vitest";
import { REQUEST_ID, criarMundoAfiliados, usuarioDe } from "./mundo.js";

const OBSERVACAO = "Conta criada no Sistema Comercial, observação EXEMPLO FICTÍCIO";

describe("resumo da avaliação: liberação (Tarefa E)", () => {
  it("resumo_traz_a_liberacao_so_depois_de_confirmar", async () => {
    const mundo = criarMundoAfiliados();
    const ceo = await usuarioDe(mundo, "CEO");
    const gestor = await usuarioDe(mundo, "GESTOR_AFILIADOS");
    const lead = await mundo.novoLead("AFILIADO");
    const aberta = await mundo.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
    if (!aberta.ok) throw new Error(aberta.erro.mensagem);
    const parceira = mundo.contas.adicionarParceira();
    const decidida = await mundo.decisoes.decidir(lead.id, "APROVAR", [parceira], null, gestor, REQUEST_ID);
    if (!decidida.ok) throw new Error(decidida.erro.mensagem);

    const antes = await mundo.avaliacao.obter(gestor, lead.id);
    if (!antes.ok || antes.valor === null) throw new Error("avaliação deveria existir");
    expect(antes.valor.liberacao).toBeNull();

    const liberada = await mundo.liberacoes.confirmarLiberacao(lead.id, ceo, `  ${OBSERVACAO}  `, REQUEST_ID);
    if (!liberada.ok) throw new Error(liberada.erro.mensagem);

    const depois = await mundo.avaliacao.obter(ceo, lead.id);
    if (!depois.ok || depois.valor === null) throw new Error("avaliação deveria existir");
    // A observação fica gravada e não volta pela leitura (mesmo contrato da Tarefa D).
    expect(depois.valor.liberacao).toEqual({ confirmadaPor: ceo.id, confirmadaEm: mundo.m.acesso.relogio.agora() });
  });
});
