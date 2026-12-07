import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { analisar, corpoCriarFila, type RespostaFila } from "@mosaico-crm/contracts";
import { PlusIcon } from "lucide-react";
import { BadgeEtapa, Button, cn, focoVisivel } from "@mosaico-crm/ui";
import { LIMITE_PAGINA, RECURSOS, useCriar, useLista, useOpcoes } from "../../api/recursos";
import { CampoSelecao, CampoTexto } from "../../componentes/campos";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { SelecaoMultipla } from "../../componentes/selecao-multipla";
import { TabelaDados, useTabelaNaUrl, type ColunaDados, type DefFiltro } from "../../componentes/tabela-dados";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";
import { OPCOES, ROTULOS } from "./rotulos";

const SEM_FILTROS: readonly DefFiltro[] = [];

export function textoPrazo(minutos: number | null): string {
  return minutos === null ? "—" : `${minutos} min`;
}

const ROTULOS_CAMPOS_FILA = { rotuloCampo: { nome: "Nome", jornada: "Jornada", contas: "Contas atendidas" } };

function NovaFila({ aoConcluir }: { aoConcluir: () => void }) {
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const criar = useCriar(RECURSOS.filas);
  const [nome, setNome] = useState("");
  const [jornada, setJornada] = useState("");
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const { executar, erro: erroGeral, carregando } = useExecutar({ acao: "criar a fila", inline: true });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const corpo = { nome: nome.trim(), jornada, contas: marcadas };
    const novos: Record<string, string> = {};
    if (corpo.nome === "") novos.nome = "Preencha este campo.";
    if (jornada === "") novos.jornada = "Preencha este campo.";
    if (marcadas.length === 0) novos.contas = "Marque ao menos uma conta.";
    if (Object.keys(novos).length === 0) {
      const r = analisar(corpoCriarFila, corpo);
      if (!r.ok) novos[r.erro.detalhes.campo.split(".")[0] ?? "nome"] = "Valor inválido.";
    }
    setErros(novos);
    if (Object.keys(novos).length > 0) return;
    await executar(async () => {
      await criar.mutateAsync(corpo);
      setNome("");
      setJornada("");
      setMarcadas([]);
      aoConcluir();
    }, "Fila criada.");
  }

  return (
    <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <div className="grid gap-4">
        <CampoTexto rotulo="Nome" required maxLength={120} value={nome} erro={erros.nome} onChange={(e) => setNome(e.target.value)} />
        <CampoSelecao
          rotulo="Jornada"
          required
          opcoes={OPCOES.jornada}
          opcaoVazia="Selecione…"
          value={jornada}
          erro={erros.jornada}
          onChange={(e) => setJornada(e.target.value)}
        />
      </div>
      <SelecaoMultipla legenda="Contas atendidas" opcoes={contas.opcoes} marcados={marcadas} aoMudar={setMarcadas} erro={erros.contas} />
      <AlertaFormulario focar erro={erroGeral} contexto={ROTULOS_CAMPOS_FILA} />
      <div>
        <Button type="submit" carregando={carregando}>
          {carregando ? "Salvando…" : "Criar"}
        </Button>
      </div>
    </form>
  );
}

const DESCRICAO_NOVA_FILA = "A fila nasce inativa. Para ativar, configure horário, prazo e a carteira na tela da fila.";

export function Filas() {
  const { pagina, definirPagina } = useTabelaNaUrl(SEM_FILTROS);
  const lista = useLista(RECURSOS.filas, (pagina - 1) * LIMITE_PAGINA);
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const [criando, setCriando] = useState(false);
  const colunas: ColunaDados<RespostaFila>[] = [
    {
      id: "nome",
      cabecalho: "Nome",
      texto: (f) => f.nome,
      truncar: true,
      celula: (f) => (
        <Link to={`/configuracao/filas/${encodeURIComponent(f.id)}`} className={cn("font-medium text-foreground underline underline-offset-2 hover:text-marca", focoVisivel)}>
          {f.nome}
        </Link>
      ),
    },
    { id: "jornada", cabecalho: "Jornada", texto: (f) => (f.reserva ? "Reserva (todas)" : f.jornada ? ROTULOS.jornada[f.jornada] : "—") },
    { id: "contas", cabecalho: "Contas", texto: (f) => (f.contas.length === 0 ? "—" : f.contas.map((c) => contas.nomeDe(c)).join(", ")), truncar: true },
    { id: "prazo", cabecalho: "Prazo", texto: (f) => textoPrazo(f.prazoPrimeiroContatoMin), numerico: true },
    {
      id: "estado",
      cabecalho: "Estado",
      celula: (f) => <BadgeEtapa tom={f.estado === "ATIVA" ? "sucesso" : "neutro"}>{f.estado === "ATIVA" ? "Ativa" : "Inativa"}</BadgeEtapa>,
    },
  ];
  return (
    <Pagina titulo="Filas" descricao="Cada fila atende uma jornada e um conjunto de contas, com a carteira de atendentes, o horário e o prazo de primeiro contato.">
      {EstadoDaConsulta({ consulta: lista, rotulo: "as filas" }) ?? (
        <TabelaDados<RespostaFila>
          rotulo="Filas"
          colunas={colunas}
          dados={lista.data?.itens ?? []}
          idDe={(f) => f.id}
          total={lista.data?.total ?? 0}
          pagina={pagina}
          limite={LIMITE_PAGINA}
          aoMudarPagina={definirPagina}
          acaoPrincipal={
            <Button onClick={() => setCriando(true)}>
              <PlusIcon aria-hidden="true" />
              Nova fila
            </Button>
          }
          vazio={{ titulo: "Nenhuma fila cadastrada.", descricao: DESCRICAO_NOVA_FILA }}
        />
      )}
      <PainelFormulario aberto={criando} aoMudarAberto={setCriando} titulo="Nova fila" descricao={DESCRICAO_NOVA_FILA}>
        <NovaFila aoConcluir={() => setCriando(false)} />
      </PainelFormulario>
    </Pagina>
  );
}
