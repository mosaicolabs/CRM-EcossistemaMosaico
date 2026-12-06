import { PlayIcon, SquareIcon } from "lucide-react";
import { corpoAlterarChave, corpoCriarChave, type RespostaChave } from "@mosaico-crm/contracts";
import { BadgeEtapa } from "@mosaico-crm/ui";
import { RECURSOS, useAcaoChave, useOpcoes } from "../../api/recursos";
import { useExecutar } from "../../erros/executar";
import { PaginaCatalogo } from "./pagina-catalogo";
import { ROTULOS } from "./rotulos";

const ESTADOS = [
  { valor: "ATIVA", rotulo: "Ativa" },
  { valor: "INATIVA", rotulo: "Inativa" },
];

export function Chaves() {
  const ofertas = useOpcoes(RECURSOS.ofertas, (o) => o.nome);
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  const nichos = useOpcoes(RECURSOS.nichos, (n) => n.nome);
  const filas = useOpcoes(RECURSOS.filas, (f) => (f.jornada ? `${f.nome} (${ROTULOS.jornada[f.jornada]})` : f.nome));
  const ativar = useAcaoChave("ativar");
  const desativar = useAcaoChave("desativar");
  const ativando = useExecutar({ acao: "ativar a chave" });
  const desativando = useExecutar({ acao: "desativar a chave" });

  const fila = { nome: "filaId", rotulo: "Fila", tipo: "selecao", opcoes: filas.opcoes, opcaoVazia: "Nenhuma (chave fica inativa)" } as const;
  return (
    <PaginaCatalogo<RespostaChave>
      titulo="Chaves de formulário"
      descricao="Cada formulário envia uma chave: ela diz a oferta, a jornada e a fila do lead. A chave nasce inativa e só ativa com uma fila que tenha responsável."
      nomeItem="chave"
      tituloCriar="Nova chave"
      recurso={RECURSOS.chaves}
      rotuloDe={(c) => c.rotulo}
      colunas={[
        { id: "rotulo", cabecalho: "Rótulo", texto: (c) => c.rotulo, truncar: true },
        { id: "valor", cabecalho: "Valor", texto: (c) => c.valor, codigo: true },
        { id: "oferta", cabecalho: "Oferta", texto: (c) => ofertas.nomeDe(c.ofertaId), truncar: true },
        { id: "jornada", cabecalho: "Jornada", texto: (c) => ROTULOS.jornada[c.jornada] },
        { id: "fila", cabecalho: "Fila", texto: (c) => filas.nomeDe(c.filaId), truncar: true },
        {
          id: "estado",
          cabecalho: "Estado",
          celula: (c) => <BadgeEtapa tom={c.estado === "ATIVA" ? "sucesso" : "neutro"}>{c.estado === "ATIVA" ? "Ativa" : "Inativa"}</BadgeEtapa>,
        },
      ]}
      filtros={[
        { chave: "ofertaId", rotulo: "Oferta", tipo: "id", opcoes: ofertas.opcoes },
        { chave: "estado", rotulo: "Estado", tipo: "opcao", opcoes: ESTADOS },
      ]}
      acoesExtras={(c) =>
        c.estado === "ATIVA"
          ? [{ rotulo: "Desativar", icone: SquareIcon, aoSelecionar: () => void desativando.executar(() => desativar.mutateAsync(c.id), "Chave desativada.") }]
          : [{ rotulo: "Ativar", icone: PlayIcon, aoSelecionar: () => void ativando.executar(() => ativar.mutateAsync(c.id), "Chave ativada.") }]
      }
      criar={{
        esquema: corpoCriarChave,
        campos: [
          { nome: "rotulo", rotulo: "Rótulo" },
          { nome: "ofertaId", rotulo: "Oferta", tipo: "selecao", opcoes: ofertas.opcoes },
          { nome: "campanhaId", rotulo: "Campanha", tipo: "selecao", opcoes: campanhas.opcoes, opcaoVazia: "Nenhuma", vazio: "omitir" },
          { nome: "nichoId", rotulo: "Nicho", tipo: "selecao", opcoes: nichos.opcoes, opcaoVazia: "Nenhum", vazio: "omitir" },
          { ...fila, vazio: "omitir" },
        ],
      }}
      alterar={{
        esquema: corpoAlterarChave,
        campos: () => [{ nome: "rotulo", rotulo: "Rótulo" }, { ...fila, vazio: "nulo", ajuda: "Para trocar a fila de uma chave ativa, desative-a antes." }],
        valores: (c) => ({ rotulo: c.rotulo, filaId: c.filaId ?? "" }),
      }}
    />
  );
}
