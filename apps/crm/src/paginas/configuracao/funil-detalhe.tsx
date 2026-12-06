import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ArrowLeftIcon, CheckIcon, PencilIcon, Trash2Icon } from "lucide-react";
import {
  corpoAlterarEtapa,
  corpoCriarEtapa,
  corpoExcluirEtapa,
  corpoRenomearFunil,
  type RespostaEtapa,
  type RespostaFunil,
} from "@mosaico-crm/contracts";
import { BadgeEtapa, Button, Icone, Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow, cn, focoVisivel } from "@mosaico-crm/ui";
import { useAcoesFunil, useFunil } from "../../api/atendimento";
import { RECURSOS, useAlterar, useRemover } from "../../api/recursos";
import { FormularioEsquema } from "../../componentes/formulario-esquema";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { AcoesLinha } from "../../componentes/tabela-dados";
import { ConfirmarExclusao } from "../../erros/confirmar-exclusao";
import { useExecutar } from "../../erros/executar";
import { ROTULO_ESCOPO } from "./funis";
import { OPCOES, ROTULOS } from "./rotulos";

const TOM_CATEGORIA = { NOVO: "marca", EM_ANDAMENTO: "info", GANHO: "sucesso", PERDIDO: "neutro" } as const;

type Painel = { tipo: "editar" | "excluir"; etapa: RespostaEtapa } | null;

