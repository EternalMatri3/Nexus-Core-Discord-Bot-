const { Schema, model } = require('mongoose');

/**
 * TikTok clip queue.
 * Admins add clips to this collection and the bot either posts them
 * automatically on a schedule or on-demand with /tiktok post.
 */
const tikTokClipSchema = new Schema(
  {
    guildId: { type: String, required: true },
    url: { type: String, required: true },
    title: { type: String, default: 'TikTok Clip' },
    description: { type: String, default: '' },
    thumbnailUrl: { type: String, default: null },
    addedBy: { type: String, default: null },   // Discord user ID

    // Lifecycle tracking
    posted: { type: Boolean, default: false },
    postedAt: { type: Date, default: null },
    postedInChannelId: { type: String, default: null },
  },
  { timestamps: true }
);

tikTokClipSchema.index({ guildId: 1, posted: 1 });

module.exports = model('TikTokClip', tikTokClipSchema);
