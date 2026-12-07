import { useState, type ReactNode } from "react";
import { BadgeCheckIcon, CircleXIcon, ClipboardListIcon, LockOpenIcon, MessageSquareWarningIcon, RotateCcwIcon } from "lucide-react";
import type { RespostaAvaliacao, RespostaContaParceiro, RespostaCriterio, RespostaRegraNota } from "@mosaico-crm/contracts";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Label,
  RadioGroup,
  RadioGroupItem,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  Icone,
} from "@mosaico-crm/ui";
import {
  useAbrirAvaliacao,
  useAvaliacao,
  useConfirmarLiberacao,
  useContasParceiro,
  useCriteriosAtivos,
  useMarcarCriterio,
  useRecalcularNota,
  useRegraNotaAtiva,
  useRetomarAvaliacao,
} from "../../api/afiliados";
import { useEuAtual } from "../../app/eu-atual";
import { formatarDataHora } from "../../componentes/formato";
import { Bloco, EstadoDaConsulta } from "../../componentes/pagina";
import { useExecutar } from "../../erros/executar";
import { useNomesDaFila } from "../operacao/nomes-da-fila";
import { RegistrarEntrevista, ReabrirAvaliacao } from "./formularios-avaliacao";
import { DecidirAvaliacao } from "./decidir";
import { ROTULO_CAMPO_NOTA, ROTULO_MARCACAO, ROTULO_SITUACAO, respostaDaParcela } from "./rotulos";

type Situacao = RespostaAvaliacao["estado"];

const ICONE_SITUACAO: Record<Situacao, typeof ClipboardListIcon> = {
  EM_AVALIACAO: ClipboardListIcon,
  COMPLEMENTO_PEDIDO: MessageSquareWarningIcon,
  APROVADO_AGUARDANDO_LIBERACAO: BadgeCheckIcon,
  LIBERADO: LockOpenIcon,
  RECUSADO: CircleXIcon,
};

/** Depois da decisão, a etapa do funil não muda sozinha: a ficha só orienta o movimento (Ganho/Perdido). */
const TEXTO_SUGESTAO_FUNIL =
  "A decisão não muda a etapa do funil. Para refletir no funil, mova o lead para uma etapa Ganho (aprovado) ou Perdido (recusado) em Mover etapa.";

/** Estados em que se marca o checklist e se registra entrevista (espelha `estadoMarcavel` da API). */
const EDITAVEL: readonly Situacao[] = ["EM_AVALIACAO", "COMPLEMENTO_PEDIDO"];

/**
 * Bloco Avaliação da ficha do lead AFILIADO (plano 005, Tarefa E). Só é montado para quem tem
 * `afiliados.avaliar` (a ficha confere). A nota é apoio: nenhuma decisão sai dela. Textos livres
 * (anotações, motivos) são mostrados só aqui, para quem avalia, e nunca vão a toast nem a URL.
 */
export function BlocoAvaliacao({ leadId, frente, interesse }: { leadId: string; frente: string; interesse: string | null }) {
  const consulta = useAvaliacao(leadId);
  const regra = useRegraNotaAtiva();
  const criterios = useCriteriosAtivos();
  const contas = useContasParceiro();

  // Carregando ou com erro, a seção mostra o estado da consulta; o vazio só vale com a resposta chegada.
  const estado = EstadoDaConsulta({ consulta, rotulo: "a avaliação" }) ?? EstadoDaConsulta({ consulta: regra, rotulo: "a regra da nota" });
  return (
    <Bloco titulo="Avaliação" descricao="A nota é apoio: a decisão é da equipe. Nem nota nem checklist decidem sozinhos.">
      {estado ?? (
        <ConteudoAvaliacao
          leadId={leadId}
          avaliacao={consulta.data ?? null}
          regra={regra.data ?? null}
          criterios={criterios.data?.itens ?? []}
          estadoCriterios={EstadoDaConsulta({ consulta: criterios, rotulo: "os critérios" })}
          contas={contas.data?.itens ?? []}
          estadoContas={EstadoDaConsulta({ consulta: contas, rotulo: "as contas de parceiro" })}
          frente={frente}
          interesse={interesse}
        />
      )}
    </Bloco>
  );
}