function Etapas({ funil }: { funil: RespostaFunil }) {
  const acoes = useAcoesFunil(funil.id);
  const [painel, setPainel] = useState<Painel>(null);
  const aprovando = useExecutar({ acao: "aprovar a etapa" });
  const etapas = [...funil.etapas].sort((a, b) => a.ordem - b.ordem);
  const outras = (id: string) => etapas.filter((e) => e.id !== id).map((e) => ({ valor: e.id, rotulo: e.nome }));

  async function aprovar(etapa: RespostaEtapa) {
    await aprovando.executar(() => acoes.alterarEtapa.mutateAsync({ etapaId: etapa.id, corpo: { exemploFicticio: false } }), "Etapa aprovada.");
  }

  return (
    <>
      <div className="rounded-lg border bg-card">
        <Table>
          <TableCaption className="sr-only">Etapas</TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col" className="px-3 text-right">
                Ordem
              </TableHead>
              <TableHead scope="col" className="px-3">
                Nome
              </TableHead>
              <TableHead scope="col" className="px-3">
                Categoria base
              </TableHead>
              <TableHead scope="col" className="px-3">
                Origem
              </TableHead>
              <TableHead scope="col" className="w-12 px-3">
                <span className="sr-only">Ações</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {etapas.map((e) => (
              <TableRow key={e.id}>
                <TableCell className="px-3 text-right tabular-nums">{e.ordem}</TableCell>
                <TableCell className="px-3">
                  <span className="block max-w-[28ch] truncate" title={e.nome}>
                    {e.nome}
                  </span>
                </TableCell>
                <TableCell className="px-3">
                  <BadgeEtapa tom={TOM_CATEGORIA[e.categoriaBase]}>{ROTULOS.categoriaBase[e.categoriaBase]}</BadgeEtapa>
                </TableCell>
                <TableCell className="px-3">{e.exemploFicticio ? <BadgeEtapa tom="aviso">Exemplo fictício</BadgeEtapa> : "Aprovada"}</TableCell>
                <TableCell className="px-3 text-right">
                  <AcoesLinha
                    rotuloItem={`etapa ${e.nome}`}
                    acoes={[
                      ...(e.exemploFicticio ? [{ rotulo: "Aprovar", icone: CheckIcon, aoSelecionar: () => void aprovar(e) }] : []),
                      { rotulo: "Editar", icone: PencilIcon, aoSelecionar: () => setPainel({ tipo: "editar", etapa: e }) },
                      { rotulo: "Excluir", icone: Trash2Icon, destrutiva: true, aoSelecionar: () => setPainel({ tipo: "excluir", etapa: e }) },
                    ]}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      <PainelFormulario
        aberto={painel !== null}
        aoMudarAberto={(aberto) => {
          if (!aberto) setPainel(null);
        }}
        titulo={painel ? `${painel.tipo === "editar" ? "Editar" : "Excluir"} etapa ${painel.etapa.nome}` : "Etapa"}
        descricao={
          painel?.tipo === "excluir" ? "Os leads nesta etapa vão para a etapa de destino. Leads ganhos ou perdidos que forem reabertos ganham uma tarefa nova." : undefined
        }
      >
        {painel?.tipo === "editar" ? (
          <FormularioEsquema
            key={`editar-${painel.etapa.id}`}
            compacto
            esquema={corpoAlterarEtapa}
            campos={[
              { nome: "nome", rotulo: "Nome", maximo: 80 },
              { nome: "categoriaBase", rotulo: "Categoria base", tipo: "selecao", opcoes: OPCOES.categoriaBase },
              { nome: "ordem", rotulo: "Ordem", tipo: "numero", maximo: 4 },
            ]}
            valoresIniciais={{ nome: painel.etapa.nome, categoriaBase: painel.etapa.categoriaBase, ordem: String(painel.etapa.ordem) }}
            rotuloEnviar="Salvar"
            aoEnviar={async (corpo) => {
              await acoes.alterarEtapa.mutateAsync({ etapaId: painel.etapa.id, corpo });
              setPainel(null);
            }}
          />
        ) : null}
        {painel?.tipo === "excluir" ? (
          <FormularioEsquema
            key={`excluir-${painel.etapa.id}`}
            compacto
            esquema={corpoExcluirEtapa}
            campos={[
              { nome: "destinoEtapaId", rotulo: "Etapa de destino", tipo: "selecao", opcoes: outras(painel.etapa.id), opcaoVazia: "Nenhuma (só se a etapa estiver vazia)", vazio: "omitir" },
              { nome: "motivo", rotulo: "Motivo (para leads perdidos)", vazio: "omitir", maximo: 500 },
            ]}
            rotuloEnviar="Excluir etapa"
            sucesso="Etapa excluída."
            aoEnviar={async (corpo) => {
              await acoes.excluirEtapa.mutateAsync({ etapaId: painel.etapa.id, corpo });
              setPainel(null);
            }}
          />
        ) : null}
      </PainelFormulario>
    </>
  );
}

/** Um funil: nome, etapas (criar, editar, aprovar exemplo, excluir) e exclusão do funil. */
export function FunilDetalhe() {
  const { id = "" } = useParams();
  const navegar = useNavigate();
  const funil = useFunil(id);
  const acoes = useAcoesFunil(id);
  const renomear = useAlterar(RECURSOS.funis);
  const remover = useRemover(RECURSOS.funis);
  const [confirmando, setConfirmando] = useState(false);
  const exclusao = useExecutar({ acao: "excluir o funil" });
  const voltar = (
    <Link to="/configuracao/funis" className={cn("flex items-center gap-1 text-sm font-medium text-texto underline underline-offset-2", focoVisivel)}>
      <Icone icone={ArrowLeftIcon} size={16} />
      Voltar aos funis
    </Link>
  );
  if (!funil.data) {
    return (
      <Pagina titulo="Funil" acoes={voltar}>
        {EstadoDaConsulta({ consulta: funil, rotulo: "o funil" })}
      </Pagina>
    );
  }
  const f = funil.data;

  async function excluirFunil() {
    setConfirmando(false);
    const ok = await exclusao.executar(() => remover.mutateAsync(f.id), "Funil excluído.");
    if (ok) void navegar("/configuracao/funis");
  }

  return (
    <Pagina titulo={`Funil: ${f.nome}`} descricao={`Escopo: ${ROTULO_ESCOPO[f.escopo]}`} acoes={voltar}>
      <Bloco titulo="Nome">
        <FormularioEsquema
          key={`nome-${f.id}-${f.nome}`}
          esquema={corpoRenomearFunil}
          campos={[{ nome: "nome", rotulo: "Nome do funil" }]}
          valoresIniciais={{ nome: f.nome }}
          rotuloEnviar="Salvar nome"
          aoEnviar={(corpo) => renomear.mutateAsync({ id: f.id, corpo })}
        />
      </Bloco>
      <Bloco titulo="Etapas" descricao="Etapas marcadas como exemplo fictício vieram do seed; aprove ou ajuste antes do uso real.">
        <Etapas funil={f} />
      </Bloco>
      <Bloco titulo="Nova etapa">
        <FormularioEsquema
          esquema={corpoCriarEtapa}
          campos={[
            { nome: "nome", rotulo: "Nome", maximo: 80 },
            { nome: "categoriaBase", rotulo: "Categoria base", tipo: "selecao", opcoes: OPCOES.categoriaBase },
            { nome: "ordem", rotulo: "Ordem (opcional)", tipo: "numero", vazio: "omitir", maximo: 4 },
          ]}
          rotuloEnviar="Criar etapa"
          limparAoConcluir
          aoEnviar={(corpo) => acoes.criarEtapa.mutateAsync(corpo)}
        />
      </Bloco>
      {f.escopo === "PADRAO" ? null : (
        <Bloco titulo="Excluir funil">
          <ConfirmarExclusao
            alvo={confirmando ? f.nome : null}
            titulo="Excluir o funil?"
            aoConfirmar={() => void excluirFunil()}
            aoCancelar={() => setConfirmando(false)}
          />
          <div>
            <Button variant="destructive" onClick={() => setConfirmando(true)}>
              <Icone icone={Trash2Icon} size={16} />
              Excluir funil
            </Button>
          </div>
        </Bloco>
      )}
    </Pagina>
  );
}
