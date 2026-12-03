import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok, RelogioFixo } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import { AuditoriaPrisma, RepositorioUsuariosPrisma } from "../../src/modules/acesso/index.js";
import { RepositorioUsuariosEmMemoria } from "../../src/modules/acesso/testes/index.js";
import { urlDoBancoDeTeste } from "../integracao/ajudantes.js";
import { contratoRepositorioUsuarios } from "./contrato-repositorio.js";
import { criarMundoPrisma } from "./mundo-prisma.js";

let prisma: PrismaClient;

beforeAll(() => {
  prisma = criarClientePrisma(urlDoBancoDeTeste());
});

afterAll(async () => {
  await prisma.$disconnect();
});

async function limpar(): Promise<void> {
  await prisma.$executeRaw`TRUNCATE TABLE acesso.usuario, acesso.usuario_conta, auditoria.registro_auditoria CASCADE`;
}

contratoRepositorioUsuarios("repositorio_memoria_respeita_contrato", async () => ({
  repo: new RepositorioUsuariosEmMemoria(),
  uow: new UnidadeDeTrabalhoEmMemoria(new OutboxEmMemoria()),
}));

contratoRepositorioUsuarios("repositorio_prisma_respeita_contrato", async () => {
  await limpar();
  return { repo: new RepositorioUsuariosPrisma(prisma), uow: new UnidadeDeTrabalhoPrisma(prisma) };
});

