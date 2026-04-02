const { Schema, model } = require('mongoose');

/**
 * Per-guild user stats (XP, level, message count).
 * Compound index on (guildId, userId) since the same Discord user
 * can be in many guilds with independent XP.
 */
const userSchema = new Schema(
  {
    userId: { type: String, required: true },
    guildId: { type: String, required: true },
    username: { type: String, default: 'Unknown' },

    // ── XP / leveling ───────────────────────────────────────────────────
    xp: { type: Number, default: 0 },
    level: { type: Number, default: 0 },
    totalMessages: { type: Number, default: 0 },

    // ISO timestamp of last XP award — used to enforce the cooldown
    lastXpAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Compound unique index: one document per user per guild
userSchema.index({ guildId: 1, userId: 1 }, { unique: true });

/**
 * XP required to reach a given level.
 * Formula: level * levelMultiplier (passed from guild config).
 */
userSchema.methods.xpForNextLevel = function (levelMultiplier = 100) {
  return (this.level + 1) * levelMultiplier;
};

module.exports = model('User', userSchema);
