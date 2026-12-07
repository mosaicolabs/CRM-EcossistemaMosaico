import { MOTIVOS_ERRO, type MotivoErro } from "@mosaico-crm/contracts";
import { ErroApi } from "../api/cliente";

export interface MensagemAmigavel {
  titulo: string;
  descricao: string;
  /** Código da ocorrência (`requestId`), só em falha do servidor (status 5xx). */
  suporte?: string;
}

export interface ContextoErro {
  /** Rótulo de tela de cada campo técnico (`{ prazoPrimeiroContatoMin: "Prazo do primeiro contato" }`). */
  rotuloCampo?: Record<string, string>;
}

type Texto = { titulo: string; descricao: string };

/**
 * Uma entrada por `motivo` de CONFLITO. Texto: o que aconteceu e o que fazer, em português de
 * cliente e caixa de frase. A `mensagem` que vem da API nunca é exibida.
 */
const POR_MOTIVO: Record<MotivoErro, Texto> = {
  EMAIL_JA_CADASTRADO: { titulo: "Esse e-mail já tem cadastro", descricao: "Use outro e-mail ou procure a pessoa na lista de usuários." },
  USUARIO_NAO_CONVIDADO: { titulo: "Esse usuário não está com convite pendente", descricao: "Só dá para vincular quem foi convidado e ainda não entrou. Atualize a página e confira a situação." },
  USUARIO_INATIVO_PERFIL: { titulo: "Não dá para mudar o perfil", descricao: "O usuário está inativo. Reative o usuário e tente de novo." },
  CARTEIRA_SO_GESTOR_PARCEIRO: { titulo: "Esse perfil não tem carteira de contas", descricao: "Só o gestor de parceiro recebe contas na carteira. Escolha outro perfil ou deixe a carteira vazia." },
  USUARIO_INATIVO_CARTEIRA: { titulo: "Não dá para mudar a carteira", descricao: "O usuário está inativo. Reative o usuário e tente de novo." },
  USUARIO_JA_INATIVO: { titulo: "Esse usuário já está inativo", descricao: "Atualize a página para ver a situação atual." },
  ULTIMO_CEO_REBAIXAR: { titulo: "O último CEO não pode mudar de perfil", descricao: "O sistema precisa de ao menos um CEO ativo. Torne outra pessoa CEO antes de mudar este perfil." },
  ULTIMO_CEO_DESATIVAR: { titulo: "O último CEO não pode ser desativado", descricao: "O sistema precisa de ao menos um CEO ativo. Torne outra pessoa CEO antes de desativar este usuário." },
  SISTEMA_JA_TEM_USUARIOS: { titulo: "O primeiro CEO já foi criado", descricao: "Este passo só vale para um sistema sem usuários. Convide as pessoas pela tela de usuários." },

  CONTA_NOME_REPETIDO: { titulo: "Já existe uma conta com esse nome", descricao: "Escolha outro nome para a conta." },
  CODIGO_FRENTE_EM_USO: {
    titulo: "Essa frente já está ligada a outra empresa",
    descricao: "Cada frente da Renda Mosaico liga a uma só empresa. Escolha outra frente ou desligue a frente da outra empresa.",
  },
  CONTA_EM_USO: { titulo: "A conta ainda está em uso", descricao: "Ela tem ofertas, campanhas, chaves ou landings. Remova esses itens antes de excluir a conta." },
  CONTA_SEM_NIVEL_PORTAL: { titulo: "Essa conta não tem nível de portal", descricao: "Só contas de parceiro com nível de portal definido recebem acesso. Defina o nível na conta e tente de novo." },
  CONTA_PORTAL_JA_EXISTE: { titulo: "Esse e-mail ou essa conta já tem acesso ao portal", descricao: "Cada conta tem um só acesso ao portal, e cada e-mail vale para uma única conta. Confira a lista de contas do portal." },
  OFERTA_NOME_REPETIDO: { titulo: "Já existe uma oferta com esse nome", descricao: "Escolha outro nome para a oferta nesta conta." },
  OFERTA_EM_USO: { titulo: "A oferta ainda está em uso", descricao: "Ela tem campanhas ou chaves. Remova esses itens antes de excluir a oferta." },
  CAMPANHA_NOME_REPETIDO: { titulo: "Já existe uma campanha com esse nome", descricao: "Escolha outro nome para a campanha nesta oferta." },
  CAMPANHA_EM_USO: { titulo: "A campanha ainda está em uso", descricao: "Ela tem nichos, chaves ou landings. Remova esses itens antes de excluir a campanha." },
  NICHO_NOME_REPETIDO: { titulo: "Já existe um nicho com esse nome", descricao: "Escolha outro nome para o nicho nesta campanha." },
  NICHO_EM_USO: { titulo: "O nicho ainda está em uso", descricao: "Ele tem chaves ou landings. Remova esses itens antes de excluir o nicho." },
  LANDING_REPETIDA: { titulo: "O nome ou o endereço da landing já está em uso", descricao: "Escolha outro." },
  LANDING_EM_USO: { titulo: "Não deu para excluir a landing", descricao: "Ela ainda está em uso. Atualize a página e confira os vínculos." },
  CHAVE_ROTULO_REPETIDO: { titulo: "Já existe uma chave com esse rótulo", descricao: "Escolha outro rótulo para a chave nesta oferta." },
  CHAVE_VINCULADA_LANDING: { titulo: "A chave está ligada a uma landing", descricao: "Desvincule a chave da landing antes de excluir." },
  CHAVE_ATIVA_TROCAR_FILA: { titulo: "Não dá para trocar a fila de uma chave ativa", descricao: "Desative a chave, troque a fila e ative de novo." },
  CHAVE_JA_ATIVA: { titulo: "A chave já está ativa", descricao: "Atualize a página para ver a situação atual." },
  CHAVE_JA_INATIVA: { titulo: "A chave já está inativa", descricao: "Atualize a página para ver a situação atual." },
  CHAVE_NO_HISTORICO: { titulo: "Essa chave não pode ser excluída", descricao: "Chave que já foi ativada fica no histórico. Desative-a em vez de excluir." },

  FILA_NOME_REPETIDO: { titulo: "Já existe uma fila com esse nome", descricao: "Escolha outro nome para a fila." },
  FILA_JA_ATIVA: { titulo: "A fila já está ativa", descricao: "Atualize a página para ver a situação atual." },
  FILA_JA_INATIVA: { titulo: "A fila já está inativa", descricao: "Atualize a página para ver a situação atual." },
  FILA_SEM_HORARIO: { titulo: "Falta o horário de atendimento", descricao: "Configure o horário de atendimento da fila e tente de novo." },
  FILA_SEM_PRAZO: { titulo: "Falta o prazo do primeiro contato", descricao: "Configure o prazo de primeiro contato da fila e tente de novo." },
  FILA_ATIVA_TROCAR_CONTAS: { titulo: "Não dá para trocar as contas de uma fila ativa", descricao: "Desative a fila, troque as contas e ative de novo." },
  FILA_PERDERIA_CHAVE_ATIVA: { titulo: "Uma chave ativa ainda usa esta fila", descricao: "Há chave de formulário ativa de uma conta que sairia da fila. Desative a chave ou troque a fila dela antes." },
  FILA_RESERVA_NAO_DESATIVA: { titulo: "A fila reserva não pode ser desativada", descricao: "Ela recebe os leads que nenhuma outra fila atende e precisa ficar ativa." },
  FILA_RESERVA_ULTIMO_CEO: { titulo: "A fila reserva precisa de um CEO", descricao: "Inclua outro CEO na carteira da fila antes de retirar este." },
  FILA_RESERVA_SO_CEO: { titulo: "A fila reserva só recebe CEO ativo", descricao: "Escolha um usuário com perfil de CEO e ativo." },
  FILA_RESERVA_NOME_EM_USO: { titulo: "O nome da fila reserva já está em uso", descricao: "Renomeie a outra fila e tente de novo." },
  FILA_USUARIO_NAO_ATENDE: { titulo: "Esse usuário não pode atender esta fila", descricao: "Confira se ele está ativo, se o perfil atende e se a carteira de contas cobre as contas da fila." },
  MEMBRO_JA_NA_FILA: { titulo: "O usuário já está na fila", descricao: "Atualize a página para ver a carteira atual." },

  FUNIL_LIMITE_ETAPAS: { titulo: "O funil chegou ao limite de etapas", descricao: "Exclua ou una etapas antes de criar outra." },
  FUNIL_SEM_ETAPA_NOVO: { titulo: "O funil precisa de uma etapa inicial", descricao: "Mantenha ao menos uma etapa da categoria Novo." },
  FUNIL_PADRAO_NAO_EXCLUI: { titulo: "O funil padrão não pode ser excluído", descricao: "Ele atende as contas que não têm funil próprio." },
  FUNIL_COM_LEADS: { titulo: "O funil ainda tem leads", descricao: "Mova os leads para outro funil antes de excluir." },
  FUNIL_CONTA_JA_TEM: { titulo: "Essa conta já tem funil próprio", descricao: "Edite o funil que já existe ou exclua-o antes de criar outro." },
  FUNIL_CAMPANHA_JA_TEM: { titulo: "Essa campanha já tem funil próprio", descricao: "Edite o funil que já existe ou exclua-o antes de criar outro." },
  ETAPA_NOME_REPETIDO: { titulo: "Já existe uma etapa com esse nome", descricao: "Escolha outro nome para a etapa neste funil." },
  ETAPA_COM_LEADS_CATEGORIA: { titulo: "A etapa tem leads", descricao: "Mova os leads para outra etapa antes de trocar a categoria." },
  ETAPA_COM_LEADS_DESTINO: { titulo: "A etapa tem leads", descricao: "Escolha a etapa para onde os leads vão antes de excluir." },

  LEAD_JA_DISTRIBUIDO: { titulo: "Esse lead já foi distribuído", descricao: "Atualize a página para ver quem está com ele." },
  LEAD_ENCERRADO_REDISTRIBUIR: { titulo: "Lead encerrado não muda de responsável", descricao: "Reabra o lead mudando a etapa e redistribua depois." },
  JA_E_RESPONSAVEL: { titulo: "Essa pessoa já é a responsável", descricao: "Escolha outra pessoa para assumir o lead." },
  LEAD_JA_TEM_TAREFA_ABERTA: { titulo: "O lead já tem uma tarefa aberta", descricao: "Atualize a página e conclua a tarefa que está aberta." },
  LEAD_JA_NA_ETAPA: { titulo: "O lead já está nessa etapa", descricao: "Escolha outra etapa ou atualize a página." },
  LEAD_JA_ENCERRADO: { titulo: "O lead já está encerrado", descricao: "Atualize a página para ver a situação atual." },
  LEAD_ENCERRADO_SEM_TAREFA: { titulo: "Lead encerrado não recebe próxima ação", descricao: "Reabra o lead mudando a etapa e registre a próxima ação depois." },
  TAREFA_JA_ENCERRADA: { titulo: "A tarefa já foi encerrada", descricao: "Atualize a página para ver a situação atual." },

  IDEMPOTENCIA_REUTILIZADA: { titulo: "Este envio já foi registrado", descricao: "Atualize a página para ver o registro antes de tentar de novo." },

  AVALIACAO_SO_PARA_AFILIADO: { titulo: "A avaliação é só para leads de afiliado", descricao: "Este lead não está na jornada da Renda Mosaico." },
  CRITERIO_INATIVO: { titulo: "Este critério está desativado", descricao: "Atualize a página: o critério não entra em avaliações novas." },
  AVALIACAO_ENCERRADA: { titulo: "A avaliação já foi encerrada", descricao: "Atualize a página para ver a decisão registrada." },
  NOTA_SEM_REGRA_ATIVA: { titulo: "Não há regra de nota ativa", descricao: "Publique uma versão da regra de nota em Configuração antes de calcular." },
  APROVAR_SEM_FRENTE: { titulo: "Escolha ao menos uma empresa", descricao: "Para aprovar, marque uma ou mais contas de parceiro para o direcionamento." },
  RECUSAR_SEM_MOTIVO: { titulo: "Informe o motivo da recusa", descricao: "A recusa precisa de um motivo registrado." },
  FRENTE_NAO_E_PARCEIRO: { titulo: "Conta inválida para o direcionamento", descricao: "Escolha só contas de parceiro. Atualize a página e tente de novo." },
  AVALIACAO_JA_DECIDIDA: { titulo: "Esta avaliação já recebeu uma decisão", descricao: "Atualize a página para ver a decisão registrada." },
  AVALIACAO_NAO_REABRE: { titulo: "Esta avaliação não pode ser reaberta", descricao: "Só uma avaliação aprovada (antes da liberação) ou recusada pode ser reaberta." },
  AVALIACAO_SEM_COMPLEMENTO: { titulo: "Não há complemento pendente", descricao: "Atualize a página: a avaliação não está aguardando complemento." },
  LIBERAR_SEM_APROVACAO: { titulo: "Este afiliado ainda não foi aprovado", descricao: "Só dá para liberar quem foi aprovado e está aguardando liberação. Atualize a página para ver a situação." },
  LIBERACAO_JA_CONFIRMADA: { titulo: "A liberação já foi confirmada", descricao: "Atualize a página para ver a situação atual." },
  LEAD_JA_ENTREGUE: { titulo: "Este lead já foi entregue ao parceiro", descricao: "Atualize a página para ver a situação atual." },
  LEAD_ENCERRADO: { titulo: "O lead está encerrado", descricao: "Leads ganhos ou perdidos não voltam a ser movidos por esta ação. Atualize a página para ver a situação atual." },
  JORNADA_SEM_ENTREGA: { titulo: "Só leads de parceiro podem ser entregues", descricao: "Afiliados e empresas seguem o atendimento interno." },
  LEAD_COM_PARCEIRO: { titulo: "O lead está com o parceiro", descricao: "Só o parceiro move a etapa deste lead. O gestor pode corrigir a etapa, com motivo." },
  VENDA_EXIGE_VALOR: { titulo: "Informe o valor da venda", descricao: "Para marcar o lead como ganho, informe um valor maior que zero." },
};

