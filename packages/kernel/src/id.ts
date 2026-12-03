/** Identificador opaco (UUID v4). A marca impede misturar com `string` comum. */
export type Id = string & { readonly __marca: "Id" };

const FORMATO_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Gera um id novo (UUID v4). Usa o `crypto` global para não depender de built-ins do Node. */
export function novoId(): Id {
  return globalThis.crypto.randomUUID() as Id;
}

/** Type guard: o valor tem o formato de UUID. */
export function ehId(valor: unknown): valor is Id {
  return typeof valor === "string" && FORMATO_UUID.test(valor);
}
