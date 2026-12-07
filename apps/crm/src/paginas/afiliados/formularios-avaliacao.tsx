import { useState, type FormEvent } from "react";
import { Button, Label, Textarea, Input } from "@mosaico-crm/ui";
import { useRegistrarEntrevista, useReabrirAvaliacao } from "../../api/afiliados";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";

const LIMITE_ANOTACOES = 4000;

/** Registro de entrevista: data e quem entrevistou (a API grava o usuário). Anotações são texto livre. */
export function RegistrarEntrevista({ leadId, aberto, aoMudarAberto }: { leadId: string; aberto: boolean; aoMudarAberto: (aberto: boolean) => void }) {
  const registrar = useRegistrarEntrevista(leadId);
  const { executar, erro, carregando, limpar } = useExecutar({ acao: "registrar a entrevista", inline: true });
  const [quando, setQuando] = useState("");
  const [anotacoes, setAnotacoes] = useState("");
  const [faltando, setFaltando] = useState<"quando" | "anotacoes" | null>(null);
  const idQuando = `entrevista-quando-${leadId}`;
  const idAnotacoes = `entrevista-anotacoes-${leadId}`;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (quando === "") return setFaltando("quando");
    if (anotacoes.trim() === "") return setFaltando("anotacoes");
    setFaltando(null);
    const ok = await executar(
      () => registrar.mutateAsync({ realizadaEm: new Date(quando).toISOString(), anotacoes: anotacoes.trim() }),
      "Entrevista registrada.",
    );
    if (ok) {
      setQuando("");
      setAnotacoes("");
      aoMudarAberto(false);
    }
  }

  return (
    <PainelFormulario aberto={aberto} aoMudarAberto={aoMudarAberto} titulo="Registrar entrevista" descricao="Anotações ficam só para quem avalia.">
      <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
        <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { realizadaEm: "Data e hora da entrevista", anotacoes: "Anotações" } }} />
        <div className="flex flex-col gap-2">
          <Label htmlFor={idQuando}>Data e hora da entrevista</Label>
          <Input
            id={idQuando}
            type="datetime-local"
            value={quando}
            onChange={(e) => {
              setQuando(e.target.value);
              limpar();
            }}
            aria-invalid={faltando === "quando" ? true : undefined}
            aria-describedby={faltando === "quando" ? `${idQuando}-erro` : undefined}
          />
          {faltando === "quando" ? (
            <p id={`${idQuando}-erro`} className="text-sm text-destructive">
              Preencha este campo.
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={idAnotacoes}>Anotações</Label>
          <Textarea
            id={idAnotacoes}
            value={anotacoes}
            maxLength={LIMITE_ANOTACOES}
            onChange={(e) => {
              setAnotacoes(e.target.value);
              limpar();
            }}
            aria-invalid={faltando === "anotacoes" ? true : undefined}
            aria-describedby={faltando === "anotacoes" ? `${idAnotacoes}-erro` : undefined}
          />
          {faltando === "anotacoes" ? (
            <p id={`${idAnotacoes}-erro`} className="text-sm text-destructive">
              Preencha este campo.
            </p>
          ) : null}
        </div>
        <div>
          <Button type="submit" disabled={carregando}>
            Registrar entrevista
          </Button>
        </div>
      </form>
    </PainelFormulario>
  );
}

/** Reabre uma decisão (aprovado antes da liberação, ou recusado). O motivo é obrigatório e fica auditado. */
export function ReabrirAvaliacao({ leadId, aberto, aoMudarAberto }: { leadId: string; aberto: boolean; aoMudarAberto: (aberto: boolean) => void }) {
  const reabrir = useReabrirAvaliacao(leadId);
  const { executar, erro, carregando, limpar } = useExecutar({ acao: "reabrir a avaliação", inline: true });
  const [motivo, setMotivo] = useState("");
  const [faltando, setFaltando] = useState(false);
  const idMotivo = `reabrir-motivo-${leadId}`;

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (motivo.trim() === "") {
      setFaltando(true);
      document.getElementById(idMotivo)?.focus();
      return;
    }
    setFaltando(false);
    const ok = await executar(() => reabrir.mutateAsync(motivo.trim()), "Avaliação reaberta.");
    if (ok) {
      setMotivo("");
      aoMudarAberto(false);
    }
  }

  return (
    <PainelFormulario aberto={aberto} aoMudarAberto={aoMudarAberto} titulo="Reabrir avaliação" descricao="A decisão anterior fica no histórico.">
      <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
        <AlertaFormulario erro={erro} contexto={{}} />
        <div className="flex flex-col gap-2">
          <Label htmlFor={idMotivo}>Motivo da reabertura</Label>
          <Textarea
            id={idMotivo}
            value={motivo}
            maxLength={1000}
            onChange={(e) => {
              setMotivo(e.target.value);
              limpar();
            }}
            aria-invalid={faltando ? true : undefined}
            aria-describedby={faltando ? `${idMotivo}-erro` : undefined}
          />
          {faltando ? (
            <p id={`${idMotivo}-erro`} className="text-sm text-destructive">
              Preencha este campo.
            </p>
          ) : null}
        </div>
        <div>
          <Button type="submit" disabled={carregando}>
            Reabrir avaliação
          </Button>
        </div>
      </form>
    </PainelFormulario>
  );
}
