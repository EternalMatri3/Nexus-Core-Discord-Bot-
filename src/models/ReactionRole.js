const { Schema, model } = require('mongoose');

/**
 * Reaction-role mapping.
 * Keyed on (guildId + messageId + emoji) so the event handler can
 * do a direct O(1) lookup when a reaction is added/removed.
 */
const reactionRoleSchema = new Schema(
  {
    guildId: { type: String, required: true },
    channelId: { type: String, required: true },
    messageId: { type: String, required: true },

    // Emoji can be a Unicode literal (e.g. "👍") or a custom emoji ID (e.g. "123456789")
    emoji: { type: String, required: true },

    roleId: { type: String, required: true },

    // Optional description shown in /reactionrole list
    description: { type: String, default: '' },

    createdBy: { type: String, default: null },
  },
  { timestamps: true }
);

reactionRoleSchema.index({ guildId: 1, messageId: 1, emoji: 1 }, { unique: true });

module.exports = model('ReactionRole', reactionRoleSchema);
