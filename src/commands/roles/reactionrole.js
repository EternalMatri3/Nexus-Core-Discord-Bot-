const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const ReactionRole = require('../../models/ReactionRole');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed, buildEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reactionrole')
    .setDescription('Manage reaction-role mappings')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageRoles)

    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Bind an emoji on a message to a role')
        .addStringOption((o) => o.setName('message_id').setDescription('ID of the message').setRequired(true))
        .addStringOption((o) =>
          o.setName('emoji').setDescription('Emoji to react with (unicode or custom emoji ID)').setRequired(true)
        )
        .addRoleOption((o) => o.setName('role').setDescription('Role to assign').setRequired(true))
        .addChannelOption((o) => o.setName('channel').setDescription('Channel the message is in (defaults to current)'))
        .addStringOption((o) => o.setName('description').setDescription('Optional description for /reactionrole list'))
    )

    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a reaction-role binding')
        .addStringOption((o) => o.setName('message_id').setDescription('Message ID').setRequired(true))
        .addStringOption((o) => o.setName('emoji').setDescription('Emoji').setRequired(true))
    )

    .addSubcommand((sub) =>
      sub.setName('list').setDescription('List all reaction-role bindings in this server')
    ),

  async execute(interaction) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageRoles])) return;

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── Add ────────────────────────────────────────────────────────────
    if (sub === 'add') {
      const messageId = interaction.options.getString('message_id');
      const emoji = interaction.options.getString('emoji');
      const role = interaction.options.getRole('role');
      const channel = interaction.options.getChannel('channel') || interaction.channel;
      const description = interaction.options.getString('description') || '';

      // Verify the message exists
      const msg = await channel.messages.fetch(messageId).catch(() => null);
      if (!msg) {
        return interaction.reply({
          embeds: [errorEmbed(`Message \`${messageId}\` not found in ${channel}.`)],
          ephemeral: true,
        });
      }

      // Verify the bot can manage the role (must be below bot's highest role)
      const botMember = interaction.guild.members.me;
      if (role.position >= botMember.roles.highest.position) {
        return interaction.reply({
          embeds: [errorEmbed(`I cannot assign **${role.name}** — it must be below my highest role in the role hierarchy.`)],
          ephemeral: true,
        });
      }

      try {
        await ReactionRole.findOneAndUpdate(
          { guildId, messageId, emoji },
          { guildId, channelId: channel.id, messageId, emoji, roleId: role.id, description, createdBy: interaction.user.id },
          { upsert: true, new: true }
        );

        // Add the bot's own reaction to the message so users know which emoji to use
        await msg.react(emoji).catch(() => {
          // Custom emoji might fail if bot doesn't have access — not fatal
        });
      } catch (err) {
        if (err.code === 11000) {
          return interaction.reply({
            embeds: [errorEmbed('A reaction-role binding already exists for that message + emoji combination.')],
            ephemeral: true,
          });
        }
        throw err;
      }

      return interaction.reply({
        embeds: [
          successEmbed(
            `Reaction role added!\nMessage: \`${messageId}\`\nEmoji: ${emoji}\nRole: ${role}`
          ),
        ],
        ephemeral: true,
      });
    }

    // ── Remove ─────────────────────────────────────────────────────────
    if (sub === 'remove') {
      const messageId = interaction.options.getString('message_id');
      const emoji = interaction.options.getString('emoji');

      const result = await ReactionRole.deleteOne({ guildId, messageId, emoji });

      if (!result.deletedCount) {
        return interaction.reply({
          embeds: [errorEmbed('No reaction-role binding found for that message + emoji.')],
          ephemeral: true,
        });
      }

      return interaction.reply({ embeds: [successEmbed('Reaction-role binding removed.')], ephemeral: true });
    }

    // ── List ───────────────────────────────────────────────────────────
    if (sub === 'list') {
      const bindings = await ReactionRole.find({ guildId }).limit(25).lean();

      if (!bindings.length) {
        return interaction.reply({
          embeds: [errorEmbed('No reaction-role bindings set up yet. Use `/reactionrole add` to create one.')],
          ephemeral: true,
        });
      }

      const lines = bindings.map(
        (b) => `${b.emoji} → <@&${b.roleId}> (msg \`${b.messageId}\` in <#${b.channelId}>)${b.description ? `\n  *${b.description}*` : ''}`
      );

      const embed = buildEmbed({
        title: '⚙️  Reaction Role Bindings',
        description: lines.join('\n\n'),
        color: 0x5865f2,
        footer: { text: `${bindings.length} binding(s)` },
      });

      return interaction.reply({ embeds: [embed], ephemeral: true });
    }
  },
};