const CONFLITO_GENERICO: Texto = {
  titulo: "Não deu para concluir",
  descricao: "A situação mudou enquanto você trabalhava. Atualize a página e tente de novo.",
};

const GENERICO: Texto = {
  titulo: "Não deu para concluir",
  descricao: "Algo não saiu como esperado. Tente de novo em instantes.",
};

const POR_CODIGO: Record<string, Texto> = {
  NAO_ENCONTRADO: { titulo: "Não encontramos esse registro", descricao: "Ele pode ter sido removido. Atualize a página e tente de novo." },
  SEM_PERMISSAO: { titulo: "Você não tem acesso a esta ação", descricao: "Peça a quem gerencia o CRM para ajustar o seu perfil." },
  LIMITE: { titulo: "Muitas tentativas seguidas", descricao: "Espere um pouco e tente de novo." },
  SEM_SESSAO: { titulo: "Sua sessão terminou", descricao: "Saia e entre de novo para continuar." },
  SEM_RESPOSTA: { titulo: "Sem conexão com o servidor", descricao: "Confira a sua internet e tente de novo." },
  INDISPONIVEL: { titulo: "O serviço está indisponível", descricao: "Tente de novo em alguns minutos." },
  INTERNO: { titulo: "Tivemos um problema do nosso lado", descricao: "Tente de novo. Se continuar, fale com o suporte e informe o código." },
  FILA_SEM_RESPONSAVEL: {
    titulo: "Não deu para ativar a chave",
    descricao: "A fila ainda não tem quem atenda. Use uma fila ativa, da mesma jornada e conta da chave, com horário, prazo e ao menos um atendente ativo na carteira.",
  },
  CHAVE_INVALIDA: { titulo: "A chave do formulário não é válida", descricao: "Confira se a chave existe e está ativa." },
  CHAVE_INATIVA: { titulo: "A chave está inativa", descricao: "Ative a chave para ela receber contatos." },
  DESCONHECIDO: GENERICO,
};

