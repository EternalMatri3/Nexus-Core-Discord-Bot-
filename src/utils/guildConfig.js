const Guild = require('../models/Guild');
const logger = require('./logger');

// In-memory cache: guildId → Guild document
const cache = new Map();
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes
const cacheTimestamps = new Map();

/**
 * Fetch guild config, creating a default document if one doesn't exist.
 * Results are cached in-memory for 5 minutes to reduce DB round-trips.
 *
 * @param {string} guildId
 * @returns {Promise<import('../models/Guild').default>}
 */
async function getGuildConfig(guildId) {
  const now = Date.now();
  const cached = cache.get(guildId);
  const ts = cacheTimestamps.get(guildId);

  if (cached && ts && now - ts < CACHE_TTL_MS) return cached;

  let guild = await Guild.findOne({ guildId });
  if (!guild) {
    guild = await Guild.create({ guildId });
    logger.info(`Created guild config for ${guildId}`);
  }

  cache.set(guildId, guild);
  cacheTimestamps.set(guildId, now);
  return guild;
}

/**
 * Invalidate the in-memory cache for a guild after an update.
 */
function invalidateCache(guildId) {
  cache.delete(guildId);
  cacheTimestamps.delete(guildId);
}

module.exports = { getGuildConfig, invalidateCache };
