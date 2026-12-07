import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BadgeEtapa, EstadoCarregando, EstadoErro, EstadoVazio } from "../src/index";

describe("BadgeEtapa", () => {
  it("mostra_o_texto_e_usa_o_tom_pedido", () => {
    render(<BadgeEtapa tom="sucesso">Ganho</BadgeEtapa>);
    const badge = screen.getByText("Ganho");
    expect(badge.className).toContain("bg-sucesso-fundo");
    expect(badge.className).toContain("text-sucesso");
  });

  it("tom_padrao_e_neutro", () => {
    render(<BadgeEtapa>Novo</BadgeEtapa>);
    expect(screen.getByText("Novo").className).toContain("bg-superficie");
  });
});

describe("estados", () => {
  it("vazio_e_status_com_titulo_e_acao", () => {
    render(<EstadoVazio titulo="Nenhum lead ainda" descricao="Os leads aparecem aqui." acao={<button type="button">Importar</button>} />);
    const estado = screen.getByRole("status");
    expect(within(estado).getByText("Nenhum lead ainda")).toBeInTheDocument();
    expect(within(estado).getByRole("button", { name: "Importar" })).toBeInTheDocument();
  });

  it("carregando_e_status_ocupado_com_texto_padrao", () => {
    render(<EstadoCarregando />);
    const estado = screen.getByRole("status");
    expect(estado).toHaveAttribute("aria-busy", "true");
    expect(estado).toHaveTextContent("Carregando");
  });

  it("erro_e_alert_e_oferece_tentar_novamente", () => {
    const tentar = vi.fn();
    render(<EstadoErro titulo="Não foi possível carregar" descricao="Tente de novo em instantes." aoTentarNovamente={tentar} />);
    const alerta = screen.getByRole("alert");
    expect(alerta).toHaveTextContent("Não foi possível carregar");
    fireEvent.click(within(alerta).getByRole("button", { name: "Tentar novamente" }));
    expect(tentar).toHaveBeenCalledTimes(1);
  });

  it("erro_sem_callback_nao_mostra_botao", () => {
    render(<EstadoErro titulo="Falhou" />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
