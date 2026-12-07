import { Writable } from "node:stream";
import { pino } from "pino";
import { falha } from "@mosaico-crm/kernel";
import { OutboxEmMemoria, UnidadeDeTrabalhoEmMemoria } from "@mosaico-crm/kernel/testes";
import { Portal } from "../../src/modules/parceiros/index.js";
import { AvisosDoPortal } from "../../src/modules/notificacoes/index.js";
import { RepositorioAvisosPortalEmMemoria } from "../../src/modules/notificacoes/testes/index.js";
import { criarApp, type DependenciasApp } from "../../src/http/app.js";
import type { ConfigApi } from "../../src/http/config.js";
import {
  AlterarContasDoGestor,
  AlterarPerfil,
  BloquearContaPortal,
  ConvidarContaPortal,
  ConvidarUsuario,
  LiberarContaPortal,
  ListarContasPortal,
  ListarUsuarios,
  ObterSessaoPortal,
  type ContaPortal,
  type Identidade,
  type NivelPortal,
} from "../../src/modules/acesso/index.js";
import { IdentidadeDeTeste, RepositorioContasPortalEmMemoria } from "../../src/modules/acesso/testes/index.js";
import { BuscarContatos } from "../../src/modules/atendimento/index.js";
import { ContadorDeLimiteEmMemoria } from "../../src/modules/captacao/testes/index.js";
import { Avisos } from "../../src/modules/notificacoes/index.js";
import { RepositorioAvisosEmMemoria } from "../../src/modules/notificacoes/testes/index.js";
import { Painel, PainelAfiliados } from "../../src/modules/painel/index.js";
import { Empresas } from "../../src/modules/painel/casos-de-uso/empresas.js";
import { LeitorPainelEmMemoria, LeitorEmpresasEmMemoria, LeitorPainelAfiliadosEmMemoria } from "../../src/modules/painel/testes/index.js";
import { ok, novoId, type Id } from "@mosaico-crm/kernel";
import { criarMundoAtendimento } from "../atendimento/mundo.js";
import { criarMundoCatalogo } from "../catalogo/mundo.js";
import { criarMundoAfiliados } from "../afiliados/mundo.js";
import { ContasDeTesteParaPortal } from "../acesso/mundo-contas-portal.js";
import { criarParceirosEmMemoria } from "../../src/modules/parceiros/testes/index.js";

export const ORIGEM_PERMITIDA = "https://crm.exemplo.test";
export const ORIGEM_PUBLICA = "https://site.exemplo.test";

export function configDeTeste(parcial: Partial<ConfigApi> = {}): ConfigApi {
  return {
    ambiente: "test",
    nivelLog: "info",
    email: { provedor: "falso" },
    porta: 0,
    origensPermitidas: [ORIGEM_PERMITIDA],
    trustProxy: 1,
    limiteRequisicoes: 300,
    janelaLimiteMs: 15 * 60 * 1000,
    origensPublicas: [ORIGEM_PUBLICA],
    limiteSegredo: "segredo-de-teste-http",
    publico: { limitePorIp: 1000, limitePorChave: 1000, janelaMs: 10 * 60 * 1000 },
    ...parcial,
  };
}

