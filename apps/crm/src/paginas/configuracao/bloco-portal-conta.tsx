import { useState, type FormEvent } from "react";
import type { RespostaConta, RespostaContaPortal } from "@mosaico-crm/contracts";
import { Button } from "@mosaico-crm/ui";
import { useAcoesContaPortal, useContasPortal } from "../../api/contas-portal";
import { CampoTexto } from "../../componentes/campos";
import { Bloco, EstadoDaConsulta } from "../../componentes/pagina";
import { AlertaFormulario } from "../../erros/alerta-formulario";
import { ConfirmarExclusao } from "../../erros/confirmar-exclusao";
import { useExecutar } from "../../erros/executar";

const ROTULO_ESTADO: Record<RespostaContaPortal["estado"], string> = {
  CONVIDADA: "Convidada",
  ATIVA: "Ativa",
  BLOQUEADA: "Bloqueada",
};

const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const LIMITE_EMAIL = 254;

/**
 * Bloco "Portal" de uma conta de parceiro (plano 006, Tarefa E), dentro da edição da conta. Só o CEO
 * vê: sem `podeGerenciar` ou para conta que não é de parceiro, nada é desenhado nem pedido à API.
 */
export function BlocoPortalConta({ conta, podeGerenciar }: { conta: RespostaConta; podeGerenciar: boolean }) {
  const ativo = podeGerenciar && conta.tipo === "PARCEIRO";
  const lista = useContasPortal(ativo);
  const acoes = useAcoesContaPortal();
  const [email, setEmail] = useState("");
  const [erroEmail, setErroEmail] = useState<string | null>(null);
  const [pedirBloqueio, setPedirBloqueio] = useState(false);
  const { executar, erro, carregando } = useExecutar({ acao: "alterar o acesso ao portal", inline: true });

  if (!ativo) return null;

  const portal = lista.data?.find((p) => p.contaId === conta.id) ?? null;
  const carregamento = EstadoDaConsulta({ consulta: lista, rotulo: "o portal" });

  async function convidar(e: FormEvent) {
    e.preventDefault();
    const valor = email.trim();
    if (!EMAIL_VALIDO.test(valor) || valor.length > LIMITE_EMAIL) return setErroEmail("Informe um e-mail válido.");
    setErroEmail(null);
    await executar(async () => {
      await acoes.convidar.mutateAsync({ contaId: conta.id, email: valor });
      setEmail("");
    }, "Convite enviado.");
  }

  return (
    <Bloco titulo="Portal">
      {carregamento ?? (
        <>
          {portal ? (
            <div className="flex flex-col gap-3">
              <dl className="grid gap-2 text-sm">
                <div className="flex gap-2">
                  <dt className="text-texto-suave">Situação</dt>
                  <dd className="font-medium text-texto">{ROTULO_ESTADO[portal.estado]}</dd>
                </div>
                <div className="flex gap-2">
                  <dt className="text-texto-suave">E-mail</dt>
                  <dd className="text-texto">{portal.emailMascarado}</dd>
                </div>
              </dl>
              {/* falha ao liberar ou bloquear: aparece aqui, no bloco (o `inline` não usa toast) */}
              <AlertaFormulario focar erro={erro} />
              {portal.estado === "BLOQUEADA" ? (
                <Button
                  variant="outline"
                  className="self-start"
                  carregando={carregando}
                  onClick={() => void executar(() => acoes.liberar.mutateAsync(conta.id), "Acesso liberado.")}
                >
                  Liberar acesso
                </Button>
              ) : (
                <Button variant="outline" className="self-start" carregando={carregando} onClick={() => setPedirBloqueio(true)}>
                  Bloquear acesso
                </Button>
              )}
            </div>
          ) : conta.nivelPortal === null ? (
            <p className="text-sm text-texto-suave">Escolha o nível do portal antes de convidar.</p>
          ) : (
            <form noValidate aria-label="Convidar ao portal" onSubmit={(e) => void convidar(e)} className="flex flex-col gap-3">
              <CampoTexto
                rotulo="E-mail da conta de parceiro"
                type="email"
                autoComplete="off"
                maxLength={LIMITE_EMAIL}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                erro={erroEmail ?? undefined}
              />
              <AlertaFormulario focar erro={erro} />
              <Button type="submit" className="self-start" carregando={carregando}>
                Convidar
              </Button>
            </form>
          )}
        </>
      )}
      <ConfirmarExclusao
        alvo={pedirBloqueio ? conta.nome : null}
        titulo="Bloquear o acesso ao portal?"
        descricao="[PENDENTE: texto explicativo do bloqueio do acesso ao portal]"
        rotuloConfirmar="Bloquear"
        aoCancelar={() => setPedirBloqueio(false)}
        aoConfirmar={() => {
          setPedirBloqueio(false);
          void executar(() => acoes.bloquear.mutateAsync(conta.id), "Acesso bloqueado.");
        }}
      />
    </Bloco>
  );
}
