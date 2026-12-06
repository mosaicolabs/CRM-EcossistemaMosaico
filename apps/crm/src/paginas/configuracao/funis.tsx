import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { analisar, corpoCriarFunil, type RespostaFunil } from "@mosaico-crm/contracts";
import {
  Botao,
  avisar,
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
  cn,
  focoVisivel,
} from "@mosaico-crm/ui";
import { LIMITE_PAGINA, RECURSOS, useCriar, useLista, useOpcoes } from "../../api/recursos";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { Paginacao } from "../../componentes/paginacao";

export const ROTULO_ESCOPO: Record<RespostaFunil["escopo"], string> = { PADRAO: "Padrão", CONTA: "Da conta", CAMPANHA: "Da campanha" };

function NovoFunil() {
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  const criar = useCriar(RECURSOS.funis);
  const [escopo, setEscopo] = useState<"CONTA" | "CAMPANHA">("CONTA");
  const [alvo, setAlvo] = useState("");
  const [nome, setNome] = useState("");
  const [erroAlvo, setErroAlvo] = useState<string | undefined>();
  const [erro, setErro] = useState<unknown>(null);

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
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
    try {
      await criar.mutateAsync(corpo);
      avisar.sucesso("Funil criado.", { id: "acao:criar funil" });
      setAlvo("");
      setNome("");
    } catch (falha) {
      setErro(falha);
    }
  }

  return (
    <Bloco titulo="Novo funil" descricao="Funil próprio de uma conta ou de uma campanha. Sem funil próprio, o lead usa o funil padrão.">
      <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-3">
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
        <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { contaId: "Conta", campanhaId: "Campanha", nome: "Nome", escopo: "Escopo" } }} />
        <div>
          <Botao type="submit" disabled={criar.isPending}>
            {criar.isPending ? "Salvando…" : "Criar"}
          </Botao>
        </div>
      </form>
    </Bloco>
  );
}

export function Funis() {
  const [deslocamento, setDeslocamento] = useState(0);
  const lista = useLista(RECURSOS.funis, deslocamento);
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome);
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  return (
    <Pagina titulo="Funis" descricao="Etapas por onde o lead passa. Toda etapa tem uma categoria base: novo, em andamento, ganho ou perdido.">
      <NovoFunil />
      {EstadoDaConsulta({ consulta: lista, rotulo: "os funis" }) ??
        (lista.data && lista.data.itens.length === 0 ? (
          <EstadoVazio titulo="Nenhum funil cadastrado." />
        ) : (
          <div className="flex flex-col gap-3">
            <Tabela>
              <TabelaLegenda>Funis</TabelaLegenda>
              <TabelaCabecalho>
                <TabelaLinha>
                  <TabelaCabecalhoCelula>Nome</TabelaCabecalhoCelula>
                  <TabelaCabecalhoCelula>Escopo</TabelaCabecalhoCelula>
                  <TabelaCabecalhoCelula>Conta ou campanha</TabelaCabecalhoCelula>
                  <TabelaCabecalhoCelula>Etapas</TabelaCabecalhoCelula>
                </TabelaLinha>
              </TabelaCabecalho>
              <TabelaCorpo>
                {lista.data?.itens.map((f) => (
                  <TabelaLinha key={f.id}>
                    <TabelaCelula>
                      <Link
                        to={`/configuracao/funis/${encodeURIComponent(f.id)}`}
                        className={cn("font-medium text-texto underline underline-offset-2 hover:text-marca", focoVisivel)}
                      >
                        {f.nome}
                      </Link>
                    </TabelaCelula>
                    <TabelaCelula>{ROTULO_ESCOPO[f.escopo]}</TabelaCelula>
                    <TabelaCelula>
                      {f.escopo === "CAMPANHA" ? campanhas.nomeDe(f.campanhaId) : f.escopo === "CONTA" ? contas.nomeDe(f.contaId) : "—"}
                    </TabelaCelula>
                    <TabelaCelula>{f.etapas.length}</TabelaCelula>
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
