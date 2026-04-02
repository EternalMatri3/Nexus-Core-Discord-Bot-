const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getLeaderboard } = require('../../services/xpService');
const { getGuildConfig } = require('../../utils/guildConfig');

const MEDALS = ['🥇', '🥈', '🥉'];

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('Show the top 10 most active members')
    .addIntegerOption((o) =>
      o.setName('limit').setDescription('Number of users to show (1-25, default 10)').setMinValue(1).setMaxValue(25)
    ),

  async execute(interaction) {
    await interaction.deferReply();

    const guildId = interaction.guild.id;
    const limit = interaction.options.getInteger('limit') || 10;

    const [users, cfg] = await Promise.all([
      getLeaderboard(guildId, limit),
      getGuildConfig(guildId),
    ]);

    if (!users.length) {
      return interaction.editReply({ content: 'No activity data yet. Start chatting to earn XP!' });
    }

    const lines = users.map((u, i) => {
      const medal = MEDALS[i] || `**${i + 1}.**`;
      const totalXp = u.xp + u.level * cfg.xp.levelMultiplier;
      return `${medal} <@${u.userId}> — Level \`${u.level}\` · ${totalXp.toLocaleString()} XP · ${u.totalMessages.toLocaleString()} msgs`;
    });

    const embed = new EmbedBuilder()
      .setTitle(`🏆  ${interaction.guild.name} Leaderboard`)
      .setDescription(lines.join('\n'))
      .setColor(0xf1c40f)
      .setThumbnail(interaction.guild.iconURL({ size: 256 }))
      .setFooter({ text: `Top ${users.length} members by XP` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },
};
