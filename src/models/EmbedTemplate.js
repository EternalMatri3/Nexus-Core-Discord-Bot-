const { Schema, model } = require('mongoose');

/**
 * Saved embed templates — admins can create named templates and
 * post them to any channel with /embed send <name>.
 */
const embedTemplateSchema = new Schema(
  {
    guildId: { type: String, required: true },
    name: { type: String, required: true },        // unique within guild
    createdBy: { type: String, default: null },    // Discord user ID

    // ── Embed data ───────────────────────────────────────────────────────
    title: { type: String, default: null },
    description: { type: String, default: null },
    color: { type: Number, default: 0x5865f2 },    // Blurple default
    thumbnail: { type: String, default: null },
    image: { type: String, default: null },
    url: { type: String, default: null },

    author: {
      name: { type: String, default: null },
      iconUrl: { type: String, default: null },
      url: { type: String, default: null },
    },

    footer: {
      text: { type: String, default: null },
      iconUrl: { type: String, default: null },
    },

    // Up to 25 fields (Discord limit)
    fields: [
      {
        name: { type: String },
        value: { type: String },
        inline: { type: Boolean, default: false },
      },
    ],

    // Button rows — stored as plain objects, converted to ActionRow on post
    buttons: [
      {
        label: { type: String },
        style: { type: String, enum: ['Primary', 'Secondary', 'Success', 'Danger', 'Link'], default: 'Primary' },
        customId: { type: String, default: null },
        url: { type: String, default: null },
        emoji: { type: String, default: null },
      },
    ],
  },
  { timestamps: true }
);

// Unique template name per guild
embedTemplateSchema.index({ guildId: 1, name: 1 }, { unique: true });

module.exports = model('EmbedTemplate', embedTemplateSchema);
