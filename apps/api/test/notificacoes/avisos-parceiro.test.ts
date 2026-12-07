import { describe, expect, it } from "vitest";
import { RelogioFixo, novoId, type Id } from "@mosaico-crm/kernel";
import { AvisosAoParceiro } from "../../src/modules/notificacoes/casos-de-uso/avisos-ao-parceiro.js";
import { AvisosDoPortal } from "../../src/modules/notificacoes/casos-de-uso/avisos-do-portal.js";
import { SemearModelos } from "../../src/modules/notificacoes/casos-de-uso/semear-modelos.js";
import { cortarAvisoPortal } from "../../src/modules/notificacoes/dominio/corte-por-nivel.js";
import { montarAvisoParceiro, type ModeloMensagem } from "../../src/modules/notificacoes/dominio/modelo-mensagem.js";
import {
  ContasPortalAtivasEmMemoria,
  RegistroEmMemoria,
  RepositorioAvisosPortalEmMemoria,
  RepositorioEnviosEmMemoria,
  RepositorioModelosEmMemoria,
} from "../../src/modules/notificacoes/testes/avisos-portal-memoria.js";
import { EmailEspiao } from "../../src/modules/notificacoes/testes/email-espiao.js";

// Avisos ao parceiro (plano 006, Tarefa D) sem banco: portas em memória e o e-mail espião.
// O destinatário de cada e-mail é a conta de portal; o lead do teste tem nome, telefone e e-mail
// que NUNCA podem sair em nenhum e-mail ou aviso (Foco de revisão nº 5).

const URL_PORTAL = "https://portal.exemplo.test";
const INSTANTE = new Date("2026-12-07T12:00:00.000Z");
const PESSOAL = ["Maria Pessoal EXEMPLO FICTÍCIO", "+55 11 90000-0002", "lead.pessoal@example.com", "resposta sigilosa"];

function montar() {
  const relogio = new RelogioFixo(INSTANTE);
  const avisosPortal = new RepositorioAvisosPortalEmMemoria();
  const modelos = new RepositorioModelosEmMemoria();
  const envios = new RepositorioEnviosEmMemoria();
  const email = new EmailEspiao();
  const contas = new ContasPortalAtivasEmMemoria();
  const registro = new RegistroEmMemoria();
  const avisos = new AvisosAoParceiro({ avisosPortal, modelos, envios, email, contas, relogio, urlPortal: URL_PORTAL, registro });
  const doPortal = new AvisosDoPortal({ avisosPortal, relogio });
  return { relogio, avisosPortal, modelos, envios, email, contas, registro, avisos, doPortal };
}

/** Conta de portal ATIVA com e-mail próprio (diferente do e-mail do lead). */
function ativa(m: ReturnType<typeof montar>, contaId: Id, nivel: "1_AGREGADO" | "2_LISTA" | "3_STATUS") {
  const contaPortalId = novoId();
  m.contas.cadastrar(contaId, { contaPortalId, email: `parceiro-${contaPortalId.slice(0, 8)}@exemplo.test`, nivel });
  return contaPortalId;
}

async function semearModelos(m: ReturnType<typeof montar>): Promise<void> {
  await new SemearModelos({ modelos: m.modelos, relogio: m.relogio }).executar();
}

const evento = (contaId: Id, chave: "LEAD_NOVO" | "LEAD_ENTREGUE", leadId: Id) => ({
  eventoId: novoId(),
  contaId,
  chave,
  leadId,
});

const EMAIL_E_PORTAL = ["PORTAL", "EMAIL"] as const;

/** Tudo que saiu para fora (assunto, texto, html e destinatário), numa string só. */
function tudoQueSaiu(m: ReturnType<typeof montar>): string {
  return m.email.enviados.map((x) => `${x.para}\n${x.assunto}\n${x.texto}\n${x.html}`).join("\n---\n");
}

