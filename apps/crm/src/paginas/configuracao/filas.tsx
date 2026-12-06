import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { analisar, corpoCriarFila, type RespostaFila } from "@mosaico-crm/contracts";
import {
  BadgeEtapa,
  Botao,
  CampoSelecao,
  CampoTexto,
  EstadoVazio,
  Tabela,
  TabelaCabecalho,
  TabelaCabecalhoCelula,
  TabelaCelula,
  TabelaCorpo,
  TabelaLegenda,
  TabelaLinha,
  avisar,
  cn,
  focoVisivel,
} from "@mosaico-crm/ui";
import { LIMITE_PAGINA, RECURSOS, useCriar, useLista, useOpcoes } from "../../api/recursos";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { Paginacao } from "../../componentes/paginacao";
import { SelecaoMultipla } from "../../componentes/selecao-multipla";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { OPCOES, ROTULOS } from "./rotulos";

export function textoPrazo(minutos: number | null): string {
  return minutos === null ? "—" : `${minutos} min`;
}

const ROTULOS_CAMPOS_FILA = { rotuloCampo: { nome: "Nome", jornada: "Jornada", contas: "Contas atendidas" } };

function NovaFila() {
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const criar = useCriar(RECURSOS.filas);
  const [nome, setNome] = useState("");
  const [jornada, setJornada] = useState("");
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<unknown>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErroGeral(null);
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
    try {
      await criar.mutateAsync(corpo);
      avisar.sucesso("Fila criada.", { id: "acao:criar fila" });
      setNome("");
      setJornada("");
      setMarcadas([]);
    } catch (erro) {
      setErroGeral(erro);
    }
  }

  return (
    <Bloco titulo="Nova fila" descricao="A fila nasce inativa. Para ativar, configure horário, prazo e a carteira na tela da fila.">
      <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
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
        <AlertaFormulario erro={erroGeral} contexto={ROTULOS_CAMPOS_FILA} />
        <div>
          <Botao type="submit" disabled={criar.isPending}>
            {criar.isPending ? "Salvando…" : "Criar"}
          </Botao>
        </div>
      </form>
    </Bloco>
  );
}

export function Filas() {
  const [deslocamento, setDeslocamento] = useState(0);
  const lista = useLista(RECURSOS.filas, deslocamento);
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  return (
    <Pagina titulo="Filas" descricao="Cada fila atende uma jornada e um conjunto de contas, com a carteira de atendentes, o horário e o prazo de primeiro contato.">
      <NovaFila />
      {EstadoDaConsulta({ consulta: lista, rotulo: "as filas" }) ??
        (lista.data && lista.data.itens.length === 0 ? (
          <EstadoVazio titulo="Nenhuma fila cadastrada." />
        ) : (
          <div className="flex flex-col gap-3">
            <Tabela>
              <TabelaLegenda>Filas</TabelaLegenda>
              <TabelaCabecalho>
                <TabelaLinha>
                  <TabelaCabecalhoCelula>Nome</TabelaCabecalhoCelula>
                  <TabelaCabecalhoCelula>Jornada</TabelaCabecalhoCelula>
                  <TabelaCabecalhoCelula>Contas</TabelaCabecalhoCelula>
                  <TabelaCabecalhoCelula>Prazo</TabelaCabecalhoCelula>
                  <TabelaCabecalhoCelula>Estado</TabelaCabecalhoCelula>
                </TabelaLinha>
              </TabelaCabecalho>
              <TabelaCorpo>
                {lista.data?.itens.map((f: RespostaFila) => (
                  <TabelaLinha key={f.id}>
                    <TabelaCelula>
                      <Link
                        to={`/configuracao/filas/${encodeURIComponent(f.id)}`}
                        className={cn("font-medium text-texto underline underline-offset-2 hover:text-marca", focoVisivel)}
                      >
                        {f.nome}
                      </Link>
                    </TabelaCelula>
                    <TabelaCelula>{f.reserva ? "Reserva (todas)" : f.jornada ? ROTULOS.jornada[f.jornada] : "—"}</TabelaCelula>
                    <TabelaCelula>{f.contas.length === 0 ? "—" : f.contas.map((c) => contas.nomeDe(c)).join(", ")}</TabelaCelula>
                    <TabelaCelula>{textoPrazo(f.prazoPrimeiroContatoMin)}</TabelaCelula>
                    <TabelaCelula>
                      <BadgeEtapa tom={f.estado === "ATIVA" ? "sucesso" : "neutro"}>{f.estado === "ATIVA" ? "Ativa" : "Inativa"}</BadgeEtapa>
                    </TabelaCelula>
                  </TabelaLinha>
                ))}
              </TabelaCorpo>
            </Tabela>
            {lista.data ? <Paginacao total={lista.data.total} limite={LIMITE_PAGINA} deslocamento={deslocamento} aoMudar={setDeslocamento} /> : null}
          </div>
        ))}
    </Pagina>
  );
}
