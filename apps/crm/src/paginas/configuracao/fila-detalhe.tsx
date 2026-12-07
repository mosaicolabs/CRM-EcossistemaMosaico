import { useState, type FormEvent } from "react";
import { Link, useParams } from "react-router";
import { ArrowLeftIcon, LockKeyholeIcon, Trash2Icon } from "lucide-react";
import { analisar, corpoAlterarFila, corpoDefinirPrazo, PRAZO_MAXIMO_MIN_API, type RespostaFila } from "@mosaico-crm/contracts";
import { BadgeEtapa, Button, Icone, cn, focoVisivel } from "@mosaico-crm/ui";
import { CampoSelecao, CampoTexto } from "../../componentes/campos";
import { useAcoesFila, useFila, useMembrosFila } from "../../api/atendimento";
import { RECURSOS, useLista, useOpcoes } from "../../api/recursos";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { SelecaoMultipla } from "../../componentes/selecao-multipla";
import { AlertaCarregamento } from "../../erros/alerta-carregamento";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";
import { GradeHorario } from "./grade-horario";
import { ROTULOS } from "./rotulos";

/** O que falta para a fila poder ser ativada (D4: sem horário nem prazo de fábrica). */
export function pendenciasParaAtivar(fila: RespostaFila): string[] {
  const faltas: string[] = [];
  if (fila.horario === null) faltas.push("horário de atendimento");
  if (fila.prazoPrimeiroContatoMin === null) faltas.push("prazo de primeiro contato");
  return faltas;
}

function Situacao({ fila }: { fila: RespostaFila }) {
  const acoes = useAcoesFila(fila.id);
  const ativando = useExecutar({ acao: "ativar a fila" });
  const desativando = useExecutar({ acao: "desativar a fila" });
  const faltas = pendenciasParaAtivar(fila);
  const bloqueada = fila.estado === "INATIVA" && faltas.length > 0;
  return (
    <Bloco titulo="Situação">
      <div className="flex flex-wrap items-center gap-3">
        <BadgeEtapa tom={fila.estado === "ATIVA" ? "sucesso" : "neutro"}>{fila.estado === "ATIVA" ? "Ativa" : "Inativa"}</BadgeEtapa>
        {fila.estado === "INATIVA" ? (
          <Button disabled={bloqueada || acoes.ativar.isPending} aria-describedby={bloqueada ? "bloqueio-fila" : undefined} onClick={() => void ativando.executar(() => acoes.ativar.mutateAsync(undefined), "Fila ativada.")}>
            Ativar fila
          </Button>
        ) : fila.reserva ? null : (
          <Button variant="outline" disabled={acoes.desativar.isPending} onClick={() => void desativando.executar(() => acoes.desativar.mutateAsync(undefined), "Fila desativada.")}>
            Desativar fila
          </Button>
        )}
      </div>
      {bloqueada ? (
        <p id="bloqueio-fila" className="flex items-start gap-2 rounded-padrao bg-aviso-fundo px-4 py-3 text-sm text-aviso">
          <Icone icone={LockKeyholeIcon} size={20} className="mt-0.5 shrink-0" />
          <span>
            Esta fila não pode ser ativada. Falta definir: {faltas.join(" e ")}.
          </span>
        </p>
      ) : null}
    </Bloco>
  );
}

