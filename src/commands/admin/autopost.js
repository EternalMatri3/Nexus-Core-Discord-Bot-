const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const Message = require('../../models/Message');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed, buildEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('autopost')
    .setDescription('Manage the automated message pool')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add a message to the pool')
        .addStringOption((o) =>
          o.setName('content').setDescription('Message text').setRequired(true)
        )
        .addStringOption((o) =>
          o
            .setName('category')
            .setDescription('Category')
            .setRequired(true)
            .addChoices(
              { name: 'Question', value: 'question' },
              { name: 'Tip', value: 'tip' },
              { name: 'Announcement', value: 'announcement' }
            )
        )
    )

    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a message from the pool by ID')
        .addStringOption((o) =>
          o.setName('id').setDescription('Message document ID').setRequired(true)
        )
    )

    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('List all messages in the pool')
        .addStringOption((o) =>
          o
            .setName('category')
            .setDescription('Filter by category')
            .addChoices(
              { name: 'Question', value: 'question' },
              { name: 'Tip', value: 'tip' },
              { name: 'Announcement', value: 'announcement' }
            )
        )
    ),

  async execute(interaction) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageGuild])) return;

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── Add ────────────────────────────────────────────────────────────
    if (sub === 'add') {
      const content = interaction.options.getString('content');
      const category = interaction.options.getString('category');

      const msg = await Message.create({ guildId, content, category, addedBy: interaction.user.id });

      return interaction.reply({
        embeds: [successEmbed(`Message added to the **${category}** pool.\nID: \`${msg._id}\``)],
        ephemeral: true,
      });
    }

    // ── Remove ─────────────────────────────────────────────────────────
    if (sub === 'remove') {
      const id = interaction.options.getString('id');

      const result = await Message.deleteOne({ _id: id, guildId }).catch(() => ({ deletedCount: 0 }));

      if (!result.deletedCount) {
        return interaction.reply({ embeds: [errorEmbed('Message not found or does not belong to this server.')], ephemeral: true });
      }

      return interaction.reply({ embeds: [successEmbed('Message removed from pool.')], ephemeral: true });
    }

    // ── List ───────────────────────────────────────────────────────────
    if (sub === 'list') {
      const category = interaction.options.getString('category');
      const query = { guildId };
      if (category) query.category = category;

      const messages = await Message.find(query).limit(20).lean();

      if (!messages.length) {
        return interaction.reply({ embeds: [errorEmbed('No messages found.')], ephemeral: true });
      }

      const lines = messages.map(
        (m) => `\`${m._id}\` [${m.category}] — ${m.content.slice(0, 60)}${m.content.length > 60 ? '…' : ''}`
      );

      const embed = buildEmbed({
        title: `📋  Auto-Post Pool${category ? ` (${category})` : ''}`,
        description: lines.join('\n'),
        color: 0x5865f2,
        footer: { text: `${messages.length} message(s) shown` },
      });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
