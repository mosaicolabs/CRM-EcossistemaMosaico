import { useId, useState, type FormEvent } from "react";
import { BanIcon, CircleCheckBigIcon, PencilIcon, PlusIcon, RotateCcwIcon } from "lucide-react";
import type { RespostaCriterio } from "@mosaico-crm/contracts";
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
  Checkbox,
  Input,
  Label,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
  Icone,
} from "@mosaico-crm/ui";
import { useCriterios, useDesativarCriterio, useSalvarCriterio, type EntradaSalvarCriterio } from "../../api/afiliados";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";

const LIMITE_NOME = 120;
const LIMITE_DESCRICAO = 500;

/**
 * Critérios do checklist de afiliados (plano 005, Tarefa E; D6). Desativar não apaga: o critério some
 * das avaliações novas e as marcações antigas ficam no histórico. Só quem avalia chega aqui.
 */
export function Criterios() {
  const criterios = useCriterios();
  const [edicao, setEdicao] = useState<RespostaCriterio | "novo" | null>(null);
  const [aDesativar, setADesativar] = useState<RespostaCriterio | null>(null);
  const salvar = useSalvarCriterio();
  const desativar = useDesativarCriterio();
  const reativarExec = useExecutar({ acao: "reativar o critério" });
  const desativarExec = useExecutar({ acao: "desativar o critério" });

  const acaoPrincipal = (
    <Button onClick={() => setEdicao("novo")}>
      <Icone icone={PlusIcon} size={16} />
      Novo critério
    </Button>
  );

  return (
    <Pagina
      titulo="Critérios de avaliação"
      descricao="Perguntas do checklist da avaliação de afiliados. Desativar tira o critério das avaliações novas; as marcações antigas ficam no histórico."
      acoes={acaoPrincipal}
    >
      {EstadoDaConsulta({ consulta: criterios, rotulo: "os critérios" }) ?? (
        <Table aria-label="Critérios de avaliação">
          <TableHeader>
            <TableRow>
              <TableHead className="w-16">Ordem</TableHead>
              <TableHead>Critério</TableHead>
              <TableHead>Situação</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {(criterios.data?.itens ?? []).map((c) => (
              <TableRow key={c.id}>
                <TableCell className="tabular-nums">{c.ordem}</TableCell>
                <TableCell className="whitespace-normal">
                  <span className="font-medium text-texto">{c.nome}</span>
                  {c.descricao ? <span className="block text-xs text-texto-suave">{c.descricao}</span> : null}
                </TableCell>
                <TableCell>
                  {c.ativo ? (
                    <Badge variant="outline" className="gap-1">
                      <Icone icone={CircleCheckBigIcon} size={14} />
                      Ativo
                    </Badge>
                  ) : (
                    <Badge variant="outline" className="gap-1">
                      <Icone icone={BanIcon} size={14} />
                      Desativado
                    </Badge>
                  )}
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap justify-end gap-2">
                    <Button variant="ghost" onClick={() => setEdicao(c)}>
                      <Icone icone={PencilIcon} size={16} />
                      Editar
                    </Button>
                    {c.ativo ? (
                      <Button variant="ghost" onClick={() => setADesativar(c)}>
                        <Icone icone={BanIcon} size={16} />
                        Desativar
                      </Button>
                    ) : (
                      <Button
                        variant="ghost"
                        disabled={reativarExec.carregando}
                        onClick={() =>
                          void reativarExec.executar(
                            () => salvar.mutateAsync({ id: c.id, nome: c.nome, descricao: c.descricao, ordem: c.ordem, ativo: true }),
                            "Critério reativado.",
                          )
                        }
                      >
                        <Icone icone={RotateCcwIcon} size={16} />
                        Reativar
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <FormularioCriterio
        // Trocar de critério recomeça o formulário do zero (sem valor antigo na tela).
        key={edicao === null ? "fechado" : edicao === "novo" ? "novo" : edicao.id}
        edicao={edicao}
        aoFechar={() => setEdicao(null)}
        salvar={(entrada) => salvar.mutateAsync(entrada)}
      />

      <AlertDialog open={aDesativar !== null} onOpenChange={(aberto) => !aberto && setADesativar(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Desativar critério?</AlertDialogTitle>
            <AlertDialogDescription>
              O critério sai das avaliações novas. As marcações já feitas continuam no histórico, e nada é apagado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button
              disabled={desativarExec.carregando}
              onClick={() => {
                const alvo = aDesativar;
                setADesativar(null);
                if (alvo) void desativarExec.executar(() => desativar.mutateAsync(alvo.id), "Critério desativado.");
              }}
            >
              Desativar critério
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Pagina>
  );
}

function FormularioCriterio({
  edicao,
  aoFechar,
  salvar,
}: {
  edicao: RespostaCriterio | "novo" | null;
  aoFechar: () => void;
  salvar: (entrada: EntradaSalvarCriterio) => Promise<unknown>;
}) {
  const id = useId();
  const alvo = edicao !== null && edicao !== "novo" ? edicao : null;
  const [nome, setNome] = useState(alvo?.nome ?? "");
  const [descricao, setDescricao] = useState(alvo?.descricao ?? "");
  const [ordem, setOrdem] = useState(String(alvo?.ordem ?? ""));
  const [ativo, setAtivo] = useState(alvo?.ativo ?? true);
  const [faltando, setFaltando] = useState(false);
  const { executar, erro, carregando, limpar } = useExecutar({ acao: "salvar o critério", inline: true });

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    if (nome.trim() === "") {
      setFaltando(true);
      document.getElementById(`${id}-nome`)?.focus();
      return;
    }
    setFaltando(false);
    const textoDescricao = descricao.trim();
    const ok = await executar(
      () =>
        alvo
          ? salvar({
              id: alvo.id,
              nome: nome.trim(),
              descricao: textoDescricao === "" ? null : textoDescricao,
              ordem: Number(ordem),
              ativo,
            })
          : salvar({ nome: nome.trim(), ...(textoDescricao === "" ? {} : { descricao: textoDescricao }) }),
      alvo ? "Critério salvo." : "Critério criado.",
    );
    if (ok) aoFechar();
  }

  return (
    <PainelFormulario
      aberto={edicao !== null}
      aoMudarAberto={(aberto) => {
        if (!aberto) aoFechar();
      }}
      titulo={alvo ? "Editar critério" : "Novo critério"}
    >
      <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
        <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { nome: "Nome", descricao: "Descrição", ordem: "Ordem" } }} />
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-nome`}>Nome</Label>
          <Input
            id={`${id}-nome`}
            value={nome}
            maxLength={LIMITE_NOME}
            onChange={(e) => {
              setNome(e.target.value);
              limpar();
            }}
            aria-invalid={faltando ? true : undefined}
            aria-describedby={faltando ? `${id}-nome-erro` : undefined}
          />
          {faltando ? (
            <p id={`${id}-nome-erro`} className="text-sm text-destructive">
              Preencha este campo.
            </p>
          ) : null}
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${id}-descricao`}>Descrição (opcional)</Label>
          <Textarea id={`${id}-descricao`} value={descricao} maxLength={LIMITE_DESCRICAO} onChange={(e) => setDescricao(e.target.value)} />
        </div>
        {alvo ? (
          <>
            <div className="flex flex-col gap-2">
              <Label htmlFor={`${id}-ordem`}>Ordem</Label>
              <Input id={`${id}-ordem`} type="number" inputMode="numeric" min={0} max={10000} value={ordem} onChange={(e) => setOrdem(e.target.value)} />
            </div>
            <div className="flex min-h-11 items-center gap-3">
              <Checkbox id={`${id}-ativo`} checked={ativo} onCheckedChange={(v) => setAtivo(v === true)} />
              <Label htmlFor={`${id}-ativo`} className="font-normal">
                Ativo nas avaliações novas
              </Label>
            </div>
          </>
        ) : null}
        <div>
          <Button type="submit" disabled={carregando}>
            {alvo ? "Salvar" : "Criar"}
          </Button>
        </div>
      </form>
    </PainelFormulario>
  );
}
