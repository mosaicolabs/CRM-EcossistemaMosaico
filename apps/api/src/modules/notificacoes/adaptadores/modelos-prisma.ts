import type { PrismaClient } from "@mosaico-crm/database";
import type { Id } from "@mosaico-crm/kernel";
import type { NivelAviso } from "../dominio/corte-por-nivel.js";
import type { ChaveModeloAviso, ModeloMensagem } from "../dominio/modelo-mensagem.js";
import type { RepositorioModelos } from "../casos-de-uso/portas-parceiro.js";

/** Modelos de e-mail versionados em `notificacoes.modelo_mensagem`. */
export class RepositorioModelosPrisma implements RepositorioModelos {
  constructor(private readonly prisma: PrismaClient) {}

  async ultimo(chave: ChaveModeloAviso, canal: "EMAIL", nivel: NivelAviso | null): Promise<ModeloMensagem | null> {
    const linha = await this.prisma.modeloMensagem.findFirst({ where: { chave, canal, nivel }, orderBy: { versao: "desc" } });
    if (!linha) return null;
    return {
      id: linha.id as Id,
      chave: linha.chave as ChaveModeloAviso,
      versao: linha.versao,
      canal: "EMAIL",
      nivel: linha.nivel as NivelAviso | null,
      assunto: linha.assunto,
      corpo: linha.corpo,
      revisadoPelaMarcaEm: linha.revisadoPelaMarcaEm,
      criadoEm: linha.criadoEm,
    };
  }

  async inserir(modelo: ModeloMensagem): Promise<void> {
    await this.prisma.modeloMensagem.create({ data: { ...modelo } });
  }
}
