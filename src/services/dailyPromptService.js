const cron = require('node-cron');
const Guild = require('../models/Guild');
const Message = require('../models/Message');
const { buildEmbed } = require('../utils/embedBuilder');
const logger = require('../utils/logger');

// Map<guildId, cron.ScheduledTask>
const activeTasks = new Map();

/**
 * Picks a random unsent daily prompt, resetting the pool when exhausted.
 */
async function pickDailyPrompt(guild) {
  const all = await Message.find({
    guildId: guild.guildId,
    category: 'daily_prompt',
    enabled: true,
  }).lean();

  if (!all.length) return null;

  const sentIds = guild.dailyPrompt.sentIds.map(String);
  let unsent = all.filter((m) => !sentIds.includes(String(m._id)));

  if (!unsent.length) {
    await Guild.updateOne({ guildId: guild.guildId }, { $set: { 'dailyPrompt.sentIds': [] } });
    unsent = all;
  }

  const chosen = unsent[Math.floor(Math.random() * unsent.length)];

  await Guild.updateOne(
    { guildId: guild.guildId },
    { $addToSet: { 'dailyPrompt.sentIds': chosen._id } }
  );
  await Message.updateOne({ _id: chosen._id }, { $set: { lastSentAt: new Date() }, $inc: { timesPosted: 1 } });

  return chosen;
}

/**
 * Sends the daily prompt to the configured channel.
 */
async function sendDailyPrompt(client, guild) {
  if (!guild.channels.dailyPrompt) return;

  const channel = client.channels.cache.get(guild.channels.dailyPrompt);
  if (!channel) return;

  const prompt = await pickDailyPrompt(guild);
  if (!prompt) return;

  const embed = buildEmbed({
    title: '💬  Daily Question',
    description: prompt.content,
    color: 0x3498db,
    footer: { text: `Today's prompt • ${new Date().toLocaleDateString()}` },
  });

  try {
    await channel.send({ embeds: [embed] });
    logger.info(`Sent daily prompt in guild ${guild.guildId}`);
  } catch (err) {
    logger.error(`Failed to send daily prompt in guild ${guild.guildId}: ${err.message}`);
  }
}

/**
 * Starts or restarts the cron task for a guild's daily prompt.
 */
async function startDailyPrompt(client, guildId) {
  stopDailyPrompt(guildId);

  const guild = await Guild.findOne({ guildId });
  if (!guild || !guild.modules.dailyPrompt || !guild.channels.dailyPrompt) return;

  const expression = guild.dailyPrompt.cronExpression || '0 9 * * *';

  if (!cron.validate(expression)) {
    logger.warn(`Invalid cron expression for guild ${guildId}: ${expression}`);
    return;
  }

  const task = cron.schedule(expression, async () => {
    try {
      const fresh = await Guild.findOne({ guildId });
      if (!fresh?.modules.dailyPrompt) {
        stopDailyPrompt(guildId);
        return;
      }
      await sendDailyPrompt(client, fresh);
    } catch (err) {
      logger.error(`Daily prompt cron error for ${guildId}: ${err.message}`);
    }
  });

  activeTasks.set(guildId, task);
  logger.info(`Daily prompt scheduled for guild ${guildId} (${expression})`);
}

function stopDailyPrompt(guildId) {
  const task = activeTasks.get(guildId);
  if (task) {
    task.stop();
    activeTasks.delete(guildId);
  }
}

/**
 * Called from ready event to restart all daily-prompt tasks.
 */
async function initAllDailyPrompts(client) {
  const guilds = await Guild.find({
    'modules.dailyPrompt': true,
    'channels.dailyPrompt': { $ne: null },
  });
  for (const guild of guilds) {
    await startDailyPrompt(client, guild.guildId);
  }
  logger.info(`Initialised daily prompts for ${guilds.length} guild(s)`);
}

module.exports = { startDailyPrompt, stopDailyPrompt, initAllDailyPrompts, sendDailyPrompt };
