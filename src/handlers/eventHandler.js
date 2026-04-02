const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

/**
 * Loads every event file found under src/events/ and binds them to
 * the discord.js client using `.on()` or `.once()`.
 *
 * Each event file must export:
 *   { name: string, once?: boolean, execute(client, ...args) }
 *
 * @param {import('discord.js').Client} client
 */
function loadEvents(client) {
  const eventsDir = path.join(__dirname, '..', 'events');
  const files = fs.readdirSync(eventsDir).filter((f) => f.endsWith('.js'));

  let loaded = 0;

  for (const file of files) {
    try {
      const event = require(path.join(eventsDir, file));

      if (!event.name || !event.execute) {
        logger.warn(`Event file missing name/execute: ${file}`);
        continue;
      }

      const handler = (...args) => event.execute(client, ...args);

      if (event.once) {
        client.once(event.name, handler);
      } else {
        client.on(event.name, handler);
      }

      loaded++;
      logger.debug(`Registered event: ${event.name}${event.once ? ' (once)' : ''}`);
    } catch (err) {
      logger.error(`Failed to load event ${file}: ${err.message}`);
    }
  }

  logger.info(`Events registered: ${loaded}`);
}

module.exports = { loadEvents };
