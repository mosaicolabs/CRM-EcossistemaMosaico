import {
  analisar,
  contatoEhEmail,
  dadosAfiliado,
  dadosComprador,
  dadosEmpresa,
  VERSAO_ACEITE_PENDENTE,
  type AtribuicaoPublica,
} from "@mosaico-crm/contracts";
import { criarEvento, novoId, ok, type ErroDeDominio, type Id, type Resultado } from "@mosaico-crm/kernel";
import { jsonCanonico, sha256Hex } from "../dominio/canonico.js";
import { LEAD_RECEBIDO, type DadosLeadRecebido } from "../dominio/eventos.js";
import { gerarProtocolo, type Atribuicao, type Recibo } from "../dominio/recibo.js";
import type { Jornada } from "../dominio/tipos.js";
import type { ContatoInformado, DependenciasCaptacao, DetalhesInformados } from "./portas.js";

/** Comando da porta pública (o corpo HTTP já passou pelo esquema estrito `comandoReceberLead`). */
export interface ComandoReceberLead {
  chaveFormulario: string;
  idempotencia: string;
  dados: Record<string, unknown>;
  atribuicao?: AtribuicaoPublica | undefined;
  aceite: { versao: string };
  antiRobo: { token: string };
}

export interface ContextoReceberLead {
  requestId: string;
  /** IP do cliente (já resolvido pela regra de proxy confiável); só repassado ao anti-robô. */
  ip: string | null;
  /**
   * Consome o limite por chave de formulário. Chamado só DEPOIS de o anti-robô aprovar: a chave é
   * pública (está no HTML do site), então envios sem token válido não podem esgotar o limite de
   * todos. `false` → `LIMITE`.
   */
  consumirLimiteDaChave?: () => Promise<boolean>;
}

/**
 * Erros da captação. `causa` é só para o log técnico (código interno, sem dado pessoal) e nunca
 * vai para a resposta.
 */
export type ErroCaptacao = ErroDeDominio & {
  codigo: "VALIDACAO" | "CONFLITO" | "CHAVE_INVALIDA" | "LIMITE" | "INDISPONIVEL";
  causa?: string;
};

const erro = (codigo: ErroCaptacao["codigo"], mensagem: string, extra: Partial<ErroCaptacao> = {}) =>
  ({ ok: false, erro: { codigo, mensagem, ...extra } }) as const satisfies Resultado<never, ErroCaptacao>;

/** Uma resposta só para chave inexistente ou inativa (sem oráculo de chaves). */
const CHAVE_RECUSADA = erro("CHAVE_INVALIDA", "Formulário indisponível.");

function atribuicaoDe(a: AtribuicaoPublica | undefined): Atribuicao {
  return {
    origem: a?.origem ?? null,
    utm: {
      source: a?.utm?.source ?? null,
      medium: a?.utm?.medium ?? null,
      campaign: a?.utm?.campaign ?? null,
      content: a?.utm?.content ?? null,
      term: a?.utm?.term ?? null,
    },
    fbclid: a?.fbclid ?? null,
    gclid: a?.gclid ?? null,
    landingId: (a?.landingId as Id | undefined) ?? null,
  };
}

interface ConteudoValidado {
  contato: ContatoInformado;
  detalhes: DetalhesInformados;
  dados: Record<string, unknown>;
}

/** Valida `dados` contra o esquema da jornada da chave. Erro só com o nome do campo. */
function validarDados(
  jornada: Jornada,
  dados: Record<string, unknown>,
): Resultado<ConteudoValidado, ErroCaptacao> {
  const campo = (c: string) => erro("VALIDACAO", "Dados inválidos.", { detalhes: { campo: `dados.${c}` } });
  if (jornada === "AFILIADO") {
    const r = analisar(dadosAfiliado, dados);
    if (!r.ok) return campo(r.erro.detalhes.campo);
    const d = r.valor;
    return ok({
      contato: { telefone: d.whatsapp, email: d.email },
      detalhes: {
        jornada,
        nome: d.nome,
        cidade: d.cidade,
        uf: d.uf,
        vendas: d.vendas,
        segmentos: [...new Set(d.segmentos)],
        frente: d.frente,
        pagamento: d.pagamento,
        comoConheceu: d.origem,
        indicacao: d.indicacao && d.indicacao.length > 0 ? d.indicacao : null,
        interesse: d.interesse ? { produto: d.interesse.produto, origem: d.interesse.origem, em: new Date(d.interesse.em) } : null,
      },
      dados: d,
    });
  }
  if (jornada === "EMPRESA") {
    const r = analisar(dadosEmpresa, dados);
    if (!r.ok) return campo(r.erro.detalhes.campo);
    const d = r.valor;
    // O `contato` do site mistura e-mail e telefone: grava no campo certo, para a D6 funcionar.
    const ehEmail = contatoEhEmail(d.contato);
    return ok({
      contato: { telefone: ehEmail ? null : d.contato, email: ehEmail ? d.contato : null },
      detalhes: { jornada, nome: d.nome, empresa: d.empresa, servico: d.servico, objetivo: d.objetivo },
      dados: d,
    });
  }
  const r = analisar(dadosComprador, dados);
  if (!r.ok) return campo(r.erro.detalhes.campo);
  const d = r.valor;
  return ok({
    contato: { telefone: d.telefone ?? null, email: d.email ?? null },
    detalhes: { jornada, nome: d.nome, respostas: d.respostas ?? null },
    dados: d,
  });
}

