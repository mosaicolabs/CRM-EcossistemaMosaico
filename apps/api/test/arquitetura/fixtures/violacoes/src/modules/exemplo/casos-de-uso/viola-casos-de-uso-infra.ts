// VIOLACAO: casos-de-uso-so-dominio-e-kernel (infra, http, banco, express e Clerk)
import { obterTx } from "../../../infra/banco/transacao.js";
import { middleware } from "../../../http/middleware.js";
import type { PrismaClient } from "@mosaico-crm/database";
import express from "express";
import { verifyToken } from "@clerk/express";

export const usaAdaptadores = [obterTx, middleware, express, verifyToken] as const;
export type Cliente = PrismaClient;
