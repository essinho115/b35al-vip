import { Router, type IRouter } from "express";
import healthRouter from "./health";
import b35WhiteRouter from "./b35-white";
import b35alVipRouter from "./b35al-vip";

const router: IRouter = Router();

router.use(healthRouter);

router.use("/b35-white", b35WhiteRouter);

/**
 * TESTE DIRETO DE ROTA
 * Use para confirmar se o backend publicado está atualizado.
 *
 * Testar no navegador:
 * https://black-roulette-link.replit.app/api/b35al-vip/teste-rota
 */
router.get("/b35al-vip/teste-rota", (_req, res): void => {
  res.setHeader("Cache-Control", "no-store");

  res.json({
    ok: true,
    message: "rota principal atualizada com sucesso",
    route: "/api/b35al-vip/teste-rota",
    brainRoute: "/api/b35al-vip/brain",
    statusRoute: "/api/b35al-vip/status",
    generatedAt: new Date(),
  });
});

/**
 * ROTAS DO B35AL VIP
 *
 * Dentro de b35al-vip.ts precisa existir:
 * router.get("/status", ...)
 * router.get("/brain", ...)
 * router.post("/connect", ...)
 * router.post("/disconnect", ...)
 */
router.use("/b35al-vip", b35alVipRouter);

export default router;