function ConteudoAvaliacao(p: {
  leadId: string;
  avaliacao: RespostaAvaliacao | null;
  regra: RespostaRegraNota | null;
  criterios: RespostaCriterio[];
  estadoCriterios: ReactNode;
  contas: RespostaContaParceiro[];
  estadoContas: ReactNode;
  frente: string;
  interesse: string | null;
}) {
  const { avaliacao } = p;
  const [decidindo, setDecidindo] = useState(false);
  const [reabrindo, setReabrindo] = useState(false);
  const [entrevistando, setEntrevistando] = useState(false);
  const [liberando, setLiberando] = useState(false);
  const nomes = useNomesDaFila();
  const abrir = useAbrirAvaliacao();
  const abrirExec = useExecutar({ acao: "abrir a avaliação" });
  const retomar = useRetomarAvaliacao(p.leadId);
  const retomarExec = useExecutar({ acao: "retomar a avaliação" });

  if (avaliacao === null) {
    return (
      <div className="flex flex-col gap-3">
        <p className="text-sm text-texto-suave">A avaliação ainda não foi aberta.</p>
        <div>
          <Button
            disabled={abrirExec.carregando}
            onClick={() => void abrirExec.executar(() => abrir.mutateAsync(p.leadId))}
          >
            Abrir avaliação
          </Button>
        </div>
      </div>
    );
  }

  const editavel = EDITAVEL.includes(avaliacao.estado);
  const ultimaDecisao = [...avaliacao.decisoes].reverse().find((d) => d.tipo === "APROVAR" || d.tipo === "RECUSAR");
  const contasDoDirecionamento = ultimaDecisao?.contaIds ?? [];
  const nomeDaConta = (id: string) => p.contas.find((c) => c.id === id)?.nome ?? "Conta de parceiro";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3">
        <Badge variant="outline" className="min-h-8 gap-1.5 px-2.5 text-sm">
          <Icone icone={ICONE_SITUACAO[avaliacao.estado]} size={16} />
          {ROTULO_SITUACAO[avaliacao.estado]}
        </Badge>
        <span className="text-xs text-texto-suave">Atualizada em {formatarDataHora(avaliacao.atualizadoEm)}</span>
      </div>

      <section aria-labelledby="avaliacao-criterios" className="flex flex-col gap-3">
        <h3 id="avaliacao-criterios" className="text-base font-semibold text-texto">
          Critérios
        </h3>
        {p.estadoCriterios}
        {p.estadoCriterios === null && p.criterios.length === 0 ? (
          <p className="text-sm text-texto-suave">Nenhum critério ativo. Cadastre os critérios em Configuração.</p>
        ) : null}
        {p.estadoCriterios === null && p.criterios.length > 0 ? (
          <Table aria-label="Checklist da avaliação">
            <TableHeader>
              <TableRow>
                <TableHead>Critério</TableHead>
                <TableHead>Resposta</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {p.criterios.map((c) => (
                <LinhaCriterio
                  key={c.id}
                  leadId={p.leadId}
                  criterio={c}
                  valor={avaliacao.marcacoes.find((m) => m.criterioId === c.id)?.valor ?? null}
                  editavel={editavel}
                />
              ))}
            </TableBody>
          </Table>
        ) : null}
        {avaliacao.marcacoes.some((m) => !m.criterioAtivo) ? (
          <p className="text-xs text-texto-suave">
            Critérios desativados com marcação registrada ficam no histórico: {avaliacao.marcacoes.filter((m) => !m.criterioAtivo).map((m) => m.criterioNome).join(", ")}.
          </p>
        ) : null}
      </section>

      <SecaoNota leadId={p.leadId} avaliacao={avaliacao} regra={p.regra} />

      <section aria-labelledby="avaliacao-entrevistas" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 id="avaliacao-entrevistas" className="text-base font-semibold text-texto">
            Entrevistas
          </h3>
          {editavel ? (
            <Button variant="outline" onClick={() => setEntrevistando(true)}>
              Registrar entrevista
            </Button>
          ) : null}
        </div>
        {avaliacao.entrevistas.length === 0 ? <p className="text-sm text-texto-suave">Nenhuma entrevista registrada.</p> : null}
        <ol className="flex flex-col gap-3">
          {avaliacao.entrevistas.map((e) => (
            <li key={e.id} className="flex flex-col gap-1 border-l-2 border-marca-200 pl-3">
              <p className="text-sm font-semibold text-texto">{`Entrevista em ${formatarDataHora(e.realizadaEm)}, por ${nomes.nomeResponsavel(e.entrevistadorId)}`}</p>
              <p className="whitespace-pre-wrap text-sm text-texto">{e.anotacoes}</p>
            </li>
          ))}
        </ol>
        <RegistrarEntrevista leadId={p.leadId} aberto={entrevistando} aoMudarAberto={setEntrevistando} />
      </section>

      <section aria-labelledby="avaliacao-decisao" className="flex flex-col gap-3">
        <h3 id="avaliacao-decisao" className="text-base font-semibold text-texto">
          Decisão
        </h3>
        {avaliacao.estado === "EM_AVALIACAO" ? (
          <div>
            <Button onClick={() => setDecidindo(true)}>Decidir avaliação</Button>
          </div>
        ) : null}
        {avaliacao.estado === "COMPLEMENTO_PEDIDO" ? (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-texto">Complemento pedido. Retome quando o afiliado responder.</p>
            <div>
              <Button
                variant="outline"
                disabled={retomarExec.carregando}
                onClick={() => void retomarExec.executar(() => retomar.mutateAsync(undefined), "Avaliação retomada.")}
              >
                <Icone icone={RotateCcwIcon} size={16} />
                Retomar avaliação
              </Button>
            </div>
          </div>
        ) : null}
        {avaliacao.estado === "APROVADO_AGUARDANDO_LIBERACAO" || avaliacao.estado === "RECUSADO" ? (
          <div className="flex flex-col gap-3">
            {ultimaDecisao ? (
              <p className="text-sm text-texto">
                {ultimaDecisao.tipo === "APROVAR" ? "Aprovado" : "Recusado"} em {formatarDataHora(ultimaDecisao.decididaEm)}.
              </p>
            ) : null}
            {ultimaDecisao?.tipo === "APROVAR" && contasDoDirecionamento.length > 0 ? (
              <p className="text-sm text-texto">Direcionamento: {contasDoDirecionamento.map(nomeDaConta).join(", ")}.</p>
            ) : null}
            {ultimaDecisao?.tipo === "RECUSAR" && ultimaDecisao.motivo ? (
              <p className="whitespace-pre-wrap text-sm text-texto">Motivo: {ultimaDecisao.motivo}</p>
            ) : null}
            <p className="text-sm text-texto-suave">{TEXTO_SUGESTAO_FUNIL}</p>
            <div>
              <Button variant="outline" onClick={() => setReabrindo(true)}>
                Reabrir avaliação
              </Button>
            </div>
          </div>
        ) : null}
        {avaliacao.estado === "LIBERADO" && ultimaDecisao ? (
          <div className="flex flex-col gap-2">
            <p className="text-sm text-texto">Decisão: aprovado em {formatarDataHora(ultimaDecisao.decididaEm)}.</p>
            <p className="text-sm text-texto-suave">{TEXTO_SUGESTAO_FUNIL}</p>
          </div>
        ) : null}
        <DecidirAvaliacao
          leadId={p.leadId}
          aberto={decidindo}
          aoMudarAberto={setDecidindo}
          frente={p.frente}
          interesse={p.interesse}
          contas={p.contas}
          estadoContas={p.estadoContas}
        />
        <ReabrirAvaliacao leadId={p.leadId} aberto={reabrindo} aoMudarAberto={setReabrindo} />
      </section>

      {avaliacao.estado === "APROVADO_AGUARDANDO_LIBERACAO" || avaliacao.estado === "LIBERADO" ? (
        <SecaoLiberacao avaliacao={avaliacao} leadId={p.leadId} aberto={liberando} aoMudarAberto={setLiberando} onAbrir={() => setLiberando(true)} />
      ) : null}
    </div>
  );
}

