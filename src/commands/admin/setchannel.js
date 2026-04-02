const { SlashCommandBuilder, PermissionFlagsBits, ChannelType } = require('discord.js');
const Guild = require('../../models/Guild');
const { invalidateCache } = require('../../utils/guildConfig');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

const CHANNEL_KEYS = {
  autopost: 'channels.autoPost',
  levelup: 'channels.levelUp',
  twitch: 'channels.twitchAlerts',
  tiktok: 'channels.tiktokPosts',
  daily: 'channels.dailyPrompt',
  logs: 'channels.logs',
};

const FRIENDLY = {
  autopost: 'Auto-Post',
  levelup: 'Level-Up Notifications',
  twitch: 'Twitch Alerts',
  tiktok: 'TikTok Posts',
  daily: 'Daily Prompt',
  logs: 'Bot Logs',
};

module.exports = {
  data: new SlashCommandBuilder()
    .setName('setchannel')
    .setDescription('Assign a channel for a bot feature')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
    .addStringOption((o) =>
      o
        .setName('feature')
        .setDescription('Which feature to configure')
        .setRequired(true)
        .addChoices(
          { name: 'Auto-Post', value: 'autopost' },
          { name: 'Level-Up Notifications', value: 'levelup' },
          { name: 'Twitch Alerts', value: 'twitch' },
          { name: 'TikTok Posts', value: 'tiktok' },
          { name: 'Daily Prompt', value: 'daily' },
          { name: 'Bot Logs', value: 'logs' }
        )
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('The text channel to use (omit to clear)')
        .addChannelTypes(ChannelType.GuildText)
    ),

  async execute(interaction) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageGuild])) return;

    const feature = interaction.options.getString('feature');
    const channel = interaction.options.getChannel('channel');
    const guildId = interaction.guild.id;

    const key = CHANNEL_KEYS[feature];
    if (!key) return interaction.reply({ embeds: [errorEmbed('Unknown feature.')], ephemeral: true });

    await Guild.updateOne(
      { guildId },
      { $set: { [key]: channel ? channel.id : null } },
      { upsert: true }
    );
    invalidateCache(guildId);

    const msg = channel
      ? `**${FRIENDLY[feature]}** channel set to ${channel}.`
      : `**${FRIENDLY[feature]}** channel cleared.`;

    return interaction.reply({ embeds: [successEmbed(msg)], ephemeral: true });
  },
};
