// VIOLACAO: dominio-isolado (dominio importando infra e express)
import { obterTx } from "../../../infra/banco/transacao.js";
import express from "express";

export const x = [obterTx, express] as const;
