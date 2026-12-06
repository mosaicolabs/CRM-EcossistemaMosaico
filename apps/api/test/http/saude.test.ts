import request from "supertest";
import { describe, expect, it } from "vitest";
import { criarAmbienteHttp } from "./ajudantes-http.js";

describe("http.saude", () => {
  it("saude_responde_sem_autenticacao_e_sem_dados", async () => {
    const { app } = await criarAmbienteHttp();
    // Sem Authorization e sem cookie: a rota é pública (healthcheck do Docker).
    const r = await request(app).get("/api/crm/v1/saude");
    expect(r.status).toBe(200);
    // Só o estado: nada de versão, ambiente, contagens ou dados do banco.
    expect(r.body).toEqual({ status: "ok" });
    expect(r.headers["set-cookie"]).toBeUndefined();
    expect(r.headers["cache-control"]).toBe("no-store");
    // Fora da limitação por IP: o healthcheck bate a cada poucos segundos.
    expect(r.headers["ratelimit-policy"]).toBeUndefined();
  });
});
