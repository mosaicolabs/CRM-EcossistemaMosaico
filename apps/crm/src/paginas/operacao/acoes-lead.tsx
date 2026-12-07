import { useId, useState, type FormEvent } from "react";
import {
  analisar,
  corpoConcluirTarefa,
  corpoCorrigirEtapa,
  corpoEntregarLead,
  corpoMoverEtapa,
  LIMITE_DESCRICAO_TAREFA_API,
  LIMITE_MOTIVO_PERDA_API,
  LIMITE_NOTA_API,
  type RespostaEtapa,
  type RespostaFichaLead,
  type RespostaTarefa,
} from "@mosaico-crm/contracts";
import { Button, cn, focoVisivel } from "@mosaico-crm/ui";
import { CampoSelecao, CampoTexto, nomeDoRotulo } from "../../componentes/campos";
import { useAcoesLead } from "../../api/trabalho";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";
import { formatarDataHora, localParaIso } from "../../componentes/formato";

const ALVO = "min-h-11";
/** Anel de foco no rótulo quando o rádio/caixa dentro dele recebe foco pelo teclado. */
export const MARCADOR_FOCO = "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-anel-foco has-[:focus-visible]:ring-offset-2";

export const ROTULOS_CAMPOS_LEAD = {
  rotuloCampo: { etapaId: "Nova etapa", motivo: "Motivo da perda", descricao: "Próxima ação", vencimento: "Vencimento", texto: "Nota" },
};

/** Próxima ação (descrição + vencimento) validada na tela. Devolve o corpo ou a mensagem de erro. */
export function validarProxima(descricao: string, vencimento: string): { proxima: { descricao: string; vencimento: string } } | { erro: string } {
  const d = descricao.trim();
  const iso = localParaIso(vencimento);
  if (d === "" || iso === null) return { erro: "Informe a próxima ação: descrição e vencimento." };
  if (new Date(iso).getTime() <= Date.now()) return { erro: "O vencimento da próxima ação precisa ser no futuro." };
  return { proxima: { descricao: d, vencimento: iso } };
}

