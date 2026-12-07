import { useState, type ReactNode } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Button } from "@mosaico-crm/ui";
import { LIMITE_PAGINA, useAlterar, useCriar, useLista, useRemover, type Recurso } from "../../api/recursos";
import { FormularioEsquema, type DefCampo, type FormularioEsquemaProps } from "../../componentes/formulario-esquema";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { TabelaDados, useTabelaNaUrl, type AcaoLinha, type ColunaDados, type DefFiltro } from "../../componentes/tabela-dados";
import { ConfirmarExclusao } from "../../erros/confirmar-exclusao";
import { useExecutar } from "../../erros/executar";

/** Coluna de uma tela do catálogo (ver `ColunaDados`). */
export type Coluna<T> = ColunaDados<T>;

export interface PaginaCatalogoProps<T extends { id: string }> {
  titulo: string;
  descricao: string;
  /** Singular, minúsculo: "conta", "oferta"… */
  nomeItem: string;
  /** Título do painel de criação e do botão principal ("Nova conta", "Novo nicho"). */
  tituloCriar: string;
  recurso: Recurso<T>;
  colunas: readonly Coluna<T>[];
  /** Texto que identifica o item nos rótulos ("Ações de Conta X", "Editar Conta X"). */
  rotuloDe: (item: T) => string;
  criar: { campos: readonly DefCampo[]; esquema: FormularioEsquemaProps["esquema"] };
  alterar: { campos: (item: T) => readonly DefCampo[]; esquema: FormularioEsquemaProps["esquema"]; valores: (item: T) => Record<string, string> };
  /** Filtros que a API do recurso aceita (ids e valores fixos); ficam na URL. */
  filtros?: readonly DefFiltro[];
  /** Ações a mais no menu da linha (ex.: ativar a chave), antes de Editar. */
  acoesExtras?: (item: T) => readonly AcaoLinha[];
  /** Conteúdo acima da tabela. */
  avisos?: ReactNode;
  /** Bloco extra no painel de edição, abaixo do formulário (ex.: o portal de uma conta de parceiro). */
  complemento?: (item: T) => ReactNode;
}

const SEM_FILTROS: readonly DefFiltro[] = [];

/** Tela padrão de um recurso do catálogo: listar (paginado no servidor, com filtros), criar e editar em painel, excluir com confirmação. */
export function PaginaCatalogo<T extends { id: string }>(p: PaginaCatalogoProps<T>) {
  const { filtros, pagina, definirPagina } = useTabelaNaUrl(p.filtros ?? SEM_FILTROS);
  const lista = useLista(p.recurso, (pagina - 1) * LIMITE_PAGINA, LIMITE_PAGINA, true, filtros.valores);
  const criar = useCriar(p.recurso);
  const alterar = useAlterar(p.recurso);
  const remover = useRemover(p.recurso);
  const [criando, setCriando] = useState(false);
  const [editando, setEditando] = useState<T | null>(null);
  const [aExcluir, setAExcluir] = useState<T | null>(null);
  const exclusao = useExecutar({ acao: `excluir ${p.nomeItem}` });

  async function confirmarExclusao() {
    const item = aExcluir;
    setAExcluir(null);
    if (item === null) return;
    await exclusao.executar(() => remover.mutateAsync(item.id), `${p.nomeItem.charAt(0).toUpperCase()}${p.nomeItem.slice(1)} excluído.`);
  }

  const acaoPrincipal = (
    <Button onClick={() => setCriando(true)}>
      <PlusIcon aria-hidden="true" />
      {p.tituloCriar}
    </Button>
  );

  return (
    <Pagina titulo={p.titulo} descricao={p.descricao}>
      {p.avisos}
      <ConfirmarExclusao
        alvo={aExcluir ? p.rotuloDe(aExcluir) : null}
        titulo={`Excluir ${p.nomeItem}?`}
        aoConfirmar={() => void confirmarExclusao()}
        aoCancelar={() => setAExcluir(null)}
      />
      {EstadoDaConsulta({ consulta: lista, rotulo: p.titulo.toLowerCase() }) ?? (
        <TabelaDados<T>
          rotulo={p.titulo}
          colunas={p.colunas}
          dados={lista.data?.itens ?? []}
          idDe={(i) => i.id}
          total={lista.data?.total ?? 0}
          pagina={pagina}
          limite={LIMITE_PAGINA}
          aoMudarPagina={definirPagina}
          filtros={filtros}
          acaoPrincipal={acaoPrincipal}
          rotuloLinha={p.rotuloDe}
          acoesLinha={(item) => [
            ...(p.acoesExtras?.(item) ?? []),
            { rotulo: "Editar", icone: PencilIcon, aoSelecionar: () => setEditando(item) },
            { rotulo: "Excluir", icone: Trash2Icon, destrutiva: true, aoSelecionar: () => setAExcluir(item) },
          ]}
          vazio={{ titulo: `Nenhum registro em ${p.titulo.toLowerCase()}.`, descricao: `Crie o primeiro registro com "${p.tituloCriar}".` }}
        />
      )}

      <PainelFormulario aberto={criando} aoMudarAberto={setCriando} titulo={p.tituloCriar}>
        <FormularioEsquema
          compacto
          campos={p.criar.campos}
          esquema={p.criar.esquema}
          rotuloEnviar="Criar"
          aoEnviar={async (corpo) => {
            await criar.mutateAsync(corpo);
            setCriando(false);
          }}
        />
      </PainelFormulario>

      <PainelFormulario
        aberto={editando !== null}
        aoMudarAberto={(aberto) => {
          if (!aberto) setEditando(null);
        }}
        titulo={editando ? `Editar ${p.rotuloDe(editando)}` : "Editar"}
      >
        {editando ? (
          <>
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
            {p.complemento?.(editando)}
          </>
        ) : null}
      </PainelFormulario>
    </Pagina>
  );
}
