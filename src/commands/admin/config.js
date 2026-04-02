const { SlashCommandBuilder, PermissionFlagsBits, EmbedBuilder } = require('discord.js');
const Guild = require('../../models/Guild');
const { getGuildConfig, invalidateCache } = require('../../utils/guildConfig');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('config')
    .setDescription('View or update bot configuration for this server')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    // ── View current config ──────────────────────────────────────────
    .addSubcommand((sub) =>
      sub.setName('view').setDescription('Show the current bot configuration')
    )

    // ── Set XP settings ─────────────────────────────────────────────
    .addSubcommand((sub) =>
      sub
        .setName('xp')
        .setDescription('Configure the XP system')
        .addIntegerOption((o) =>
          o.setName('per_message').setDescription('XP awarded per message (default: 5)').setMinValue(1).setMaxValue(100)
        )
        .addIntegerOption((o) =>
          o.setName('cooldown').setDescription('Cooldown between XP awards in seconds (default: 60)').setMinValue(5).setMaxValue(3600)
        )
        .addIntegerOption((o) =>
          o.setName('level_multiplier').setDescription('XP needed per level = level × multiplier (default: 100)').setMinValue(10).setMaxValue(10000)
        )
    )

    // ── Set auto-post interval ───────────────────────────────────────
    .addSubcommand((sub) =>
      sub
        .setName('autopost')
        .setDescription('Set the auto-post message interval')
        .addIntegerOption((o) =>
          o.setName('interval').setDescription('Minutes between posts (default: 60)').setRequired(true).setMinValue(5).setMaxValue(1440)
        )
    ),

  async execute(interaction) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageGuild])) return;

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── View ──────────────────────────────────────────────────────────
    if (sub === 'view') {
      const cfg = await getGuildConfig(guildId);

      const channelLine = (id) => (id ? `<#${id}>` : '`not set`');
      const yesNo = (v) => (v ? '✅ enabled' : '❌ disabled');

      const embed = new EmbedBuilder()
        .setTitle('⚙️  Nexus Core Configuration')
        .setColor(0x5865f2)
        .addFields(
          {
            name: '📡 Channels',
            value: [
              `Auto-Post: ${channelLine(cfg.channels.autoPost)}`,
              `Level-Up: ${channelLine(cfg.channels.levelUp)}`,
              `Twitch Alerts: ${channelLine(cfg.channels.twitchAlerts)}`,
              `TikTok Posts: ${channelLine(cfg.channels.tiktokPosts)}`,
              `Daily Prompt: ${channelLine(cfg.channels.dailyPrompt)}`,
              `Logs: ${channelLine(cfg.channels.logs)}`,
            ].join('\n'),
            inline: false,
          },
          {
            name: '🧩 Modules',
            value: [
              `Auto-Post: ${yesNo(cfg.modules.autoPost)}`,
              `XP System: ${yesNo(cfg.modules.xpSystem)}`,
              `Twitch Alerts: ${yesNo(cfg.modules.twitchAlerts)}`,
              `TikTok Posts: ${yesNo(cfg.modules.tiktokPosts)}`,
              `Daily Prompt: ${yesNo(cfg.modules.dailyPrompt)}`,
              `Reaction Roles: ${yesNo(cfg.modules.reactionRoles)}`,
            ].join('\n'),
            inline: true,
          },
          {
            name: '⭐ XP Settings',
            value: [
              `XP/message: \`${cfg.xp.xpPerMessage}\``,
              `Cooldown: \`${cfg.xp.xpCooldownSeconds}s\``,
              `Level multiplier: \`${cfg.xp.levelMultiplier}\``,
            ].join('\n'),
            inline: true,
          },
          {
            name: '⏱️  Auto-Post',
            value: `Interval: \`${cfg.autoPost.intervalMinutes} min\``,
            inline: true,
          }
        )
        .setTimestamp();

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── XP settings ───────────────────────────────────────────────────
    if (sub === 'xp') {
      const perMsg = interaction.options.getInteger('per_message');
      const cooldown = interaction.options.getInteger('cooldown');
      const multiplier = interaction.options.getInteger('level_multiplier');

      if (!perMsg && !cooldown && !multiplier) {
        return interaction.reply({ embeds: [errorEmbed('Provide at least one XP setting to update.')], ephemeral: true });
      }

      const update = {};
      if (perMsg) update['xp.xpPerMessage'] = perMsg;
      if (cooldown) update['xp.xpCooldownSeconds'] = cooldown;
      if (multiplier) update['xp.levelMultiplier'] = multiplier;

      await Guild.updateOne({ guildId }, { $set: update });
      invalidateCache(guildId);

      return interaction.reply({ embeds: [successEmbed('XP settings updated.')], ephemeral: true });
    }

    // ── Auto-post interval ─────────────────────────────────────────────
    if (sub === 'autopost') {
      const interval = interaction.options.getInteger('interval');
      await Guild.updateOne({ guildId }, { $set: { 'autoPost.intervalMinutes': interval } });
      invalidateCache(guildId);

      return interaction.reply({
        embeds: [successEmbed(`Auto-post interval set to **${interval} minutes**. Restart auto-post to apply: \`/module toggle autopost\``)],
        ephemeral: true,
      });
    }
  },
};