function LinhaCriterio({
  leadId,
  criterio,
  valor,
  editavel,
}: {
  leadId: string;
  criterio: RespostaCriterio;
  valor: RespostaAvaliacao["marcacoes"][number]["valor"] | null;
  editavel: boolean;
}) {
  const marcar = useMarcarCriterio(leadId);
  const { executar, carregando } = useExecutar({ acao: "marcar o critério" });
  const id = `criterio-${criterio.id}`;
  return (
    <TableRow>
      <TableCell className="whitespace-normal">
        <span className="font-medium text-texto">{criterio.nome}</span>
        {criterio.descricao ? <span className="block text-xs text-texto-suave">{criterio.descricao}</span> : null}
      </TableCell>
      <TableCell>
        {editavel ? (
          <RadioGroup
            aria-label={`Resposta: ${criterio.nome}`}
            value={valor ?? ""}
            disabled={carregando}
            onValueChange={(v) => void executar(() => marcar.mutateAsync({ criterioId: criterio.id, valor: v }))}
            className="flex flex-wrap gap-x-4 gap-y-2"
          >
            {(Object.keys(ROTULO_MARCACAO) as (keyof typeof ROTULO_MARCACAO)[]).map((opcao) => (
              <div key={opcao} className="flex min-h-11 items-center gap-2">
                <RadioGroupItem id={`${id}-${opcao}`} value={opcao} />
                <Label htmlFor={`${id}-${opcao}`} className="flex min-h-11 flex-1 cursor-pointer items-center text-sm font-normal">
                  {ROTULO_MARCACAO[opcao]}
                </Label>
              </div>
            ))}
          </RadioGroup>
        ) : (
          <span className="text-sm text-texto">{valor ? ROTULO_MARCACAO[valor] : "Sem marcação"}</span>
        )}
      </TableCell>
    </TableRow>
  );
}

