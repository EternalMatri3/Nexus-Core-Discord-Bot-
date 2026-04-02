const { Events } = require('discord.js');
const { handleXp } = require('../services/xpService');
const { getGuildConfig } = require('../utils/guildConfig');
const logger = require('../utils/logger');

module.exports = {
  name: Events.MessageCreate,

  async execute(client, message) {
    // Ignore bots, DMs, and system messages
    if (message.author.bot) return;
    if (!message.guild) return;
    if (message.system) return;

    // Ignore very short messages to reduce spam rewards (e.g. "ok", "lol")
    if (message.content.trim().length < 2) return;

    try {
      const guildConfig = await getGuildConfig(message.guild.id);
      await handleXp(message, guildConfig);
    } catch (err) {
      logger.error(`messageCreate handler error: ${err.message}`);
    }
  },
};
