import { Router, type IRouter } from "express";
import healthRouter from "./health";
import b35WhiteRouter from "./b35-white";
import b35alVipRouter from "./b35al-vip";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/b35-white", b35WhiteRouter);
router.use("/b35al-vip", b35alVipRouter);

export default router;
