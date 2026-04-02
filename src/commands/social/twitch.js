const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const Guild = require('../../models/Guild');
const { getStreamStatus, getTwitchUser } = require('../../services/twitchService');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed, buildEmbed } = require('../../utils/embedBuilder');
const { invalidateCache } = require('../../utils/guildConfig');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('twitch')
    .setDescription('Manage Twitch live alerts')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Track a Twitch streamer')
        .addStringOption((o) =>
          o.setName('username').setDescription('Twitch username').setRequired(true)
        )
    )

    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Stop tracking a Twitch streamer')
        .addStringOption((o) =>
          o.setName('username').setDescription('Twitch username').setRequired(true)
        )
    )

    .addSubcommand((sub) =>
      sub.setName('list').setDescription('Show all tracked streamers')
    )

    .addSubcommand((sub) =>
      sub
        .setName('check')
        .setDescription('Manually check if a streamer is live right now')
        .addStringOption((o) =>
          o.setName('username').setDescription('Twitch username').setRequired(true)
        )
    ),

  async execute(interaction) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageGuild])) return;

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── Add ────────────────────────────────────────────────────────────
    if (sub === 'add') {
      await interaction.deferReply({ ephemeral: true });
      const username = interaction.options.getString('username').toLowerCase();

      const guild = await Guild.findOne({ guildId });
      if (guild?.trackedStreamers.some((s) => s.username === username)) {
        return interaction.editReply({ embeds: [errorEmbed(`**${username}** is already being tracked.`)] });
      }

      // Verify username exists on Twitch
      const twitchUser = await getTwitchUser(username);
      if (!twitchUser) {
        return interaction.editReply({ embeds: [errorEmbed(`Twitch user \`${username}\` not found. Check the spelling.`)] });
      }

      await Guild.updateOne(
        { guildId },
        {
          $push: {
            trackedStreamers: {
              username,
              displayName: twitchUser.display_name,
              lastAlertedStreamId: null,
            },
          },
        },
        { upsert: true }
      );
      invalidateCache(guildId);

      return interaction.editReply({
        embeds: [successEmbed(`Now tracking **${twitchUser.display_name}** on Twitch.\nAlerts will post in the Twitch channel when they go live.`)],
      });
    }

    // ── Remove ─────────────────────────────────────────────────────────
    if (sub === 'remove') {
      const username = interaction.options.getString('username').toLowerCase();

      const result = await Guild.updateOne(
        { guildId },
        { $pull: { trackedStreamers: { username } } }
      );
      invalidateCache(guildId);

      if (!result.modifiedCount) {
        return interaction.reply({ embeds: [errorEmbed(`**${username}** is not in the tracking list.`)], ephemeral: true });
      }

      return interaction.reply({ embeds: [successEmbed(`Stopped tracking **${username}**.`)], ephemeral: true });
    }

    // ── List ───────────────────────────────────────────────────────────
    if (sub === 'list') {
      const guild = await Guild.findOne({ guildId });
      const streamers = guild?.trackedStreamers || [];

      if (!streamers.length) {
        return interaction.reply({ embeds: [errorEmbed('No streamers are being tracked. Add one with `/twitch add`.')], ephemeral: true });
      }

      const lines = streamers.map((s) => `• **${s.displayName}** (\`${s.username}\`)`);
      const embed = buildEmbed({
        title: '📡  Tracked Twitch Streamers',
        description: lines.join('\n'),
        color: 0x9146ff,
        footer: { text: `${streamers.length} streamer(s) tracked • polling every 2 min` },
      });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── Check ──────────────────────────────────────────────────────────
    if (sub === 'check') {
      await interaction.deferReply({ ephemeral: true });
      const username = interaction.options.getString('username').toLowerCase();

      const stream = await getStreamStatus(username);

      if (!stream) {
        return interaction.editReply({ embeds: [buildEmbed({ title: `${username} is Offline`, color: 0x808080, description: 'This streamer is not currently live.' })] });
      }

      const twitchUser = await getTwitchUser(username);
      const thumbnail = stream.thumbnail_url.replace('{width}', '1280').replace('{height}', '720');

      const embed = buildEmbed({
        title: `🔴  ${stream.user_name} is LIVE`,
        description: `**${stream.title}**\nPlaying: **${stream.game_name || 'Unknown'}**`,
        color: 0x9146ff,
        url: `https://twitch.tv/${stream.user_login}`,
        image: thumbnail,
        thumbnail: twitchUser?.profile_image_url || null,
        footer: { text: `👁️  ${stream.viewer_count.toLocaleString()} viewers` },
      });

      return interaction.editReply({ embeds: [embed] });
    }
  },
};