/** Área de texto com rótulo, ajuda e erro anunciados (o design system ainda não tem uma). */
export function CampoAreaTexto({
  rotulo,
  valor,
  aoMudar,
  maximo,
  erro,
}: {
  rotulo: string;
  valor: string;
  aoMudar: (v: string) => void;
  maximo: number;
  erro?: string | undefined;
}) {
  const id = useId();
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-sm font-medium text-texto">
        {rotulo}
      </label>
      <textarea
        id={id}
        name={nomeDoRotulo(rotulo)}
        autoComplete="off"
        value={valor}
        maxLength={maximo}
        rows={3}
        onChange={(e) => aoMudar(e.target.value)}
        {...(erro ? { "aria-invalid": true, "aria-describedby": `${id}-erro` } : {})}
        className={cn("w-full rounded-padrao border border-borda bg-superficie px-3 py-2 text-sm text-texto aria-invalid:border-erro", focoVisivel)}
      />
      {erro ? (
        <p id={`${id}-erro`} role="alert" className="text-xs font-medium text-erro">
          {erro}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Concluir a tarefa aberta. Com o lead aberto, a próxima ação é obrigatória (regra do servidor,
 * repetida aqui): ou cria a próxima, ou encerra o lead numa etapa GANHO/PERDIDO.
 */
export function ConcluirTarefa({ leadId, tarefa, etapas }: { leadId: string; tarefa: RespostaTarefa; etapas: readonly RespostaEtapa[] }) {
  const { concluirTarefa } = useAcoesLead(leadId);
  const [modo, setModo] = useState<"proxima" | "encerrar">("proxima");
  const [descricao, setDescricao] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [etapaId, setEtapaId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { executar, erro: erroApi, carregando } = useExecutar({ acao: "concluir a tarefa", inline: true });
  const encerramentos = etapas.filter((e) => e.categoriaBase === "GANHO" || e.categoriaBase === "PERDIDO");
  const etapaEscolhida = encerramentos.find((e) => e.id === etapaId);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    let corpo: Record<string, unknown>;
    if (modo === "proxima") {
      const r = validarProxima(descricao, vencimento);
      if ("erro" in r) return setErro(r.erro);
      corpo = r;
    } else {
      if (!etapaEscolhida) return setErro("Escolha a etapa de encerramento.");
      if (etapaEscolhida.categoriaBase === "PERDIDO" && motivo.trim() === "") return setErro("Informe o motivo da perda.");
      corpo = { encerramento: { etapaId, ...(motivo.trim() ? { motivo: motivo.trim() } : {}) } };
    }
    if (!analisar(corpoConcluirTarefa, corpo).ok) return setErro("Confira os dados da conclusão.");
    await executar(async () => {
      await concluirTarefa.mutateAsync({ tarefaId: tarefa.id, corpo });
      setDescricao("");
      setVencimento("");
      setMotivo("");
    }, "Tarefa concluída.");
  }

  return (
    <form noValidate aria-label="Concluir tarefa" onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <fieldset className="flex flex-wrap gap-2">
        <legend className="mb-2 text-sm font-medium text-texto">Ao concluir</legend>
        {(
          [
            ["proxima", "Criar a próxima ação"],
            ["encerrar", "Encerrar o lead"],
          ] as const
        ).map(([valor, rotulo]) => (
          <label
            key={valor}
            className={cn(
              ALVO,
              "inline-flex cursor-pointer items-center gap-2 rounded-padrao border border-borda px-3 text-sm has-[:checked]:border-marca has-[:checked]:bg-marca-50",
              MARCADOR_FOCO,
            )}
          >
            <input type="radio" name="modo-conclusao" className="accent-marca" checked={modo === valor} onChange={() => setModo(valor)} />
            {rotulo}
          </label>
        ))}
      </fieldset>
      {modo === "proxima" ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoTexto
            rotulo="Próxima ação"
            value={descricao}
            maxLength={LIMITE_DESCRICAO_TAREFA_API}
            onChange={(e) => setDescricao(e.target.value)}
            ajuda="Ex.: ligar de novo, enviar proposta."
          />
          <CampoTexto
            rotulo="Vencimento (horário de Brasília)"
            type="datetime-local"
            value={vencimento}
            onChange={(e) => setVencimento(e.target.value)}
          />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoSelecao
            rotulo="Etapa de encerramento"
            opcoes={encerramentos.map((e) => ({ valor: e.id, rotulo: e.nome }))}
            opcaoVazia="Selecione…"
            value={etapaId}
            onChange={(e) => setEtapaId(e.target.value)}
          />
          {etapaEscolhida?.categoriaBase === "PERDIDO" ? (
            <CampoTexto rotulo="Motivo da perda" value={motivo} maxLength={LIMITE_MOTIVO_PERDA_API} onChange={(e) => setMotivo(e.target.value)} />
          ) : null}
        </div>
      )}
      {erro ? (
        <p role="alert" className="text-sm font-medium text-erro">
          {erro}
        </p>
      ) : null}
      <AlertaFormulario focar erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Button type="submit" className={cn(ALVO, "self-start")} carregando={carregando}>
        Concluir tarefa
      </Button>
    </form>
  );
}

/** Mover a etapa do lead. Reabrir um lead encerrado exige a próxima ação; ir para PERDIDO, o motivo. */
export function MoverEtapa({ ficha, etapas }: { ficha: RespostaFichaLead; etapas: readonly RespostaEtapa[] }) {
  const { lead } = ficha;
  const { moverEtapa } = useAcoesLead(lead.id);
  const [etapaId, setEtapaId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { executar, erro: erroApi, carregando } = useExecutar({ acao: "mover a etapa", inline: true });
  const destino = etapas.find((e) => e.id === etapaId);
  const encerrado = lead.estado !== "ABERTO";
  const reabre = encerrado && destino !== undefined && destino.categoriaBase !== "GANHO" && destino.categoriaBase !== "PERDIDO";

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!destino) return setErro("Escolha a nova etapa.");
    const corpo: Record<string, unknown> = { etapaId };
    if (destino.categoriaBase === "PERDIDO") {
      if (motivo.trim() === "") return setErro("Informe o motivo da perda.");
      corpo.motivo = motivo.trim();
    }
    if (reabre) {
      const r = validarProxima(descricao, vencimento);
      if ("erro" in r) return setErro(r.erro);
      corpo.proxima = r.proxima;
    }
    if (!analisar(corpoMoverEtapa, corpo).ok) return setErro("Confira os dados da etapa.");
    await executar(async () => {
      await moverEtapa.mutateAsync(corpo);
      setEtapaId("");
      setMotivo("");
      setDescricao("");
      setVencimento("");
    }, "Etapa alterada.");
  }

  return (
    <form noValidate aria-label="Mover etapa" onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          rotulo="Nova etapa"
          opcoes={etapas.filter((e) => e.id !== lead.etapaId).map((e) => ({ valor: e.id, rotulo: e.nome }))}
          opcaoVazia="Selecione…"
          value={etapaId}
          onChange={(e) => setEtapaId(e.target.value)}
        />
        {destino?.categoriaBase === "PERDIDO" ? (
          <CampoTexto rotulo="Motivo da perda" value={motivo} maxLength={LIMITE_MOTIVO_PERDA_API} onChange={(e) => setMotivo(e.target.value)} />
        ) : null}
      </div>
      {reabre ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoTexto rotulo="Próxima ação" value={descricao} maxLength={LIMITE_DESCRICAO_TAREFA_API} onChange={(e) => setDescricao(e.target.value)} />
          <CampoTexto rotulo="Vencimento (horário de Brasília)" type="datetime-local" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
        </div>
      ) : null}
      {erro ? (
        <p role="alert" className="text-sm font-medium text-erro">
          {erro}
        </p>
      ) : null}
      <AlertaFormulario focar erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Button type="submit" variant="outline" className={cn(ALVO, "self-start")} carregando={carregando}>
        Mover etapa
      </Button>
    </form>
  );
}

