/**
 * Nexus Core — Discord Bot Entry Point
 *
 * Boots the bot:
 *  1. Loads environment variables
 *  2. Connects to MongoDB
 *  3. Creates the Discord client with required intents
 *  4. Registers command and event handlers
 *  5. Logs in to Discord
 *  6. Starts the optional Express API
 */

require('dotenv').config();

const { Client, GatewayIntentBits, Partials } = require('discord.js');
const mongoose = require('mongoose');
const logger = require('./utils/logger');
const { loadCommands } = require('./handlers/commandHandler');
const { loadEvents } = require('./handlers/eventHandler');

// ── Discord client ─────────────────────────────────────────────────────────
const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.GuildMessageReactions,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.GuildMembers,
  ],
  // Partials needed to catch reactions on messages that were sent before the bot started
  partials: [Partials.Message, Partials.Channel, Partials.Reaction],
});

// ── MongoDB connection ─────────────────────────────────────────────────────
async function connectDatabase() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set in environment');

  await mongoose.connect(uri, {
    // These options silence deprecation warnings in newer Mongoose versions
    serverSelectionTimeoutMS: 10_000,
  });

  logger.info(`Connected to MongoDB: ${mongoose.connection.host}`);

  mongoose.connection.on('disconnected', () => logger.warn('MongoDB disconnected'));
  mongoose.connection.on('reconnected', () => logger.info('MongoDB reconnected'));
  mongoose.connection.on('error', (err) => logger.error(`MongoDB error: ${err.message}`));
}

// ── Graceful shutdown ──────────────────────────────────────────────────────
async function shutdown(signal) {
  logger.info(`Received ${signal} — shutting down gracefully`);
  client.destroy();
  await mongoose.connection.close();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

// Catch unhandled promise rejections to prevent silent failures
process.on('unhandledRejection', (err) => {
  logger.error(`Unhandled rejection: ${err?.message || err}`, { stack: err?.stack });
});

process.on('uncaughtException', (err) => {
  logger.error(`Uncaught exception: ${err.message}`, { stack: err.stack });
  // Restart handled by process manager (PM2 / Docker)
  process.exit(1);
});

// ── Main boot sequence ─────────────────────────────────────────────────────
async function main() {
  logger.info('Starting Nexus Core...');

  // 1. Database
  await connectDatabase();

  // 2. Register commands and events on the client
  loadCommands(client);
  loadEvents(client);

  // 3. Login to Discord
  await client.login(process.env.DISCORD_TOKEN);

  // 4. Optional Express API for web dashboard / webhooks
  if (process.env.API_PORT) {
    const { startApi } = require('./api/server');
    startApi(client);
  }
}

main().catch((err) => {
  logger.error(`Fatal startup error: ${err.message}`, { stack: err.stack });
  process.exit(1);
});
