const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const Message = require('../../models/Message');
const { sendDailyPrompt } = require('../../services/dailyPromptService');
const { getGuildConfig } = require('../../utils/guildConfig');
const Guild = require('../../models/Guild');
const { invalidateCache } = require('../../utils/guildConfig');
const { requirePermissions } = require('../../utils/permissionCheck');
const { successEmbed, errorEmbed, buildEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('daily')
    .setDescription('Manage daily prompts')
    .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)

    .addSubcommand((sub) =>
      sub.setName('post').setDescription('Post the daily prompt right now (manual trigger)')
    )

    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add a daily prompt to the pool')
        .addStringOption((o) =>
          o.setName('content').setDescription('The prompt text').setRequired(true)
        )
    )

    .addSubcommand((sub) =>
      sub
        .setName('schedule')
        .setDescription('Set the daily prompt schedule (cron expression)')
        .addStringOption((o) =>
          o
            .setName('cron')
            .setDescription('Cron expression, e.g. "0 9 * * *" = 09:00 every day')
            .setRequired(true)
        )
    )

    .addSubcommand((sub) =>
      sub.setName('list').setDescription('List all daily prompts in the pool')
    ),

  async execute(interaction, client) {
    if (!requirePermissions(interaction, [PermissionFlagsBits.ManageGuild])) return;

    const sub = interaction.options.getSubcommand();
    const guildId = interaction.guild.id;

    // ── Post now ────────────────────────────────────────────────────────
    if (sub === 'post') {
      await interaction.deferReply({ ephemeral: true });
      const cfg = await getGuildConfig(guildId);

      if (!cfg.channels.dailyPrompt) {
        return interaction.editReply({ embeds: [errorEmbed('Set a daily prompt channel first: `/setchannel daily`')] });
      }

      await sendDailyPrompt(client, cfg);
      return interaction.editReply({ embeds: [successEmbed('Daily prompt posted!')] });
    }

    // ── Add prompt ─────────────────────────────────────────────────────
    if (sub === 'add') {
      const content = interaction.options.getString('content');
      const msg = await Message.create({ guildId, content, category: 'daily_prompt', addedBy: interaction.user.id });
      return interaction.reply({
        embeds: [successEmbed(`Prompt added to the pool.\nID: \`${msg._id}\``)],
        ephemeral: true,
      });
    }

    // ── Schedule ───────────────────────────────────────────────────────
    if (sub === 'schedule') {
      const cron = require('node-cron');
      const expr = interaction.options.getString('cron');

      if (!cron.validate(expr)) {
        return interaction.reply({ embeds: [errorEmbed(`Invalid cron expression: \`${expr}\``)], ephemeral: true });
      }

      await Guild.updateOne({ guildId }, { $set: { 'dailyPrompt.cronExpression': expr } }, { upsert: true });
      invalidateCache(guildId);

      // Restart the cron task with the new schedule
      const { startDailyPrompt } = require('../../services/dailyPromptService');
      await startDailyPrompt(client, guildId);

      return interaction.reply({
        embeds: [successEmbed(`Daily prompt schedule updated to \`${expr}\`.\nUse a cron calculator to verify the timing.`)],
        ephemeral: true,
      });
    }

    // ── List ───────────────────────────────────────────────────────────
    if (sub === 'list') {
      const prompts = await Message.find({ guildId, category: 'daily_prompt' }).limit(20).lean();

      if (!prompts.length) {
        return interaction.reply({ embeds: [errorEmbed('No daily prompts in the pool yet.')], ephemeral: true });
      }

      const lines = prompts.map(
        (p) => `\`${p._id}\` — ${p.content.slice(0, 80)}${p.content.length > 80 ? '…' : ''}`
      );

      return interaction.reply({
        embeds: [buildEmbed({ title: '💬  Daily Prompt Pool', description: lines.join('\n'), color: 0x3498db })],
        ephemeral: true,
      });
    }
  },
};
