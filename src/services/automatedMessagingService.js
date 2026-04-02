const cron = require('node-cron');
const Guild = require('../models/Guild');
const Message = require('../models/Message');
const { buildEmbed } = require('../utils/embedBuilder');
const logger = require('../utils/logger');

// Map<guildId, NodeJS.Timeout>  — tracks running intervals per guild
const activeTimers = new Map();

/**
 * Picks a random unsent message from the pool for a given guild + category.
 * Resets the sentIds pool once all messages have been sent (pool exhaustion).
 *
 * @param {object} guild    - Guild mongoose document
 * @param {string} category - 'question' | 'tip' | 'announcement'
 * @returns {Promise<object|null>}
 */
async function pickMessage(guild, category) {
  const allEnabled = await Message.find({
    guildId: guild.guildId,
    category,
    enabled: true,
  }).lean();

  if (!allEnabled.length) return null;

  const sentIds = guild.autoPost.sentIds.map(String);
  let unsent = allEnabled.filter((m) => !sentIds.includes(String(m._id)));

  // Pool exhausted — reset and start over
  if (!unsent.length) {
    await Guild.updateOne({ guildId: guild.guildId }, { $set: { 'autoPost.sentIds': [] } });
    unsent = allEnabled;
  }

  // Random pick
  const chosen = unsent[Math.floor(Math.random() * unsent.length)];

  // Mark as sent
  await Guild.updateOne(
    { guildId: guild.guildId },
    { $addToSet: { 'autoPost.sentIds': chosen._id } }
  );
  await Message.updateOne(
    { _id: chosen._id },
    { $set: { lastSentAt: new Date() }, $inc: { timesPosted: 1 } }
  );

  return chosen;
}

/**
 * Posts an automated message to the guild's autoPost channel.
 *
 * @param {import('discord.js').Client} client
 * @param {object} guild - Guild mongoose document
 */
async function postAutomatedMessage(client, guild) {
  if (!guild.channels.autoPost) return;

  const channel = client.channels.cache.get(guild.channels.autoPost);
  if (!channel) return;

  // Rotate through categories in order: question → tip → announcement
  const categories = ['question', 'tip', 'announcement'];
  let chosen = null;

  for (const cat of categories) {
    chosen = await pickMessage(guild, cat);
    if (chosen) break;
  }

  if (!chosen) {
    logger.debug(`No messages available for guild ${guild.guildId}`);
    return;
  }

  try {
    if (chosen.embed?.title || chosen.embed?.description) {
      const embed = buildEmbed({
        title: chosen.embed.title,
        description: chosen.embed.description || chosen.content,
        color: chosen.embed.color || 0x5865f2,
        image: chosen.embed.imageUrl,
        footer: { text: chosen.embed.footerText || `Category: ${chosen.category}` },
      });
      await channel.send({ embeds: [embed] });
    } else {
      await channel.send(chosen.content);
    }

    logger.info(`Auto-posted message in guild ${guild.guildId} (category: ${chosen.category})`);
  } catch (err) {
    logger.error(`Failed to post automated message in guild ${guild.guildId}: ${err.message}`);
  }
}

/**
 * Starts the automated posting loop for a guild.
 * Clears any existing timer first to prevent duplicates.
 *
 * @param {import('discord.js').Client} client
 * @param {string} guildId
 */
async function startAutoPost(client, guildId) {
  stopAutoPost(guildId);

  const guild = await Guild.findOne({ guildId });
  if (!guild || !guild.modules.autoPost || !guild.channels.autoPost) return;

  const intervalMs = guild.autoPost.intervalMinutes * 60 * 1000;

  const timer = setInterval(async () => {
    try {
      const fresh = await Guild.findOne({ guildId });
      if (!fresh?.modules.autoPost) {
        stopAutoPost(guildId);
        return;
      }
      await postAutomatedMessage(client, fresh);
    } catch (err) {
      logger.error(`Auto-post loop error for ${guildId}: ${err.message}`);
    }
  }, intervalMs);

  activeTimers.set(guildId, timer);
  logger.info(`Auto-post started for guild ${guildId} every ${guild.autoPost.intervalMinutes} min`);
}

/**
 * Stops the automated posting loop for a guild.
 */
function stopAutoPost(guildId) {
  const existing = activeTimers.get(guildId);
  if (existing) {
    clearInterval(existing);
    activeTimers.delete(guildId);
    logger.info(`Auto-post stopped for guild ${guildId}`);
  }
}

/**
 * Called from the ready event — restarts timers for all guilds that
 * had autoPost enabled before the last restart.
 *
 * @param {import('discord.js').Client} client
 */
async function initAllAutoPost(client) {
  const guilds = await Guild.find({ 'modules.autoPost': true, 'channels.autoPost': { $ne: null } });
  for (const guild of guilds) {
    await startAutoPost(client, guild.guildId);
  }
  logger.info(`Initialised auto-post for ${guilds.length} guild(s)`);
}

module.exports = { startAutoPost, stopAutoPost, initAllAutoPost, postAutomatedMessage };
