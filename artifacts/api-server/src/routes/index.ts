import { Router, type IRouter } from "express";
import healthRouter from "./health";
import doubleFambleRouter from "./double-famble";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/double-famble", doubleFambleRouter);

router.get("/status", (_req, res): void => {
  res.setHeader("Cache-Control", "no-store");

  res.json({
    ok: true,
    project: "Double Famble Clean",
    status: "online",
    generatedAt: new Date().toISOString(),
  });
});

export default router;
