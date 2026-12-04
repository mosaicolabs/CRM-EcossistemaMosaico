import { novoId } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { criarMundo, REQUEST_ID } from "./mundo.js";

describe("acesso.alterar-contas-do-gestor", () => {
  it("ceo_vincula_contas_existentes_ao_gestor_de_parceiro_e_audita", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const antiga = novoId();
    const alvo = await m.semear({ perfil: "GESTOR_PARCEIRO", contas: [antiga] });
    const a = novoId();
    const b = novoId();
    m.contasExistentes.add(a);
    m.contasExistentes.add(b);

    const r = await m.alterarContas.executar(ceo, { usuarioId: alvo.id, contas: [a, b, a], requestId: REQUEST_ID });

    expect(r.ok).toBe(true);
    expect((await m.usuarios.buscarPorId(alvo.id))?.contasNaCarteira).toEqual([a, b]);
    const registro = m.auditoria.registros.at(-1);
    expect(registro).toMatchObject({
      atorId: ceo.id,
      acao: "usuario.contas_alteradas",
      alvoTipo: "usuario",
      alvoId: alvo.id,
      requestId: REQUEST_ID,
      metadados: { contasAnteriores: antiga, contasNovas: `${a},${b}` },
    });
  });

  it("conta_inexistente_recusada_sem_gravar", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const alvo = await m.semear({ perfil: "GESTOR_PARCEIRO" });
    const existe = novoId();
    m.contasExistentes.add(existe);

    const r = await m.alterarContas.executar(ceo, { usuarioId: alvo.id, contas: [existe, novoId()], requestId: REQUEST_ID });

    expect(!r.ok && r.erro.codigo).toBe("VALIDACAO");
    expect(!r.ok && r.erro.detalhes).toEqual({ campo: "contas" });
    expect((await m.usuarios.buscarPorId(alvo.id))?.contasNaCarteira).toEqual([]);
    expect(m.auditoria.registros).toHaveLength(0);
  });

  it("so_gestor_de_parceiro_tem_carteira", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const atendente = await m.semear({ perfil: "ATENDENTE" });
    const conta = novoId();
    m.contasExistentes.add(conta);

    const r = await m.alterarContas.executar(ceo, { usuarioId: atendente.id, contas: [conta], requestId: REQUEST_ID });

    expect(!r.ok && r.erro.codigo).toBe("CONFLITO");
    expect((await m.usuarios.buscarPorId(atendente.id))?.contasNaCarteira).toEqual([]);
  });

  it("exige_ceo_usuario_existente_e_ativo_ou_convidado", async () => {
    const m = criarMundo();
    const ceo = await m.semear({ perfil: "CEO" });
    const gestor = await m.semear({ perfil: "GESTOR_PARCEIRO" });
    const inativo = await m.semear({ perfil: "GESTOR_PARCEIRO", estado: "INATIVO" });

    const semPermissao = await m.alterarContas.executar(gestor, { usuarioId: gestor.id, contas: [], requestId: "r" });
    expect(!semPermissao.ok && semPermissao.erro.codigo).toBe("SEM_PERMISSAO");
    const inexistente = await m.alterarContas.executar(ceo, { usuarioId: novoId(), contas: [], requestId: "r" });
    expect(!inexistente.ok && inexistente.erro.codigo).toBe("NAO_ENCONTRADO");
    const desativado = await m.alterarContas.executar(ceo, { usuarioId: inativo.id, contas: [], requestId: "r" });
    expect(!desativado.ok && desativado.erro.codigo).toBe("CONFLITO");
  });
});
