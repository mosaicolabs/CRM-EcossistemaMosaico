import { useId, useState, type FormEvent } from "react";
import { Button, Input, Label, Textarea } from "@mosaico-crm/ui";
import { usarMoverEtapa, usarRegistrarVenda } from "../api/leads";
import { lerValorBrl } from "../app/valor-brl";
import { mensagemAmigavel } from "../erros/mensagens";

/** Etapa do funil como o portal a recebe. Hoje a API não a envia no detalhe do lead (ver relatório). */
export interface EtapaDoFunil {
  id: string;
  nome: string;
  categoria: "NOVO" | "EM_ANDAMENTO" | "GANHO" | "PERDIDO";
}

interface Props {
  leadId: string;
  etapaAtualId: string;
  etapas: EtapaDoFunil[];
}

/**
 * Ações do nível 3: mover a etapa (perder exige motivo) e registrar a venda (valor em BRL). Ganho só
 * pela venda: a lista de movimento não oferece a etapa de ganho. A validação é só de conveniência:
 * o servidor revalida tudo.
 */
export function AcoesLead({ leadId, etapaAtualId, etapas }: Props) {
  const semEtapas = etapas.length === 0;
  const etapaGanho = etapas.find((e) => e.categoria === "GANHO");
  const opcoesMover = etapas.filter((e) => e.categoria !== "GANHO" && e.id !== etapaAtualId);

  return (
    <section aria-labelledby="titulo-acoes-lead" className="flex flex-col gap-6">
      <h2 id="titulo-acoes-lead" className="text-lg font-semibold text-texto">
        Ações do lead
      </h2>
      {semEtapas ? <p className="text-sm text-texto-suave">[PENDENTE: a lista de etapas do funil ainda não chega ao portal]</p> : null}
      <FormMoverEtapa leadId={leadId} opcoes={opcoesMover} desabilitado={semEtapas} />
      <FormVenda leadId={leadId} etapaGanhoId={etapaGanho?.id} desabilitado={semEtapas || !etapaGanho} />
    </section>
  );
}

function FormMoverEtapa({ leadId, opcoes, desabilitado }: { leadId: string; opcoes: EtapaDoFunil[]; desabilitado: boolean }) {
  const mover = usarMoverEtapa(leadId);
  const [etapaId, setEtapaId] = useState("");
  const [motivo, setMotivo] = useState("");
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);
  const idSeletor = useId();
  const idMotivo = useId();

  const etapaEscolhida = opcoes.find((e) => e.id === etapaId);
  const ehPerda = etapaEscolhida?.categoria === "PERDIDO";

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setFeito(false);
    if (!etapaEscolhida) return setErroLocal("Escolha a nova etapa.");
    if (ehPerda && motivo.trim() === "") return setErroLocal("Informe o motivo da perda.");
    setErroLocal(null);
    mover.mutate(
      ehPerda ? { etapaId, motivoPerda: motivo.trim() } : { etapaId },
      {
        onSuccess: () => {
          setEtapaId("");
          setMotivo("");
          setFeito(true);
        },
      },
    );
  }

  const erroApi = mover.isError ? mensagemAmigavel(mover.error) : null;

  return (
    <form onSubmit={enviar} aria-labelledby={`${idSeletor}-titulo`} className="flex flex-col gap-3">
      <h3 id={`${idSeletor}-titulo`} className="text-base font-semibold text-texto">
        Mover etapa
      </h3>
      <div className="flex flex-col gap-1">
        <Label htmlFor={idSeletor}>Nova etapa</Label>
        <select
          id={idSeletor}
          name="etapa"
          value={etapaId}
          disabled={desabilitado}
          onChange={(e) => setEtapaId(e.target.value)}
          className="h-11 w-full max-w-md rounded-md border border-input bg-transparent px-3 text-base text-texto shadow-xs focus-visible:ring-2 focus-visible:ring-anel-foco focus-visible:outline-none disabled:opacity-50 md:text-sm"
        >
          <option value="">Escolha a etapa</option>
          {opcoes.map((e) => (
            <option key={e.id} value={e.id}>
              {e.nome}
            </option>
          ))}
        </select>
      </div>
      {ehPerda ? (
        <div className="flex flex-col gap-1">
          <Label htmlFor={idMotivo}>Motivo da perda</Label>
          <Textarea
            id={idMotivo}
            name="motivo"
            spellCheck
            value={motivo}
            maxLength={500}
            disabled={desabilitado}
            onChange={(e) => setMotivo(e.target.value)}
            className="min-h-24 max-w-md"
          />
        </div>
      ) : null}
      {erroLocal ? <p role="alert" className="text-sm text-erro">{erroLocal}</p> : null}
      {erroApi ? (
        <p role="alert" className="text-sm text-erro">
          {erroApi.titulo}. {erroApi.descricao}
          {erroApi.suporte ? ` Código da ocorrência: ${erroApi.suporte}.` : ""}
        </p>
      ) : null}
      {feito ? <p role="status" className="text-sm text-sucesso">Etapa atualizada.</p> : null}
      <div>
        <Button type="submit" className="min-h-11" disabled={desabilitado || mover.isPending}>
          Mover etapa
        </Button>
      </div>
    </form>
  );
}

function FormVenda({ leadId, etapaGanhoId, desabilitado }: { leadId: string; etapaGanhoId: string | undefined; desabilitado: boolean }) {
  const registrar = usarRegistrarVenda(leadId);
  const [valor, setValor] = useState("");
  const [erroLocal, setErroLocal] = useState<string | null>(null);
  const [feito, setFeito] = useState(false);
  const idValor = useId();

  function enviar(evento: FormEvent) {
    evento.preventDefault();
    setFeito(false);
    if (etapaGanhoId === undefined) return;
    const lido = lerValorBrl(valor);
    if (!lido.ok) {
      if (lido.motivo === "vazio") return setErroLocal("Informe o valor da venda.");
      if (lido.motivo === "zero") return setErroLocal("Informe um valor maior que zero.");
      return setErroLocal("Use o formato 1.234,56 (reais e centavos).");
    }
    setErroLocal(null);
    registrar.mutate(
      { etapaGanhoId, valorCentavos: lido.centavos },
      {
        onSuccess: () => {
          setValor("");
          setFeito(true);
        },
      },
    );
  }

  const erroApi = registrar.isError ? mensagemAmigavel(registrar.error) : null;

  return (
    <form onSubmit={enviar} aria-labelledby={`${idValor}-titulo`} className="flex flex-col gap-3">
      <h3 id={`${idValor}-titulo`} className="text-base font-semibold text-texto">
        Venda
      </h3>
      <div className="flex flex-col gap-1">
        <Label htmlFor={idValor}>Valor da venda (R$)</Label>
        <Input
          id={idValor}
          name="valorVenda"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          placeholder="Ex.: 1.234,56…"
          value={valor}
          disabled={desabilitado}
          onChange={(e) => setValor(e.target.value)}
          className="h-11 max-w-48"
        />
      </div>
      {erroLocal ? <p role="alert" className="text-sm text-erro">{erroLocal}</p> : null}
      {erroApi ? (
        <p role="alert" className="text-sm text-erro">
          {erroApi.titulo}. {erroApi.descricao}
          {erroApi.suporte ? ` Código da ocorrência: ${erroApi.suporte}.` : ""}
        </p>
      ) : null}
      {feito ? <p role="status" className="text-sm text-sucesso">Venda registrada.</p> : null}
      <div>
        <Button type="submit" className="min-h-11" disabled={desabilitado || registrar.isPending}>
          Registrar venda
        </Button>
      </div>
    </form>
  );
}
