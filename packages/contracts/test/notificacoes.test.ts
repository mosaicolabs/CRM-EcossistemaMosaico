import { describe, expect, it } from "vitest";
import {
  consultaListarAvisos,
  mensagemClienteTempoReal,
  mensagemServidorTempoReal,
  respostaEventoOutboxFalhou,
} from "../src/index.js";

const ID = "6f1f2a3b-4c5d-4e6f-8a9b-0c1d2e3f4a5b";

describe("contracts.notificacoes", () => {
  it("mensagem_do_servidor_so_tem_tipo_e_id", () => {
    expect(mensagemServidorTempoReal.safeParse({ tipo: "aviso", id: ID }).success).toBe(true);
    expect(mensagemServidorTempoReal.safeParse({ tipo: "aviso", id: ID, nome: "x" }).success).toBe(false);
    expect(mensagemServidorTempoReal.safeParse({ tipo: "outro", id: ID }).success).toBe(false);
  });

  it("cliente_so_autentica_ou_pinga", () => {
    expect(mensagemClienteTempoReal.safeParse({ tipo: "autenticar", token: "abc" }).success).toBe(true);
    expect(mensagemClienteTempoReal.safeParse({ tipo: "ping" }).success).toBe(true);
    expect(mensagemClienteTempoReal.safeParse({ tipo: "inscrever", canal: "x" }).success).toBe(false);
    expect(mensagemClienteTempoReal.safeParse({ tipo: "autenticar", token: "" }).success).toBe(false);
    expect(mensagemClienteTempoReal.safeParse({ tipo: "autenticar", token: "a".repeat(5000) }).success).toBe(false);
  });

  it("consulta_de_avisos_estrita", () => {
    expect(consultaListarAvisos.parse({ naoLidos: "true" })).toEqual({ limite: 20, deslocamento: 0, naoLidos: true });
    expect(consultaListarAvisos.safeParse({ usuarioId: ID }).success).toBe(false);
  });

  it("evento_falhou_sem_payload_nem_erro", () => {
    const base = { id: ID, tipo: "LeadAtribuido", tentativas: 5, ocorridoEm: "2026-12-03T12:00:00.000Z", ultimaTentativaAgendadaEm: "2026-12-03T12:00:00.000Z" };
    expect(respostaEventoOutboxFalhou.safeParse(base).success).toBe(true);
    expect(respostaEventoOutboxFalhou.safeParse({ ...base, dados: {} }).success).toBe(false);
    expect(respostaEventoOutboxFalhou.safeParse({ ...base, ultimoErro: "x" }).success).toBe(false);
  });
});