/**
 * Entrega ao parceiro (plano 006, Tarefa C): a data do acompanhamento que vai substituir a próxima
 * ação. O servidor revalida tudo (jornada, estado, data no futuro e até um ano).
 */
export function EntregarAoParceiro({ leadId }: { leadId: string }) {
  const { entregar } = useAcoesLead(leadId);
  const [acompanharEm, setAcompanharEm] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { executar, erro: erroApi, carregando } = useExecutar({ acao: "entregar ao parceiro", inline: true });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    const iso = localParaIso(acompanharEm);
    if (iso === null) return setErro("Informe a data do acompanhamento.");
    if (new Date(iso).getTime() <= Date.now()) return setErro("O acompanhamento precisa vencer no futuro.");
    if (!analisar(corpoEntregarLead, { acompanharEm: iso }).ok) return setErro("Confira a data do acompanhamento.");
    await executar(async () => {
      await entregar.mutateAsync({ acompanharEm: iso });
      setAcompanharEm("");
    }, "Lead entregue ao parceiro.");
  }

  return (
    <form noValidate aria-label="Entregar ao parceiro" onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <CampoTexto
        rotulo="Acompanhar até (horário de Brasília)"
        type="datetime-local"
        autoComplete="off"
        value={acompanharEm}
        onChange={(e) => setAcompanharEm(e.target.value)}
        erro={erro ?? undefined}
      />
      <AlertaFormulario focar erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Button type="submit" className={cn(ALVO, "self-start")} carregando={carregando}>
        Entregar ao parceiro
      </Button>
    </form>
  );
}

/**
 * Correção da etapa pelo gestor (CEO ou gestor de parceiro) de um lead que está com o parceiro. O
 * motivo é obrigatório e fica auditado; ir a uma etapa de encerramento não pede próxima ação.
 */
