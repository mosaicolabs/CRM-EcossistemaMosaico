import { useState, type FormEvent } from "react";
import { BriefcaseIcon, UserPlusIcon } from "lucide-react";
import { analisar, corpoConvidarUsuario, type RespostaUsuario } from "@mosaico-crm/contracts";
import { BadgeEtapa, Button } from "@mosaico-crm/ui";
import { LIMITE_PAGINA, RECURSOS, useLista, useOpcoes } from "../../api/recursos";
import { useAlterarContasDoGestor, useConvidarUsuario } from "../../api/usuarios";
import { CampoSelecao, CampoTexto } from "../../componentes/campos";
import { EstadoDaConsulta, Pagina } from "../../componentes/pagina";
import { PainelFormulario } from "../../componentes/painel-formulario";
import { SelecaoMultipla } from "../../componentes/selecao-multipla";
import { TabelaDados, useTabelaNaUrl, type ColunaDados, type DefFiltro } from "../../componentes/tabela-dados";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";
import { OPCOES, ROTULOS } from "./rotulos";

const ROTULO_ESTADO: Record<RespostaUsuario["estado"], string> = { CONVIDADO: "Convidado", ATIVO: "Ativo", INATIVO: "Inativo" };

function Convidar({ contas, aoConcluir }: { contas: { valor: string; rotulo: string }[]; aoConcluir: () => void }) {
  const convidar = useConvidarUsuario();
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [perfil, setPerfil] = useState("");
  const [marcadas, setMarcadas] = useState<string[]>([]);
  const [erros, setErros] = useState<Record<string, string>>({});
  const { executar, erro, carregando } = useExecutar({ acao: "convidar o usuário", inline: true });

  async function enviar(e: FormEvent) {
    e.preventDefault();
    const corpo = {
      nome: nome.trim(),
      email: email.trim(),
      perfil,
      ...(perfil === "GESTOR_PARCEIRO" ? { contas: marcadas } : {}),
    };
    const novos: Record<string, string> = {};
    if (corpo.nome === "") novos.nome = "Preencha este campo.";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(corpo.email)) novos.email = "Informe um e-mail válido.";
    if (perfil === "") novos.perfil = "Preencha este campo.";
    if (Object.keys(novos).length === 0 && !analisar(corpoConvidarUsuario, corpo).ok) novos.nome = "Confira os dados.";
    setErros(novos);
    if (Object.keys(novos).length > 0) return;
    await executar(async () => {
      await convidar.mutateAsync(corpo);
      setNome("");
      setEmail("");
      setPerfil("");
      setMarcadas([]);
      aoConcluir();
    }, "Convite registrado.");
  }

  return (
    <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <div className="grid gap-4">
        <CampoTexto rotulo="Nome" required maxLength={120} value={nome} erro={erros.nome} onChange={(e) => setNome(e.target.value)} />
        <CampoTexto rotulo="E-mail" type="email" required maxLength={254} autoComplete="off" value={email} erro={erros.email} onChange={(e) => setEmail(e.target.value)} />
        <CampoSelecao rotulo="Perfil" required opcoes={OPCOES.perfil} opcaoVazia="Selecione…" value={perfil} erro={erros.perfil} onChange={(e) => setPerfil(e.target.value)} />
      </div>
      {perfil === "GESTOR_PARCEIRO" ? <SelecaoMultipla legenda="Contas da carteira" opcoes={contas} marcados={marcadas} aoMudar={setMarcadas} /> : null}
      <AlertaFormulario focar erro={erro} contexto={{ rotuloCampo: { nome: "Nome", email: "E-mail", perfil: "Perfil", contas: "Contas da carteira" } }} />
      <div>
        <Button type="submit" carregando={carregando}>
          {carregando ? "Enviando…" : "Convidar"}
        </Button>
      </div>
    </form>
  );
}

function CarteiraDoGestor({ usuario, contas, aoFechar }: { usuario: RespostaUsuario; contas: { valor: string; rotulo: string }[]; aoFechar: () => void }) {
  const alterar = useAlterarContasDoGestor();
  const [marcadas, setMarcadas] = useState<string[]>(usuario.contas);
  const { executar, erro, carregando } = useExecutar({ acao: "salvar a carteira", inline: true });
  return (
    <form
      noValidate
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        // Carteira antiga com conta que não é de parceiro: sai ao salvar (a lista já carregou).
        const validas = contas.length > 0 ? marcadas.filter((m) => contas.some((c) => c.valor === m)) : marcadas;
        void executar(async () => {
          await alterar.mutateAsync({ id: usuario.id, contas: validas });
          aoFechar();
        }, "Carteira atualizada.");
      }}
    >
      <SelecaoMultipla legenda="Contas da carteira" opcoes={contas} marcados={marcadas} aoMudar={setMarcadas} />
      <p className="text-sm text-muted-foreground">A carteira aceita só contas de parceiro. Sem nenhuma conta, o gestor não vê filas, leads nem painel.</p>
      <AlertaFormulario focar erro={erro} contexto={{ rotuloCampo: { contas: "Contas da carteira" } }} />
      <div>
        <Button type="submit" carregando={carregando}>
          {carregando ? "Salvando…" : "Salvar contas"}
        </Button>
      </div>
    </form>
  );
}