describe("acesso.prisma", () => {
  it("auditoria_prisma_grava_na_transacao_e_some_no_rollback", async () => {
    await limpar();
    const uow = new UnidadeDeTrabalhoPrisma(prisma);
    const relogio = new RelogioFixo(new Date("2026-12-02T12:00:00.000Z"));
    const auditoria = new AuditoriaPrisma(relogio);
    const alvoId = novoId();

    const gravado = await uow.executar(async (tx) => {
      await auditoria.registrar(tx, {
        atorId: "sistema",
        acao: "usuario.primeiro_ceo_criado",
        alvoTipo: "usuario",
        alvoId,
        requestId: "req-1",
        metadados: { perfil: "CEO" },
      });
      return ok(null);
    });
    expect(gravado.ok).toBe(true);
    const linhas = await prisma.registroAuditoria.findMany();
    expect(linhas).toHaveLength(1);
    expect(linhas[0]).toMatchObject({
      atorId: "sistema",
      acao: "usuario.primeiro_ceo_criado",
      alvoTipo: "usuario",
      alvoId,
      requestId: "req-1",
      metadados: { perfil: "CEO" },
    });
    expect(linhas[0]?.ocorridoEm).toEqual(relogio.agora());

    await uow.executar(async (tx) => {
      await auditoria.registrar(tx, { atorId: "sistema", acao: "x", alvoTipo: "usuario", alvoId, requestId: "r" });
      return { ok: false as const, erro: { codigo: "CONFLITO" as const, mensagem: "desfaz" } };
    });
    expect(await prisma.registroAuditoria.count()).toBe(1);
  });

  it("convites_concorrentes_com_o_mesmo_email_um_ok_e_um_conflito", async () => {
    await limpar();
    const m = criarMundoPrisma(prisma);
    const ceo = await m.criarPrimeiroCeo.executar({ email: "ceo@exemplo.test", nome: "C", requestId: "r0" });
    const login = await m.obterUsuarioAtual.executar({ idExterno: "user_ceo", emailVerificado: "ceo@exemplo.test", requestId: "r1" });
    if (!ceo.ok || !login.ok) throw new Error("preparacao falhou");
    const convite = (requestId: string) =>
      m.convidarUsuario.executar(login.valor, { email: "Dup@Exemplo.test", nome: "D", perfil: "ATENDENTE", requestId });
    const resultados = await Promise.all([convite("a"), convite("b"), convite("c"), convite("d")]);
    expect(resultados.filter((r) => r.ok)).toHaveLength(1);
    for (const r of resultados) if (!r.ok) expect(r.erro.codigo).toBe("CONFLITO");
    expect(await prisma.usuario.count({ where: { email: "dup@exemplo.test" } })).toBe(1);
    await prisma.$executeRaw`TRUNCATE TABLE infra.outbox_evento`;
  });

  it("desativacao_concorrente_com_o_primeiro_login_nunca_termina_ativa", async () => {
    for (let i = 0; i < 8; i += 1) {
      await limpar();
      const m = criarMundoPrisma(prisma);
      await m.criarPrimeiroCeo.executar({ email: "ceo@exemplo.test", nome: "C", requestId: "r0" });
      const ceo = await m.obterUsuarioAtual.executar({ idExterno: "user_ceo", emailVerificado: "ceo@exemplo.test", requestId: "r1" });
      if (!ceo.ok) throw new Error("preparacao falhou");
      const conv = await m.convidarUsuario.executar(ceo.valor, { email: "x@exemplo.test", nome: "X", perfil: "ATENDENTE", requestId: "r2" });
      if (!conv.ok) throw new Error("preparacao falhou");
      await Promise.all([
        m.desativarUsuario.executar(ceo.valor, { usuarioId: conv.valor.id, requestId: "r3" }),
        m.obterUsuarioAtual.executar({ idExterno: "user_x", emailVerificado: "x@exemplo.test", requestId: "r4" }),
      ]);
      const final = await prisma.usuario.findUniqueOrThrow({ where: { id: conv.valor.id } });
      expect(final.estado).toBe("INATIVO");
    }
    await prisma.$executeRaw`TRUNCATE TABLE infra.outbox_evento`;
  });

  it("primeiros_logins_concorrentes_do_mesmo_usuario_ambos_entram", async () => {
    for (let i = 0; i < 6; i += 1) {
      await limpar();
      const m = criarMundoPrisma(prisma);
      await m.criarPrimeiroCeo.executar({ email: "ceo@exemplo.test", nome: "C", requestId: "r0" });
      const entrada = { idExterno: "user_ceo", emailVerificado: "ceo@exemplo.test" };
      const rs = await Promise.all([1, 2, 3, 4].map((n) => m.obterUsuarioAtual.executar({ ...entrada, requestId: `r${n}` })));
      for (const r of rs) expect(r.ok).toBe(true);
      expect(await prisma.registroAuditoria.count({ where: { acao: "usuario.vinculado" } })).toBe(1);
    }
    await prisma.$executeRaw`TRUNCATE TABLE infra.outbox_evento`;
  });

  it("vinculo_condicional_nega_se_o_usuario_mudou_depois_da_leitura", async () => {
    await limpar();
    const repo = new RepositorioUsuariosPrisma(prisma);
    const uow = new UnidadeDeTrabalhoPrisma(prisma);
    const id = novoId();
    const agora = new Date("2026-12-02T12:00:00.000Z");
    const base = {
      id, idExterno: null, email: "c@exemplo.test", nome: "C", perfil: "ATENDENTE" as const,
      estado: "CONVIDADO" as const, contasNaCarteira: [], criadoEm: agora, atualizadoEm: agora,
    };
    await uow.executar(async (tx) => {
      await repo.salvar(tx, base);
      return ok(null);
    });
    let vinculou: boolean | null = null;
    await uow.executar(async (tx) => {
      const lido = await repo.buscarPorId(id, tx);
      // outra transação desativa e confirma depois da leitura
      await prisma.usuario.update({ where: { id }, data: { estado: "INATIVO" } });
      vinculou = await repo.vincular(tx, { ...lido!, idExterno: "user_c", estado: "ATIVO" });
      return ok(null);
    });
    expect(vinculou).toBe(false);
    const final = await prisma.usuario.findUniqueOrThrow({ where: { id } });
    expect(final.estado).toBe("INATIVO");
    expect(final.idExterno).toBeNull();
  });

  it("email_em_maiusculas_e_recusado_pelo_banco", async () => {
    await limpar();
    await expect(
      prisma.usuario.create({
        data: {
          id: novoId(),
          email: "Maiusculo@Exemplo.test",
          nome: "N",
          perfil: "ATENDENTE",
          estado: "CONVIDADO",
          criadoEm: new Date(),
          atualizadoEm: new Date(),
        },
      }),
    ).rejects.toThrow();
  });

  it("fluxo_completo_com_prisma_ultimo_ceo_e_vinculo", async () => {
    await limpar();
    await prisma.$executeRaw`TRUNCATE TABLE infra.outbox_evento`;
    const m = criarMundoPrisma(prisma);
    const criado = await m.criarPrimeiroCeo.executar({ email: "Ceo@Exemplo.test", nome: "Chefe", requestId: "r1" });
    expect(criado.ok).toBe(true);
    const segundo = await m.criarPrimeiroCeo.executar({ email: "b@exemplo.test", nome: "B", requestId: "r2" });
    expect(!segundo.ok && segundo.erro.codigo).toBe("CONFLITO");

    const login = await m.obterUsuarioAtual.executar({ idExterno: "user_ceo", emailVerificado: "ceo@exemplo.test", requestId: "r3" });
    expect(login.ok && login.valor.estado).toBe("ATIVO");
    if (!login.ok) return;

    const d = await m.desativarUsuario.executar(login.valor, { usuarioId: login.valor.id, requestId: "r4" });
    expect(!d.ok && d.erro.codigo).toBe("CONFLITO");

    const conv = await m.convidarUsuario.executar(login.valor, { email: "x@exemplo.test", nome: "X", perfil: "ATENDENTE", requestId: "r5" });
    expect(conv.ok).toBe(true);
    const eventos = await prisma.outboxEvento.findMany({ where: { tipo: "UsuarioConvidado" } });
    expect(eventos).toHaveLength(2); // primeiro CEO + convite
    expect(JSON.stringify(eventos.map((e) => e.dados))).not.toContain("@");

    const auditorias = await prisma.registroAuditoria.findMany({ orderBy: { ocorridoEm: "asc" } });
    expect(auditorias.map((a) => a.acao).sort()).toEqual(
      ["usuario.convidado", "usuario.primeiro_ceo_criado", "usuario.vinculado"].sort(),
    );
    await prisma.$executeRaw`TRUNCATE TABLE infra.outbox_evento`;
  });
});