function Dados({ fila }: { fila: RespostaFila }) {
  const acoes = useAcoesFila(fila.id);
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const [nome, setNome] = useState(fila.nome);
  const [marcadas, setMarcadas] = useState<string[]>(fila.contas);
  const [erroCampo, setErroCampo] = useState<Record<string, string>>({});
  const { erro, executar } = useExecutar({ acao: "salvar os dados da fila", inline: true });

  function salvar(e: FormEvent) {
    e.preventDefault();
    const corpo = fila.reserva ? { nome: nome.trim() } : { nome: nome.trim(), contas: marcadas };
    const r = analisar(corpoAlterarFila, corpo);
    if (!r.ok) {
      const campo = r.erro.detalhes.campo.split(".")[0] ?? "nome";
      setErroCampo({ [campo]: campo === "contas" ? "Marque ao menos uma conta." : "Preencha o nome." });
      return;
    }
    setErroCampo({});
    void executar(() => acoes.alterar.mutateAsync(corpo), "Dados da fila salvos.");
  }

  return (
    <Bloco titulo="Dados" descricao={fila.reserva ? "A fila reserva recebe os leads que nenhuma outra fila pôde atender." : undefined}>
      <form noValidate onSubmit={salvar} className="flex flex-col gap-4">
        <CampoTexto rotulo="Nome" required maxLength={120} value={nome} erro={erroCampo.nome} onChange={(e) => setNome(e.target.value)} className="max-w-md" />
        {fila.reserva ? null : (
          <SelecaoMultipla
            legenda="Contas atendidas"
            opcoes={contas.opcoes}
            marcados={marcadas}
            aoMudar={setMarcadas}
            erro={erroCampo.contas}
          />
        )}
        <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { nome: "Nome", contas: "Contas atendidas" } }} />
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" variant="outline" disabled={acoes.alterar.isPending}>
            Salvar dados
          </Button>
        </div>
      </form>
    </Bloco>
  );
}

function Carteira({ fila }: { fila: RespostaFila }) {
  const membros = useMembrosFila(fila.id);
  const usuarios = useLista(RECURSOS.usuarios);
  const [escolhido, setEscolhido] = useState("");
  const removendo = useExecutar({ acao: "remover da carteira" });
  const adicionando = useExecutar({ acao: "adicionar à carteira" });
  const nomes = new Map((usuarios.data?.itens ?? []).map((u) => [u.id, `${u.nome} (${ROTULOS.perfil[u.perfil]})`]));
  const ids = new Set((membros.lista.data?.itens ?? []).map((m) => m.usuarioId));
  const candidatos = (usuarios.data?.itens ?? [])
    .filter((u) => u.estado === "ATIVO" && !ids.has(u.id))
    .map((u) => ({ valor: u.id, rotulo: `${u.nome} (${ROTULOS.perfil[u.perfil]})` }));

  return (
    <Bloco titulo="Carteira" descricao="Quem recebe os leads desta fila, em rodízio. Só recebe quem está ativo, disponível e dentro do próprio horário.">
      <AlertaCarregamento erro={usuarios.isError ? usuarios.error : null} aoTentarNovamente={() => void usuarios.refetch()} />
      {EstadoDaConsulta({ consulta: membros.lista, rotulo: "a carteira" }) ?? (
        <ul className="flex flex-col divide-y divide-divisor">
          {membros.lista.data?.itens.length === 0 ? <li className="py-2 text-sm text-muted-foreground">Ninguém na carteira.</li> : null}
          {membros.lista.data?.itens.map((m) => (
            <li key={m.usuarioId} className="flex items-center justify-between gap-3 py-2 text-sm text-texto">
              {nomes.get(m.usuarioId) ?? "Usuário"}
              <span className="flex flex-wrap items-center gap-2">
              <Link
                to={`/configuracao/atendentes/${encodeURIComponent(m.usuarioId)}`}
                aria-label={`Horário de trabalho de ${nomes.get(m.usuarioId) ?? "usuário"}`}
                className={cn("inline-flex min-h-11 items-center px-2 text-sm font-medium text-texto underline underline-offset-2", focoVisivel)}
              >
                Horário de trabalho
              </Link>
              <Button
                variant="ghost"
                size="sm"
                aria-label={`Remover ${nomes.get(m.usuarioId) ?? "usuário"} da carteira`}
                onClick={() => void removendo.executar(() => membros.remover.mutateAsync(m.usuarioId), "Removido da carteira.")}
              >
                <Icone icone={Trash2Icon} size={16} />
                Remover
              </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
      <form
        noValidate
        className="flex flex-wrap items-end gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          if (escolhido === "") return;
          void adicionando.executar(async () => {
            await membros.adicionar.mutateAsync(escolhido);
            setEscolhido("");
          }, "Adicionado à carteira.");
        }}
      >
        <CampoSelecao rotulo="Adicionar à carteira" opcoes={candidatos} opcaoVazia="Selecione um usuário ativo…" value={escolhido} onChange={(e) => setEscolhido(e.target.value)} className="min-w-72" />
        <Button type="submit" size="sm" variant="outline" disabled={escolhido === "" || membros.adicionar.isPending}>
          Adicionar
        </Button>
      </form>
    </Bloco>
  );
}

function Prazo({ fila }: { fila: RespostaFila }) {
  const acoes = useAcoesFila(fila.id);
  const [valor, setValor] = useState(fila.prazoPrimeiroContatoMin === null ? "" : String(fila.prazoPrimeiroContatoMin));
  const [erroCampo, setErroCampo] = useState<string | undefined>();
  const { erro, executar } = useExecutar({ acao: "salvar o prazo", inline: true });
  return (
    <Bloco titulo="Prazo de primeiro contato" descricao="Em minutos de horário útil, contados a partir da chegada do lead.">
      <form
        noValidate
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          const corpo = { minutos: Number(valor) };
          if (valor.trim() === "" || !analisar(corpoDefinirPrazo, corpo).ok) {
            setErroCampo(`Informe um número inteiro de minutos, de 1 a ${PRAZO_MAXIMO_MIN_API}.`);
            return;
          }
          setErroCampo(undefined);
          void executar(() => acoes.prazo.mutateAsync(corpo), "Prazo salvo.");
        }}
      >
        <CampoTexto rotulo="Prazo (minutos)" inputMode="numeric" required value={valor} erro={erroCampo} onChange={(e) => setValor(e.target.value)} className="max-w-48" />
        <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { minutos: "Prazo (minutos)" } }} />
        <div className="flex items-center gap-3">
          <Button type="submit" size="sm" variant="outline" disabled={acoes.prazo.isPending}>
            Salvar prazo
          </Button>
        </div>
      </form>
    </Bloco>
  );
}

