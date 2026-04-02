const User = require('../models/User');
const RateLimiter = require('../utils/rateLimiter');
const { buildEmbed } = require('../utils/embedBuilder');
const logger = require('../utils/logger');

// One global rate-limiter instance for XP; cooldown comes from guild config
// but we initialise with a sensible default and re-check per guild
const DEFAULT_COOLDOWN_MS = 60_000;
const limiter = new RateLimiter(DEFAULT_COOLDOWN_MS);

/**
 * Awards XP to a user for a message if they're not on cooldown.
 * Checks for level-up and sends a notification embed if so.
 *
 * @param {import('discord.js').Message} message
 * @param {object} guildConfig - The Guild document for the server
 */
async function handleXp(message, guildConfig) {
  if (!guildConfig.modules.xpSystem) return;

  const { id: userId, username } = message.author;
  const { id: guildId } = message.guild;
  const { xpPerMessage, xpCooldownSeconds, levelMultiplier } = guildConfig.xp;

  const cooldownMs = xpCooldownSeconds * 1000;
  const key = `${guildId}:${userId}`;

  // Check custom per-guild cooldown using the stored timestamp
  let user = await User.findOne({ guildId, userId });
  if (user) {
    const now = Date.now();
    const lastXp = user.lastXpAt ? new Date(user.lastXpAt).getTime() : 0;
    if (now - lastXp < cooldownMs) return; // still cooling down
  }

  // Upsert user doc
  user = await User.findOneAndUpdate(
    { guildId, userId },
    {
      $inc: { xp: xpPerMessage, totalMessages: 1 },
      $set: { username, lastXpAt: new Date() },
      $setOnInsert: { level: 0 },
    },
    { upsert: true, new: true }
  );

  // Level-up check
  const xpNeeded = user.xpForNextLevel(levelMultiplier);
  if (user.xp >= xpNeeded) {
    user.level += 1;
    user.xp -= xpNeeded; // carry over excess XP
    await user.save();

    await sendLevelUpNotification(message, user, guildConfig);
  }
}

/**
 * Sends a level-up embed to the configured channel (or the message's channel).
 */
async function sendLevelUpNotification(message, user, guildConfig) {
  try {
    const channelId = guildConfig.channels.levelUp || message.channel.id;
    const channel = message.guild.channels.cache.get(channelId) || message.channel;

    const embed = buildEmbed({
      title: '⬆️  Level Up!',
      description: `Congratulations ${message.author}! You reached **Level ${user.level}**!`,
      color: 0xf1c40f,
      footer: { text: `Total XP: ${user.xp + user.level * guildConfig.xp.levelMultiplier}` },
    });

    await channel.send({ embeds: [embed] });
  } catch (err) {
    logger.error(`Failed to send level-up notification: ${err.message}`);
  }
}

/**
 * Fetches the top N users in a guild by level + xp.
 *
 * @param {string} guildId
 * @param {number} limit
 */
async function getLeaderboard(guildId, limit = 10) {
  return User.find({ guildId })
    .sort({ level: -1, xp: -1 })
    .limit(limit)
    .lean();
}

/**
 * Fetches a single user's rank (position in the leaderboard).
 *
 * @param {string} guildId
 * @param {string} userId
 * @returns {{ user: object, rank: number } | null}
 */
async function getUserRank(guildId, userId) {
  const user = await User.findOne({ guildId, userId }).lean();
  if (!user) return null;

  // Count users with a higher level or equal level & more xp
  const rank =
    (await User.countDocuments({
      guildId,
      $or: [
        { level: { $gt: user.level } },
        { level: user.level, xp: { $gt: user.xp } },
      ],
    })) + 1;

  return { user, rank };
}

module.exports = { handleXp, getLeaderboard, getUserRank };
