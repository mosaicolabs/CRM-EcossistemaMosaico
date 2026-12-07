import request from "supertest";
import { describe, expect, it } from "vitest";
import { respostaListaEmpresas, resumoEmpresaDetalhe } from "@mosaico-crm/contracts";
import { novoId, type Id } from "@mosaico-crm/kernel";
import type { LinhaEmpresaLida } from "../../src/modules/painel/index.js";
import { criarAmbienteHttp } from "../http/ajudantes-http.js";

/** Empresas do portfólio (plano 004, Tarefa H): escopo, carteira, afiliados (D10) e códigos de frente. */
const auth = (t: string) => ({ Authorization: `Bearer ${t}` });
const BASE = "/api/crm/v1/painel/empresas";
const CATALOGO = "/api/crm/v1/catalogo/contas";

/** EXEMPLO FICTÍCIO: nomes de conta de teste, sem dado de parceiro real. */
function linha(contaId: Id, nome: string, extra: Partial<LinhaEmpresaLida> = {}): LinhaEmpresaLida {
  return {
    contaId,
    nome,
    tipo: "PARCEIRO",
    codigoFrente: null,
    nivelPortal: null,
    ofertas: ["Oferta EXEMPLO FICTÍCIO"],
    campanhas: [],
    chavesAtivas: 0,
    abertos: { AFILIADO: 2, EMPRESA: 1, COMPRADOR_PARCEIRO: 3 },
    afiliadosInteressados: 4,
    ...extra,
  };
}