const MOTIVOS_CONHECIDOS = new Set<string>(MOTIVOS_ERRO);

function ehMotivo(valor: string | undefined): valor is MotivoErro {
  return valor !== undefined && MOTIVOS_CONHECIDOS.has(valor);
}

function textoDeValidacao(campo: string | undefined, contexto: ContextoErro | undefined): Texto {
  const rotulo = campo === undefined ? undefined : contexto?.rotuloCampo?.[campo];
  // O nome técnico do campo nunca aparece: sem rótulo, a mensagem fica geral.
  if (rotulo === undefined) return { titulo: "Confira os dados informados", descricao: "Algum campo está vazio ou fora do formato. Revise o formulário e tente de novo." };
  return { titulo: `Confira o campo “${rotulo}”`, descricao: `O valor de “${rotulo}” está vazio ou fora do formato. Corrija e tente de novo.` };
}

/**
 * Traduz qualquer erro da API para texto de cliente. Nunca usa a `mensagem` do servidor; código ou
 * motivo que o catálogo não conhece caem num texto genérico. `suporte` (o `requestId`) só vem em
 * falha do servidor (status 5xx).
 */
export function mensagemAmigavel(erro: unknown, contexto?: ContextoErro): MensagemAmigavel {
  if (!(erro instanceof ErroApi)) return { ...GENERICO };
  let texto: Texto;
  if (erro.codigo === "CONFLITO") texto = ehMotivo(erro.motivo) ? POR_MOTIVO[erro.motivo] : CONFLITO_GENERICO;
  else if (erro.codigo === "VALIDACAO") texto = textoDeValidacao(erro.campo, contexto);
  else texto = POR_CODIGO[erro.codigo] ?? GENERICO;
  const resultado: MensagemAmigavel = { ...texto };
  if (erro.status >= 500 && erro.requestId) resultado.suporte = erro.requestId;
  return resultado;
}
