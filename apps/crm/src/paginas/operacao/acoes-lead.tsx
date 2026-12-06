import { useId, useState, type FormEvent } from "react";
import {
  analisar,
  corpoConcluirTarefa,
  corpoMoverEtapa,
  LIMITE_DESCRICAO_TAREFA_API,
  LIMITE_MOTIVO_PERDA_API,
  LIMITE_NOTA_API,
  type RespostaEtapa,
  type RespostaFichaLead,
  type RespostaTarefa,
} from "@mosaico-crm/contracts";
import { Botao, CampoSelecao, CampoTexto, avisar, cn, focoVisivel } from "@mosaico-crm/ui";
import { useAcoesLead } from "../../api/trabalho";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { formatarDataHora, localParaIso } from "../../componentes/formato";

const ALVO = "min-h-11";
/** Anel de foco no rótulo quando o rádio/caixa dentro dele recebe foco pelo teclado. */
export const MARCADOR_FOCO = "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-anel-foco has-[:focus-visible]:ring-offset-2";

const ROTULOS_CAMPOS_LEAD = {
  rotuloCampo: { etapaId: "Nova etapa", motivo: "Motivo da perda", descricao: "Próxima ação", vencimento: "Vencimento", texto: "Nota" },
};

/** Próxima ação (descrição + vencimento) validada na tela. Devolve o corpo ou a mensagem de erro. */
function validarProxima(descricao: string, vencimento: string): { proxima: { descricao: string; vencimento: string } } | { erro: string } {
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
  const [erroApi, setErroApi] = useState<unknown>(null);
  const encerramentos = etapas.filter((e) => e.categoriaBase === "GANHO" || e.categoriaBase === "PERDIDO");
  const etapaEscolhida = encerramentos.find((e) => e.id === etapaId);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setErroApi(null);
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
    try {
      await concluirTarefa.mutateAsync({ tarefaId: tarefa.id, corpo });
      avisar.sucesso("Tarefa concluída.", { id: "acao:concluir tarefa" });
      setDescricao("");
      setVencimento("");
      setMotivo("");
    } catch (falha) {
      setErroApi(falha);
    }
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
      <AlertaFormulario erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Botao type="submit" className={cn(ALVO, "self-start")} disabled={concluirTarefa.isPending}>
        Concluir tarefa
      </Botao>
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
  const [erroApi, setErroApi] = useState<unknown>(null);
  const destino = etapas.find((e) => e.id === etapaId);
  const encerrado = lead.estado !== "ABERTO";
  const reabre = encerrado && destino !== undefined && destino.categoriaBase !== "GANHO" && destino.categoriaBase !== "PERDIDO";

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setErroApi(null);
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
    try {
      await moverEtapa.mutateAsync(corpo);
      avisar.sucesso("Etapa alterada.", { id: "acao:mover etapa" });
      setEtapaId("");
      setMotivo("");
      setDescricao("");
      setVencimento("");
    } catch (falha) {
      setErroApi(falha);
    }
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
      <AlertaFormulario erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Botao type="submit" variante="secundario" className={cn(ALVO, "self-start")} disabled={moverEtapa.isPending}>
        Mover etapa
      </Botao>
    </form>
  );
}

export function AdicionarNota({ leadId }: { leadId: string }) {
  const { adicionarNota } = useAcoesLead(leadId);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | undefined>(undefined);
  const [erroApi, setErroApi] = useState<unknown>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErroApi(null);
    if (texto.trim() === "") return setErro("Escreva a nota.");
    setErro(undefined);
    try {
      await adicionarNota.mutateAsync(texto.trim());
      avisar.sucesso("Nota adicionada.", { id: "acao:adicionar nota" });
      setTexto("");
    } catch (falha) {
      setErroApi(falha);
    }
  }

  return (
    <form noValidate aria-label="Adicionar nota" onSubmit={(e) => void enviar(e)} className="flex flex-col gap-3">
      <CampoAreaTexto rotulo="Nota" valor={texto} aoMudar={setTexto} maximo={LIMITE_NOTA_API} erro={erro} />
      <AlertaFormulario erro={erroApi} contexto={ROTULOS_CAMPOS_LEAD} />
      <Botao type="submit" variante="secundario" className={cn(ALVO, "self-start")} disabled={adicionarNota.isPending}>
        Adicionar nota
      </Botao>
    </form>
  );
}

export function ResumoTarefa({ tarefa }: { tarefa: RespostaTarefa }) {
  return (
    <div className="flex flex-col gap-1">
      <p className="font-semibold text-texto">{tarefa.descricao}</p>
      <p className="text-sm text-texto-suave">Vence {formatarDataHora(tarefa.vencimento)}</p>
      {tarefa.prazoEstouradoEm ? <p className="text-sm font-medium text-erro">Prazo estourado em {formatarDataHora(tarefa.prazoEstouradoEm)}</p> : null}
    </div>
  );
}

