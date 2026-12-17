import { Router } from "express";
import { service } from "../config/env.js";

export const healthRouter = Router();

healthRouter.get("/health", (_request, response) => {
  response.status(200).json({
    status: "ok",
    service: service.name,
    version: service.version
  });
});
