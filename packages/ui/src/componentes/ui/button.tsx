import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { LoaderCircle } from "lucide-react"
import { Slot } from "radix-ui"
import { cn } from "../../lib/cn"

/*
 * Botão do shadcn/ui (Radix) adaptado aos tokens Mosaico.
 * - Densidade de desktop (h-9); em ponteiro grosseiro (toque) default, lg e icon ganham alvo mínimo de 44 px (R6).
 * - Texto sobre o laranja é o `--primary-foreground` (#141414): o branco só dá 3,54:1.
 * - `carregando` bloqueia cliques repetidos sem tirar o foco do botão (usa aria-disabled, não `disabled`).
 */
const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap transition-[color,background-color,border-color,box-shadow] outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-marca-apoio",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline:
          "border border-input bg-background shadow-xs hover:bg-accent hover:text-accent-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-secondary/80",
        ghost: "hover:bg-accent hover:text-accent-foreground",
        link: "text-foreground underline underline-offset-4 hover:no-underline",
      },
      size: {
        default:
          "h-9 px-4 py-2 has-[>svg]:px-3 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        sm: "h-8 gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 px-6 has-[>svg]:px-4 pointer-coarse:min-h-11 pointer-coarse:min-w-11",
        icon: "size-9 pointer-coarse:size-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

type ButtonProps = React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
    /**
     * Ação em andamento: mostra o spinner, marca `aria-busy` e ignora cliques até terminar.
     * Limitação com `asChild`: sem spinner, e o `onClick` do próprio filho (ex.: um `<a>`) não é
     * bloqueado; só o `onClick` passado ao Button. Prefira `carregando` em botões reais.
     */
    carregando?: boolean
  }

/** `import.meta.env.DEV` existe no Vite (app) e no Vitest; fora deles (ex.: Node puro) cai em falso. */
function emDesenvolvimento(): boolean {
  return Boolean((import.meta as unknown as { env?: { DEV?: boolean } }).env?.DEV)
}

/** Texto ou `<span className="sr-only">` dentro do botão já dá nome acessível. */
function temNomePelosFilhos(filhos: React.ReactNode): boolean {
  return React.Children.toArray(filhos).some((filho) => {
    if (typeof filho === "string" || typeof filho === "number") return String(filho).trim() !== ""
    if (React.isValidElement<{ className?: string }>(filho)) {
      return /\bsr-only\b/.test(filho.props.className ?? "")
    }
    return false
  })
}

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  carregando = false,
  type = "button",
  onClick,
  children,
  ...props
}: ButtonProps) {
  const Comp = asChild ? Slot.Root : "button"
  const semNome =
    size === "icon" &&
    !props["aria-label"] &&
    !props["aria-labelledby"] &&
    !props.title &&
    !temNomePelosFilhos(children)

  React.useEffect(() => {
    if (emDesenvolvimento() && semNome) {
      console.warn(
        'Button size="icon" precisa de aria-label (ou title): botão só com ícone não tem nome acessível.'
      )
    }
  }, [semNome])

  const aoClicar = (evento: React.MouseEvent<HTMLButtonElement>) => {
    if (carregando) {
      evento.preventDefault()
      return
    }
    onClick?.(evento)
  }

  return (
    <Comp
      {...props}
      data-slot="button"
      data-variant={variant}
      data-size={size}
      {...(asChild ? {} : { type })}
      aria-busy={carregando || undefined}
      aria-disabled={carregando || props["aria-disabled"] || undefined}
      onClick={aoClicar}
      className={cn(buttonVariants({ variant, size, className }))}
    >
      {asChild ? (
        children
      ) : (
        <>
          {carregando ? (
            <LoaderCircle
              aria-hidden="true"
              className="motion-safe:animate-spin"
            />
          ) : null}
          {children}
        </>
      )}
    </Comp>
  )
}

export { Button, buttonVariants, type ButtonProps }
