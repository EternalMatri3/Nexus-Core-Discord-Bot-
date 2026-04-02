const {
  SlashCommandBuilder,
  PermissionFlagsBits,
  ChannelType,
} = require('discord.js');
const EmbedTemplate = require('../../models/EmbedTemplate');
const { buildEmbed, buildButtonRows, successEmbed, errorEmbed } = require('../../utils/embedBuilder');
const { requirePermissions } = require('../../utils/permissionCheck');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('embed')
    .setDescription('Create, manage, and send rich embed messages')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageMessages)

    // ── Create / update template ─────────────────────────────────────
    .addSubcommand((sub) =>
      sub
        .setName('create')
        .setDescription('Create or overwrite a saved embed template')
        .addStringOption((o) => o.setName('name').setDescription('Template name').setRequired(true))
        .addStringOption((o) => o.setName('title').setDescription('Embed title').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Embed description'))
        .addStringOption((o) =>
          o
            .setName('color')
            .setDescription('Hex colour code, e.g. #5865F2')
        )
        .addStringOption((o) => o.setName('image').setDescription('Image URL'))
        .addStringOption((o) => o.setName('thumbnail').setDescription('Thumbnail URL'))
        .addStringOption((o) => o.setName('footer').setDescription('Footer text'))
    )

    // ── Send template to channel ─────────────────────────────────────
    .addSubcommand((sub) =>
      sub
        .setName('send')
        .setDescription('Send a saved embed template to a channel')
        .addStringOption((o) => o.setName('name').setDescription('Template name').setRequired(true))
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Target channel (defaults to current)')
            .addChannelTypes(ChannelType.GuildText)
        )
    )

    // ── Quick post (no save) ─────────────────────────────────────────
    .addSubcommand((sub) =>
      sub
        .setName('quick')
        .setDescription('Post a one-off embed without saving it')
        .addStringOption((o) => o.setName('title').setDescription('Embed title').setRequired(true))
        .addStringOption((o) => o.setName('description').setDescription('Embed description').setRequired(true))
        .addStringOption((o) => o.setName('color').setDescription('Hex colour, e.g. #5865F2'))
        .addStringOption((o) => o.setName('image').setDescription('Image URL'))
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Target channel (defaults to current)')
            .addChannelTypes(ChannelType.GuildText)
        )
    )

    // ── List templates ───────────────────────────────────────────────
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('List all saved embed templates')
    )

    // ── Delete template ──────────────────────────────────────────────
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Delete a saved embed template')
        .addStringOption((o) => o.setName('name').setDescription('Template name').setRequired(true))
    ),

  async execute(interaction) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageMessages])) return;

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── Create ─────────────────────────────────────────────────────────
    if (sub === 'create') {
      const name = interaction.options.getString('name').toLowerCase().replace(/\s+/g, '-');
      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description');
      const colorStr = interaction.options.getString('color');
      const image = interaction.options.getString('image');
      const thumbnail = interaction.options.getString('thumbnail');
      const footerText = interaction.options.getString('footer');

      // Parse hex colour to integer
      let color = 0x5865f2;
      if (colorStr) {
        const parsed = parseInt(colorStr.replace('#', ''), 16);
        if (!isNaN(parsed)) color = parsed;
      }

      await EmbedTemplate.findOneAndUpdate(
        { guildId, name },
        {
          guildId,
          name,
          title,
          description,
          color,
          image: image || null,
          thumbnail: thumbnail || null,
          footer: { text: footerText || null },
          createdBy: interaction.user.id,
        },
        { upsert: true, new: true }
      );

      // Show preview
      const preview = buildEmbed({ title, description, color, image, thumbnail, footer: { text: footerText } });

      return interaction.reply({
        content: `✅  Template \`${name}\` saved. Preview:`,
        embeds: [preview],
        ephemeral: true,
      });
    }

    // ── Send ───────────────────────────────────────────────────────────
    if (sub === 'send') {
      const name = interaction.options.getString('name').toLowerCase().replace(/\s+/g, '-');
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      const template = await EmbedTemplate.findOne({ guildId, name });
      if (!template) {
        return interaction.reply({ embeds: [errorEmbed(`Template \`${name}\` not found.`)], ephemeral: true });
      }

      const embed = buildEmbed(template.toObject());
      const rows = buildButtonRows(template.buttons || []);

      await channel.send({ embeds: [embed], components: rows });
      return interaction.reply({ embeds: [successEmbed(`Embed sent to ${channel}.`)], ephemeral: true });
    }

    // ── Quick ──────────────────────────────────────────────────────────
    if (sub === 'quick') {
      const title = interaction.options.getString('title');
      const description = interaction.options.getString('description');
      const colorStr = interaction.options.getString('color');
      const image = interaction.options.getString('image');
      const channel = interaction.options.getChannel('channel') || interaction.channel;

      let color = 0x5865f2;
      if (colorStr) {
        const parsed = parseInt(colorStr.replace('#', ''), 16);
        if (!isNaN(parsed)) color = parsed;
      }

      const embed = buildEmbed({ title, description, color, image });
      await channel.send({ embeds: [embed] });
      return interaction.reply({ embeds: [successEmbed(`Embed posted in ${channel}.`)], ephemeral: true });
    }

    // ── List ───────────────────────────────────────────────────────────
    if (sub === 'list') {
      const templates = await EmbedTemplate.find({ guildId }).limit(25).lean();

      if (!templates.length) {
        return interaction.reply({ embeds: [errorEmbed('No templates saved yet. Use `/embed create` to add one.')], ephemeral: true });
      }

      const lines = templates.map((t) => `• \`${t.name}\` — ${t.title || '(no title)'}`);
      const embed = buildEmbed({
        title: '📋  Embed Templates',
        description: lines.join('\n'),
        color: 0x5865f2,
        footer: { text: `${templates.length} template(s)` },
      });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }

    // ── Delete ─────────────────────────────────────────────────────────
    if (sub === 'delete') {
      const name = interaction.options.getString('name').toLowerCase().replace(/\s+/g, '-');
      const result = await EmbedTemplate.deleteOne({ guildId, name });

      if (!result.deletedCount) {
        return interaction.reply({ embeds: [errorEmbed(`Template \`${name}\` not found.`)], ephemeral: true });
      }

      return interaction.reply({ embeds: [successEmbed(`Template \`${name}\` deleted.`)], ephemeral: true });
    }
  },
};
