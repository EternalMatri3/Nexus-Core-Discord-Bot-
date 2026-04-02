const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { addClip, postClip, postNextClip, getQueue, buildClipEmbed } = require('../../services/tiktokService');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed, buildEmbed } = require('../../utils/embedBuilder');
const { getGuildConfig } = require('../../utils/guildConfig');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('tiktok')
    .setDescription('Manage TikTok clip posting')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add a TikTok clip to the queue')
        .addStringOption((o) => o.setName('url').setDescription('TikTok video URL').setRequired(true))
        .addStringOption((o) => o.setName('title').setDescription('Clip title').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Short description'))
        .addStringOption((o) => o.setName('thumbnail').setDescription('Custom thumbnail URL'))
    )

    .addSubcommand((sub) =>
      sub.setName('post').setDescription('Post the next queued clip to the TikTok channel')
    )

    .addSubcommand((sub) =>
      sub
        .setName('post_id')
        .setDescription('Post a specific clip by its queue ID')
        .addStringOption((o) => o.setName('id').setDescription('Clip document ID').setRequired(true))
    )

    .addSubcommand((sub) =>
      sub.setName('queue').setDescription('Show all unposted clips in the queue')
    ),

  async execute(interaction, client) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageGuild])) return;

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── Add ────────────────────────────────────────────────────────────
    if (sub === 'add') {
      const url = interaction.options.getString('url');
      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description') || '';
      const thumbnailUrl = interaction.options.getString('thumbnail') || null;

      const clip = await addClip({ guildId, url, title, description, thumbnailUrl, addedBy: interaction.user.id });

      return interaction.reply({
        embeds: [successEmbed(`Clip **${title}** added to queue.\nID: \`${clip._id}\``)],
        ephemeral: true,
      });
    }

    // ── Post next ──────────────────────────────────────────────────────
    if (sub === 'post') {
      await interaction.deferReply({ ephemeral: true });
      const cfg = await getGuildConfig(guildId);

      if (!cfg.channels.tiktokPosts) {
        return interaction.editReply({ embeds: [errorEmbed('Set a TikTok channel first: `/setchannel tiktok`')] });
      }

      const posted = await postNextClip(client, guildId);
      if (!posted) {
        return interaction.editReply({ embeds: [errorEmbed('No unposted clips in the queue.')] });
      }

      return interaction.editReply({ embeds: [successEmbed('Next clip posted!')] });
    }

    // ── Post by ID ─────────────────────────────────────────────────────
    if (sub === 'post_id') {
      await interaction.deferReply({ ephemeral: true });
      const id = interaction.options.getString('id');
      const cfg = await getGuildConfig(guildId);

      if (!cfg.channels.tiktokPosts) {
        return interaction.editReply({ embeds: [errorEmbed('Set a TikTok channel first: `/setchannel tiktok`')] });
      }

      const posted = await postClip(client, guildId, id);
      if (!posted) {
        return interaction.editReply({ embeds: [errorEmbed('Clip not found, already posted, or channel missing.')] });
      }

      return interaction.editReply({ embeds: [successEmbed('Clip posted!')] });
    }

    // ── Queue ──────────────────────────────────────────────────────────
    if (sub === 'queue') {
      const clips = await getQueue(guildId);

      if (!clips.length) {
        return interaction.reply({ embeds: [errorEmbed('Queue is empty.')], ephemeral: true });
      }

      const lines = clips.map(
        (c, i) => `**${i + 1}.** \`${c._id}\` — **${c.title}** \n  ${c.url}`
      );

      const embed = buildEmbed({
        title: '🎵  TikTok Clip Queue',
        description: lines.join('\n\n'),
        color: 0x010101,
        footer: { text: `${clips.length} clip(s) in queue` },
      });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