function SecaoNota({ leadId, avaliacao, regra }: { leadId: string; avaliacao: RespostaAvaliacao; regra: RespostaRegraNota | null }) {
  const recalcular = useRecalcularNota(leadId);
  const { executar, carregando } = useExecutar({ acao: "calcular a nota" });
  const ultima = avaliacao.notas[avaliacao.notas.length - 1];
  const regraDiferente = regra !== null && ultima !== undefined && regra.versao !== ultima.regraVersao;

  return (
    <section aria-labelledby="avaliacao-nota" className="flex flex-col gap-3">
      <h3 id="avaliacao-nota" className="text-base font-semibold text-texto">
        Nota
      </h3>
      {ultima === undefined ? (
        regra === null ? (
          <p className="text-sm text-texto">Nota: [PENDENTE] — regra não configurada</p>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-sm text-texto-suave">A nota ainda não foi calculada.</p>
            <div>
              <Button variant="outline" disabled={carregando} onClick={() => void executar(() => recalcular.mutateAsync(undefined), "Nota calculada.")}>
                Calcular nota
              </Button>
            </div>
          </div>
        )
      ) : (
        <>
          <Table aria-label="Nota da avaliação">
            <TableHeader>
              <TableRow>
                <TableHead>Campo</TableHead>
                <TableHead>Resposta</TableHead>
                <TableHead className="text-right">Pontos</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {ultima.parcelas.map((p) => (
                <TableRow key={p.campo}>
                  <TableCell>{ROTULO_CAMPO_NOTA[p.campo] ?? p.campo}</TableCell>
                  <TableCell className="whitespace-normal">{respostaDaParcela(p.campo, p.valor)}</TableCell>
                  <TableCell className="text-right tabular-nums">{p.pontos}</TableCell>
                </TableRow>
              ))}
              <TableRow>
                <TableCell className="font-semibold">Total</TableCell>
                <TableCell />
                <TableCell className="text-right font-semibold tabular-nums">{ultima.total}</TableCell>
              </TableRow>
            </TableBody>
          </Table>
          <p className="text-sm text-texto-suave">Versão {ultima.regraVersao} da regra</p>
          {regraDiferente ? (
            <div className="flex flex-col gap-2">
              <p className="text-sm text-texto">Há uma versão nova da regra. A nota atual continua no histórico.</p>
              <div>
                <Button variant="outline" disabled={carregando} onClick={() => void executar(() => recalcular.mutateAsync(undefined), "Nota calculada.")}>
                  Recalcular com a regra atual
                </Button>
              </div>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

function SecaoLiberacao({
  avaliacao,
  aberto,
  aoMudarAberto,
  onAbrir,
  leadId,
}: {
  avaliacao: RespostaAvaliacao;
  aberto: boolean;
  aoMudarAberto: (aberto: boolean) => void;
  onAbrir: () => void;
  leadId: string;
}) {
  const eu = useEuAtual();
  const nomes = useNomesDaFila();
  const podeLiberar = eu.capacidades.includes("afiliados.liberar");
  if (avaliacao.estado === "LIBERADO") {
    const liberacao = avaliacao.liberacao;
    return (
      <section aria-labelledby="avaliacao-liberacao" className="flex flex-col gap-2">
        <h3 id="avaliacao-liberacao" className="text-base font-semibold text-texto">
          Liberação
        </h3>
        <p className="text-sm text-texto">
          {liberacao ? `Liberado em ${formatarDataHora(liberacao.confirmadaEm)} por ${nomes.nomeResponsavel(liberacao.confirmadaPor)}.` : "Liberado em —."}
        </p>
      </section>
    );
  }
  return (
    <section aria-labelledby="avaliacao-liberacao" className="flex flex-col gap-3">
      <h3 id="avaliacao-liberacao" className="text-base font-semibold text-texto">
        Liberação
      </h3>
      <p className="text-sm text-texto">Aguardando liberação pelo CEO.</p>
      {podeLiberar ? (
        <div>
          <Button onClick={onAbrir}>Confirmar liberação</Button>
        </div>
      ) : null}
      <ConfirmarLiberacao leadId={leadId} aberto={aberto} aoMudarAberto={aoMudarAberto} />
    </section>
  );
}

/** Confirmação da liberação (só `afiliados.liberar`): o usuário já precisa existir no Sistema Comercial. */
function ConfirmarLiberacao({ leadId, aberto, aoMudarAberto }: { leadId: string; aberto: boolean; aoMudarAberto: (aberto: boolean) => void }) {
  const liberar = useConfirmarLiberacao(leadId);
  const [observacao, setObservacao] = useState("");
  const { executar, carregando } = useExecutar({ acao: "confirmar a liberação" });
  const idCampo = `liberacao-observacao-${leadId}`;

  return (
    // Enquanto a liberação vai ao servidor, Esc e clique fora não fecham o diálogo.
    <AlertDialog open={aberto} onOpenChange={(novo) => { if (!carregando) aoMudarAberto(novo); }}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirmar liberação?</AlertDialogTitle>
          <AlertDialogDescription>
            Confirme só depois de criar o usuário no Sistema Comercial Mosaico. O usuário precisa já existir no Sistema Comercial Mosaico; o CRM não
            cria nem altera o usuário e só registra quem liberou e quando.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="flex flex-col gap-2">
          <Label htmlFor={idCampo}>Observação (opcional)</Label>
          <Textarea id={idCampo} value={observacao} maxLength={1000} onChange={(e) => setObservacao(e.target.value)} />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={carregando}>Cancelar</AlertDialogCancel>
          <Button
            disabled={carregando}
            onClick={(e) => {
              // Fica aberta até a resposta: o erro (um toast) aparece sobre ela.
              e.preventDefault();
              void executar(() => liberar.mutateAsync(observacao.trim() === "" ? null : observacao.trim()), "Liberação confirmada.").then((ok) => {
                if (ok) aoMudarAberto(false);
              });
            }}
          >
            Confirmar liberação
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
