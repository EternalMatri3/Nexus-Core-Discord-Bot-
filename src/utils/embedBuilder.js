const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');

/**
 * Converts a plain-object template (from DB or command options)
 * into a discord.js EmbedBuilder ready to send.
 *
 * @param {object} data
 * @returns {EmbedBuilder}
 */
function buildEmbed(data) {
  const embed = new EmbedBuilder();

  if (data.title) embed.setTitle(data.title.slice(0, 256));
  if (data.description) embed.setDescription(data.description.slice(0, 4096));
  if (data.color != null) embed.setColor(data.color);
  if (data.url) embed.setURL(data.url);
  if (data.thumbnail) embed.setThumbnail(data.thumbnail);
  if (data.image) embed.setImage(data.image);

  if (data.author?.name) {
    embed.setAuthor({
      name: data.author.name,
      iconURL: data.author.iconUrl || undefined,
      url: data.author.url || undefined,
    });
  }

  if (data.footer?.text) {
    embed.setFooter({
      text: data.footer.text,
      iconURL: data.footer.iconUrl || undefined,
    });
  }

  if (Array.isArray(data.fields)) {
    // Discord allows max 25 fields
    const fields = data.fields.slice(0, 25).map((f) => ({
      name: f.name || '\u200b',
      value: f.value || '\u200b',
      inline: Boolean(f.inline),
    }));
    embed.addFields(fields);
  }

  embed.setTimestamp();

  return embed;
}

/**
 * Converts a button array (from DB or command options) into an
 * array of ActionRowBuilders (max 5 rows × 5 buttons each).
 *
 * @param {Array} buttons
 * @returns {ActionRowBuilder[]}
 */
function buildButtonRows(buttons = []) {
  if (!buttons.length) return [];

  const rows = [];
  // chunk into groups of 5
  for (let i = 0; i < Math.min(buttons.length, 25); i += 5) {
    const chunk = buttons.slice(i, i + 5);
    const row = new ActionRowBuilder();

    for (const btn of chunk) {
      const button = new ButtonBuilder().setLabel(btn.label || 'Button');

      const style = ButtonStyle[btn.style] ?? ButtonStyle.Primary;

      if (btn.style === 'Link') {
        button.setStyle(ButtonStyle.Link).setURL(btn.url || 'https://discord.com');
      } else {
        button.setStyle(style).setCustomId(btn.customId || `btn_${Date.now()}`);
      }

      if (btn.emoji) button.setEmoji(btn.emoji);

      row.addComponents(button);
    }

    rows.push(row);
  }

  return rows;
}

/**
 * Quick helper for consistent error embeds.
 */
function errorEmbed(message) {
  return new EmbedBuilder()
    .setColor(0xe74c3c)
    .setTitle('Error')
    .setDescription(message)
    .setTimestamp();
}

/**
 * Quick helper for consistent success embeds.
 */
function successEmbed(message) {
  return new EmbedBuilder()
    .setColor(0x2ecc71)
    .setDescription(`✅  ${message}`)
    .setTimestamp();
}

module.exports = { buildEmbed, buildButtonRows, errorEmbed, successEmbed };
