const { Events, InteractionType } = require('discord.js');
const { errorEmbed } = require('../utils/embedBuilder');
const logger = require('../utils/logger');

module.exports = {
  name: Events.InteractionCreate,

  async execute(client, interaction) {
    // ── Slash commands ─────────────────────────────────────────────────
    if (interaction.isChatInputCommand()) {
      const command = client.commands.get(interaction.commandName);

      if (!command) {
        logger.warn(`Unknown command: ${interaction.commandName}`);
        return interaction.reply({
          embeds: [errorEmbed(`Unknown command \`/${interaction.commandName}\``)],
          ephemeral: true,
        });
      }

      try {
        await command.execute(interaction, client);
      } catch (err) {
        logger.error(`Command /${interaction.commandName} error: ${err.message}`, { stack: err.stack });

        const payload = {
          embeds: [errorEmbed('An unexpected error occurred. Please try again later.')],
          ephemeral: true,
        };

        if (interaction.replied || interaction.deferred) {
          await interaction.followUp(payload).catch(() => {});
        } else {
          await interaction.reply(payload).catch(() => {});
        }
      }
      return;
    }

    // ── Autocomplete ───────────────────────────────────────────────────
    if (interaction.isAutocomplete()) {
      const command = client.commands.get(interaction.commandName);
      if (!command?.autocomplete) return;

      try {
        await command.autocomplete(interaction, client);
      } catch (err) {
        logger.error(`Autocomplete error for ${interaction.commandName}: ${err.message}`);
      }
      return;
    }

    // ── Button interactions ────────────────────────────────────────────
    if (interaction.isButton()) {
      // Route button interactions to a handler if needed.
      // For now we log and do nothing — individual commands can defer buttons
      // by setting up collectors or handling customId namespaces.
      logger.debug(`Button interaction: ${interaction.customId} by ${interaction.user.tag}`);
    }
  },
};
