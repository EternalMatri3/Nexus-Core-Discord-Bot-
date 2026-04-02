const { Collection } = require('discord.js');
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

/**
 * Recursively finds all *.js files inside a directory.
 */
function getJsFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    return entry.isDirectory() ? getJsFiles(full) : entry.name.endsWith('.js') ? [full] : [];
  });
}

/**
 * Loads every command file found under src/commands/ and registers
 * them on `client.commands` (a discord.js Collection).
 *
 * Each command file must export:
 *   { data: SlashCommandBuilder, execute(interaction) }
 *
 * @param {import('discord.js').Client} client
 */
function loadCommands(client) {
  client.commands = new Collection();

  const commandsDir = path.join(__dirname, '..', 'commands');
  const files = getJsFiles(commandsDir);

  let loaded = 0;
  let failed = 0;

  for (const file of files) {
    try {
      const command = require(file);

      if (!command.data || !command.execute) {
        logger.warn(`Command file missing data/execute: ${file}`);
        continue;
      }

      client.commands.set(command.data.name, command);
      loaded++;
      logger.debug(`Loaded command: ${command.data.name}`);
    } catch (err) {
      failed++;
      logger.error(`Failed to load command ${file}: ${err.message}`);
    }
  }

  logger.info(`Commands loaded: ${loaded} OK, ${failed} failed`);
}

module.exports = { loadCommands };
