import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import request from "supertest";
import { describe, expect, it } from "vitest";
import { MOTIVOS_ERRO } from "@mosaico-crm/contracts";
import { conflito } from "@mosaico-crm/kernel";
import { enviarErro } from "../../src/http/envelope.js";
import { criarAmbienteHttp } from "./ajudantes-http.js";

const auth = (t: string) => ({ Authorization: `Bearer ${t}` });

function arquivos(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const caminho = join(dir, nome);
    return statSync(caminho).isDirectory() ? arquivos(caminho) : caminho.endsWith(".ts") ? [caminho] : [];
  });
}

/** Texto dos argumentos da chamada que abre em `inicio`, só no primeiro nível (sem o que está dentro de (), {} ou []). */
function janela(texto: string, inicio: number): string {
  let nivel = 0;
  let aspas: string | null = null;
  let saida = "";
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i]!;
    if (aspas) {
      if (c === "\\") i++;
      else if (c === aspas) aspas = null;
      if (nivel === 1) saida += c;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") {
      aspas = c;
      if (nivel === 1) saida += c;
    } else if (c === "(" || c === "{" || c === "[") nivel++;
    else if (c === ")" || c === "}" || c === "]") {
      if (--nivel === 0) return saida;
    } else if (nivel === 1) saida += c;
  }
  return saida;
}

