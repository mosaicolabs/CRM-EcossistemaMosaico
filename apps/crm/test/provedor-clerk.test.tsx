import type { ReactNode } from "react";
import { render } from "@testing-library/react";
import { ptBR } from "@clerk/localizations";
import { describe, expect, it, vi } from "vitest";
import { ProvedorClerk } from "../src/app/provedor-clerk";

const capturado = vi.hoisted(() => ({ props: undefined as Record<string, unknown> | undefined }));

vi.mock("@clerk/react", () => ({
  ClerkProvider: (props: Record<string, unknown> & { children?: ReactNode }) => {
    capturado.props = props;
    return <>{props.children}</>;
  },
}));

describe("provedor do Clerk", () => {
  it("recebe_a_localizacao_pt_br_e_a_chave_publica", () => {
    render(<ProvedorClerk chavePublica="pk_test_abc">x</ProvedorClerk>);

    expect(capturado.props?.localization).toBe(ptBR);
    expect(capturado.props?.publishableKey).toBe("pk_test_abc");
    expect(capturado.props?.telemetry).toBe(false);
  });
});
