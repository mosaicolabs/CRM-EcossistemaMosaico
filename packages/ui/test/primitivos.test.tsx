import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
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
  Sidebar,
  SidebarContent,
  SidebarInset,
  SidebarProvider,
  SidebarTrigger,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
  Toaster,
  avisar,
} from "../src/index";
import { toast } from "sonner";
import { definirMatchMedia } from "./configuracao";

afterEach(() => {
  vi.restoreAllMocks();
});

describe("Button", () => {
  it("button_icon_exige_aria_label", () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    const { unmount } = render(<Button size="icon"><svg aria-hidden="true" /></Button>);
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

  it("icon_com_filho_sr_only_nao_avisa", () => {
    const aviso = vi.spyOn(console, "warn").mockImplementation(() => {});
    render(
      <Button size="icon">
        <span className="sr-only">Abrir</span>
      </Button>,
    );
    expect(aviso).not.toHaveBeenCalled();
  });

  it("carregando_nao_e_sobrescrito_por_props", () => {
    const aoClicar = vi.fn();
    render(
      <Button carregando aria-busy={false} aria-disabled={false} onClick={aoClicar}>
        Ir
      </Button>,
    );
    const botao = screen.getByRole("button", { name: "Ir" });
    expect(botao).toHaveAttribute("aria-busy", "true");
    expect(botao).toHaveAttribute("aria-disabled", "true");
    fireEvent.click(botao);
    expect(aoClicar).not.toHaveBeenCalled();
  });

  it("campo_invalido_mantem_anel_de_foco_cheio", () => {
    render(<Button>Ok</Button>);
    for (const nome of ["input", "textarea", "select", "checkbox", "badge"]) {
      const fonte = readFileSync(resolve(__dirname, `../src/componentes/ui/${nome}.tsx`), "utf8");
      expect(fonte, nome).not.toMatch(/ring-destructive\/20/);
    }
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
      avisar.fechar();
    });
  });

  it("avisar_usa_4s_no_sucesso_e_8s_no_erro", () => {
    const sucesso = vi.spyOn(toast, "success").mockReturnValue(1);
    const erro = vi.spyOn(toast, "error").mockReturnValue(2);
    avisar.sucesso("Salvou");
    avisar.erro("Falhou");
    expect(sucesso).toHaveBeenCalledWith("Salvou", expect.objectContaining({ duration: 4000 }));
    expect(erro).toHaveBeenCalledWith("Falhou", expect.objectContaining({ duration: 8000 }));
  });
});

describe("Sidebar", () => {
  const exemplo = (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarContent>Menu</SidebarContent>
      </Sidebar>
      <SidebarInset>
        <SidebarTrigger />
        <input aria-label="Busca" />
      </SidebarInset>
    </SidebarProvider>
  );
  const estado = () => document.querySelector("[data-slot=sidebar][data-state]")?.getAttribute("data-state");

  afterEach(() => {
    definirMatchMedia();
    window.innerWidth = 1024;
  });

  it("sidebar_desktop_monta_e_recolhe_com_ctrl_b", () => {
    window.innerWidth = 1280;
    render(exemplo);
    expect(estado()).toBe("expanded");
    fireEvent.keyDown(window, { key: "b", ctrlKey: true });
    expect(estado()).toBe("collapsed");
    fireEvent.click(screen.getByRole("button", { name: "Alternar menu lateral" }));
    expect(estado()).toBe("expanded");
  });

  it("sidebar_ignora_atalho_com_foco_em_campo_de_texto", () => {
    window.innerWidth = 1280;
    render(exemplo);
    fireEvent.keyDown(screen.getByLabelText("Busca"), { key: "b", ctrlKey: true });
    expect(estado()).toBe("expanded");
  });

  it("sidebar_mobile_abre_como_sheet", async () => {
    window.innerWidth = 500;
    definirMatchMedia((c) => c.includes("max-width"));
    render(exemplo);
    expect(estado()).toBeUndefined();
    fireEvent.click(screen.getByRole("button", { name: "Alternar menu lateral" }));
    expect(await screen.findByRole("dialog", { name: "Menu de navegação" })).toBeInTheDocument();
  });
});
