import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  BadgeEtapa,
  CampoFiltro,
  EstadoCarregando,
  EstadoErro,
  EstadoVazio,
  PainelLateral,
  Tabela,
  TabelaCabecalho,
  TabelaCabecalhoCelula,
  TabelaCelula,
  TabelaCorpo,
  TabelaLegenda,
  TabelaLinha,
} from "../src/index";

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

describe("Tabela", () => {
  it("usa_semantica_de_tabela_com_legenda_e_cabecalho_de_coluna", () => {
    render(
      <Tabela>
        <TabelaLegenda>Leads</TabelaLegenda>
        <TabelaCabecalho>
          <TabelaLinha>
            <TabelaCabecalhoCelula>Nome</TabelaCabecalhoCelula>
          </TabelaLinha>
        </TabelaCabecalho>
        <TabelaCorpo>
          <TabelaLinha>
            <TabelaCelula>Ana</TabelaCelula>
          </TabelaLinha>
        </TabelaCorpo>
      </Tabela>,
    );
    const tabela = screen.getByRole("table", { name: "Leads" });
    expect(within(tabela).getByRole("columnheader", { name: "Nome" })).toHaveAttribute("scope", "col");
    expect(within(tabela).getByRole("cell", { name: "Ana" })).toBeInTheDocument();
  });
});

describe("CampoFiltro", () => {
  it("tem_rotulo_associado_e_dispara_onChange", () => {
    const aoMudar = vi.fn();
    render(<CampoFiltro rotulo="Buscar leads" valor="" onChange={aoMudar} />);
    const campo = screen.getByRole("searchbox", { name: "Buscar leads" });
    fireEvent.change(campo, { target: { value: "ana" } });
    expect(aoMudar).toHaveBeenCalledTimes(1);
    expect(campo.className).toContain("focus-visible:ring-2");
    expect(campo.className).not.toMatch(/outline-none/);
  });
});

describe("PainelLateral", () => {
  it("abre_como_dialogo_com_titulo_acessivel_e_fecha_pelo_botao", () => {
    const aoMudar = vi.fn();
    render(
      <PainelLateral aberto aoMudarAberto={aoMudar} titulo="Detalhes do lead" descricao="Dados do contato">
        <p>Conteúdo</p>
      </PainelLateral>,
    );
    const dialogo = screen.getByRole("dialog", { name: "Detalhes do lead" });
    expect(dialogo).toHaveAccessibleDescription("Dados do contato");
    expect(within(dialogo).getByText("Conteúdo")).toBeInTheDocument();
    fireEvent.click(within(dialogo).getByRole("button", { name: "Fechar" }));
    expect(aoMudar).toHaveBeenCalledWith(false);
  });

  it("fechado_nao_renderiza_nada", () => {
    render(
      <PainelLateral aberto={false} aoMudarAberto={() => undefined} titulo="Oculto">
        <p>x</p>
      </PainelLateral>,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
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
