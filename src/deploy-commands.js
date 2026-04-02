/**
 * deploy-commands.js
 *
 * Registers all slash commands with Discord's API.
 *
 * Usage:
 *   node src/deploy-commands.js          → deploy to DISCORD_GUILD_ID (instant, dev)
 *   node src/deploy-commands.js --global → deploy globally (takes up to 1 hour to propagate)
 */

require('dotenv').config();

const { REST, Routes } = require('discord.js');
const path = require('path');
const fs = require('fs');

const { DISCORD_TOKEN, DISCORD_CLIENT_ID, DISCORD_GUILD_ID } = process.env;

if (!DISCORD_TOKEN || !DISCORD_CLIENT_ID) {
  console.error('ERROR: DISCORD_TOKEN and DISCORD_CLIENT_ID must be set in .env');
  process.exit(1);
}

const isGlobal = process.argv.includes('--global');

// Recursively collect all command data
function collectCommands(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  return entries.flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return collectCommands(full);
    if (!entry.name.endsWith('.js')) return [];

    try {
      const command = require(full);
      if (command.data) return [command.data.toJSON()];
    } catch (e) {
      console.warn(`Skipping ${full}: ${e.message}`);
    }
    return [];
  });
}

const commandsDir = path.join(__dirname, 'commands');
const commands = collectCommands(commandsDir);

const rest = new REST({ version: '10' }).setToken(DISCORD_TOKEN);

(async () => {
  console.log(`Registering ${commands.length} slash command(s) ${isGlobal ? 'globally' : `to guild ${DISCORD_GUILD_ID}`}...`);

  try {
    let data;

    if (isGlobal) {
      data = await rest.put(Routes.applicationCommands(DISCORD_CLIENT_ID), { body: commands });
    } else {
      if (!DISCORD_GUILD_ID) {
        console.error('ERROR: DISCORD_GUILD_ID must be set for guild-scoped deployment (or use --global)');
        process.exit(1);
      }
      data = await rest.put(Routes.applicationGuildCommands(DISCORD_CLIENT_ID, DISCORD_GUILD_ID), { body: commands });
    }

    console.log(`✅  Successfully registered ${data.length} command(s).`);
    data.forEach((cmd) => console.log(`   /${cmd.name}`));
  } catch (err) {
    console.error('Failed to register commands:', err);
    process.exit(1);
  }
})();
