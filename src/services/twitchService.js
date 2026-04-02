const axios = require('axios');
const Guild = require('../models/Guild');
const { buildEmbed } = require('../utils/embedBuilder');
const logger = require('../utils/logger');

let _accessToken = null;
let _tokenExpiresAt = 0;

/**
 * Fetches / refreshes the Twitch App Access Token (Client Credentials flow).
 */
async function getAccessToken() {
  if (_accessToken && Date.now() < _tokenExpiresAt - 60_000) return _accessToken;

  const { TWITCH_CLIENT_ID, TWITCH_CLIENT_SECRET } = process.env;
  if (!TWITCH_CLIENT_ID || !TWITCH_CLIENT_SECRET) {
    throw new Error('Twitch credentials not configured (TWITCH_CLIENT_ID / TWITCH_CLIENT_SECRET)');
  }

  const res = await axios.post('https://id.twitch.tv/oauth2/token', null, {
    params: {
      client_id: TWITCH_CLIENT_ID,
      client_secret: TWITCH_CLIENT_SECRET,
      grant_type: 'client_credentials',
    },
  });

  _accessToken = res.data.access_token;
  _tokenExpiresAt = Date.now() + res.data.expires_in * 1000;
  return _accessToken;
}

/**
 * Returns live stream data for a Twitch username, or null if offline.
 *
 * @param {string} username
 * @returns {Promise<object|null>}
 */
async function getStreamStatus(username) {
  try {
    const token = await getAccessToken();
    const res = await axios.get('https://api.twitch.tv/helix/streams', {
      params: { user_login: username },
      headers: {
        'Client-ID': process.env.TWITCH_CLIENT_ID,
        Authorization: `Bearer ${token}`,
      },
    });
    return res.data.data?.[0] || null;
  } catch (err) {
    logger.error(`Twitch API error for ${username}: ${err.message}`);
    return null;
  }
}

/**
 * Fetches user info (avatar, etc.) for a Twitch username.
 */
async function getTwitchUser(username) {
  try {
    const token = await getAccessToken();
    const res = await axios.get('https://api.twitch.tv/helix/users', {
      params: { login: username },
      headers: {
        'Client-ID': process.env.TWITCH_CLIENT_ID,
        Authorization: `Bearer ${token}`,
      },
    });
    return res.data.data?.[0] || null;
  } catch (err) {
    logger.error(`Failed to fetch Twitch user ${username}: ${err.message}`);
    return null;
  }
}

/**
 * Builds the live-alert embed for a stream.
 */
function buildLiveEmbed(stream, user) {
  // Twitch thumbnail URL contains {width} / {height} placeholders
  const thumbnail = stream.thumbnail_url
    .replace('{width}', '1280')
    .replace('{height}', '720');

  return buildEmbed({
    title: `🔴  ${stream.user_name} is LIVE!`,
    description: `**${stream.title}**\n\nPlaying: **${stream.game_name || 'Unknown'}**`,
    color: 0x9146ff, // Twitch purple
    url: `https://twitch.tv/${stream.user_login}`,
    image: thumbnail,
    thumbnail: user?.profile_image_url || null,
    footer: { text: `👁️  ${stream.viewer_count.toLocaleString()} viewers` },
  });
}

/**
 * Polls all tracked streamers for every guild and fires live alerts.
 * Called on an interval from the ready event.
 *
 * @param {import('discord.js').Client} client
 */
async function pollTwitchAlerts(client) {
  const guilds = await Guild.find({
    'modules.twitchAlerts': true,
    'channels.twitchAlerts': { $ne: null },
    'trackedStreamers.0': { $exists: true },
  });

  for (const guild of guilds) {
    const channel = client.channels.cache.get(guild.channels.twitchAlerts);
    if (!channel) continue;

    for (const streamer of guild.trackedStreamers) {
      const stream = await getStreamStatus(streamer.username);

      if (!stream) {
        // Streamer went offline — reset lastAlertedStreamId
        if (streamer.lastAlertedStreamId) {
          await Guild.updateOne(
            { guildId: guild.guildId, 'trackedStreamers.username': streamer.username },
            { $set: { 'trackedStreamers.$.lastAlertedStreamId': null } }
          );
        }
        continue;
      }

      // Deduplicate: only alert once per stream session
      if (stream.id === streamer.lastAlertedStreamId) continue;

      const user = await getTwitchUser(streamer.username);
      const embed = buildLiveEmbed(stream, user);

      try {
        await channel.send({ embeds: [embed] });
        logger.info(`Sent Twitch alert for ${streamer.username} in guild ${guild.guildId}`);

        await Guild.updateOne(
          { guildId: guild.guildId, 'trackedStreamers.username': streamer.username },
          { $set: { 'trackedStreamers.$.lastAlertedStreamId': stream.id } }
        );
      } catch (err) {
        logger.error(`Failed to send Twitch alert: ${err.message}`);
      }
    }
  }
}

/**
 * Starts the polling interval. Polls every 2 minutes.
 * Returns the interval handle so it can be cleared on shutdown.
 *
 * @param {import('discord.js').Client} client
 * @returns {NodeJS.Timeout}
 */
function startTwitchPolling(client) {
  if (!process.env.TWITCH_CLIENT_ID || !process.env.TWITCH_CLIENT_SECRET) {
    logger.warn('Twitch credentials missing — skipping Twitch polling');
    return null;
  }

  const POLL_INTERVAL_MS = 2 * 60 * 1000; // 2 minutes

  // Run immediately, then on interval
  pollTwitchAlerts(client).catch((err) => logger.error(`Twitch initial poll error: ${err.message}`));
  const handle = setInterval(
    () => pollTwitchAlerts(client).catch((e) => logger.error(`Twitch poll error: ${e.message}`)),
    POLL_INTERVAL_MS
  );

  logger.info('Twitch live polling started (every 2 min)');
  return handle;
}

module.exports = { startTwitchPolling, getStreamStatus, getTwitchUser };
