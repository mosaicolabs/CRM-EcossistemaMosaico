import { useState, type ReactNode } from "react";
import { PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react";
import {
  Botao,
  EstadoVazio,
  Icone,
  PainelLateral,
  Tabela,
  TabelaCabecalho,
  TabelaCabecalhoCelula,
  TabelaCelula,
  TabelaCorpo,
  TabelaLegenda,
  TabelaLinha,
} from "@mosaico-crm/ui";
import { LIMITE_PAGINA, useAlterar, useCriar, useLista, useRemover, type Recurso } from "../../api/recursos";
import { AlertaErro } from "../../componentes/erro-legivel";
import { FormularioEsquema, type DefCampo, type FormularioEsquemaProps } from "../../componentes/formulario-esquema";
import { Bloco, EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { Paginacao } from "../../componentes/paginacao";

export interface Coluna<T> {
  cabecalho: string;
  valor: (item: T) => ReactNode;
}

export interface PaginaCatalogoProps<T extends { id: string }> {
  titulo: string;
  descricao: string;
  /** Singular, minúsculo: "conta", "oferta"… */
  nomeItem: string;
  /** Título do formulário de criação ("Nova conta", "Novo nicho"). */
  tituloCriar: string;
  recurso: Recurso<T>;
  colunas: readonly Coluna<T>[];
  /** Texto que identifica o item nos rótulos dos botões ("Editar Conta X"). */
  rotuloDe: (item: T) => string;
  criar: { campos: readonly DefCampo[]; esquema: FormularioEsquemaProps["esquema"] };
  alterar: { campos: (item: T) => readonly DefCampo[]; esquema: FormularioEsquemaProps["esquema"]; valores: (item: T) => Record<string, string> };
  /** Ações a mais por linha (ex.: ativar a chave). */
  acoesExtras?: (item: T) => ReactNode;
  /** Conteúdo acima da tabela (ex.: o erro de uma ação de linha). */
  avisos?: ReactNode;
}

/** Tela padrão de um recurso do catálogo: criar, listar (paginado no servidor), editar e excluir. */
export function PaginaCatalogo<T extends { id: string }>(p: PaginaCatalogoProps<T>) {
  const [deslocamento, setDeslocamento] = useState(0);
  const lista = useLista(p.recurso, deslocamento);
  const criar = useCriar(p.recurso);
  const alterar = useAlterar(p.recurso);
  const remover = useRemover(p.recurso);
  const [editando, setEditando] = useState<T | null>(null);
  const [erroExclusao, setErroExclusao] = useState<unknown>(null);

  async function excluir(item: T) {
    setErroExclusao(null);
    if (!window.confirm(`Excluir ${p.nomeItem} "${p.rotuloDe(item)}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await remover.mutateAsync(item.id);
    } catch (erro) {
      setErroExclusao(erro);
    }
  }

  return (
    <Pagina titulo={p.titulo} descricao={p.descricao}>
      <Bloco titulo={p.tituloCriar}>
        <FormularioEsquema
          campos={p.criar.campos}
          esquema={p.criar.esquema}
          rotuloEnviar="Criar"
          limparAoConcluir
          aoEnviar={(corpo) => criar.mutateAsync(corpo)}
        />
      </Bloco>

      {p.avisos}
      <AlertaErro focar erro={erroExclusao} prefixo="Não foi possível excluir." />
      {EstadoDaConsulta({ consulta: lista, rotulo: p.titulo.toLowerCase() }) ??
        (lista.data && lista.data.itens.length === 0 ? (
          <EstadoVazio titulo={`Nenhum registro em ${p.titulo.toLowerCase()}.`} descricao="Use o formulário acima para criar o primeiro." />
        ) : (
          <div className="flex flex-col gap-3">
            <Tabela>
              <TabelaLegenda>{p.titulo}</TabelaLegenda>
              <TabelaCabecalho>
                <TabelaLinha>
                  {p.colunas.map((c) => (
                    <TabelaCabecalhoCelula key={c.cabecalho}>{c.cabecalho}</TabelaCabecalhoCelula>
                  ))}
                  <TabelaCabecalhoCelula>
                    <span className="sr-only">Ações</span>
                  </TabelaCabecalhoCelula>
                </TabelaLinha>
              </TabelaCabecalho>
              <TabelaCorpo>
                {lista.data?.itens.map((item) => (
                  <TabelaLinha key={item.id}>
                    {p.colunas.map((c) => (
                      <TabelaCelula key={c.cabecalho}>{c.valor(item)}</TabelaCelula>
                    ))}
                    <TabelaCelula>
                      <div className="flex flex-wrap justify-end gap-2">
                        {p.acoesExtras?.(item)}
                        <Botao variante="ghost" tamanho="sm" aria-label={`Editar ${p.rotuloDe(item)}`} onClick={() => setEditando(item)}>
                          <Icone icone={PencilSimpleIcon} size={16} />
                          Editar
                        </Botao>
                        <Botao variante="ghost" tamanho="sm" aria-label={`Excluir ${p.rotuloDe(item)}`} onClick={() => void excluir(item)}>
                          <Icone icone={TrashIcon} size={16} />
                          Excluir
                        </Botao>
                      </div>
                    </TabelaCelula>
                  </TabelaLinha>
                ))}
              </TabelaCorpo>
            </Tabela>
            {lista.data ? (
              <Paginacao total={lista.data.total} limite={LIMITE_PAGINA} deslocamento={deslocamento} aoMudar={setDeslocamento} />
            ) : null}
          </div>
        ))}

      <PainelLateral
        aberto={editando !== null}
        aoMudarAberto={(aberto) => {
          if (!aberto) setEditando(null);
        }}
        titulo={editando ? `Editar ${p.rotuloDe(editando)}` : "Editar"}
      >
        {editando ? (
          <FormularioEsquema
            key={editando.id}
            compacto
            campos={p.alterar.campos(editando)}
            esquema={p.alterar.esquema}
            valoresIniciais={p.alterar.valores(editando)}
            rotuloEnviar="Salvar"
            aoEnviar={async (corpo) => {
              await alterar.mutateAsync({ id: editando.id, corpo });
              setEditando(null);
            }}
          />
        ) : null}
      </PainelLateral>
    </Pagina>
  );
}