describe("notificacoes.avisos_parceiro", () => {
  it("email_nivel1_sem_nome_telefone_email", async () => {
    const m = montar();
    await semearModelos(m);
    const contaId = novoId();
    ativa(m, contaId, "1_AGREGADO");
    const leadId = novoId();

    await m.avisos.enviar(evento(contaId, "LEAD_NOVO", leadId), [...EMAIL_E_PORTAL]);
    await m.avisos.enviar(evento(contaId, "LEAD_ENTREGUE", leadId), [...EMAIL_E_PORTAL]);

    expect(m.email.enviados).toHaveLength(2);
    const saiu = tudoQueSaiu(m);
    for (const dado of PESSOAL) expect(saiu).not.toContain(dado);
    // Nível 1: o link é o início do portal, sem o id do lead.
    expect(saiu).toContain(`${URL_PORTAL}/`);
    expect(saiu).not.toContain(leadId);
  });

  it("email_nivel2e3_com_link_para_portal_sem_dado_no_url", async () => {
    const m = montar();
    await semearModelos(m);
    const contaNivel2 = novoId();
    const contaNivel3 = novoId();
    ativa(m, contaNivel2, "2_LISTA");
    ativa(m, contaNivel3, "3_STATUS");
    const leadId = novoId();

    // Lead entregue: o link leva ao lead, sem query string e sem dado pessoal.
    await m.avisos.enviar(evento(contaNivel2, "LEAD_ENTREGUE", leadId), [...EMAIL_E_PORTAL]);
    await m.avisos.enviar(evento(contaNivel3, "LEAD_ENTREGUE", leadId), [...EMAIL_E_PORTAL]);
    const linkEsperado = `${URL_PORTAL}/leads/${leadId}`;
    for (const e of m.email.enviados) {
      expect(e.texto).toContain(linkEsperado);
      expect(e.html).toContain(linkEsperado);
      expect(new URL(linkEsperado).search).toBe("");
    }

    // Lead novo ainda não foi entregue: o corpo não traz dado pessoal e a URL não leva o id do lead.
    m.email.enviados.length = 0;
    await m.avisos.enviar(evento(contaNivel2, "LEAD_NOVO", leadId), [...EMAIL_E_PORTAL]);
    const novo = m.email.enviados[0]!;
    for (const dado of PESSOAL) expect(tudoQueSaiu(m)).not.toContain(dado);
    expect(novo.texto).not.toContain(leadId);
    expect(novo.html).not.toContain(leadId);
    expect(novo.texto).toContain(`${URL_PORTAL}/`);
  });

  it("falha_de_email_reprocessada_pelo_outbox", async () => {
    const m = montar();
    await semearModelos(m);
    const contaId = novoId();
    const contaPortalId = ativa(m, contaId, "2_LISTA");
    const ev = evento(contaId, "LEAD_ENTREGUE", novoId());
    m.email.falharProxima(new Error("falha simulada do provedor"));

    // Primeira entrega: o e-mail falha e o erro sobe (o outbox tenta de novo).
    await expect(m.avisos.enviar(ev, [...EMAIL_E_PORTAL])).rejects.toThrow("falha simulada");
    expect(m.email.enviados).toHaveLength(0);
    expect(await m.envios.estado(ev.eventoId, contaPortalId)).toBe("PENDENTE");

    // Segunda entrega do mesmo evento: sai um e-mail só e o envio fica ENVIADO.
    await m.avisos.enviar(ev, [...EMAIL_E_PORTAL]);
    expect(m.email.enviados).toHaveLength(1);
    expect(await m.envios.estado(ev.eventoId, contaPortalId)).toBe("ENVIADO");

    // Terceira entrega: não reenvia, e o aviso no portal continua um só.
    await m.avisos.enviar(ev, [...EMAIL_E_PORTAL]);
    expect(m.email.enviados).toHaveLength(1);
    expect(m.avisosPortal.avisos.filter((a) => a.eventoId === ev.eventoId)).toHaveLength(1);
  });

  it("aviso_portal_nivel1_sem_dado_pessoal", async () => {
    const m = montar();
    await semearModelos(m);
    const contaNivel1 = novoId();
    const contaNivel2 = novoId();
    const contaPortal1 = ativa(m, contaNivel1, "1_AGREGADO");
    const contaPortal2 = ativa(m, contaNivel2, "2_LISTA");
    const leadId = novoId();
    await m.avisos.enviar(evento(contaNivel1, "LEAD_ENTREGUE", leadId), ["PORTAL"]);
    await m.avisos.enviar(evento(contaNivel2, "LEAD_ENTREGUE", leadId), ["PORTAL"]);
    await m.avisos.enviar(evento(contaNivel2, "LEAD_NOVO", leadId), ["PORTAL"]);

    // Nível 1: o corte devolve só tipo, datas e id do aviso.
    const [do1] = (await m.doPortal.listar(contaPortal1, { limite: 10, deslocamento: 0, soNaoLidos: false })).itens;
    const corte1 = cortarAvisoPortal(do1!, "1_AGREGADO");
    expect(Object.keys(corte1).sort()).toEqual(["criadoEm", "id", "lidoEm", "tipo"]);
    expect(JSON.stringify(corte1)).not.toContain(leadId);

    // Nível 2 vê o lead só no aviso de lead entregue; o de lead novo não traz o id.
    const doNivel2 = (await m.doPortal.listar(contaPortal2, { limite: 10, deslocamento: 0, soNaoLidos: false })).itens;
    const entregue = doNivel2.find((a) => a.tipo === "LEAD_ENTREGUE")!;
    const novo = doNivel2.find((a) => a.tipo === "LEAD_NOVO")!;
    expect(cortarAvisoPortal(entregue, "2_LISTA")).toHaveProperty("leadId", leadId);
    expect(cortarAvisoPortal(novo, "3_STATUS")).not.toHaveProperty("leadId");
  });

  it("conta_bloqueada_ou_sem_portal_nao_recebe_aviso", async () => {
    const m = montar();
    await semearModelos(m);
    // Sem `ContaPortal` ATIVA (bloqueada, convidada ou nunca criada): o `contas` não devolve nada.
    const bloqueada = novoId();
    const convidada = novoId();
    const semPortal = novoId();
    const leadId = novoId();
    for (const contaId of [bloqueada, convidada, semPortal]) {
      await m.avisos.enviar(evento(contaId, "LEAD_ENTREGUE", leadId), [...EMAIL_E_PORTAL]);
    }
    expect(m.avisosPortal.avisos).toHaveLength(0);
    expect(m.email.enviados).toHaveLength(0);
    expect(m.envios.todos()).toHaveLength(0);
  });

  it("log_de_falha_de_email_sem_destinatario", async () => {
    const m = montar();
    await semearModelos(m);
    const contaId = novoId();
    ativa(m, contaId, "2_LISTA");
    m.email.falharProxima(new Error("provedor recusou"));

    await expect(m.avisos.enviar(evento(contaId, "LEAD_ENTREGUE", novoId()), [...EMAIL_E_PORTAL])).rejects.toThrow();

    const registrado = JSON.stringify(m.registro.registros);
    expect(m.registro.registros.length).toBeGreaterThan(0);
    expect(registrado).not.toContain("parceiro-");
    expect(registrado).not.toContain("@exemplo.test");
    expect(registrado).not.toContain("Assunto");
    expect(registrado).not.toContain("provedor recusou");
  });

  it("semear_modelos_cria_versao_1_pendente_e_nao_repete", async () => {
    const m = montar();
    const primeira = await new SemearModelos({ modelos: m.modelos, relogio: m.relogio }).executar();
    const segunda = await new SemearModelos({ modelos: m.modelos, relogio: m.relogio }).executar();
    expect(primeira.criados).toBe(2);
    expect(segunda.criados).toBe(0);
    const modelo: ModeloMensagem = (await m.modelos.ultimo("LEAD_ENTREGUE", "EMAIL", null))!;
    expect(modelo.versao).toBe(1);
    expect(modelo.revisadoPelaMarcaEm).toBeNull();
    expect(modelo.assunto).toContain("[PENDENTE");
    expect(modelo.corpo).toContain("{{link}}");
  });

  it("montar_aviso_usa_so_o_link_do_portal", () => {
    const modelo: ModeloMensagem = {
      id: novoId(),
      chave: "LEAD_ENTREGUE",
      versao: 1,
      canal: "EMAIL",
      nivel: null,
      assunto: "[PENDENTE: assunto]",
      corpo: "[PENDENTE: saudação]\n\n[PENDENTE: frase]\n\n{{link}}",
      revisadoPelaMarcaEm: null,
      criadoEm: INSTANTE,
    };
    const leadId = novoId();
    const aviso = montarAvisoParceiro(modelo, "2_LISTA", { leadId, urlPortal: `${URL_PORTAL}/` });
    expect(aviso.link).toBe(`${URL_PORTAL}/leads/${leadId}`);
    expect(aviso.texto).toContain(aviso.link);
    expect(aviso.html).toContain(`href="${aviso.link}"`);
    const nivel1 = montarAvisoParceiro(modelo, "1_AGREGADO", { leadId, urlPortal: URL_PORTAL });
    expect(nivel1.link).toBe(`${URL_PORTAL}/`);
  });
});
