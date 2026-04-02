# Nexus Core — Discord Bot

A production-ready, modular Discord bot built with **discord.js v14** and **MongoDB**.

---

## Architecture Overview

```
src/
├── index.js                  # Entry point — boots DB, handlers, Discord client
├── deploy-commands.js        # CLI script to register slash commands
│
├── handlers/
│   ├── commandHandler.js     # Recursively loads all /commands files
│   └── eventHandler.js       # Loads all /events files and binds them
│
├── models/                   # Mongoose schemas
│   ├── Guild.js              # Per-server settings, channel bindings, module toggles
│   ├── User.js               # Per-user XP, level, message count (per guild)
│   ├── Message.js            # Automated message / daily prompt pool
│   ├── EmbedTemplate.js      # Saved embed templates
│   ├── ReactionRole.js       # Reaction → role mappings
│   └── TikTokClip.js         # TikTok clip queue
│
├── utils/
│   ├── logger.js             # Winston logger (console + rotating file)
│   ├── embedBuilder.js       # Build EmbedBuilder objects from plain data
│   ├── permissionCheck.js    # Slash command permission guard
│   ├── rateLimiter.js        # In-memory cooldown tracker (XP, etc.)
│   └── guildConfig.js        # Cached guild config fetcher with upsert
│
├── services/                 # Business logic (no Discord API calls here)
│   ├── xpService.js          # Award XP, level-up detection, leaderboard queries
│   ├── automatedMessagingService.js  # Interval-based message posting engine
│   ├── dailyPromptService.js # Cron-based daily question posting
│   ├── twitchService.js      # Twitch API polling + live alert delivery
│   └── tiktokService.js      # TikTok clip queue management
│
├── events/
│   ├── ready.js              # Boots all services on login
│   ├── messageCreate.js      # XP awards
│   ├── interactionCreate.js  # Routes slash commands + buttons
│   ├── messageReactionAdd.js # Reaction-role assignment
│   ├── messageReactionRemove.js # Reaction-role removal
│   └── guildCreate.js        # Auto-creates guild config on join
│
├── commands/
│   ├── admin/
│   │   ├── config.js         # /config view | xp | autopost
│   │   ├── setchannel.js     # /setchannel <feature> <#channel>
│   │   ├── module.js         # /module toggle <module> <true|false>
│   │   └── autopost.js       # /autopost add | remove | list
│   ├── engagement/
│   │   ├── rank.js           # /rank [user]
│   │   ├── leaderboard.js    # /leaderboard [limit]
│   │   └── daily.js          # /daily post | add | schedule | list
│   ├── messaging/
│   │   └── embed.js          # /embed create | send | quick | list | delete
│   ├── social/
│   │   ├── twitch.js         # /twitch add | remove | list | check
│   │   └── tiktok.js         # /tiktok add | post | post_id | queue
│   └── roles/
│       └── reactionrole.js   # /reactionrole add | remove | list
│
└── api/
    └── server.js             # Optional Express REST API (dashboard + webhooks)
```

---

## Tech Stack

| Layer | Choice | Reason |
|---|---|---|
| Runtime | Node.js 18+ | LTS, excellent async support |
| Discord | discord.js v14 | Latest stable, full slash command + interaction API |
| Database | MongoDB + Mongoose | Flexible schema for per-guild config, natural JSON fit |
| Scheduling | node-cron | Reliable cron expressions for daily prompts |
| HTTP | Express | Lightweight API layer for future dashboard |
| Logging | Winston + daily-rotate | Structured logs, automatic rotation |

**Why MongoDB over PostgreSQL?**  
Guild configurations, embed templates, and message pools are naturally document-shaped (nested objects, dynamic fields). MongoDB avoids complex join tables and makes schema evolution trivial as features grow.

---

## Setup

