import { useState, type FormEvent } from "react";
import { PlusIcon, TrashIcon } from "@phosphor-icons/react";
import { analisar, corpoDefinirHorario, LIMITE_INTERVALOS_API, type IntervaloApi } from "@mosaico-crm/contracts";
import { Botao, CampoSelecao, CampoTexto, Icone } from "@mosaico-crm/ui";
import { AlertaErro } from "../../componentes/erro-legivel";

export const DIAS = ["Domingo", "Segunda", "Terça", "Quarta", "Quinta", "Sexta", "Sábado"] as const;
const OPCOES_DIA = DIAS.map((rotulo, dia) => ({ valor: String(dia), rotulo }));

type Linha = { dia: string; inicio: string; fim: string };

/**
 * Editor da grade semanal (fuso America/Sao_Paulo): intervalos com dia, início (incluído) e fim
 * (excluído, pode ser 24:00). Sem valor de fábrica (D4): começa vazio até o CEO definir.
 */
export function GradeHorario({
  inicial,
  aoSalvar,
}: {
  inicial: readonly IntervaloApi[] | null;
  aoSalvar: (corpo: { intervalos: IntervaloApi[] }) => Promise<unknown>;
}) {
  const [linhas, setLinhas] = useState<Linha[]>(() => (inicial ?? []).map((i) => ({ dia: String(i.dia), inicio: i.inicio, fim: i.fim })));
  const [erro, setErro] = useState<string | null>(null);
  const [erroApi, setErroApi] = useState<unknown>(null);
  const [salvando, setSalvando] = useState(false);
  const [salvo, setSalvo] = useState(false);

  const mudar = (indice: number, campo: keyof Linha, valor: string) => {
    setSalvo(false);
    setLinhas((atual) => atual.map((l, i) => (i === indice ? { ...l, [campo]: valor } : l)));
  };

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setErroApi(null);
    const corpo = { intervalos: linhas.map((l) => ({ dia: Number(l.dia), inicio: l.inicio.trim(), fim: l.fim.trim() })) };
    const r = analisar(corpoDefinirHorario, corpo);
    if (!r.ok) {
      setErro(
        linhas.length === 0
          ? "Inclua ao menos um intervalo."
          : "Confira os horários: use HH:MM (ex.: 08:00), com o fim depois do início; 24:00 vale como fim do dia.",
      );
      return;
    }
    setSalvando(true);
    try {
      await aoSalvar(corpo);
      setSalvo(true);
    } catch (falha) {
      setErroApi(falha);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <form noValidate onSubmit={(e) => void salvar(e)} className="flex flex-col gap-4">
      {linhas.length === 0 ? <p className="text-sm text-texto-suave">Nenhum horário definido.</p> : null}
      <ul className="flex flex-col gap-3">
        {linhas.map((l, i) => (
          <li key={i} className="flex flex-wrap items-end gap-3">
            <CampoSelecao rotulo={`Dia do intervalo ${i + 1}`} opcoes={OPCOES_DIA} value={l.dia} onChange={(e) => mudar(i, "dia", e.target.value)} className="w-40" />
            <CampoTexto rotulo={`Início do intervalo ${i + 1}`} placeholder="08:00" inputMode="numeric" maxLength={5} value={l.inicio} onChange={(e) => mudar(i, "inicio", e.target.value)} className="w-36" />
            <CampoTexto rotulo={`Fim do intervalo ${i + 1}`} placeholder="18:00" inputMode="numeric" maxLength={5} value={l.fim} onChange={(e) => mudar(i, "fim", e.target.value)} className="w-36" />
            <Botao variante="ghost" tamanho="sm" aria-label={`Remover intervalo ${i + 1}`} onClick={() => setLinhas((atual) => atual.filter((_, j) => j !== i))}>
              <Icone icone={TrashIcon} size={16} />
              Remover
            </Botao>
          </li>
        ))}
      </ul>
      {erro ? (
        <p role="alert" className="text-sm font-medium text-erro">
          {erro}
        </p>
      ) : null}
      <AlertaErro erro={erroApi} />
      <div className="flex flex-wrap items-center gap-3">
        <Botao
          variante="secundario"
          tamanho="sm"
          disabled={linhas.length >= LIMITE_INTERVALOS_API}
          onClick={() => setLinhas((atual) => [...atual, { dia: "1", inicio: "", fim: "" }])}
        >
          <Icone icone={PlusIcon} size={16} />
          Adicionar intervalo
        </Botao>
        <Botao type="submit" tamanho="sm" disabled={salvando}>
          {salvando ? "Salvando…" : "Salvar horário"}
        </Botao>
        {salvo ? (
          <span role="status" className="text-sm text-sucesso">
            Horário salvo.
          </span>
        ) : null}
      </div>
    </form>
  );
}
