import { Router, type IRouter } from "express";
import healthRouter from "./health";
import b35WhiteRouter from "./b35-white";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/b35-white", b35WhiteRouter);

export default router;