describe("api.conflito_sempre_tem_motivo", () => {
  const fontes = arquivos(join(import.meta.dirname, "../../src")).map((f) => ({ f, s: readFileSync(f, "utf8") }));

  it("conflito_sempre_tem_motivo", () => {
    // 1) Ninguém monta CONFLITO sem passar pelo `conflito()` (que exige o motivo).
    const soltos = fontes
      .filter(({ f }) => !/(http\/envelope\.ts|receber-lead\.ts)$/.test(f))
      .filter(({ s }) => /falha\(\s*"CONFLITO"/.test(s))
      .map(({ f }) => f);
    expect(soltos).toEqual([]);

    // 2) Todo motivo usado no código existe em MOTIVOS_ERRO, e todo motivo da lista é usado.
    const usados = new Set<string>();
    for (const { s } of fontes) {
      for (const m of s.matchAll(/\b(conflito|salvarTratando|removerTratando)\(/g)) {
        const j = janela(s, m.index! + m[1]!.length);
        for (const lit of j.matchAll(/(?<!===\s)"([A-Z][A-Z_]{4,})"(?!\s*\?)/g)) usados.add(lit[1]!);
      }
      // Motivo nos detalhes de `falha(...)` (qualquer forma: `detalhes: {…}` ou o 3º argumento); a auditoria fica de fora.
      for (const m of s.matchAll(/(?:detalhes: |falha\([^;]*?, )\{[^}]*\bmotivo: "([A-Z_]+)"/g)) usados.add(m[1]!);
    }
    const lista = new Set<string>(MOTIVOS_ERRO);
    expect([...usados].filter((u) => !lista.has(u))).toEqual([]);
    expect(MOTIVOS_ERRO.filter((m) => !usados.has(m))).toEqual([]);
  });

  it("conflito_leva_motivo_nos_detalhes", () => {
    const r = conflito("FILA_JA_ATIVA", "x", { campo: "estado" });
    expect(r.erro).toEqual({
      codigo: "CONFLITO",
      mensagem: "x",
      detalhes: { campo: "estado", motivo: "FILA_JA_ATIVA" },
    });
  });

  it("conflito_chega_ao_cliente_com_motivo_na_resposta_http", async () => {
    const { app, entrar } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    const corpo = { email: "dup@exemplo.test", nome: "D", perfil: "ATENDENTE" };
    await request(app).post("/api/crm/v1/usuarios/convites").set(auth("ceo")).send(corpo);
    const r = await request(app).post("/api/crm/v1/usuarios/convites").set(auth("ceo")).send(corpo);
    expect(r.status).toBe(409);
    expect(r.body.erro.codigo).toBe("CONFLITO");
    expect(r.body.erro.detalhes.motivo).toBe("EMAIL_JA_CADASTRADO");
    expect(MOTIVOS_ERRO).toContain(r.body.erro.detalhes.motivo);
  });
});

describe("api.envelope.vocabulario_fechado", () => {
  function resFalso() {
    const logs: unknown[] = [];
    let corpo: { erro: { detalhes?: Record<string, string>; mensagem: string } } | undefined;
    const res = {
      locals: { requestId: "r1" },
      req: { log: { error: (...a: unknown[]) => logs.push(a) } },
      status() {
        return this;
      },
      json(c: never) {
        corpo = c;
      },
    };
    return { res: res as never, logs, corpo: () => corpo! };
  }

  it("conflito_sem_motivo_ou_com_motivo_desconhecido_sai_com_motivo_generico_e_log", () => {
    for (const detalhes of [undefined, { campo: "x" }, { motivo: "TEXTO LIVRE com a@b.c" }] as (Record<string, string> | undefined)[]) {
      const { res, logs, corpo } = resFalso();
      enviarErro(res, { codigo: "CONFLITO", mensagem: "m", ...(detalhes ? { detalhes } : {}) });
      expect(corpo().erro.detalhes?.["motivo"]).toBe("MOTIVO_DESCONHECIDO");
      expect(logs).toHaveLength(1);
      expect(JSON.stringify(logs)).not.toContain("a@b.c");
      expect(JSON.stringify(corpo())).not.toContain("a@b.c");
    }
  });

  it("conflito_com_motivo_valido_passa_intacto", () => {
    const { res, logs, corpo } = resFalso();
    enviarErro(res, { codigo: "CONFLITO", mensagem: "m", detalhes: { campo: "horario", motivo: "FILA_SEM_HORARIO" } });
    expect(corpo().erro.detalhes).toEqual({ campo: "horario", motivo: "FILA_SEM_HORARIO" });
    expect(logs).toHaveLength(0);
  });

  it("um_conflito_real_por_modulo_chega_com_motivo_valido", async () => {
    const { app, entrar, atendimento: mundo } = await criarAmbienteHttp();
    await entrar("CEO", "ceo");
    // Acesso: convite repetido.
    const corpoConvite = { email: "um@exemplo.test", nome: "U", perfil: "ATENDENTE" };
    await request(app).post("/api/crm/v1/usuarios/convites").set(auth("ceo")).send(corpoConvite);
    const acesso = await request(app).post("/api/crm/v1/usuarios/convites").set(auth("ceo")).send(corpoConvite);
    // Catálogo: conta com oferta não é excluída.
    const conta = await request(app).post("/api/crm/v1/catalogo/contas").set(auth("ceo")).send({ tipo: "PARCEIRO", nome: "Conta X" });
    await request(app)
      .post("/api/crm/v1/catalogo/ofertas")
      .set(auth("ceo"))
      .send({ contaId: conta.body.id, nome: "Oferta X", jornada: "COMPRADOR_PARCEIRO" });
    const catalogo = await request(app).delete(`/api/crm/v1/catalogo/contas/${conta.body.id}`).set(auth("ceo"));
    // Atendimento: ativar fila sem horário.
    const fila = await request(app)
      .post("/api/crm/v1/atendimento/filas")
      .set(auth("ceo"))
      .send({ nome: "Fila X", jornada: "EMPRESA", contas: [mundo.novaConta()] });
    const atendimento = await request(app).post(`/api/crm/v1/atendimento/filas/${fila.body.id}/ativar`).set(auth("ceo"));
    for (const [r, motivo] of [
      [acesso, "EMAIL_JA_CADASTRADO"],
      [catalogo, "CONTA_EM_USO"],
      [atendimento, "FILA_SEM_HORARIO"],
    ] as const) {
      expect(r.status, motivo).toBe(409);
      expect(r.body.erro.detalhes.motivo).toBe(motivo);
      expect(MOTIVOS_ERRO).toContain(r.body.erro.detalhes.motivo);
    }
  });
});

describe("api.envelope", () => {
  it("envelope_nao_vaza_stack_nem_sql", async () => {
    // Inclusive em development (o ambiente do Compose): o envelope nunca leva stack.
    for (const ambiente of ["test", "development", "production"] as const) {
      const { app, entrar } = await criarAmbienteHttp({
        config: { ambiente },
        casosDeUso: {
          listarUsuarios: {
            executar: async () => {
              throw Object.assign(new Error('select * from "usuario" where email = \'a@b.c\' -- relation "x" does not exist'), {
                code: "42P01",
              });
            },
          } as never,
        },
      });
      await entrar("CEO", "ceo");
      const r = await request(app).get("/api/crm/v1/usuarios").set(auth("ceo"));
      expect(r.status, ambiente).toBe(500);
      expect(r.body.erro.codigo).toBe("INTERNO");
      expect(Object.keys(r.body.erro).sort(), ambiente).toEqual(["codigo", "mensagem", "requestId"]);
      expect(JSON.stringify(r.body), ambiente).not.toMatch(/select|usuario|42P01|relation|a@b\.c|stack|node_modules|\bat .*\(/i);
    }
  });
});
