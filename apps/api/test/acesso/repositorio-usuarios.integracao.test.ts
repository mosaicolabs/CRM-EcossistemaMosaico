import { criarClientePrisma, type PrismaClient } from "@mosaico-crm/database";
import { novoId, ok, RelogioFixo } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { UnidadeDeTrabalhoPrisma } from "../../src/infra/banco/unidade-de-trabalho-prisma.js";
import {
  AuditoriaPrisma,
  RepositorioUsuariosEmMemoria,
  RepositorioUsuariosPrisma,
} from "../../src/modules/acesso/index.js";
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
    expect(eventos).toHaveLength(1);
    expect(JSON.stringify(eventos[0]?.dados)).not.toContain("@");

    const auditorias = await prisma.registroAuditoria.findMany({ orderBy: { ocorridoEm: "asc" } });
    expect(auditorias.map((a) => a.acao).sort()).toEqual(
      ["usuario.convidado", "usuario.primeiro_ceo_criado", "usuario.vinculado"].sort(),
    );
    await prisma.$executeRaw`TRUNCATE TABLE infra.outbox_evento`;
  });
});
