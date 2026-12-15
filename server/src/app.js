import cors from 'cors';
import express from "express";
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { generalLimiter } from './middleware/rateLimiter.js';
import authRoutes from './routes/auth.js';
import walletRoutes from './routes/wallet.js';
import marketRoutes from './routes/market.js'

export function createApp() {

    const app = express();
    app.set('trust proxy', 1);  
    app.use(cors({ origin: env.CLIENT_ORIGIN }));
    app.use(express.json({ limit: '10kb' }));

    app.get('/health', (_req, res) => {
        const up = mongoose.connection.readyState === 1;
        res.status(up ? 200 : 503).json({ ok: up });
    });

    app.use('/api', generalLimiter);
    app.use('/api/auth', authRoutes);
    app.use('/api/wallet', walletRoutes);
    app.use('/api/market', marketRoutes)
    app.use(notFoundHandler);
    app.use(errorHandler);

    return app;
}