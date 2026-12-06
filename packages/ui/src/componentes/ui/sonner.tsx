import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { Toaster as Sonner, toast, type ToasterProps } from "sonner"

/** Duração padrão por tipo (ms): sucesso some em 4 s; erro fica 8 s para dar tempo de ler. */
const DURACAO_AVISO = { sucesso: 4000, erro: 8000 } as const

type OpcoesAviso = Parameters<typeof toast>[1]

/**
 * Atalhos com a duração do plano 004. Use no lugar de `toast.success`/`toast.error`.
 * Nunca ponha dado pessoal na mensagem (regra do CRM).
 */
const avisar = {
  sucesso: (mensagem: string, opcoes?: OpcoesAviso) =>
    toast.success(mensagem, { duration: DURACAO_AVISO.sucesso, ...opcoes }),
  erro: (mensagem: string, opcoes?: OpcoesAviso) =>
    toast.error(mensagem, { duration: DURACAO_AVISO.erro, ...opcoes }),
  info: (mensagem: string, opcoes?: OpcoesAviso) =>
    toast.info(mensagem, { duration: DURACAO_AVISO.sucesso, ...opcoes }),
  aviso: (mensagem: string, opcoes?: OpcoesAviso) =>
    toast.warning(mensagem, { duration: DURACAO_AVISO.erro, ...opcoes }),
  /** Fecha um aviso (pelo id devolvido) ou todos. */
  fechar: (id?: string | number) => toast.dismiss(id),
}

/**
 * Sonner preso aos tokens Mosaico: canto superior direito, botão de fechar, sem `richColors`
 * (a cor vem dos tokens, no ícone). A região é uma `section` com `aria-live="polite"`.
 */
const Toaster = ({ toastOptions, ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="light"
      position="top-right"
      closeButton
      richColors={false}
      duration={DURACAO_AVISO.sucesso}
      containerAriaLabel="Notificações"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon aria-hidden="true" className="size-4 text-sucesso" />,
        info: <InfoIcon aria-hidden="true" className="size-4 text-info" />,
        warning: <TriangleAlertIcon aria-hidden="true" className="size-4 text-aviso" />,
        error: <OctagonXIcon aria-hidden="true" className="size-4 text-erro" />,
        loading: <Loader2Icon aria-hidden="true" className="size-4 motion-safe:animate-spin" />,
      }}
      toastOptions={{ closeButtonAriaLabel: "Fechar aviso", ...toastOptions }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
        } as React.CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster, avisar, DURACAO_AVISO }