function AutoRedistribuicao({ fila }: { fila: RespostaFila }) {
  const acoes = useAcoesFila(fila.id);
  const { executar } = useExecutar({ acao: "mudar a redistribuição automática" });
  return (
    <Bloco titulo="Redistribuição automática" descricao="Quando o prazo estoura, o lead passa ao próximo da carteira. Desligada por padrão.">
      <label className="flex items-center gap-2 text-sm text-texto">
        <input
          type="checkbox"
          name="redistribuicao-automatica"
          className={cn("size-4 accent-marca", focoVisivel)}
          checked={fila.autoRedistribuir}
          disabled={acoes.autoRedistribuicao.isPending}
          onChange={(e) => void executar(() => acoes.autoRedistribuicao.mutateAsync({ ligada: e.target.checked }), e.target.checked ? "Redistribuição automática ligada." : "Redistribuição automática desligada.")}
        />
        Redistribuir automaticamente quando o prazo estourar
      </label>
    </Bloco>
  );
}

/** Configuração de uma fila: situação, dados, carteira, horário, prazo e redistribuição. */
export function FilaDetalhe() {
  const { id = "" } = useParams();
  const fila = useFila(id);
  const acoes = useAcoesFila(id);
  const voltar = (
    <Link to="/configuracao/filas" className={cn("flex items-center gap-1 text-sm font-medium text-texto underline underline-offset-2", focoVisivel)}>
      <Icone icone={ArrowLeftIcon} size={16} />
      Voltar às filas
    </Link>
  );
  if (!fila.data) {
    return (
      <Pagina titulo="Fila" acoes={voltar}>
        {EstadoDaConsulta({ consulta: fila, rotulo: "a fila" })}
      </Pagina>
    );
  }
  const f = fila.data;
  return (
    <Pagina
      titulo={`Fila: ${f.nome}`}
      descricao={f.reserva ? "Fila reserva" : f.jornada ? `Jornada: ${ROTULOS.jornada[f.jornada]}` : undefined}
      acoes={voltar}
    >
      <Situacao fila={f} />
      <Dados key={`dados-${f.id}`} fila={f} />
      <Carteira fila={f} />
      <Bloco titulo="Horário de atendimento" descricao="Fuso de São Paulo. O início entra, o fim não; use 24:00 para o fim do dia.">
        <GradeHorario inicial={f.horario} aoSalvar={(corpo) => acoes.horario.mutateAsync(corpo)} />
      </Bloco>
      <Prazo key={`prazo-${f.id}`} fila={f} />
      {f.reserva ? null : <AutoRedistribuicao fila={f} />}
    </Pagina>
  );
}