/** App Express com o módulo `acesso` em memória e logger que captura as linhas. */
export async function criarAmbienteHttp(
  opcoes: {
    config?: Partial<ConfigApi>;
    casosDeUso?: Partial<DependenciasApp["casosDeUso"]>;
    /** Troca a identidade em memória (ex.: o adaptador do Clerk com `verificar` falso). */
    identidade?: DependenciasApp["identidade"];
    /** Porta pública de leads; padrão: recusa tudo com INDISPONIVEL (os testes da captação passam a real). */
    captacao?: DependenciasApp["captacao"];
    /** Consultas do CEO; padrão: outbox sem eventos em FALHOU. */
    operacao?: DependenciasApp["operacao"];
    /** Leitor do painel; padrão: um leitor em memória vazio (devolvido como `leitorPainel`). */
    leitorPainel?: LeitorPainelEmMemoria;
    /** Leitor das empresas (painel.resumo_conta); padrão: vazio (devolvido como `leitorEmpresas`). */
    leitorEmpresas?: LeitorEmpresasEmMemoria;
    /** Leitor do painel de afiliados; padrão: vazio (devolvido como `leitorPainelAfiliados`). */
    leitorPainelAfiliados?: LeitorPainelAfiliadosEmMemoria;
    /** Portal do parceiro: `false` simula a ausência da chave do Clerk do portal (503). Padrão: provedor de teste. */
    portal?: false | { identidade?: Identidade };
  } = {},
) {
  const atendimento = criarMundoAtendimento();
  // O mundo do atendimento traz o seu `acesso`: o app usa o mesmo, para os usuários baterem.
  const mundo = atendimento.acesso;
  const catalogo = criarMundoCatalogo();
  const linhasDeLog: string[] = [];
  const destino = new Writable({
    write(chunk: Buffer, _enc, cb) {
      linhasDeLog.push(chunk.toString());
      cb();
    },
  });
  const logger = pino({ level: "info" }, destino);
  const avisosRepo = new RepositorioAvisosEmMemoria();
  const listarUsuarios = new ListarUsuarios({
    uow: mundo.uow,
    usuarios: mundo.usuarios,
    auditoria: mundo.auditoria,
    outbox: mundo.outbox,
    relogio: mundo.relogio,
  });
  // A carteira é conferida no catálogo em memória (existe e é de PARCEIRO), como na composição real.
  const depsComContas = {
    uow: mundo.uow,
    usuarios: mundo.usuarios,
    auditoria: mundo.auditoria,
    outbox: mundo.outbox,
    relogio: mundo.relogio,
    contas: {
      conferirCarteira: async (ids: readonly string[]) => {
        for (const id of ids) {
          const conta = await catalogo.repo.buscarConta(id as never);
          if (conta === null) return "INEXISTENTE" as const;
          if (conta.tipo !== "PARCEIRO") return "NAO_PARCEIRA" as const;
        }
        return "OK" as const;
      },
    },
  };
  // Mesmo mundo de atendimento (e de acesso) da autenticação: leads e usuários batem com as rotas.
  const afiliados = criarMundoAfiliados(atendimento);
  const leitorPainel = opcoes.leitorPainel ?? new LeitorPainelEmMemoria();
  const leitorEmpresas = opcoes.leitorEmpresas ?? new LeitorEmpresasEmMemoria();
  const leitorPainelAfiliados = opcoes.leitorPainelAfiliados ?? new LeitorPainelAfiliadosEmMemoria();
  // Portal do parceiro: contas de portal em memória e provedor de teste (o do CRM segue em `mundo`).
  const repoPortal = new RepositorioContasPortalEmMemoria();
  const catalogoPortal = new ContasDeTesteParaPortal();
  const identidadeDeTeste = new IdentidadeDeTeste();
  const depsPortal = {
    uow: mundo.uow,
    contasPortal: repoPortal,
    contas: catalogoPortal,
    auditoria: mundo.auditoria,
    outbox: mundo.outbox,
    relogio: mundo.relogio,
  };
  const identidadePortal = (opcoes.portal && opcoes.portal.identidade) || identidadeDeTeste;
  async function semearContaAtiva(p: { contaId: Id; idExterno: string; email: string }): Promise<ContaPortal> {
    const agora = mundo.relogio.agora();
    const conta: ContaPortal = {
      id: novoId(),
      contaId: p.contaId,
      email: p.email,
      idExterno: p.idExterno,
      estado: "ATIVA",
      criadoEm: agora,
      atualizadoEm: agora,
    };
    await mundo.uow.executar(async (tx) => {
      await repoPortal.salvar(tx, conta);
      return ok(null);
    });
    return conta;
  }
  /** Conta de PARCEIRO já ativa no portal, com o token cadastrado no provedor de teste. */
  async function entrarNaConta(p: { contaId: Id; token: string; email: string }): Promise<ContaPortal> {
    const conta = await semearContaAtiva({ contaId: p.contaId, idExterno: `user_${p.token}`, email: p.email });
    identidadeDeTeste.aceitarToken(p.token, { idExterno: conta.idExterno!, emailVerificado: p.email });
    return conta;
  }
  const portal = {
    contas: catalogoPortal,
    repo: repoPortal,
    identidade: identidadeDeTeste,
    semearContaAtiva,
    entrarNaConta,
    /** Cria a conta no catálogo (PARCEIRO, com o nível dado) e a deixa ativa com token de teste. */
    async entrar(p: { nivel: NivelPortal; token: string; email: string }) {
      const conta = catalogoPortal.cadastrar({ tipo: "PARCEIRO", nivelPortal: p.nivel });
      const contaPortal = await entrarNaConta({ contaId: conta.id, token: p.token, email: p.email });
      return { conta, contaPortal };
    },
  };
  const casosDeUsoPortal = {
    convidar: new ConvidarContaPortal(depsPortal),
    liberar: new LiberarContaPortal(depsPortal),
    bloquear: new BloquearContaPortal(depsPortal),
    listar: new ListarContasPortal(depsPortal),
  };

  // Leituras do parceiro com dublês em memória (leads, números e referências de teste).
  const parceirosMem = criarParceirosEmMemoria();
  // Ações do parceiro: sem a bateria do atendimento, respondem falha explícita (a política de nível
  // vale antes). O comportamento completo está em test/parceiros/acoes-portal.test.ts.
  const acoesDoPortal = new Portal({
    uow: new UnidadeDeTrabalhoEmMemoria(new OutboxEmMemoria()),
    etapas: { moverPeloParceiro: async () => falha("NAO_ENCONTRADO", "Ações do portal não ligadas neste teste.") },
    registrarVenda: { executar: async () => falha("NAO_ENCONTRADO", "Ações do portal não ligadas neste teste.") },
  });

  const app = criarApp({
    config: configDeTeste(opcoes.config),
    identidade: opcoes.identidade ?? mundo.identidade,
    logger,
    contasPortal: casosDeUsoPortal,
    portal:
      opcoes.portal === false
        ? undefined
        : {
            identidade: identidadePortal,
            obterSessao: new ObterSessaoPortal(depsPortal),
            contas: catalogoPortal,
            parceiros: parceirosMem.consultas,
            acoes: acoesDoPortal,
            // Avisos do portal em memória (Tarefa D): sem envio de e-mail nos testes HTTP.
            avisos: new AvisosDoPortal({ avisosPortal: new RepositorioAvisosPortalEmMemoria(), relogio: { agora: () => new Date() } }),
          },
    casosDeUso: {
      obterUsuarioAtual: mundo.obterUsuarioAtual,
      convidarUsuario: new ConvidarUsuario(depsComContas),
      alterarPerfil: new AlterarPerfil(depsComContas),
      alterarContas: new AlterarContasDoGestor(depsComContas),
      desativarUsuario: mundo.desativarUsuario,
      listarUsuarios,
      ...opcoes.casosDeUso,
    },
    catalogo: {
      contas: catalogo.contas,
      ofertas: catalogo.ofertas,
      campanhas: catalogo.campanhas,
      nichos: catalogo.nichos,
      landings: catalogo.landings,
      chaves: catalogo.chaves,
      ativarChave: catalogo.ativarChave,
    },
    captacao: opcoes.captacao ?? {
      receberLead: {
        executar: async () => ({ ok: false, erro: { codigo: "INDISPONIVEL", mensagem: "Indisponível." } }),
      },
      contador: new ContadorDeLimiteEmMemoria(),
      relogio: atendimento.relogio,
    },
    notificacoes: { avisos: new Avisos({ avisos: avisosRepo, relogio: atendimento.relogio }) },
    painel: {
      painel: new Painel({ leitor: leitorPainel, relogio: atendimento.relogio }),
      empresas: new Empresas({ leitor: leitorEmpresas }),
      afiliados: new PainelAfiliados({ leitor: leitorPainelAfiliados }),
    },
    operacao: opcoes.operacao ?? { outboxFalhou: { listar: async () => ({ itens: [], total: 0 }) } },
    afiliados: {
      criterios: afiliados.criterios,
      avaliacao: afiliados.avaliacao,
      regras: afiliados.regras,
      entrevistas: afiliados.entrevistas,
      decisoes: afiliados.decisoes,
      reaberturas: afiliados.reaberturas,
      liberacoes: afiliados.liberacoes,
      contas: afiliados.contasParaDirecionar,
    },
    atendimento: {
      filas: atendimento.gerenciarFilas,
      atendentes: atendimento.atendentes,
      funis: atendimento.gerenciarFunis,
      etapas: atendimento.etapas,
      distribuicao: atendimento.distribuicao,
      tarefas: atendimento.tarefas,
      linha: atendimento.linha,
      leads: atendimento.leads,
      notas: atendimento.notas,
      entrega: atendimento.entrega,
      // Contatos com a porta de avaliação do `afiliados` (Tarefa F): a situação vem das avaliações do mundo.
      contatos: new BuscarContatos(atendimento.deps, atendimento.atribuicoes, atendimento.nomesCatalogo, afiliados.situacoes),
      relogio: atendimento.relogio,
    },
  });
  /** Semeia um usuário ATIVO e cadastra um token para ele. */
  async function entrar(perfil: Parameters<typeof mundo.semear>[0]["perfil"], token: string) {
    const usuario = await mundo.semear({ perfil });
    mundo.identidade.aceitarToken(token, { idExterno: usuario.idExterno!, emailVerificado: null });
    return usuario;
  }
  const parceiros = { leads: parceirosMem.leads, numeros: parceirosMem.numeros, referencias: parceirosMem.referencias };
  return { app, mundo, catalogo, atendimento, afiliados, linhasDeLog, entrar, avisosRepo, leitorPainel, leitorEmpresas, leitorPainelAfiliados, portal, parceiros };
}
