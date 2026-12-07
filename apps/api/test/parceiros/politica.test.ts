import { describe, expect, it } from "vitest";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { PoliticaPortal, type SessaoDoPortal } from "../../src/modules/parceiros/index.js";

// Política do portal (domínio puro, sem banco nem HTTP). Decide por nível e por conta.

const contaA: Id = novoId();
const contaB: Id = novoId();
const sessaoNivel = (nivel: SessaoDoPortal["nivel"], contaId: Id = contaA): SessaoDoPortal => ({ contaId, nivel });

describe("parceiros.politica", () => {
  it("nivel1_so_numeros", () => {
    const s = sessaoNivel("1_AGREGADO");
    expect(PoliticaPortal.permitir(s, "ver_numeros").ok).toBe(true);
    expect(PoliticaPortal.permitir(s, "ver_leads")).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    expect(PoliticaPortal.permitir(s, "mover_etapa")).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
    expect(PoliticaPortal.permitir(s, "registrar_venda")).toMatchObject({ ok: false, erro: { codigo: "SEM_PERMISSAO" } });
  });

  it("nivel2_nao_altera", () => {
    const s = sessaoNivel("2_LISTA");
    expect(PoliticaPortal.permitir(s, "ver_leads", { contaId: contaA }).ok).toBe(true);
    expect(PoliticaPortal.permitir(s, "mover_etapa", { contaId: contaA })).toMatchObject({
      ok: false,
      erro: { codigo: "SEM_PERMISSAO" },
    });
    expect(PoliticaPortal.permitir(s, "registrar_venda", { contaId: contaA })).toMatchObject({
      ok: false,
      erro: { codigo: "SEM_PERMISSAO" },
    });
  });

  it("nivel3_altera_so_lead_entregue_a_ele", () => {
    // Na política: ação de conta alheia responde NAO_ENCONTRADO; na própria conta, a ação é permitida.
    // O efeito em si (mover a etapa) é testado na Tarefa C.
    const s = sessaoNivel("3_STATUS");
    expect(PoliticaPortal.permitir(s, "mover_etapa", { contaId: contaB })).toMatchObject({
      ok: false,
      erro: { codigo: "NAO_ENCONTRADO" },
    });
    expect(PoliticaPortal.permitir(s, "registrar_venda", { contaId: contaB })).toMatchObject({
      ok: false,
      erro: { codigo: "NAO_ENCONTRADO" },
    });
    expect(PoliticaPortal.permitir(s, "mover_etapa", { contaId: contaA }).ok).toBe(true);
    expect(PoliticaPortal.permitir(s, "registrar_venda", { contaId: contaA }).ok).toBe(true);
  });

  it("alvo_de_outra_conta_responde_nao_encontrado_antes_de_checar_nivel", () => {
    // Nível 1 pedindo algo de outra conta: NAO_ENCONTRADO, não SEM_PERMISSAO (não revela o nível dela).
    expect(PoliticaPortal.permitir(sessaoNivel("1_AGREGADO"), "ver_leads", { contaId: contaB })).toMatchObject({
      ok: false,
      erro: { codigo: "NAO_ENCONTRADO" },
    });
  });

  it("contaId_do_cliente_e_ignorado", () => {
    const consulta = { inicio: "2026-11-01", fim: "2026-11-30", contaId: contaB as Id | undefined };
    const filtrada = PoliticaPortal.filtrar(sessaoNivel("1_AGREGADO", contaA), consulta);
    expect(filtrada.contaId).toBe(contaA);
    expect(filtrada.inicio).toBe("2026-11-01");
    // Sem contaId na consulta, a da sessão também entra.
    expect(PoliticaPortal.filtrar(sessaoNivel("2_LISTA", contaA), { inicio: "2026-11-01" }).contaId).toBe(contaA);
  });
});
