/**
 * Aviso interno de aprovação de afiliado (plano 005, D12): o `AfiliadoAprovado` avisa no canal `CRM`
 * o CEO e os gestores de afiliados ("aprovado, aguardando liberação"). Nada por e-mail ou WhatsApp.
 * EXEMPLO FICTÍCIO: nomes de teste, sem dado real.
 */
import { criarEvento, novoId } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { AFILIADO_APROVADO } from "../../src/modules/afiliados/index.js";
import { criarMundoAfiliados } from "../afiliados/mundo.js";
import { REQUEST_ID } from "../atendimento/mundo.js";
import { criarMundoNotificacoes } from "./mundo.js";

async function cenario() {
  const w = await criarMundoNotificacoes();
  const afiliados = criarMundoAfiliados(w.m);
  const gestor = await w.m.acesso.semear({ perfil: "GESTOR_AFILIADOS" });
  const gestorInativo = await w.m.acesso.semear({ perfil: "GESTOR_AFILIADOS", estado: "INATIVO" });
  const atendente = await w.m.acesso.semear({ perfil: "ATENDENTE" });
  const parceira = afiliados.contas.adicionarParceira();
  const gestorParceiro = await w.m.acesso.semear({ perfil: "GESTOR_PARCEIRO", contas: [parceira] });
  const lead = await w.m.novoLeadDeTeste({ jornada: "AFILIADO" });
  const aberta = await afiliados.avaliacao.abrir(gestor, lead.id, REQUEST_ID);
  if (!aberta.ok) throw new Error(aberta.erro.mensagem);
  return { ...w, afiliados, gestor, gestorInativo, atendente, gestorParceiro, parceira, lead };
}

describe("notificacoes.afiliado-aprovado (Tarefa C)", () => {
  it("aprovacao_avisa_ceo_e_gestores_de_afiliados", async () => {
    const w = await cenario();
    const r = await w.afiliados.decisoes.decidir(w.lead.id, "APROVAR", [w.parceira], null, w.gestor, REQUEST_ID);
    if (!r.ok) throw new Error(r.erro.mensagem);
    const eventos = w.afiliados.outbox.eventos.filter((e) => e.tipo === AFILIADO_APROVADO);
    expect(eventos).toHaveLength(1);

    await w.rodar(eventos[0]!);
    // Entrega repetida (o outbox pode tentar de novo) não duplica.
    await w.rodar(eventos[0]!);

    const tipos = (id: string) => w.avisosDe(id as never).map((a) => a.tipo);
    expect(tipos(w.ceo.id)).toEqual(["AFILIADO_APROVADO"]);
    expect(tipos(w.gestor.id)).toEqual(["AFILIADO_APROVADO"]);
    expect(tipos(w.gestorInativo.id)).toEqual([]);
    expect(tipos(w.atendente.id)).toEqual([]);
    expect(tipos(w.gestorParceiro.id)).toEqual([]);
    for (const aviso of w.avisosRepo.avisos) {
      expect(aviso).toMatchObject({ canal: "CRM", leadId: w.lead.id, eventoId: eventos[0]!.id });
    }
    // Tempo real só com tipo e id.
    expect(w.tempoReal.publicadas.every((p) => p.tipo === "aviso")).toBe(true);
  });

  it("evento_fora_do_formato_e_ignorado", async () => {
    const w = await cenario();
    await w.rodar(criarEvento(AFILIADO_APROVADO, { leadId: "nao-e-id", avaliacaoId: novoId(), contaIds: [] }, w.m.relogio));
    await w.rodar(criarEvento(AFILIADO_APROVADO, { leadId: w.lead.id, avaliacaoId: novoId(), contaIds: "x" }, w.m.relogio));
    expect(w.avisosRepo.avisos).toHaveLength(0);
  });
});
