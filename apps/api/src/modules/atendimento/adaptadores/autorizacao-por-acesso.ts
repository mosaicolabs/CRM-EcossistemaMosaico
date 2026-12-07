import { falha, type Id, type Resultado } from "@mosaico-crm/kernel";
import { CAPACIDADES_POR_PERFIL, PERFIS, exigir, type Usuario } from "../../acesso/index.js";
import type { AtorAtendimento, AutorizacaoAtendimento } from "../casos-de-uso/portas.js";
import type { Jornada } from "../dominio/tipos.js";
import type { EscopoDeLeads } from "../dominio/visibilidade.js";

const NEGADO = () => falha("SEM_PERMISSAO", "Sem permissão para esta ação.");

/** Confere, em tempo de execução, que o ator é um usuário interno resolvido pelo `acesso`. */
function ehUsuario(ator: AtorAtendimento): ator is AtorAtendimento & Usuario {
  const u = ator as Partial<Usuario>;
  return (
    typeof u.perfil === "string" &&
    (PERFIS as readonly string[]).includes(u.perfil) &&
    typeof u.estado === "string" &&
    Array.isArray(u.contasNaCarteira)
  );
}

/**
 * Liga a porta `AutorizacaoAtendimento` ao `acesso`. Qualquer ator sem forma de usuário é negado
 * (falha fechada).
 */
export class AutorizacaoAtendimentoPorAcesso implements AutorizacaoAtendimento {
  exigirConfigurar(ator: AtorAtendimento): Resultado<void> {
    if (!ehUsuario(ator)) return NEGADO();
    return exigir(ator, "filas.configurar");
  }

  /** O próprio interruptor: usuário ATIVO cujo perfil trabalha leads (sem escopo de conta). */
  exigirAtender(ator: AtorAtendimento): Resultado<void> {
    if (!ehUsuario(ator) || ator.estado !== "ATIVO") return NEGADO();
    if (!CAPACIDADES_POR_PERFIL[ator.perfil].includes("leads.trabalhar")) return NEGADO();
    return { ok: true, valor: undefined };
  }

  exigirConfigurarFunis(ator: AtorAtendimento): Resultado<void> {
    if (!ehUsuario(ator)) return NEGADO();
    return exigir(ator, "funis.configurar");
  }

  ehCeoAtivo(ator: AtorAtendimento): boolean {
    return ehUsuario(ator) && ator.perfil === "CEO" && ator.estado === "ATIVO";
  }

  podeVerNomesDeUsuarios(ator: AtorAtendimento): boolean {
    return ehUsuario(ator) && exigir(ator, "usuarios.gerenciar").ok;
  }

  podeRedistribuir(ator: AtorAtendimento, lead: { jornada: Jornada; contaId: Id }): boolean {
    if (!ehUsuario(ator) || ator.estado !== "ATIVO") return false;
    if (ator.perfil === "CEO") return true;
    if (ator.perfil === "GESTOR_AFILIADOS") return lead.jornada === "AFILIADO";
    if (ator.perfil === "GESTOR_PARCEIRO") return exigir(ator, "leads.trabalhar", { contaId: lead.contaId }).ok;
    return false;
  }

  /** `exigir(usuario, "leads.trabalhar", {contaId})`: ATIVO, perfil e, no gestor de parceiro, a carteira. */
  podeTrabalharLeadsDaConta(ator: AtorAtendimento, contaId: Id): boolean {
    return ehUsuario(ator) && exigir(ator, "leads.trabalhar", { contaId }).ok;
  }

  /** Falha fechada: qualquer dúvida (ator sem forma de usuário, inativo, sem conta) é NENHUM. */
  escopoDeLeads(ator: AtorAtendimento): EscopoDeLeads {
    if (!ehUsuario(ator) || ator.estado !== "ATIVO") return { tipo: "NENHUM" };
    if (!CAPACIDADES_POR_PERFIL[ator.perfil].includes("leads.ver")) return { tipo: "NENHUM" };
    switch (ator.perfil) {
      case "CEO":
        return { tipo: "TUDO" };
      case "GESTOR_AFILIADOS":
        return { tipo: "JORNADA", jornada: "AFILIADO" };
      case "GESTOR_PARCEIRO":
        return ator.contasNaCarteira.length > 0 ? { tipo: "CONTAS", contaIds: [...ator.contasNaCarteira] } : { tipo: "NENHUM" };
      case "ATENDENTE":
        return { tipo: "FILAS" };
      default:
        return { tipo: "NENHUM" };
    }
  }
}
