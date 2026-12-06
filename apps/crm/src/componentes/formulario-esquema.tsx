import { useState, type FormEvent } from "react";
import { analisar } from "@mosaico-crm/contracts";
import { Botao, CampoSelecao, CampoTexto, avisar, type OpcaoSelecao } from "@mosaico-crm/ui";
import { ErroApi } from "../api/cliente";
import { AlertaFormulario } from "../erros/alerta-formulario";

/** Um campo do formulário. Valor sempre texto; `vazio` diz o que mandar quando fica em branco. */
export interface DefCampo {
  nome: string;
  rotulo: string;
  /** `numero`: o texto vira número no corpo (ex.: ordem da etapa). */
  tipo?: "texto" | "numero" | "selecao";
  opcoes?: readonly OpcaoSelecao[];
  /** Texto da primeira opção vazia do seletor. */
  opcaoVazia?: string;
  ajuda?: string;
  /** Em branco: `obrigatorio` (erro), `omitir` (campo fora do corpo) ou `nulo` (manda `null`). */
  vazio?: "obrigatorio" | "omitir" | "nulo";
  maximo?: number;
}

type EsquemaContrato = Parameters<typeof analisar>[0];

export interface FormularioEsquemaProps {
  campos: readonly DefCampo[];
  /** Esquema Zod do `packages/contracts`: o mesmo que a API usa para validar o corpo. */
  esquema: EsquemaContrato;
  valoresIniciais?: Record<string, string>;
  rotuloEnviar: string;
  aoEnviar: (corpo: Record<string, unknown>) => Promise<unknown>;
  /** Limpa os campos depois de enviar com sucesso (formulário de criação). */
  limparAoConcluir?: boolean;
  /** Texto do toast de sucesso (caixa de frase, sem dado pessoal). Padrão: "Salvo." */
  sucesso?: string;
  /** Uma coluna só (painel lateral). */
  compacto?: boolean;
}

/** Formulário validado pelo contrato antes de enviar; o servidor revalida tudo. */
export function FormularioEsquema({ campos, esquema, valoresIniciais = {}, rotuloEnviar, aoEnviar, limparAoConcluir, compacto, sucesso = "Salvo." }: FormularioEsquemaProps) {
  const inicial = () => Object.fromEntries(campos.map((c) => [c.nome, valoresIniciais[c.nome] ?? ""]));
  const [valores, setValores] = useState<Record<string, string>>(inicial);
  const [errosCampo, setErrosCampo] = useState<Record<string, string>>({});
  const [erroGeral, setErroGeral] = useState<unknown>(null);
  const [enviando, setEnviando] = useState(false);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    setErroGeral(null);
    const corpo: Record<string, unknown> = {};
    const erros: Record<string, string> = {};
    for (const c of campos) {
      const valor = (valores[c.nome] ?? "").trim();
      if (valor !== "") corpo[c.nome] = c.tipo === "numero" ? Number(valor) : valor;
      else if ((c.vazio ?? "obrigatorio") === "obrigatorio") erros[c.nome] = "Preencha este campo.";
      else if (c.vazio === "nulo") corpo[c.nome] = null;
    }
    if (Object.keys(erros).length === 0) {
      const r = analisar(esquema, corpo);
      if (!r.ok) erros[r.erro.detalhes.campo] = "Valor inválido.";
    }
    setErrosCampo(erros);
    if (Object.keys(erros).length > 0) return;

    setEnviando(true);
    try {
      await aoEnviar(corpo);
      avisar.sucesso(sucesso, { id: "formulario-salvo" });
      if (limparAoConcluir) setValores(inicial());
    } catch (erro) {
      if (erro instanceof ErroApi && erro.codigo === "VALIDACAO" && erro.campo && campos.some((c) => c.nome === erro.campo)) {
        setErrosCampo({ [erro.campo]: "Valor recusado pelo servidor." });
      } else {
        setErroGeral(erro);
      }
    } finally {
      setEnviando(false);
    }
  }

  return (
    <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-4">
      <div className={compacto ? "grid gap-4" : "grid gap-4 sm:grid-cols-2 lg:grid-cols-3"}>
        {campos.map((c) => {
          const comum = {
            rotulo: c.rotulo,
            name: c.nome,
            value: valores[c.nome] ?? "",
            erro: errosCampo[c.nome],
            ...(c.ajuda ? { ajuda: c.ajuda } : {}),
            required: (c.vazio ?? "obrigatorio") === "obrigatorio",
          };
          return c.tipo === "selecao" ? (
            <CampoSelecao
              key={c.nome}
              {...comum}
              opcoes={c.opcoes ?? []}
              opcaoVazia={c.opcaoVazia ?? "Selecione…"}
              onChange={(e) => setValores((v) => ({ ...v, [c.nome]: e.target.value }))}
            />
          ) : (
            <CampoTexto
              key={c.nome}
              {...comum}
              maxLength={c.maximo ?? 120}
              {...(c.tipo === "numero" ? { inputMode: "numeric" as const } : {})}
              onChange={(e) => setValores((v) => ({ ...v, [c.nome]: e.target.value }))}
            />
          );
        })}
      </div>
      <AlertaFormulario erro={erroGeral} contexto={{ rotuloCampo: Object.fromEntries(campos.map((c) => [c.nome, c.rotulo])) }} />
      <div>
        <Botao type="submit" disabled={enviando}>
          {enviando ? "Salvando…" : rotuloEnviar}
        </Botao>
      </div>
    </form>
  );
}
