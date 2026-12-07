import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { RespostaContaParceiro } from "@mosaico-crm/contracts";
import { Badge, Button, Checkbox, Label, RadioGroup, RadioGroupItem, Textarea } from "@mosaico-crm/ui";
import { useDecidir, type EntradaDecidir } from "../../api/afiliados";
import { ErroApi } from "../../api/cliente";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";

type DecisaoEscolhida = EntradaDecidir["decisao"];

const OPCOES: readonly { valor: DecisaoEscolhida; rotulo: string }[] = [
  { valor: "APROVAR", rotulo: "Aprovar" },
  { valor: "RECUSAR", rotulo: "Recusar" },
  { valor: "PEDIR_COMPLEMENTO", rotulo: "Pedir complemento" },
];

/** Erro de regra da tela: o texto vem do catálogo (`mensagemAmigavel`), pelo motivo estável. */
function erroDeRegra(motivo: string): ErroApi {
  return new ErroApi({ status: 409, codigo: "CONFLITO", mensagem: "", requestId: undefined, motivo });
}

/**
 * Folha da decisão (plano 005, Tarefa E): Aprovar exige ao menos uma conta de parceiro; Recusar exige
 * motivo, com foco no campo. A sugestão pela frente e pelo "Quero indicar" aparece destacada, nunca
 * marcada. Um envio por vez: clique duplo não gera outra requisição (`useExecutar`).
 */
export function DecidirAvaliacao({
  leadId,
  aberto,
  aoMudarAberto,
  frente,
  interesse,
  contas,
  estadoContas,
}: {
  leadId: string;
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  frente: string;
  interesse: string | null;
  contas: RespostaContaParceiro[];
  /** Carregando ou erro da lista de contas; `null` quando a lista chegou (vazia ou não). */
  estadoContas: ReactNode;
}) {
  const decidir = useDecidir(leadId);
  const { executar, erro, carregando, limpar } = useExecutar({ acao: "registrar a decisão", inline: true });
  const [decisao, setDecisao] = useState<DecisaoEscolhida | "">("");
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [motivo, setMotivo] = useState("");
  const [erroLocal, setErroLocal] = useState<ErroApi | null>(null);
  const motivoRef = useRef<HTMLTextAreaElement>(null);
  const idGrupo = useId();
  const idMotivo = `${idGrupo}-motivo`;

  function limparTudo() {
    setDecisao("");
    setMarcadas([]);
    setMotivo("");
    setErroLocal(null);
    limpar();
  }

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (decisao === "") return;
    if (decisao === "APROVAR" && marcadas.length === 0) {
      setErroLocal(erroDeRegra("APROVAR_SEM_FRENTE"));
      return;
    }
    if (decisao === "RECUSAR" && motivo.trim() === "") {
      setErroLocal(erroDeRegra("RECUSAR_SEM_MOTIVO"));
      motivoRef.current?.focus();
      return;
    }
    setErroLocal(null);
    const corpo: EntradaDecidir = {
      decisao,
      frentes: decisao === "APROVAR" ? marcadas : [],
      motivo: motivo.trim() === "" ? null : motivo.trim(),
    };
    const ok = await executar(() => decidir.mutateAsync(corpo), "Decisão registrada.");
    if (ok) {
      limparTudo();
      aoMudarAberto(false);
    }
  }

  const erroExibido = erroLocal ?? erro;
  const alternar = (id: string, marcada: boolean) => {
    setErroLocal(null);
    setMarcadas((atual) => (marcada ? [...atual.filter((x) => x !== id), id] : atual.filter((x) => x !== id)));
  };

  return (
    <PainelFormulario
      aberto={aberto}
      aoMudarAberto={(novo) => {
        if (!novo && !carregando) {
          limparTudo();
          aoMudarAberto(false);
        }
      }}
      titulo="Decidir avaliação"
      descricao="A nota e o checklist apoiam a escolha; a decisão é da equipe."
    >
      <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-6">
        <AlertaFormulario erro={erroExibido} contexto={{}} />

        <RadioGroup
          aria-label="Decisão"
          value={decisao}
          onValueChange={(v) => {
            setDecisao(v as DecisaoEscolhida);
            setErroLocal(null);
            limpar();
          }}
          className="grid gap-3"
        >
          {OPCOES.map((o) => (
            <div key={o.valor} className="flex min-h-11 items-center gap-3">
              <RadioGroupItem id={`${idGrupo}-${o.valor}`} value={o.valor} />
              <Label htmlFor={`${idGrupo}-${o.valor}`} className="flex min-h-11 flex-1 cursor-pointer items-center font-normal">
                {o.rotulo}
              </Label>
            </div>
          ))}
        </RadioGroup>

        {decisao === "APROVAR" ? (
          <fieldset className="flex flex-col gap-3">
            <legend className="text-sm font-semibold text-texto">Empresas do direcionamento</legend>
            <p className="text-xs text-texto-suave">Escolha ao menos uma. As sugestões aparecem destacadas, mas nada vem marcado.</p>
            {estadoContas ?? (contas.length === 0 ? <p className="text-sm text-texto-suave">Nenhuma conta de parceiro cadastrada.</p> : null)}
            {estadoContas === null ? contas.map((c) => {
              const id = `${idGrupo}-conta-${c.id}`;
              return (
                <div key={c.id} className="flex min-h-11 flex-wrap items-center gap-x-3 gap-y-1">
                  <Checkbox id={id} checked={marcadas.includes(c.id)} onCheckedChange={(v) => alternar(c.id, v === true)} />
                  <Label htmlFor={id} className="flex min-h-11 cursor-pointer items-center font-normal">
                    {c.nome}
                  </Label>
                  {c.codigoFrente !== null && c.codigoFrente === frente ? <Badge variant="outline">Frente do lead</Badge> : null}
                  {c.codigoFrente !== null && c.codigoFrente === interesse ? <Badge variant="outline">Quero indicar</Badge> : null}
                </div>
              );
            }) : null}
          </fieldset>
        ) : null}

        {decisao === "RECUSAR" ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={idMotivo}>Motivo da recusa</Label>
            <Textarea
              id={idMotivo}
              ref={motivoRef}
              value={motivo}
              maxLength={1000}
              aria-invalid={erroLocal?.motivo === "RECUSAR_SEM_MOTIVO" ? true : undefined}
              onChange={(e) => {
                setMotivo(e.target.value);
                setErroLocal(null);
              }}
            />
          </div>
        ) : null}

        {decisao === "APROVAR" || decisao === "PEDIR_COMPLEMENTO" ? (
          <div className="flex flex-col gap-2">
            <Label htmlFor={idMotivo}>Motivo (opcional)</Label>
            <Textarea id={idMotivo} value={motivo} maxLength={1000} onChange={(e) => setMotivo(e.target.value)} />
          </div>
        ) : null}

        <div>
          <Button type="submit" disabled={decisao === "" || carregando}>
            Confirmar decisão
          </Button>
        </div>
      </form>
    </PainelFormulario>
  );
}
