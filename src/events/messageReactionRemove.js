const { Events } = require('discord.js');
const ReactionRole = require('../models/ReactionRole');
const logger = require('../utils/logger');

module.exports = {
  name: Events.MessageReactionRemove,

  async execute(client, reaction, user) {
    if (user.bot) return;

    try {
      if (reaction.partial) await reaction.fetch();
      if (reaction.message.partial) await reaction.message.fetch();
    } catch (err) {
      logger.error(`Failed to fetch reaction/message: ${err.message}`);
      return;
    }

    const { message } = reaction;
    if (!message.guild) return;

    const emojiIdentifier = reaction.emoji.id || reaction.emoji.name;

    const mapping = await ReactionRole.findOne({
      guildId: message.guild.id,
      messageId: message.id,
      emoji: emojiIdentifier,
    });

    if (!mapping) return;

    try {
      const member = await message.guild.members.fetch(user.id);
      await member.roles.remove(mapping.roleId);
      logger.debug(`Removed role ${mapping.roleId} from ${user.tag} in ${message.guild.name}`);
    } catch (err) {
      logger.error(`Failed to remove reaction role: ${err.message}`);
    }
  },
};
