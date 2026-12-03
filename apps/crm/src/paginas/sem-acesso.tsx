import { LockKeyIcon } from "@phosphor-icons/react";
import { Botao, Icone } from "@mosaico-crm/ui";
import { Logo } from "../app/logo";

export function SemAcesso({ aoSair }: { aoSair: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-grafite px-6 text-center">
      <Logo className="h-8 w-auto" />
      <section aria-labelledby="titulo-sem-acesso" className="flex max-w-md flex-col items-center gap-4 rounded-padrao bg-superficie px-8 py-10">
        <Icone icone={LockKeyIcon} size={40} className="text-marca" />
        <h1 id="titulo-sem-acesso" className="text-lg text-texto">
          Sem acesso
        </h1>
        <p className="text-sm text-texto-suave">
          Seu acesso ainda não foi liberado. Fale com o administrador da Mosaico.
        </p>
        <Botao variante="secundario" onClick={aoSair}>
          Sair
        </Botao>
      </section>
    </div>
  );
}