const DESCRICAO_CONVITE = "O acesso é só por convite. O convite chega por e-mail; o perfil e as contas valem a partir do primeiro login.";
const SEM_FILTROS: readonly DefFiltro[] = [];

/** Usuários internos: convite e a carteira de contas do gestor de parceiro (D7). */
export function Usuarios() {
  const { pagina, definirPagina } = useTabelaNaUrl(SEM_FILTROS);
  const lista = useLista(RECURSOS.usuarios, (pagina - 1) * LIMITE_PAGINA);
  // A carteira do gestor de parceiro só aceita contas de PARCEIRO (a conta interna da Mosaico daria
  // acesso aos leads de afiliados e de empresas); a API recusa as outras.
  const contas = useOpcoes(RECURSOS.contas, (c) => c.nome, true, (c) => c.tipo === "PARCEIRO");
  const [convidando, setConvidando] = useState(false);
  const [editando, setEditando] = useState<RespostaUsuario | null>(null);
  const colunas: ColunaDados<RespostaUsuario>[] = [
    { id: "nome", cabecalho: "Nome", texto: (u) => u.nome, truncar: true },
    { id: "email", cabecalho: "E-mail", texto: (u) => u.email, truncar: true },
    { id: "perfil", cabecalho: "Perfil", texto: (u) => ROTULOS.perfil[u.perfil] },
    {
      id: "estado",
      cabecalho: "Estado",
      celula: (u) => (
        <BadgeEtapa tom={u.estado === "ATIVO" ? "sucesso" : u.estado === "CONVIDADO" ? "info" : "neutro"}>{ROTULO_ESTADO[u.estado]}</BadgeEtapa>
      ),
    },
    {
      id: "contas",
      cabecalho: "Contas da carteira",
      texto: (u) => (u.perfil === "GESTOR_PARCEIRO" ? (u.contas.length === 0 ? "Nenhuma" : u.contas.map((c) => contas.nomeDe(c)).join(", ")) : "—"),
      truncar: true,
    },
  ];
  return (
    <Pagina titulo="Usuários" descricao="Quem acessa o CRM e com qual perfil. O gestor de parceiro vê só as contas da carteira dele.">
      {EstadoDaConsulta({ consulta: lista, rotulo: "os usuários" }) ?? (
        <TabelaDados<RespostaUsuario>
          rotulo="Usuários"
          colunas={colunas}
          dados={lista.data?.itens ?? []}
          idDe={(u) => u.id}
          total={lista.data?.total ?? 0}
          pagina={pagina}
          limite={LIMITE_PAGINA}
          aoMudarPagina={definirPagina}
          acaoPrincipal={
            <Button onClick={() => setConvidando(true)}>
              <UserPlusIcon aria-hidden="true" />
              Convidar usuário
            </Button>
          }
          rotuloLinha={(u) => u.nome}
          acoesLinha={(u) =>
            u.perfil === "GESTOR_PARCEIRO" && u.estado !== "INATIVO" ? [{ rotulo: "Contas da carteira", icone: BriefcaseIcon, aoSelecionar: () => setEditando(u) }] : []
          }
          vazio={{ titulo: "Nenhum usuário cadastrado.", descricao: DESCRICAO_CONVITE }}
        />
      )}
      <PainelFormulario aberto={convidando} aoMudarAberto={setConvidando} titulo="Convidar usuário" descricao={DESCRICAO_CONVITE}>
        <Convidar contas={contas.opcoes} aoConcluir={() => setConvidando(false)} />
      </PainelFormulario>
      <PainelFormulario
        aberto={editando !== null}
        aoMudarAberto={(aberto) => {
          if (!aberto) setEditando(null);
        }}
        titulo={editando ? `Contas de ${editando.nome}` : "Contas"}
      >
        {editando ? <CarteiraDoGestor key={editando.id} usuario={editando} contas={contas.opcoes} aoFechar={() => setEditando(null)} /> : null}
      </PainelFormulario>
    </Pagina>
  );
}
