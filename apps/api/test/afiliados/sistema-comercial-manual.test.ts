/**
 * Adaptador manual do Sistema Comercial (plano 005, Tarefa D; D13). Nenhuma chamada externa: o
 * adaptador só devolve "registrado" e não pode abrir `fetch`, `http`, `https` nem `net`.
 * EXEMPLO FICTÍCIO: ids de teste, sem dado real.
 */
import http from "node:http";
import https from "node:https";
import net from "node:net";
import { novoId } from "@mosaico-crm/kernel";
import { afterEach, describe, expect, it, vi } from "vitest";
import { SistemaComercialManual } from "../../src/modules/afiliados/adaptadores/sistema-comercial-manual.js";
import type { SistemaComercial } from "../../src/modules/afiliados/dominio/sistema-comercial.js";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("SistemaComercialManual (plano 005, Tarefa D)", () => {
  it("nenhuma_chamada_externa_no_adaptador_manual", async () => {
    const fetchEspiao = vi.spyOn(globalThis, "fetch");
    const httpRequest = vi.spyOn(http, "request");
    const httpGet = vi.spyOn(http, "get");
    const httpsRequest = vi.spyOn(https, "request");
    const httpsGet = vi.spyOn(https, "get");
    const netConnect = vi.spyOn(net, "connect");
    const netCreate = vi.spyOn(net, "createConnection");
    const socketConnect = vi.spyOn(net.Socket.prototype, "connect");

    // Chamada pela porta (o tipo `SistemaComercial`), como o caso de uso faz.
    const adaptador: SistemaComercial = new SistemaComercialManual();
    const resultado = await adaptador.liberarAfiliado({
      avaliacaoId: novoId(),
      leadId: novoId(),
      contaIds: [novoId(), novoId()],
    });

    expect(resultado).toEqual({ registrado: true });
    for (const espiao of [fetchEspiao, httpRequest, httpGet, httpsRequest, httpsGet, netConnect, netCreate, socketConnect]) {
      expect(espiao).not.toHaveBeenCalled();
    }
  });

  it("o_adaptador_nao_guarda_nem_devolve_dado_pessoal", async () => {
    // Chamada pela porta (o tipo `SistemaComercial`), como o caso de uso faz.
    const adaptador: SistemaComercial = new SistemaComercialManual();
    const resultado = await adaptador.liberarAfiliado({ avaliacaoId: novoId(), leadId: novoId(), contaIds: [] });
    expect(Object.keys(resultado)).toEqual(["registrado"]);
  });
});
