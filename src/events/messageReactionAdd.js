const { Events } = require('discord.js');
const ReactionRole = require('../models/ReactionRole');
const logger = require('../utils/logger');

module.exports = {
  name: Events.MessageReactionAdd,

  async execute(client, reaction, user) {
    if (user.bot) return;

    // Fetch partial objects if needed (required when bot starts after reactions were added)
    try {
      if (reaction.partial) await reaction.fetch();
      if (reaction.message.partial) await reaction.message.fetch();
    } catch (err) {
      logger.error(`Failed to fetch reaction/message: ${err.message}`);
      return;
    }

    const { message } = reaction;
    if (!message.guild) return;

    // Normalise emoji identifier: unicode emoji as-is, custom as the emoji ID
    const emojiIdentifier = reaction.emoji.id || reaction.emoji.name;

    const mapping = await ReactionRole.findOne({
      guildId: message.guild.id,
      messageId: message.id,
      emoji: emojiIdentifier,
    });

    if (!mapping) return;

    try {
      const member = await message.guild.members.fetch(user.id);
      await member.roles.add(mapping.roleId);
      logger.debug(`Added role ${mapping.roleId} to ${user.tag} in ${message.guild.name}`);
    } catch (err) {
      logger.error(`Failed to add reaction role: ${err.message}`);
    }
  },
};
