const { Schema, model } = require('mongoose');

/**
 * Per-server configuration stored in MongoDB.
 * Each Discord guild gets one document when the bot first joins.
 */
const guildSchema = new Schema(
  {
    guildId: { type: String, required: true, unique: true },
    name: { type: String, default: 'Unknown Guild' },

    // ── Channel bindings ────────────────────────────────────────────────
    channels: {
      autoPost: { type: String, default: null },       // automated messages
      levelUp: { type: String, default: null },         // XP level-up alerts
      twitchAlerts: { type: String, default: null },    // Twitch live notifications
      tiktokPosts: { type: String, default: null },     // TikTok clip drops
      dailyPrompt: { type: String, default: null },     // daily question channel
      logs: { type: String, default: null },            // bot activity log channel
    },

    // ── Module enable / disable toggles ────────────────────────────────
    modules: {
      autoPost: { type: Boolean, default: false },
      xpSystem: { type: Boolean, default: true },
      twitchAlerts: { type: Boolean, default: false },
      tiktokPosts: { type: Boolean, default: false },
      dailyPrompt: { type: Boolean, default: false },
      reactionRoles: { type: Boolean, default: true },
    },

    // ── Automated posting config ────────────────────────────────────────
    autoPost: {
      intervalMinutes: { type: Number, default: 60 },
      // pool exhaustion tracking — stores IDs of already-sent messages this cycle
      sentIds: [{ type: Schema.Types.ObjectId, ref: 'Message' }],
    },

    // ── Daily prompt config ─────────────────────────────────────────────
    dailyPrompt: {
      cronExpression: { type: String, default: '0 9 * * *' }, // 09:00 every day
      sentIds: [{ type: Schema.Types.ObjectId, ref: 'Message' }],
    },

    // ── Twitch streamers to monitor ─────────────────────────────────────
    trackedStreamers: [
      {
        username: { type: String },
        displayName: { type: String },
        lastAlertedStreamId: { type: String, default: null }, // dedup
      },
    ],

    // ── XP system settings ──────────────────────────────────────────────
    xp: {
      xpPerMessage: { type: Number, default: 5 },
      xpCooldownSeconds: { type: Number, default: 60 },
      levelMultiplier: { type: Number, default: 100 }, // XP needed = level * multiplier
    },
  },
  { timestamps: true }
);

module.exports = model('Guild', guildSchema);
