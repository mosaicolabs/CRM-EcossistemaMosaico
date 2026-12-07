import "@testing-library/jest-dom/vitest";
import { cleanup, configure } from "@testing-library/react";
import { afterEach } from "vitest";

/* Sob carga do monorepo (turbo com várias suítes em paralelo), os `findBy*` padrão (1 s) expiram. */
configure({ asyncUtilTimeout: 5000 });

afterEach(() => {
  cleanup();
});

/* jsdom não tem matchMedia (a sidebar e o Sonner usam). Por padrão, desktop; `definirLarguraDaJanela` simula o celular. */
Object.defineProperty(window, "matchMedia", {
  configurable: true,
  writable: true,
  value: (consulta: string) => ({
    matches: false,
    media: consulta,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  }),
});

export function definirLarguraDaJanela(largura: number): void {
  Object.defineProperty(window, "innerWidth", { configurable: true, writable: true, value: largura });
}

afterEach(() => {
  definirLarguraDaJanela(1280);
  window.localStorage.clear();
});

/* O Radix (Tooltip, Popper) mede elementos com ResizeObserver, que o jsdom não tem. */
if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