### Prerequisites
- Node.js 18 or higher
- MongoDB instance (local or Atlas)
- A Discord Application + Bot token ([Discord Developer Portal](https://discord.com/developers/applications))
- (Optional) Twitch App credentials for live alerts

### 1. Clone & Install

```bash
git clone https://github.com/eternalmatri3/nexus-core-discord-bot-.git
cd nexus-core-discord-bot-
npm install
```

### 2. Configure Environment

```bash
cp .env.example .env
```

Edit `.env`:

```env
DISCORD_TOKEN=your_bot_token
DISCORD_CLIENT_ID=your_app_client_id
DISCORD_GUILD_ID=your_test_guild_id   # Only needed for guild-scoped command deploy

MONGODB_URI=mongodb://localhost:27017/nexus-core

TWITCH_CLIENT_ID=optional
TWITCH_CLIENT_SECRET=optional

NODE_ENV=development
LOG_LEVEL=info

# Optional REST API
API_PORT=3000
API_SECRET=changeme
```

### 3. Discord Bot Settings

In the Developer Portal under **Bot**:
- Enable **Message Content Intent**
- Enable **Server Members Intent**
- Enable **Presence Intent**

Under **OAuth2 → URL Generator**, select scopes:
- `bot`
- `applications.commands`

Bot permissions required:
- Manage Roles
- Send Messages
- Read Message History
- Add Reactions
- Embed Links
- View Channels

### 4. Register Slash Commands

```bash
# Deploy to your test guild instantly (recommended during development)
npm run deploy

# Deploy globally (takes up to 1 hour to propagate)
node src/deploy-commands.js --global
```

### 5. Start the Bot

```bash
# Development (auto-restart on changes)
npm run dev

# Production
npm start
```

---

## Feature Guide

### Automated Message System

The bot maintains a pool of messages per category (questions, tips, announcements).
It picks randomly from the pool, ensures no repeats until the pool is exhausted, then resets.

```
/autopost add content:"What's your favourite game?" category:question
/autopost add content:"You can use /rank to check your XP!" category:tip
/setchannel autopost #general
/module toggle autopost true
/config autopost interval:30     ← post every 30 minutes
```

### XP & Leveling

Users earn XP for every message they send (respects a per-guild cooldown to prevent spam).
Level-up notifications are posted to the configured channel.

```
/config xp per_message:10 cooldown:60 level_multiplier:150
/setchannel levelup #level-ups
/rank                      ← your rank
/rank user:@someone        ← someone else's rank
/leaderboard               ← top 10
```

Formula: `XP required for next level = (current_level + 1) × level_multiplier`

### Daily Prompts

Pulls a random question from the daily prompt pool on a cron schedule.

```
/daily add content:"If you could live anywhere, where would it be?"
/daily add content:"What game have you played the most hours on?"
/setchannel daily #daily-questions
/module toggle daily true
/daily schedule cron:"0 9 * * *"    ← 09:00 UTC every day
/daily post                          ← trigger manually
```

### Twitch Alerts

Polls the Twitch API every 2 minutes. Sends a rich embed when a tracked streamer goes live.
Deduplicates by stream ID so you only get one alert per stream session.

```
/setchannel twitch #stream-alerts
/module toggle twitch true
/twitch add username:shroud
/twitch list
/twitch check username:shroud    ← instant status check
```

### TikTok Clips

Queue clips and post them on demand or one-by-one.

```
/tiktok add url:https://tiktok.com/... title:"Funny clip" description:"Check this out"
/setchannel tiktok #tiktok-drops
/tiktok queue        ← see pending clips
/tiktok post         ← post the next one
```

### Rich Embeds (Mee6-style)

```
/embed create name:welcome title:"Welcome to the Server!" description:"Read the rules in #rules." color:#5865F2
/embed send name:welcome channel:#welcome
/embed quick title:"Announcement" description:"Server is going offline for maintenance." color:#e74c3c
/embed list
/embed delete name:welcome
```

### Reaction Roles

```
/reactionrole add message_id:123456789 emoji:🎮 role:@Gamer channel:#roles
/reactionrole list
/reactionrole remove message_id:123456789 emoji:🎮
```

Users react to the message → role is assigned.  
Users remove reaction → role is removed.  
Bindings persist across restarts.

---

## REST API

Started automatically when `API_PORT` is set.

| Method | Endpoint | Auth | Description |
|---|---|---|---|
| GET | `/health` | None | Uptime check |
| GET | `/api/guilds` | Bearer | List all guild configs |
| GET | `/api/guilds/:id/leaderboard` | Bearer | Top users |
| GET | `/api/guilds/:id/users/:userId` | Bearer | Single user stats |

Set `Authorization: Bearer <API_SECRET>` header for authenticated endpoints.

---

## Scaling Suggestions

### Sharding
When your bot reaches 2,500+ guilds, Discord requires sharding.
discord.js has built-in `ShardingManager` support:

```js
// shard.js
const { ShardingManager } = require('discord.js');
const manager = new ShardingManager('./src/index.js', { token: process.env.DISCORD_TOKEN });
manager.on('shardCreate', (shard) => console.log(`Launched shard ${shard.id}`));
manager.spawn();
```

### Rate Limiter — Redis
Replace the in-memory `Map` in `utils/rateLimiter.js` with a Redis store (e.g. `ioredis`) so multiple shards share cooldown state.

### Caching
`utils/guildConfig.js` already caches guild documents for 5 minutes. For a heavily active bot, consider Redis-backed caching.

### Process Management
Use PM2 in production:
```bash
npm install -g pm2
pm2 start src/index.js --name nexus-core
pm2 startup && pm2 save
```

### Environment Separation
Use separate `.env.development` / `.env.production` files and the `dotenv-flow` package.

---

## Contributing

1. Branch from `main`
2. One feature per PR
3. Follow the existing modular pattern — business logic in `services/`, Discord API in `commands/` and `events/`
