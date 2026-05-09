import { Router } from 'express';
import { getCourts } from '../controller/court.controller';

const router = Router();

router.get('/get', getCourts);

export default router;