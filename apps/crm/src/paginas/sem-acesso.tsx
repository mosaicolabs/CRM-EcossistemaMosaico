import { LockKeyholeIcon } from "lucide-react";
import { Button, Card, CardContent, CardDescription, CardHeader, Icone } from "@mosaico-crm/ui";
import { Logo } from "../app/logo";

export function SemAcesso({ aoSair }: { aoSair: () => void }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-8 bg-grafite px-6 text-center">
      <Logo className="h-8 w-auto" />
      <section aria-labelledby="titulo-sem-acesso" className="max-w-md">
        <Card className="items-center text-center">
          <CardHeader className="justify-items-center">
            <Icone icone={LockKeyholeIcon} size={40} className="mx-auto text-marca" />
            <h1 id="titulo-sem-acesso" className="text-xl leading-none font-semibold">
              Sem acesso
            </h1>
            <CardDescription>Seu acesso ainda não foi liberado. Fale com o administrador da Mosaico.</CardDescription>
          </CardHeader>
          <CardContent>
            <Button variant="outline" onClick={aoSair}>
              Sair
            </Button>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
