import { useState, type FormEvent } from "react";
import { ORIGENS_AFILIADO, PAGAMENTOS_AFILIADO, SEGMENTOS_AFILIADO, VENDAS_AFILIADO, type RespostaRegraNota } from "@mosaico-crm/contracts";
import { Button, Input, Label, Table, TableBody, TableCell, TableHead, TableHeader, TableRow, Badge } from "@mosaico-crm/ui";
import { useHistoricoRegrasNota, usePublicarRegraNota, useRegraNotaAtiva } from "../../api/afiliados";
import { formatarDataHora } from "../../componentes/formato";
import { EstadoDaConsulta, Pagina, Bloco } from "../../componentes/pagina";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { useExecutar } from "../../erros/executar";
import { texto } from "../afiliados/rotulos";

/** Grupos do formulário: os campos fechados da nota, com os mesmos valores do formulário de afiliado. */
const GRUPOS = [
  {
    campo: "vendas",
    titulo: "Experiência com vendas",
    opcoes: VENDAS_AFILIADO.map((v) => ({ valor: v, rotulo: texto("vendas", v) })),
  },
  {
    campo: "segmentos",
    titulo: "Segmento",
    opcoes: SEGMENTOS_AFILIADO.map((v) => ({ valor: v, rotulo: texto("segmento", v) })),
  },
  {
    campo: "pagamento",
    titulo: "Pagamento",
    opcoes: PAGAMENTOS_AFILIADO.map((v) => ({ valor: v, rotulo: texto("pagamento", v) })),
  },
  {
    campo: "comoConheceu",
    titulo: "Como conheceu",
    opcoes: ORIGENS_AFILIADO.map((v) => ({ valor: v, rotulo: texto("origem", v) })),
  },
] as const;

const ROTULO_BONUS = "Bônus para quem clicou em Quero indicar";

/**
 * Regra da nota (plano 005, Tarefa E; D7). Publicar cria uma versão NOVA: a vigente e as anteriores
 * não são editadas. Campo vazio não tem pontos (fica fora da regra). Pontos são inteiros de 0 a 100.
 */
export function RegraNota() {
  const ativa = useRegraNotaAtiva();
  const historico = useHistoricoRegrasNota();
  const estado = EstadoDaConsulta({ consulta: ativa, rotulo: "a regra da nota" }) ?? EstadoDaConsulta({ consulta: historico, rotulo: "o histórico da regra" });

  return (
    <Pagina
      titulo="Regra da nota"
      descricao="A nota é apoio, não decide. Pontos por resposta dos campos fechados do formulário. Cada publicação cria uma versão nova."
    >
      {estado ?? (
        <>
          {ativa.data === null ? (
            <p className="text-sm text-texto">Nenhuma regra ativa. A nota fica [PENDENTE] nas avaliações até você publicar uma versão.</p>
          ) : (
            <p className="text-sm text-texto">Versão vigente: {ativa.data?.versao}.</p>
          )}
          <FormularioRegra key={ativa.data?.id ?? "sem-regra"} regra={ativa.data ?? null} />
          <Bloco titulo="Versões">
            {historico.data && historico.data.itens.length > 0 ? (
              <Table aria-label="Versões da regra">
                <TableHeader>
                  <TableRow>
                    <TableHead>Versão</TableHead>
                    <TableHead>Situação</TableHead>
                    <TableHead>Publicada em</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {historico.data.itens.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="tabular-nums">{r.versao}</TableCell>
                      <TableCell>
                        <Badge variant="outline">{r.ativa ? "Vigente" : "Anterior"}</Badge>
                      </TableCell>
                      <TableCell>{formatarDataHora(r.criadaEm)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            ) : (
              <p className="text-sm text-texto-suave">Nenhuma versão publicada ainda.</p>
            )}
          </Bloco>
        </>
      )}
    </Pagina>
  );
}

function FormularioRegra({ regra }: { regra: RespostaRegraNota | null }) {
  const publicar = usePublicarRegraNota();
  const { executar, erro, carregando, limpar } = useExecutar({ acao: "publicar a regra", inline: true });
  const [valores, setValores] = useState<Record<string, string>>(() => {
    if (!regra) return {};
    const iniciais: Record<string, string> = {};
    for (const g of GRUPOS) {
      const tabela = (regra.pesos[g.campo] ?? {}) as Record<string, number | undefined>;
      for (const [valor, pontos] of Object.entries(tabela)) {
        if (pontos !== undefined) iniciais[`${g.campo}.${valor}`] = String(pontos);
      }
    }
    iniciais["bonus"] = String(regra.bonusMorno);
    return iniciais;
  });
  const [mensagem, setMensagem] = useState<string | null>(null);

  const lerPonto = (valorTexto: string): number | null | "invalido" => {
    if (valorTexto.trim() === "") return null;
    const n = Number(valorTexto);
    return Number.isInteger(n) && n >= 0 && n <= 100 ? n : "invalido";
  };

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const pesos: Record<string, Record<string, number>> = {};
    for (const g of GRUPOS) {
      const tabela: Record<string, number> = {};
      for (const o of g.opcoes) {
        const pontos = lerPonto(valores[`${g.campo}.${o.valor}`] ?? "");
        if (pontos === "invalido") {
          setMensagem("Use pontos inteiros de 0 a 100.");
          return;
        }
        if (pontos !== null) tabela[o.valor] = pontos;
      }
      pesos[g.campo] = tabela;
    }
    const bonus = lerPonto(valores["bonus"] ?? "");
    if (bonus === null || bonus === "invalido") {
      setMensagem("Informe o bônus como um inteiro de 0 a 100.");
      return;
    }
    setMensagem(null);
    await executar(() => publicar.mutateAsync({ pesos, bonusMorno: bonus }), "Nova versão publicada.");
  }

  return (
    <form noValidate onSubmit={(e) => void enviar(e)} className="flex flex-col gap-6">
      <AlertaFormulario erro={erro} contexto={{ rotuloCampo: { bonusMorno: "Bônus" } }} />
      {mensagem ? (
        <p role="alert" className="text-sm text-destructive">
          {mensagem}
        </p>
      ) : null}
      {GRUPOS.map((g) => (
        <Bloco key={g.campo} titulo={g.titulo} descricao="Deixe em branco o que não pontua.">
          <div className="grid gap-3 sm:grid-cols-2">
            {g.opcoes.map((o) => {
              const chave = `${g.campo}.${o.valor}`;
              return (
                <div key={chave} className="flex min-h-11 items-center justify-between gap-3">
                  <span className="text-sm text-texto">{o.rotulo}</span>
                  <Input
                    aria-label={`Pontos para ${o.rotulo}`}
                    className="w-24"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={100}
                    value={valores[chave] ?? ""}
                    onChange={(e) => {
                      setValores((v) => ({ ...v, [chave]: e.target.value }));
                      limpar();
                    }}
                  />
                </div>
              );
            })}
          </div>
        </Bloco>
      ))}
      <Bloco titulo="Sinal morno">
        <div className="flex min-h-11 items-center justify-between gap-3">
          <Label htmlFor="regra-bonus" className="font-normal">
            {ROTULO_BONUS}
          </Label>
          <Input
            id="regra-bonus"
            className="w-24"
            type="number"
            inputMode="numeric"
            min={0}
            max={100}
            value={valores["bonus"] ?? ""}
            onChange={(e) => {
              setValores((v) => ({ ...v, bonus: e.target.value }));
              limpar();
            }}
          />
        </div>
      </Bloco>
      <div>
        <Button type="submit" disabled={carregando}>
          Publicar nova versão
        </Button>
      </div>
    </form>
  );
}