export function CorrigirEtapa({ ficha, etapas }: { ficha: RespostaFichaLead; etapas: readonly RespostaEtapa[] }) {
  const { lead } = ficha;
  const { corrigirEtapa } = useAcoesLead(lead.id);
  const [etapaId, setEtapaId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [descricao, setDescricao] = useState("");
  const [vencimento, setVencimento] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const { executar, erro: erroApi, carregando } = useExecutar({ acao: "corrigir a etapa", inline: true });
  const destino = etapas.find((e) => e.id === etapaId);
  const encerrado = lead.estado !== "ABERTO";
  const reabre = encerrado && destino !== undefined && destino.categoriaBase !== "GANHO" && destino.categoriaBase !== "PERDIDO";

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (!destino) return setErro("Escolha a nova etapa.");
    if (motivo.trim() === "") return setErro("Informe o motivo da correção.");
    const corpo: Record<string, unknown> = { etapaId, motivoCorrecao: motivo.trim() };
    if (reabre) {
      const r = validarProxima(descricao, vencimento);
      if ("erro" in r) return setErro(r.erro);
      corpo.proxima = r.proxima;
    }
    if (!analisar(corpoCorrigirEtapa, corpo).ok) return setErro("Confira os dados da correção.");
    await executar(async () => {
      await corrigirEtapa.mutateAsync(corpo);
      setEtapaId("");
      setMotivo("");
      setDescricao("");
      setVencimento("");
    }, "Etapa corrigida.");
  }

  return (
    <form noValidate aria-label="Corrigir etapa" onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <CampoSelecao
          rotulo="Nova etapa"
          opcoes={etapas.filter((e) => e.id !== lead.etapaId).map((e) => ({ valor: e.id, rotulo: e.nome }))}
          opcaoVazia="Selecione…"
          value={etapaId}
          onChange={(e) => setEtapaId(e.target.value)}
        />
        <CampoTexto
          rotulo="Motivo da correção"
          autoComplete="off"
          value={motivo}
          maxLength={LIMITE_MOTIVO_PERDA_API}
          onChange={(e) => setMotivo(e.target.value)}
        />
      </div>
      {reabre ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <CampoTexto rotulo="Próxima ação" value={descricao} maxLength={LIMITE_DESCRICAO_TAREFA_API} onChange={(e) => setDescricao(e.target.value)} />
          <CampoTexto rotulo="Vencimento (horário de Brasília)" type="datetime-local" value={vencimento} onChange={(e) => setVencimento(e.target.value)} />
        </div>
      ) : null}
      {erro ? (
        <p role="alert" className="text-sm font-medium text-erro">
          {erro}
        </p>
      ) : null}
      <AlertaFormulario focar erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Button type="submit" variant="outline" className={cn(ALVO, "self-start")} carregando={carregando}>
        Corrigir etapa
      </Button>
    </form>
  );
}

export function AdicionarNota({ leadId }: { leadId: string }) {
  const { adicionarNota } = useAcoesLead(leadId);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | undefined>(undefined);
  const { executar, erro: erroApi, carregando } = useExecutar({ acao: "adicionar a nota", inline: true });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    if (texto.trim() === "") return setErro("Escreva a nota.");
    setErro(undefined);
    await executar(async () => {
      await adicionarNota.mutateAsync(texto.trim());
      setTexto("");
    }, "Nota adicionada.");
  }

  return (
    <form noValidate aria-label="Adicionar nota" onSubmit={(e) => void enviar(e)} className="flex flex-col gap-3">
      <CampoAreaTexto rotulo="Nota" valor={texto} aoMudar={setTexto} maximo={LIMITE_NOTA_API} erro={erro} />
      <AlertaFormulario focar erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Button type="submit" variant="outline" className={cn(ALVO, "self-start")} carregando={carregando}>
        Adicionar nota
      </Button>
    </form>
  );
}

export function ResumoTarefa({ tarefa }: { tarefa: RespostaTarefa }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="font-semibold text-texto">{tarefa.descricao}</p>
      <p className="text-sm text-texto-suave">Vence {formatarDataHora(tarefa.vencimento)}</p>
      {tarefa.prazoEstouradoEm ? <p className="text-sm font-medium text-erro">Prazo vencido em {formatarDataHora(tarefa.prazoEstouradoEm)}</p> : null}
    </div>
  );
}

