const { SlashCommandBuilder, EmbedBuilder } = require('discord.js');
const { getUserRank } = require('../../services/xpService');
const { getGuildConfig } = require('../../utils/guildConfig');
const { errorEmbed } = require('../../utils/embedBuilder');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('rank')
    .setDescription('Check your (or another member\'s) XP rank')
    .addUserOption((o) =>
      o.setName('user').setDescription('User to check (defaults to you)')
    ),

  async execute(interaction) {
    const target = interaction.options.getUser('user') || interaction.user;
    const guildId = interaction.guild.id;

    await interaction.deferReply();

    const result = await getUserRank(guildId, target.id);

    if (!result) {
      return interaction.editReply({
        embeds: [errorEmbed(`${target.username} hasn't earned any XP yet. Start chatting!`)],
      });
    }

    const { user, rank } = result;
    const cfg = await getGuildConfig(guildId);
    const xpNeeded = (user.level + 1) * cfg.xp.levelMultiplier;
    const progress = Math.min(Math.round((user.xp / xpNeeded) * 20), 20); // 20-char bar
    const bar = '█'.repeat(progress) + '░'.repeat(20 - progress);

    const member = await interaction.guild.members.fetch(target.id).catch(() => null);
    const avatarUrl = target.displayAvatarURL({ size: 256 });

    const embed = new EmbedBuilder()
      .setTitle(`${target.username}'s Rank Card`)
      .setThumbnail(avatarUrl)
      .setColor(member?.displayHexColor || 0x5865f2)
      .addFields(
        { name: '🏆 Server Rank', value: `#${rank}`, inline: true },
        { name: '⭐ Level', value: `${user.level}`, inline: true },
        { name: '💬 Messages', value: `${user.totalMessages.toLocaleString()}`, inline: true },
        {
          name: `XP Progress — ${user.xp} / ${xpNeeded}`,
          value: `\`${bar}\` ${Math.round((user.xp / xpNeeded) * 100)}%`,
          inline: false,
        }
      )
      .setFooter({ text: `Total XP: ${user.xp + user.level * cfg.xp.levelMultiplier}` })
      .setTimestamp();

    return interaction.editReply({ embeds: [embed] });
  },
};
