import { novoId, ok, type Id, type UnidadeDeTrabalho } from "@mosaico-crm/kernel";
import { beforeEach, describe, expect, it } from "vitest";
import type { RepositorioUsuarios, Usuario } from "../../src/modules/acesso/index.js";

export interface AmbienteDoContrato {
  repo: RepositorioUsuarios;
  uow: UnidadeDeTrabalho;
}

const AGORA = new Date("2026-12-02T12:00:00.000Z");

function usuario(parcial: Partial<Usuario> = {}): Usuario {
  const id = novoId();
  return {
    id,
    idExterno: null,
    email: `${id.slice(0, 8)}@exemplo.test`,
    nome: "Nome de Teste",
    perfil: "ATENDENTE",
    estado: "CONVIDADO",
    contasNaCarteira: [],
    criadoEm: AGORA,
    atualizadoEm: AGORA,
    ...parcial,
  };
}

/**
 * Bateria de contrato do `RepositorioUsuarios`: roda igual contra o adaptador em memória e o
 * Prisma. `preparar` devolve um ambiente limpo a cada teste.
 */
export function contratoRepositorioUsuarios(
  nome: string,
  preparar: () => Promise<AmbienteDoContrato>,
): void {
  describe(nome, () => {
    let amb: AmbienteDoContrato;
    beforeEach(async () => {
      amb = await preparar();
    });

    async function gravar(...usuarios: Usuario[]): Promise<void> {
      const r = await amb.uow.executar(async (tx) => {
        for (const u of usuarios) await amb.repo.salvar(tx, u);
        return ok(null);
      });
      expect(r.ok).toBe(true);
    }

    it("grava_e_le_por_id_idexterno_e_email", async () => {
      const contas = [novoId(), novoId()].sort() as Id[];
      const u = usuario({
        idExterno: "user_abc",
        email: "pessoa@exemplo.test",
        perfil: "GESTOR_PARCEIRO",
        estado: "ATIVO",
        contasNaCarteira: contas,
      });
      await gravar(u);
      expect(await amb.repo.buscarPorId(u.id)).toEqual(u);
      expect(await amb.repo.buscarPorIdExterno("user_abc")).toEqual(u);
      expect(await amb.repo.buscarPorEmail("  PESSOA@Exemplo.TEST ")).toEqual(u);
    });

    it("listar_pagina_em_ordem_estavel_com_total", async () => {
      const base = AGORA.getTime();
      const us = [0, 1, 2].map((i) => usuario({ criadoEm: new Date(base + i * 1000) }));
      await gravar(us[2]!, us[0]!, us[1]!);
      const p1 = await amb.repo.listar({ limite: 2, deslocamento: 0 });
      const p2 = await amb.repo.listar({ limite: 2, deslocamento: 2 });
      expect(p1.total).toBe(3);
      expect(p1.itens.map((u) => u.id)).toEqual([us[0]!.id, us[1]!.id]);
      expect(p2.itens.map((u) => u.id)).toEqual([us[2]!.id]);
    });

    it("busca_sem_resultado_devolve_null", async () => {
      expect(await amb.repo.buscarPorId(novoId())).toBeNull();
      expect(await amb.repo.buscarPorIdExterno("nao_existe")).toBeNull();
      expect(await amb.repo.buscarPorEmail("ninguem@exemplo.test")).toBeNull();
    });

    it("salvar_de_novo_atualiza_inclusive_a_carteira", async () => {
      const conta = novoId();
      const u = usuario({ perfil: "GESTOR_PARCEIRO", contasNaCarteira: [conta] });
      await gravar(u);
      const novo: Usuario = {
        ...u,
        idExterno: "user_x",
        estado: "ATIVO",
        perfil: "ATENDENTE",
        contasNaCarteira: [],
        atualizadoEm: new Date("2026-12-03T00:00:00.000Z"),
      };
      await gravar(novo);
      expect(await amb.repo.buscarPorId(u.id)).toEqual(novo);
      expect(await amb.repo.contar()).toBe(1);
    });

    it("conta_e_conta_ceos_ativos", async () => {
      expect(await amb.repo.contar()).toBe(0);
      await gravar(
        usuario({ perfil: "CEO", estado: "ATIVO" }),
        usuario({ perfil: "CEO", estado: "INATIVO" }),
        usuario({ perfil: "CEO", estado: "CONVIDADO" }),
        usuario({ perfil: "ATENDENTE", estado: "ATIVO" }),
      );
      expect(await amb.repo.contar()).toBe(4);
      expect(await amb.repo.contarCeosAtivos()).toBe(1);
    });

    it("leituras_dentro_da_transacao_veem_a_propria_gravacao", async () => {
      const u = usuario({ email: "dentro@exemplo.test" });
      const r = await amb.uow.executar(async (tx) => {
        await amb.repo.salvar(tx, u);
        expect(await amb.repo.buscarPorEmail("dentro@exemplo.test", tx)).toEqual(u);
        expect(await amb.repo.contar(tx)).toBe(1);
        return ok(null);
      });
      expect(r.ok).toBe(true);
    });

    it("rollback_nao_deixa_gravacao", async () => {
      const u = usuario();
      const r = await amb.uow.executar(async (tx) => {
        await amb.repo.salvar(tx, u);
        return { ok: false as const, erro: { codigo: "CONFLITO" as const, mensagem: "desfaz" } };
      });
      expect(r.ok).toBe(false);
      expect(await amb.repo.buscarPorId(u.id)).toBeNull();
      await expect(
        amb.uow.executar(async (tx) => {
          await amb.repo.salvar(tx, u);
          throw new Error("explodiu");
        }),
      ).rejects.toThrow("explodiu");
      expect(await amb.repo.contar()).toBe(0);
    });

    it("rollback_desfaz_alteracao_de_usuario_existente", async () => {
      const u = usuario({ estado: "ATIVO", idExterno: "user_r" });
      await gravar(u);
      await amb.uow.executar(async (tx) => {
        await amb.repo.salvar(tx, { ...u, estado: "INATIVO" });
        return { ok: false as const, erro: { codigo: "CONFLITO" as const, mensagem: "desfaz" } };
      });
      expect((await amb.repo.buscarPorId(u.id))?.estado).toBe("ATIVO");
    });

    it("email_e_idexterno_sao_unicos", async () => {
      const a = usuario({ email: "mesmo@exemplo.test", idExterno: "user_1" });
      await gravar(a);
      await expect(gravar(usuario({ email: "mesmo@exemplo.test" }))).rejects.toThrow();
      await expect(gravar(usuario({ idExterno: "user_1" }))).rejects.toThrow();
      expect(await amb.repo.contar()).toBe(1);
    });

    it("travar_administracao_pode_ser_chamado_na_transacao", async () => {
      const r = await amb.uow.executar(async (tx) => {
        await amb.repo.travarAdministracao(tx);
        return ok(null);
      });
      expect(r.ok).toBe(true);
    });
  });
}
