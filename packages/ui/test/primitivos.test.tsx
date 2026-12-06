import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  Toaster,
  avisar,
  toast,
} from "../src/index";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Button", () => {
  it("button_icon_exige_aria_label", () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { unmount } = render(<Button size="icon">x</Button>);
    expect(aviso).toHaveBeenCalledTimes(1);
    expect(String(aviso.mock.calls[0]?.[0])).toContain("aria-label");
    unmount();

    aviso.mockClear();
    render(<Button size="icon" aria-label="Fechar" />);
    render(<Button size="icon" title="Abrir" />);
    expect(aviso).not.toHaveBeenCalled();
  });

  it("button_carregando_bloqueia_clique_duplo", () => {
    const aoClicar = vi.fn();
    const aoEnviar = vi.fn((e: React.FormEvent) => e.preventDefault());
    const { rerender } = render(
      <form onSubmit={aoEnviar}>
        <Button type="submit" carregando onClick={aoClicar}>
          Salvar
        </Button>
      </form>,
    );
    const botao = screen.getByRole("button", { name: "Salvar" });
    expect(botao).toHaveAttribute("aria-busy", "true");
    expect(botao).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(botao);
    fireEvent.click(botao);
    expect(aoClicar).not.toHaveBeenCalled();
    expect(aoEnviar).not.toHaveBeenCalled();

    rerender(
      <form onSubmit={aoEnviar}>
        <Button type="submit" onClick={aoClicar}>
          Salvar
        </Button>
      </form>,
    );
    const livre = screen.getByRole("button", { name: "Salvar" });
    expect(livre).not.toHaveAttribute("aria-busy");
    fireEvent.click(livre);
    expect(aoClicar).toHaveBeenCalledTimes(1);
  });

  it("area_de_toque_minima_44px_no_tamanho_default", () => {
    render(
      <>
        <Button>Padrão</Button>
        <Button size="lg">Grande</Button>
        <Button size="icon" aria-label="Menu" />
      </>,
    );
    const padrao = screen.getByRole("button", { name: "Padrão" }).className;
    expect(padrao).toContain("h-9");
    expect(padrao).toContain("pointer-coarse:min-h-11");
    expect(padrao).toContain("pointer-coarse:min-w-11");
    expect(screen.getByRole("button", { name: "Grande" }).className).toContain("pointer-coarse:min-h-11");
    expect(screen.getByRole("button", { name: "Menu" }).className).toContain("pointer-coarse:size-11");
  });

  it("foco_visivel_e_tipo_button_por_padrao", () => {
    render(<Button variant="outline">Ok</Button>);
    const botao = screen.getByRole("button", { name: "Ok" });
    expect(botao).toHaveAttribute("type", "button");
    expect(botao.className).toContain("focus-visible:ring-2");
    expect(botao.className).not.toContain("transition-all");
  });
});

describe("Sheet", () => {
  it("sheet_prende_foco_e_fecha_com_esc", async () => {
    render(
      <>
        <Sheet>
          <SheetTrigger asChild>
            <Button>Abrir painel</Button>
          </SheetTrigger>
          <SheetContent>
            <SheetTitle>Novo lead</SheetTitle>
            <SheetDescription>Preencha os dados.</SheetDescription>
            <input aria-label="Nome" />
            <Button>Salvar</Button>
          </SheetContent>
        </Sheet>
        <button type="button">Fora</button>
      </>,
    );
    const gatilho = screen.getByRole("button", { name: "Abrir painel" });
    gatilho.focus();
    fireEvent.click(gatilho);
    const dialogo = await screen.findByRole("dialog", { name: "Novo lead" });
    expect(dialogo.contains(document.activeElement)).toBe(true);

    // Foco preso: tentar focar fora devolve o foco para dentro do painel; o fundo fica inerte.
    const fora = screen.getByText("Fora", { selector: "button", ignore: "[aria-hidden]" });
    fora.focus();
    await waitFor(() => expect(dialogo.contains(document.activeElement)).toBe(true));

    fireEvent.keyDown(dialogo, { key: "Escape" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(gatilho).toHaveFocus();
  });
});

describe("AlertDialog", () => {
  function Exemplo({ aoConfirmar, aoCancelar }: { aoConfirmar: () => void; aoCancelar: () => void }) {
    return (
      <AlertDialog>
        <AlertDialogTrigger asChild>
          <Button>Excluir</Button>
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Excluir esta etapa?</AlertDialogTitle>
          <AlertDialogDescription>Essa ação não pode ser desfeita.</AlertDialogDescription>
          <AlertDialogCancel onClick={aoCancelar}>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={aoConfirmar}>
            Excluir etapa
          </AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>
    );
  }

  it("alert_dialog_confirmar_e_cancelar", async () => {
    const aoConfirmar = vi.fn();
    const aoCancelar = vi.fn();
    render(<Exemplo aoConfirmar={aoConfirmar} aoCancelar={aoCancelar} />);

    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    expect(await screen.findByRole("alertdialog", { name: "Excluir esta etapa?" })).toBeInTheDocument();
    // O foco inicial vai para o botão seguro (Cancelar).
    expect(screen.getByRole("button", { name: "Cancelar" })).toHaveFocus();

    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(aoCancelar).toHaveBeenCalledTimes(1);
    expect(aoConfirmar).not.toHaveBeenCalled();
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: "Excluir" }));
    fireEvent.click(await screen.findByRole("button", { name: "Excluir etapa" }));
    expect(aoConfirmar).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
  });
});

describe("Toaster", () => {
  it("toaster_anuncia_em_aria_live", async () => {
    render(<Toaster />);
    const regiao = document.querySelector("section[aria-live]");
    expect(regiao).not.toBeNull();
    expect(regiao).toHaveAttribute("aria-live", "polite");
    expect(regiao).toHaveAttribute("aria-label", expect.stringContaining("Notificações"));

    act(() => {
      avisar.sucesso("Fila salva");
    });
    expect(await screen.findByText("Fila salva")).toBeInTheDocument();
    expect(regiao?.contains(screen.getByText("Fila salva"))).toBe(true);
    expect(screen.getByRole("button", { name: "Fechar aviso" })).toBeInTheDocument();
    act(() => {
      toast.dismiss();
    });
  });
});
