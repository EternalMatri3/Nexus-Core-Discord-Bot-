const { PermissionFlagsBits } = require('discord.js');
const { errorEmbed } = require('./embedBuilder');

/**
 * Validates that the command invoker has the required permissions.
 * Replies with an error embed and returns false if not.
 *
 * @param {import('discord.js').ChatInputCommandInteraction} interaction
 * @param {bigint[]} permissions - Array of PermissionFlagsBits values
 * @returns {boolean}
 */
function requirePermissions(interaction, permissions = [PermissionFlagsBits.ManageGuild]) {
  const member = interaction.member;
  if (!member) return false;

  const missing = permissions.filter((perm) => !member.permissions.has(perm));

  if (missing.length > 0) {
    const names = missing
      .map((p) => Object.keys(PermissionFlagsBits).find((k) => PermissionFlagsBits[k] === p))
      .join(', ');

    interaction.reply({
      embeds: [errorEmbed(`You need the following permissions to use this command: \`${names}\``)],
      ephemeral: true,
    });
    return false;
  }

  return true;
}

/**
 * Returns true if the member has at least one of the given roles.
 *
 * @param {import('discord.js').GuildMember} member
 * @param {string[]} roleIds
 */
function hasAnyRole(member, roleIds = []) {
  return roleIds.some((id) => member.roles.cache.has(id));
}

module.exports = { requirePermissions, hasAnyRole };
