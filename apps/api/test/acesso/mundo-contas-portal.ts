import { novoId, ok, type Id } from "@mosaico-crm/kernel";
import {
  BloquearContaPortal,
  ConvidarContaPortal,
  LiberarContaPortal,
  ListarContasPortal,
  ObterSessaoPortal,
  criarManipuladoresPortal,
  type ContaParaPortal,
  type ContaPortal,
  type ContasParaPortal,
  type EstadoContaPortal,
  type NivelPortal,
  type TipoContaPortal,
} from "../../src/modules/acesso/index.js";
import { IdentidadeDeTeste, RepositorioContasPortalEmMemoria } from "../../src/modules/acesso/testes/index.js";
import { INICIO, criarMundo } from "./mundo.js";

/** E-mail da empresa usado nos testes (domínio de exemplo, nunca real). */
export const EMAIL_EMPRESA = "contato@exemplo.test";

/** Catálogo de teste que responde ao `acesso` pela porta `ContasParaPortal` (na composição, é o catálogo real). */
export class ContasDeTesteParaPortal implements ContasParaPortal {
  private readonly porId = new Map<Id, ContaParaPortal>();

  cadastrar(dados: { tipo: TipoContaPortal; nivelPortal: NivelPortal | null; nome?: string }): ContaParaPortal {
    const conta: ContaParaPortal = {
      id: novoId(),
      tipo: dados.tipo,
      nome: dados.nome ?? "Empresa de Teste",
      nivelPortal: dados.nivelPortal,
    };
    this.porId.set(conta.id, conta);
    return conta;
  }

  alterarNivel(id: Id, nivelPortal: NivelPortal | null): void {
    const conta = this.porId.get(id);
    if (!conta) throw new Error("conta de teste inexistente");
    this.porId.set(id, { ...conta, nivelPortal });
  }

  async buscar(id: Id): Promise<ContaParaPortal | null> {
    const conta = this.porId.get(id);
    return conta ? { ...conta } : null;
  }
}

/** Módulo `acesso` com as contas de portal em memória e dois provedores falsos (CRM e portal). */
export function criarMundoContasPortal() {
  const m = criarMundo();
  const contasPortal = new RepositorioContasPortalEmMemoria();
  const contas = new ContasDeTesteParaPortal();
  const identidadePortal = new IdentidadeDeTeste();
  const deps = { uow: m.uow, contasPortal, contas, auditoria: m.auditoria, outbox: m.outbox, relogio: m.relogio };
  return {
    ...m,
    contasPortal,
    contas,
    identidadeCrm: m.identidade,
    identidadePortal,
    obterSessao: new ObterSessaoPortal(deps),
    convidar: new ConvidarContaPortal(deps),
    liberar: new LiberarContaPortal(deps),
    bloquear: new BloquearContaPortal(deps),
    listar: new ListarContasPortal(deps),
    manipuladoresPortal: criarManipuladoresPortal({ contasPortal, identidade: identidadePortal }),
    /** Grava uma conta de portal já no estado pedido (cenário pronto, sem passar pelos casos de uso). */
    async semearContaPortal(p: {
      contaId: Id;
      email: string;
      estado: EstadoContaPortal;
      idExterno: string | null;
    }): Promise<ContaPortal> {
      const conta: ContaPortal = {
        id: novoId(),
        contaId: p.contaId,
        email: p.email,
        idExterno: p.idExterno,
        estado: p.estado,
        criadoEm: INICIO,
        atualizadoEm: INICIO,
      };
      await m.uow.executar(async (tx) => {
        await contasPortal.salvar(tx, conta);
        return ok(null);
      });
      return conta;
    },
  };
}
