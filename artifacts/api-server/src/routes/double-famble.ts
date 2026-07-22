import { Router, type IRouter } from "express";
import {
  connectDoubleFamble,
  disconnectDoubleFamble,
  getDoubleFambleState,
} from "../lib/double-famble";

const router: IRouter = Router();

router.get("/status", (_req, res): void => {
  const state = getDoubleFambleState();

  res.setHeader("Cache-Control", "no-store");

  res.json({
    connected: state.connected,
    connecting: state.connecting,
    lastEventAt: state.lastEventAt,
    error: state.error,
    totalSpins: state.spins.length,
  });
});

router.get("/spins", (req, res): void => {
  const state = getDoubleFambleState();
  const requestedLimit = Number(req.query.limit ?? 100);

  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 300)
    : 100;

  res.setHeader("Cache-Control", "no-store");

  res.json({
    total: state.spins.length,
    spins: state.spins.slice(0, limit),
  });
});

router.post("/connect", (_req, res): void => {
  const state = getDoubleFambleState();

  if (!state.connected && !state.connecting) {
    void connectDoubleFamble();
  }

  res.status(202).json({
    ok: true,
    message: "Conexão com o Double Famble iniciada.",
  });
});

router.post("/disconnect", (_req, res): void => {
  disconnectDoubleFamble();

  res.json({
    ok: true,
    message: "Conexão com o Double Famble encerrada.",
  });
});

export default router;
