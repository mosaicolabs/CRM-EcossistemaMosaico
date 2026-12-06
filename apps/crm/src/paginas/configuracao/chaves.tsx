import { useState } from "react";
import { PlayIcon, StopIcon } from "@phosphor-icons/react";
import { corpoAlterarChave, corpoCriarChave, type RespostaChave } from "@mosaico-crm/contracts";
import { BadgeEtapa, Botao, Icone } from "@mosaico-crm/ui";
import { RECURSOS, useAcaoChave, useOpcoes } from "../../api/recursos";
import { AlertaErro } from "../../componentes/erro-legivel";
import { PaginaCatalogo } from "./pagina-catalogo";
import { ROTULOS } from "./rotulos";

export function Chaves() {
  const ofertas = useOpcoes(RECURSOS.ofertas, (o) => o.nome);
  const campanhas = useOpcoes(RECURSOS.campanhas, (c) => c.nome);
  const nichos = useOpcoes(RECURSOS.nichos, (n) => n.nome);
  const filas = useOpcoes(RECURSOS.filas, (f) => (f.jornada ? `${f.nome} (${ROTULOS.jornada[f.jornada]})` : f.nome));
  const ativar = useAcaoChave("ativar");
  const desativar = useAcaoChave("desativar");
  const [falha, setFalha] = useState<{ chave: string; erro: unknown } | null>(null);

  async function executar(acao: typeof ativar, chave: RespostaChave) {
    setFalha(null);
    try {
      await acao.mutateAsync(chave.id);
    } catch (erro) {
      setFalha({ chave: chave.rotulo, erro });
    }
  }

  const fila = { nome: "filaId", rotulo: "Fila", tipo: "selecao", opcoes: filas.opcoes, opcaoVazia: "Nenhuma (chave fica inativa)" } as const;
  return (
    <PaginaCatalogo<RespostaChave>
      titulo="Chaves de formulário"
      descricao="Cada formulário envia uma chave: ela diz a oferta, a jornada e a fila do lead. A chave nasce inativa e só ativa com uma fila que tenha responsável."
      nomeItem="chave"
      tituloCriar="Nova chave"
      recurso={RECURSOS.chaves}
      rotuloDe={(c) => c.rotulo}
      avisos={falha ? <AlertaErro focar erro={falha.erro} prefixo={`Chave "${falha.chave}":`} /> : null}
      colunas={[
        { cabecalho: "Rótulo", valor: (c) => c.rotulo },
        { cabecalho: "Valor", valor: (c) => <code className="text-xs">{c.valor}</code> },
        { cabecalho: "Oferta", valor: (c) => ofertas.nomeDe(c.ofertaId) },
        { cabecalho: "Jornada", valor: (c) => ROTULOS.jornada[c.jornada] },
        { cabecalho: "Fila", valor: (c) => filas.nomeDe(c.filaId) },
        {
          cabecalho: "Estado",
          valor: (c) => <BadgeEtapa tom={c.estado === "ATIVA" ? "sucesso" : "neutro"}>{c.estado === "ATIVA" ? "Ativa" : "Inativa"}</BadgeEtapa>,
        },
      ]}
      acoesExtras={(c) =>
        c.estado === "ATIVA" ? (
          <Botao variante="secundario" tamanho="sm" aria-label={`Desativar ${c.rotulo}`} onClick={() => void executar(desativar, c)}>
            <Icone icone={StopIcon} size={16} />
            Desativar
          </Botao>
        ) : (
          <Botao variante="secundario" tamanho="sm" aria-label={`Ativar ${c.rotulo}`} onClick={() => void executar(ativar, c)}>
            <Icone icone={PlayIcon} size={16} />
            Ativar
          </Botao>
        )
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
