const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const Guild = require('../../models/Guild');
const { invalidateCache, getGuildConfig } = require('../../utils/guildConfig');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');
const { startAutoPost, stopAutoPost } = require('../../services/automatedMessagingService');
const { startDailyPrompt, stopDailyPrompt } = require('../../services/dailyPromptService');

const MODULE_KEYS = {
  autopost: 'modules.autoPost',
  xp: 'modules.xpSystem',
  twitch: 'modules.twitchAlerts',
  tiktok: 'modules.tiktokPosts',
  daily: 'modules.dailyPrompt',
  reactionroles: 'modules.reactionRoles',
};

const FRIENDLY = {
  autopost: 'Auto-Post',
  xp: 'XP System',
  twitch: 'Twitch Alerts',
  tiktok: 'TikTok Posts',
  daily: 'Daily Prompt',
  reactionroles: 'Reaction Roles',
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('module')
    .setDescription('Enable or disable bot modules')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addSubcommand((sub) =>
      sub
        .setName('toggle')
        .setDescription('Toggle a module on or off')
        .addStringOption((o) =>
          o
            .setName('module')
            .setDescription('Module to toggle')
            .setRequired(true)
            .addChoices(
              { name: 'Auto-Post', value: 'autopost' },
              { name: 'XP System', value: 'xp' },
              { name: 'Twitch Alerts', value: 'twitch' },
              { name: 'TikTok Posts', value: 'tiktok' },
              { name: 'Daily Prompt', value: 'daily' },
              { name: 'Reaction Roles', value: 'reactionroles' }
            )
        )
        .addBooleanOption((o) =>
          o.setName('enabled').setDescription('true = enable, false = disable').setRequired(true)
        )
    ),

  async execute(interaction, client) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageGuild])) return;

    const sub = interaction.options.getSubcommand();

    if (sub === 'toggle') {
      const mod = interaction.options.getString('module');
      const enabled = interaction.options.getBoolean('enabled');
      const guildId = interaction.guild.id;

      const key = MODULE_KEYS[mod];
      if (!key) return interaction.reply({ embeds: [errorEmbed('Unknown module.')], ephemeral: true });

      await Guild.updateOne({ guildId }, { $set: { [key]: enabled } }, { upsert: true });
      invalidateCache(guildId);

      // Side-effects: start/stop background services that depend on the module
      if (mod === 'autopost') {
        if (enabled) await startAutoPost(client, guildId);
        else stopAutoPost(guildId);
      }

      if (mod === 'daily') {
        if (enabled) await startDailyPrompt(client, guildId);
        else stopDailyPrompt(guildId);
      }

      const state = enabled ? '✅ enabled' : '❌ disabled';
      return interaction.reply({
        embeds: [successEmbed(`Module **${FRIENDLY[mod]}** is now **${state}**.`)],
        ephemeral: true,
      });
    }
  },
};
