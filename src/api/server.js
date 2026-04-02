/**
 * Optional Express REST API
 *
 * Provides a lightweight HTTP layer for:
 *  - Health checks (uptime monitoring)
 *  - Leaderboard data (web dashboard)
 *  - Posting messages / embeds via webhook-style endpoint
 *
 * Secured with a Bearer token (API_SECRET from .env).
 */

const express = require('express');
const logger = require('../utils/logger');
const User = require('../models/User');
const Guild = require('../models/Guild');
const { getLeaderboard } = require('../services/xpService');

/**
 * Simple middleware that checks for a Bearer token.
 */
function authMiddleware(req, res, next) {
  const secret = process.env.API_SECRET;
  if (!secret) return next(); // No secret set = open (only do this in dev!)

  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ') || authHeader.slice(7) !== secret) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  next();
}

/**
 * Starts the Express server and binds routes.
 *
 * @param {import('discord.js').Client} client
 */
function startApi(client) {
  const app = express();
  app.use(express.json());

  // ── Health check (public) ────────────────────────────────────────────
  app.get('/health', (req, res) => {
    res.json({
      status: 'ok',
      uptime: process.uptime(),
      guilds: client.guilds.cache.size,
      timestamp: new Date().toISOString(),
    });
  });

  // ── All routes below require auth ────────────────────────────────────
  app.use(authMiddleware);

  // GET /api/guilds — list all guilds
  app.get('/api/guilds', async (req, res) => {
    try {
      const guilds = await Guild.find().lean();
      res.json(guilds);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // GET /api/guilds/:guildId/leaderboard — top 25 users
  app.get('/api/guilds/:guildId/leaderboard', async (req, res) => {
    try {
      const { guildId } = req.params;
      const limit = Math.min(parseInt(req.query.limit) || 25, 100);
      const users = await getLeaderboard(guildId, limit);
      res.json(users);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  // GET /api/guilds/:guildId/users/:userId — single user stats
  app.get('/api/guilds/:guildId/users/:userId', async (req, res) => {
    try {
      const { guildId, userId } = req.params;
      const user = await User.findOne({ guildId, userId }).lean();
      if (!user) return res.status(404).json({ error: 'User not found' });
      res.json(user);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  const port = parseInt(process.env.API_PORT) || 3000;
  app.listen(port, () => logger.info(`REST API listening on port ${port}`));
}

module.exports = { startApi };
