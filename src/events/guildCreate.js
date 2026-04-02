const { Events } = require('discord.js');
const { getGuildConfig } = require('../utils/guildConfig');
const logger = require('../utils/logger');

module.exports = {
  name: Events.GuildCreate,

  async execute(client, guild) {
    logger.info(`Joined new guild: ${guild.name} (${guild.id})`);

    // Pre-create the guild config document so it's ready immediately
    await getGuildConfig(guild.id).catch((err) => {
      logger.error(`Failed to init guild config for ${guild.id}: ${err.message}`);
    });
  },
};
