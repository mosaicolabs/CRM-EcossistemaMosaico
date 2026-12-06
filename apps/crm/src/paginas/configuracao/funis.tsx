import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { analisar, corpoCriarFunil, type RespostaFunil } from "@mosaico-crm/contracts";
import { PlusIcon } from "lucide-react";
import { Button, cn, focoVisivel } from "@mosaico-crm/ui";
import { LIMITE_PAGINA, RECURSOS, useCriar, useLista, useOpcoes } from "../../api/recursos";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";
import { CampoSelecao, CampoTexto } from "../../componentes/campos";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { TabelaDados, useTabelaNaUrl, type ColunaDados, type DefFiltro } from "../../componentes/tabela-dados";

export const ROTULO_ESCOPO: Record<RespostaFunil["escopo"], string> = { PADRAO: "Padrão", CONTA: "Da conta", CAMPANHA: "Da campanha" };

function NovoFunil({ aoConcluir }: { aoConcluir: () => void }) {
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  const criar = useCriar(RECURSOS.funis);
  const [escopo, setEscopo] = useState<"CONTA" | "CAMPANHA">("CONTA");
  const [alvo, setAlvo] = useState("");
  const [nome, setNome] = useState("");
  const [erroAlvo, setErroAlvo] = useState<string | undefined>();
  const { executar, erro, carregando } = useExecutar({ acao: "criar o funil", inline: true });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const nomeLimpo = nome.trim();
    const corpo = {
      escopo,
      ...(escopo === "CONTA" ? { contaId: alvo } : { campanhaId: alvo }),
      ...(nomeLimpo ? { nome: nomeLimpo } : {}),
    };
    if (alvo === "" || !analisar(corpoCriarFunil, corpo).ok) {
      setErroAlvo("Selecione uma opção.");
      return;
    }
    setErroAlvo(undefined);
    await executar(async () => {
      await criar.mutateAsync(corpo);
      setAlvo("");
      setNome("");
      aoConcluir();
    }, "Funil criado.");
  }

  return (
    <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <div className="grid gap-4">
        <CampoSelecao
          rotulo="Escopo"
          opcoes={[
            { valor: "CONTA", rotulo: ROTULO_ESCOPO.CONTA },
            { valor: "CAMPANHA", rotulo: ROTULO_ESCOPO.CAMPANHA },
          ]}
          value={escopo}
          onChange={(e) => {
            setEscopo(e.target.value === "CAMPANHA" ? "CAMPANHA" : "CONTA");
            setAlvo("");
          }}
        />
        <CampoSelecao
          rotulo={escopo === "CONTA" ? "Conta" : "Campanha"}
          required
          opcoes={escopo === "CONTA" ? contas.opcoes : campanhas.opcoes}
          opcaoVazia="Selecione…"
          value={alvo}
          erro={erroAlvo}
          onChange={(e) => setAlvo(e.target.value)}
        />
        <CampoTexto rotulo="Nome (opcional)" maxLength={120} value={nome} onChange={(e) => setNome(e.target.value)} />
      </div>
      <AlertaFormulario focar erro={erro} contexto={{ rotuloCampo: { contaId: "Conta", campanhaId: "Campanha", nome: "Nome", escopo: "Escopo" } }} />
      <div>
        <Button type="submit" carregando={carregando}>
          {carregando ? "Salvando…" : "Criar"}
        </Button>
      </div>
    </form>
  );
}

const DESCRICAO_NOVO_FUNIL = "Funil próprio de uma conta ou de uma campanha. Sem funil próprio, o lead usa o funil padrão.";
const SEM_FILTROS: readonly DefFiltro[] = [];

export function Funis() {
  const { pagina, definirPagina } = useTabelaNaUrl(SEM_FILTROS);
  const lista = useLista(RECURSOS.funis, (pagina - 1) * LIMITE_PAGINA);
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  const [criando, setCriando] = useState(false);
  const colunas: ColunaDados<RespostaFunil>[] = [
    {
      id: "nome",
      cabecalho: "Nome",
      texto: (f) => f.nome,
      truncar: true,
      celula: (f) => (
        <Link to={`/configuracao/funis/${encodeURIComponent(f.id)}`} className={cn("font-medium text-foreground underline underline-offset-2 hover:text-marca", focoVisivel)}>
          {f.nome}
        </Link>
      ),
    },
    { id: "escopo", cabecalho: "Escopo", texto: (f) => ROTULO_ESCOPO[f.escopo] },
    {
      id: "alvo",
      cabecalho: "Conta ou campanha",
      texto: (f) => (f.escopo === "CAMPANHA" ? campanhas.nomeDe(f.campanhaId) : f.escopo === "CONTA" ? contas.nomeDe(f.contaId) : "—"),
      truncar: true,
    },
    { id: "etapas", cabecalho: "Etapas", texto: (f) => String(f.etapas.length), numerico: true },
  ];
  return (
    <Pagina titulo="Funis" descricao="Etapas por onde o lead passa. Toda etapa tem uma categoria base: novo, em andamento, ganho ou perdido.">
      {EstadoDaConsulta({ consulta: lista, rotulo: "os funis" }) ?? (
        <TabelaDados<RespostaFunil>
          rotulo="Funis"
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
              Novo funil
            </Button>
          }
          vazio={{ titulo: "Nenhum funil cadastrado.", descricao: DESCRICAO_NOVO_FUNIL }}
        />
      )}
      <PainelFormulario aberto={criando} aoMudarAberto={setCriando} titulo="Novo funil" descricao={DESCRICAO_NOVO_FUNIL}>
        <NovoFunil aoConcluir={() => setCriando(false)} />
      </PainelFormulario>
    </Pagina>
  );
}