describe("empresas do portfólio (plano 004, Tarefa H)", () => {
  it("afiliados_so_para_ceo_e_gestor_afiliados", async () => {
    const amb = await criarAmbienteHttp();
    const conta = novoId();
    amb.leitorEmpresas.linhas = [linha(conta, "Empresa Exemplo A", { codigoFrente: "radio" })];
    await amb.entrar("CEO", "tok-ceo");
    await amb.entrar("ATENDENTE", "tok-atendente");
    await amb.entrar("GESTOR_AFILIADOS", "tok-afiliados");
    const gestorParceiro = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO", contas: [conta] });
    amb.mundo.identidade.aceitarToken("tok-parceiro", { idExterno: gestorParceiro.idExterno!, emailVerificado: null });

    expect((await request(amb.app).get(BASE)).status).toBe(401);
    expect((await request(amb.app).get(BASE).set(auth("tok-atendente"))).status).toBe(403);

    const ceo = respostaListaEmpresas.parse((await request(amb.app).get(BASE).set(auth("tok-ceo"))).body);
    expect(ceo.itens[0]?.afiliadosInteressados).toBe(4);
    expect(Object.keys(ceo.itens[0]!.abertosPorJornada).sort()).toEqual(["AFILIADO", "COMPRADOR_PARCEIRO", "EMPRESA"]);

    const afiliados = respostaListaEmpresas.parse((await request(amb.app).get(BASE).set(auth("tok-afiliados"))).body);
    expect(afiliados.itens[0]?.afiliadosInteressados).toBe(4);
    expect(Object.keys(afiliados.itens[0]!.abertosPorJornada)).toEqual(["AFILIADO"]);

    const parceiro = await request(amb.app).get(BASE).set(auth("tok-parceiro"));
    expect(parceiro.status).toBe(200);
    const corpo = respostaListaEmpresas.parse(parceiro.body);
    expect(corpo.itens[0]?.afiliadosInteressados).toBeUndefined();
    expect("afiliadosInteressados" in corpo.itens[0]!).toBe(false);
    expect(Object.keys(corpo.itens[0]!.abertosPorJornada)).toEqual(["COMPRADOR_PARCEIRO"]);
    expect(parceiro.headers["cache-control"]).toBe("no-store");

    // O detalhe segue a mesma regra: sem afiliados para o gestor de parceiro.
    const detalhe = await request(amb.app).get(`${BASE}/${conta}`).set(auth("tok-parceiro"));
    expect(detalhe.status).toBe(200);
    expect(resumoEmpresaDetalhe.parse(detalhe.body).afiliadosInteressados).toBeUndefined();
  });

  it("gestor_afiliados_nao_ve_operacao_do_parceiro", async () => {
    // Decisão M4 (06/12/2026): campanhas, chaves e nível de portal só para CEO e gestor de parceiro.
    const amb = await criarAmbienteHttp();
    const conta = novoId();
    amb.leitorEmpresas.linhas = [linha(conta, "Empresa Exemplo A", { campanhas: ["Campanha EXEMPLO FICTÍCIO"], chavesAtivas: 2, nivelPortal: null })];
    await amb.entrar("CEO", "tok-ceo");
    await amb.entrar("GESTOR_AFILIADOS", "tok-afiliados");

    const afiliados = await request(amb.app).get(`${BASE}/${conta}`).set(auth("tok-afiliados"));
    expect(afiliados.status).toBe(200);
    for (const campo of ["campanhas", "chavesAtivas", "nivelPortal"]) expect(campo in afiliados.body).toBe(false);

    const ceo = resumoEmpresaDetalhe.parse((await request(amb.app).get(`${BASE}/${conta}`).set(auth("tok-ceo"))).body);
    expect(ceo.campanhas).toEqual(["Campanha EXEMPLO FICTÍCIO"]);
    expect(ceo.chavesAtivas).toBe(2);
  });

  it("resumo_respeita_carteira_do_gestor_parceiro", async () => {
    const amb = await criarAmbienteHttp();
    const [contaA, contaB] = [novoId(), novoId()];
    amb.leitorEmpresas.linhas = [linha(contaA, "Empresa Exemplo A"), linha(contaB, "Empresa Exemplo B")];
    const gestor = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaA] });
    amb.mundo.identidade.aceitarToken("tok-gestor", { idExterno: gestor.idExterno!, emailVerificado: null });

    const lista = await request(amb.app).get(BASE).set(auth("tok-gestor"));
    expect(lista.status).toBe(200);
    expect(respostaListaEmpresas.parse(lista.body).itens.map((i) => i.contaId)).toEqual([contaA]);
    expect(amb.leitorEmpresas.consultas.at(-1)).toEqual({ tipo: "CONTAS", contaIds: [contaA] });
  });

  it("empresa_fora_da_carteira_da_404", async () => {
    const amb = await criarAmbienteHttp();
    const [contaA, contaB] = [novoId(), novoId()];
    amb.leitorEmpresas.linhas = [linha(contaA, "Empresa Exemplo A"), linha(contaB, "Empresa Exemplo B")];
    const gestor = await amb.mundo.semear({ perfil: "GESTOR_PARCEIRO", contas: [contaA] });
    amb.mundo.identidade.aceitarToken("tok-gestor", { idExterno: gestor.idExterno!, emailVerificado: null });

    const fora = await request(amb.app).get(`${BASE}/${contaB}`).set(auth("tok-gestor"));
    expect(fora.status).toBe(404);
    expect(fora.body.erro.codigo).toBe("NAO_ENCONTRADO");
    const dentro = await request(amb.app).get(`${BASE}/${contaA}`).set(auth("tok-gestor"));
    expect(dentro.status).toBe(200);
    expect(resumoEmpresaDetalhe.parse(dentro.body).contaId).toBe(contaA);
    // Id que não é UUID: validação, sem consultar o leitor.
    expect((await request(amb.app).get(`${BASE}/nao-e-uuid`).set(auth("tok-gestor"))).status).toBe(400);
  });

  it("codigo_frente_unico", async () => {
    const amb = await criarAmbienteHttp();
    await amb.entrar("CEO", "tok-ceo");
    const criar = (corpo: Record<string, unknown>) => request(amb.app).post(CATALOGO).set(auth("tok-ceo")).send(corpo);

    const primeira = await criar({ tipo: "PARCEIRO", nome: "Parceiro Exemplo 1", codigoFrente: "radio" });
    expect(primeira.status).toBe(201);
    expect(primeira.body.codigoFrente).toBe("radio");

    const repetida = await criar({ tipo: "PARCEIRO", nome: "Parceiro Exemplo 2", codigoFrente: "radio" });
    expect(repetida.status).toBe(409);
    expect(repetida.body.erro.codigo).toBe("CONFLITO");
    expect(repetida.body.erro.detalhes).toEqual({ motivo: "CODIGO_FRENTE_EM_USO" });

    // Fora da lista fechada, e frente só para conta de parceiro.
    expect((await criar({ tipo: "PARCEIRO", nome: "Parceiro Exemplo 3", codigoFrente: "outra" })).status).toBe(400);
    const interna = await criar({ tipo: "INTERNA", nome: "Interna Exemplo", codigoFrente: "free" });
    expect(interna.status).toBe(400);
    expect(interna.body.erro.detalhes).toEqual({ campo: "codigoFrente" });
  });
});
