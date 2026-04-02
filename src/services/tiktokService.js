const TikTokClip = require('../models/TikTokClip');
const Guild = require('../models/Guild');
const { buildEmbed } = require('../utils/embedBuilder');
const logger = require('../utils/logger');

/**
 * Adds a TikTok clip to the queue.
 */
async function addClip({ guildId, url, title, description, thumbnailUrl, addedBy }) {
  return TikTokClip.create({ guildId, url, title, description, thumbnailUrl, addedBy });
}

/**
 * Builds the clip embed.
 */
function buildClipEmbed(clip) {
  return buildEmbed({
    title: `🎵  ${clip.title}`,
    description: clip.description
      ? `${clip.description}\n\n[Watch on TikTok](${clip.url})`
      : `[Watch on TikTok](${clip.url})`,
    color: 0x010101, // TikTok black
    image: clip.thumbnailUrl || null,
    footer: { text: 'TikTok Clip' },
  });
}

/**
 * Posts a specific clip by ID to the guild's TikTok channel.
 *
 * @param {import('discord.js').Client} client
 * @param {string} guildId
 * @param {string} clipId
 * @returns {Promise<boolean>}
 */
async function postClip(client, guildId, clipId) {
  const guild = await Guild.findOne({ guildId });
  if (!guild?.channels.tiktokPosts) return false;

  const channel = client.channels.cache.get(guild.channels.tiktokPosts);
  if (!channel) return false;

  const clip = await TikTokClip.findOne({ _id: clipId, guildId });
  if (!clip || clip.posted) return false;

  const embed = buildClipEmbed(clip);

  try {
    await channel.send({ embeds: [embed] });
    clip.posted = true;
    clip.postedAt = new Date();
    clip.postedInChannelId = channel.id;
    await clip.save();
    logger.info(`Posted TikTok clip ${clipId} in guild ${guildId}`);
    return true;
  } catch (err) {
    logger.error(`Failed to post TikTok clip: ${err.message}`);
    return false;
  }
}

/**
 * Posts the next unposted clip in the queue.
 */
async function postNextClip(client, guildId) {
  const clip = await TikTokClip.findOne({ guildId, posted: false }).sort({ createdAt: 1 });
  if (!clip) return false;
  return postClip(client, guildId, String(clip._id));
}

/**
 * Lists all unposted clips for a guild.
 */
async function getQueue(guildId) {
  return TikTokClip.find({ guildId, posted: false }).sort({ createdAt: 1 }).lean();
}

module.exports = { addClip, postClip, postNextClip, getQueue, buildClipEmbed };
