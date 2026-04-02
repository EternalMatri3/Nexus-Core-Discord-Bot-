const { Events } = require('discord.js');
const logger = require('../utils/logger');
const { initAllAutoPost } = require('../services/automatedMessagingService');
const { initAllDailyPrompts } = require('../services/dailyPromptService');
const { startTwitchPolling } = require('../services/twitchService');

module.exports = {
  name: Events.ClientReady,
  once: true,

  async execute(client) {
    logger.info(`Nexus Core online as ${client.user.tag} (${client.user.id})`);
    logger.info(`Serving ${client.guilds.cache.size} guild(s)`);

    // Set a rich presence
    client.user.setPresence({
      activities: [{ name: '/help | Nexus Core', type: 3 }], // 3 = Watching
      status: 'online',
    });

    // Boot all persistent services
    try {
      await initAllAutoPost(client);
      await initAllDailyPrompts(client);
      startTwitchPolling(client);
    } catch (err) {
      logger.error(`Service init error: ${err.message}`);
    }

    logger.info('All services initialised');
  },
};
