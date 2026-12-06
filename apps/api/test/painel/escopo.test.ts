import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { novoId, type Id } from "@mosaico-crm/kernel";
import { describe, expect, it } from "vitest";
import { CAPACIDADES_POR_PERFIL, PERFIS, type Usuario } from "../../src/modules/acesso/index.js";
import { atorPainelDe, resolverEscopo } from "../../src/modules/painel/index.js";

function usuario(perfil: Usuario["perfil"], contas: Id[] = []): Usuario {
  const agora = new Date("2026-12-04T12:00:00.000Z");
  return { id: novoId(), idExterno: "user_x", email: "x@exemplo.test", nome: "Nome de Teste", perfil, estado: "ATIVO", contasNaCarteira: contas, criadoEm: agora, atualizadoEm: agora };
}

describe("painel.escopo", () => {
  it("painel_segue_a_capacidade_painel_ver_da_matriz", () => {
    const conta = novoId();
    for (const perfil of PERFIS) {
      const r = resolverEscopo(atorPainelDe(usuario(perfil, [conta])), { contaId: conta });
      const temCapacidade = CAPACIDADES_POR_PERFIL[perfil].includes("painel.ver");
      expect(r.ok, perfil).toBe(temCapacidade);
      if (!r.ok) expect(r.erro.codigo, perfil).toBe("SEM_PERMISSAO");
    }
  });

  it("sem_a_capacidade_nem_o_ceo_ve", () => {
    const r = resolverEscopo({ ...atorPainelDe(usuario("CEO")), podeVerPainel: false }, {});
    expect(r.ok ? null : r.erro.codigo).toBe("SEM_PERMISSAO");
    const inativo = resolverEscopo({ ...atorPainelDe(usuario("CEO")), estado: "INATIVO" }, {});
    expect(inativo.ok ? null : inativo.erro.codigo).toBe("SEM_PERMISSAO");
  });

  it("codigo_do_painel_nao_cita_tabelas_de_outros_schemas", () => {
    // R6: o SQL do painel lê só `painel.*`. O teste de arquitetura cobre os imports; este, o texto.
    const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../src/modules/painel");
    const arquivos: string[] = [];
    const varrer = (dir: string) => {
      for (const nome of readdirSync(dir)) {
        const caminho = path.join(dir, nome);
        if (statSync(caminho).isDirectory()) varrer(caminho);
        else if (caminho.endsWith(".ts")) arquivos.push(caminho);
      }
    };
    varrer(raiz);
    expect(arquivos.length).toBeGreaterThan(5);
    const proibido = /\b(?:atendimento|catalogo|acesso|auditoria|captacao|notificacoes|infra)"?\.\s*"?[a-z_]+/;
    for (const arquivo of arquivos) {
      const sql = readFileSync(arquivo, "utf8").replace(/\/\/.*$/gm, "").replace(/\/\*[\s\S]*?\*\//g, "");
      const casa = /from\s+"\.\.\/\.\.\/acesso\/index\.js"/.test(sql) ? sql.replace(/from\s+"\.\.\/\.\.\/acesso\/index\.js"/g, "") : sql;
      expect(proibido.test(casa), path.relative(raiz, arquivo)).toBe(false);
    }
  });
});