/**
 * `ReceberLead(comando{chaveFormulario, idempotencia, dados, atribuicao, antiRobo}) ->
 * Resultado<{protocolo}, ErroCaptacao>` (T1.4).
 *
 * Ordem: anti-robô → limite da chave → aceite → (transação) idempotência → chave → conteúdo da jornada → entrada no
 * atendimento (lead ou histórico, responsável, tarefa) → recibo, atribuição, idempotência e
 * `LeadRecebido` no outbox. Tudo numa unidade de trabalho: o sucesso só sai depois do commit e
 * uma falha no meio não deixa nada gravado.
 *
 * A resposta é a mesma para contato novo ou existente (`{protocolo}`): nunca revela se o contato
 * já existia.
 */
export class ReceberLead {
  constructor(private readonly deps: DependenciasCaptacao) {}

  async executar(
    comando: ComandoReceberLead,
    contexto: ContextoReceberLead,
  ): Promise<Resultado<{ protocolo: string }, ErroCaptacao>> {
    const { deps } = this;
    if (!(await deps.antiRobo.verificar(comando.antiRobo.token, contexto.ip))) {
      return erro("VALIDACAO", "Verificação anti-robô reprovada.", { detalhes: { campo: "antiRobo" } });
    }
    if (contexto.consumirLimiteDaChave && !(await contexto.consumirLimiteDaChave())) {
      return erro("LIMITE", "Muitos envios. Tente mais tarde.");
    }
    if (comando.aceite.versao === VERSAO_ACEITE_PENDENTE && !deps.politica.aceitaVersaoPendente) {
      return erro("VALIDACAO", "Versão de aceite não aceita.", { detalhes: { campo: "aceite.versao" } });
    }
    const chaveIdem = comando.idempotencia as Id;
    // O token anti-robô fica de fora: ele muda a cada tentativa, o conteúdo não.
    const hash = await sha256Hex(
      jsonCanonico({
        chaveFormulario: comando.chaveFormulario,
        dados: comando.dados,
        atribuicao: comando.atribuicao ?? null,
        aceite: comando.aceite,
      }),
    );

    const resultado = await deps.uow.executar<{ protocolo: string }>(async (tx) => {
      await deps.repo.travarIdempotencia(tx, chaveIdem);
      const anterior = await deps.repo.buscarIdempotencia(chaveIdem, tx);
      if (anterior) {
        if (anterior.hash !== hash) {
          return erro("CONFLITO", "Esta chave de idempotência já foi usada com outro conteúdo.", {
            detalhes: { campo: "idempotencia", motivo: "IDEMPOTENCIA_REUTILIZADA" },
          });
        }
        return ok({ protocolo: anterior.protocolo });
      }

      const chave = await deps.chaves.resolver(comando.chaveFormulario, tx);
      if (!chave) return CHAVE_RECUSADA;
      const conteudo = validarDados(chave.jornada, comando.dados);
      if (!conteudo.ok) return conteudo;

      const agora = deps.relogio.agora();
      const reciboId = novoId();
      const entrada = await deps.atendimento.registrarEntrada(
        tx,
        {
          contaId: chave.contaId,
          ofertaId: chave.ofertaId,
          campanhaId: chave.campanhaId,
          nichoId: chave.nichoId,
          filaId: chave.filaId,
          contato: conteudo.valor.contato,
          detalhes: conteudo.valor.detalhes,
          referenciaId: reciboId,
        },
        agora,
        { requestId: contexto.requestId },
      );
      if (!entrada.ok) {
        return erro("INDISPONIVEL", "Não foi possível receber o envio agora. Tente mais tarde.", {
          causa: entrada.erro.codigo,
        });
      }

      const recibo: Recibo = {
        id: reciboId,
        protocolo: gerarProtocolo(),
        leadId: entrada.valor.leadId,
        novoLead: entrada.valor.novo,
        chaveId: chave.chaveId,
        jornada: chave.jornada,
        contaId: chave.contaId,
        ofertaId: chave.ofertaId,
        aceiteVersao: comando.aceite.versao,
        dados: conteudo.valor.dados,
        requestId: contexto.requestId,
        recebidoEm: agora,
      };
      await deps.repo.salvarRecibo(tx, recibo);
      await deps.repo.salvarAtribuicao(tx, reciboId, recibo.leadId, atribuicaoDe(comando.atribuicao));
      await deps.repo.salvarIdempotencia(tx, {
        chave: chaveIdem,
        hash,
        reciboId,
        protocolo: recibo.protocolo,
        criadoEm: agora,
      });
      const dadosEvento: DadosLeadRecebido = {
        reciboId,
        leadId: recibo.leadId,
        chaveId: chave.chaveId,
        jornada: chave.jornada,
        contaId: chave.contaId,
        ofertaId: chave.ofertaId,
        novoLead: recibo.novoLead,
      };
      await deps.outbox.registrar(tx, criarEvento(LEAD_RECEBIDO, dadosEvento, deps.relogio));
      return ok({ protocolo: recibo.protocolo });
    });
    return resultado as Resultado<{ protocolo: string }, ErroCaptacao>;
  }
}
