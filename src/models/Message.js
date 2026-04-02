const { Schema, model } = require('mongoose');

/**
 * Pool of automated messages / daily prompts.
 * Each document belongs to a guild and has a category tag
 * so the scheduler can pull the right type.
 */
const messageSchema = new Schema(
  {
    guildId: { type: String, required: true },

    // ── Content ─────────────────────────────────────────────────────────
    content: { type: String, required: true },
    category: {
      type: String,
      enum: ['question', 'tip', 'announcement', 'daily_prompt'],
      required: true,
    },

    // Optional embed fields — if provided the bot sends an embed instead of plain text
    embed: {
      title: { type: String, default: null },
      description: { type: String, default: null },
      color: { type: Number, default: null }, // integer colour value
      imageUrl: { type: String, default: null },
      footerText: { type: String, default: null },
    },

    // Who added it and when it was last sent
    addedBy: { type: String, default: null }, // Discord user ID
    lastSentAt: { type: Date, default: null },
    timesPosted: { type: Number, default: 0 },

    enabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

messageSchema.index({ guildId: 1, category: 1 });

module.exports = model('Message', messageSchema);
