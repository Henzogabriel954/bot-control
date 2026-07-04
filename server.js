// Node 17 compatibility polyfill for undici / discord.js
const webStreams = require('stream/web');
if (!globalThis.ReadableStream) globalThis.ReadableStream = webStreams.ReadableStream;
if (!globalThis.TransformStream) globalThis.TransformStream = webStreams.TransformStream;
if (!globalThis.WritableStream) globalThis.WritableStream = webStreams.WritableStream;

require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const path = require('path');
const { 
  Client, 
  GatewayIntentBits, 
  Partials, 
  ActivityType, 
  ChannelType,
  Events
} = require('discord.js');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;
const BOT_TOKEN = process.env.DISCORD_TOKEN || '';

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Discord Client Setup
let discordClient = null;
let currentBotUser = null;

function createDiscordClient() {
  const client = new Client({
    intents: [
      GatewayIntentBits.Guilds,
      GatewayIntentBits.GuildMessages,
      GatewayIntentBits.MessageContent,
      GatewayIntentBits.GuildMembers,
      GatewayIntentBits.GuildMessageTyping,
      GatewayIntentBits.DirectMessages,
      GatewayIntentBits.DirectMessageTyping
    ],
    partials: [Partials.Channel, Partials.Message, Partials.User]
  });

  client.once(Events.ClientReady, () => {
    currentBotUser = {
      id: client.user.id,
      username: client.user.username,
      discriminator: client.user.discriminator,
      tag: client.user.tag,
      avatar: client.user.displayAvatarURL({ dynamic: true }),
      status: client.presence?.status || 'online',
      guildsCount: client.guilds.cache.size,
      ping: client.ws.ping
    };

    console.log(`[BOT] Conectado com sucesso como: ${client.user.tag}`);
    io.emit('bot_ready', currentBotUser);
  });

  client.on('messageCreate', (message) => {
    const formattedMsg = formatDiscordMessage(message);
    io.to(`channel_${message.channelId}`).emit('discord_message', formattedMsg);
  });

  client.on('messageUpdate', (oldMsg, newMsg) => {
    if (!newMsg.channelId) return;
    const formatted = formatDiscordMessage(newMsg);
    io.to(`channel_${newMsg.channelId}`).emit('discord_message_update', formatted);
  });

  client.on('messageDelete', (message) => {
    if (!message.channelId) return;
    io.to(`channel_${message.channelId}`).emit('discord_message_delete', {
      id: message.id,
      channelId: message.channelId
    });
  });

  client.on('typingStart', (typing) => {
    if (typing.user.bot) return;
    io.to(`channel_${typing.channel.id}`).emit('discord_typing', {
      channelId: typing.channel.id,
      user: {
        id: typing.user.id,
        username: typing.user.username,
        avatar: typing.user.displayAvatarURL()
      }
    });
  });

  client.on('error', (err) => {
    console.error('[Discord Error]', err);
    io.emit('bot_error', { message: err.message });
  });

  return client;
}

// Helper to format Discord message cleanly
function formatDiscordMessage(msg) {
  return {
    id: msg.id,
    channelId: msg.channelId,
    content: msg.content || '',
    author: {
      id: msg.author.id,
      username: msg.author.username,
      globalName: msg.author.globalName || msg.author.username,
      avatar: msg.author.displayAvatarURL({ dynamic: true }),
      bot: msg.author.bot
    },
    createdTimestamp: msg.createdTimestamp,
    editedTimestamp: msg.editedTimestamp,
    attachments: msg.attachments ? Array.from(msg.attachments.values()).map(a => ({
      id: a.id,
      name: a.name,
      url: a.url,
      contentType: a.contentType,
      size: a.size
    })) : [],
    embeds: msg.embeds ? msg.embeds.map(e => e.toJSON()) : [],
    reference: msg.reference ? {
      messageId: msg.reference.messageId,
      channelId: msg.reference.channelId
    } : null,
    referencedMessage: msg.referencedMessage ? {
      id: msg.referencedMessage.id,
      author: {
        username: msg.referencedMessage.author?.username,
        avatar: msg.referencedMessage.author?.displayAvatarURL()
      },
      content: msg.referencedMessage.content
    } : null
  };
}

// Start Bot automatically using DISCORD_TOKEN from .env
async function initBot() {
  if (!BOT_TOKEN) {
    console.warn('\n⚠️  [AVISO] DISCORD_TOKEN não foi encontrado no arquivo .env!');
    console.warn('👉 Por favor, insira o token do bot no arquivo .env para conectar.\n');
    return;
  }

  try {
    discordClient = createDiscordClient();
    await discordClient.login(BOT_TOKEN);
  } catch (err) {
    console.error('\n❌ [ERRO DE LOGIN] Falha ao conectar o Bot do Discord:');
    console.error(`👉 ${err.message}`);
    console.error('   Verifique se o token no arquivo .env está correto.\n');
  }
}

initBot();

// REST APIs

// Get Bot Status and Avatar / Name info
app.get('/api/bot/status', (req, res) => {
  if (!discordClient || !discordClient.user) {
    return res.json({ connected: false, tokenConfigured: !!BOT_TOKEN, bot: null });
  }
  return res.json({
    connected: true,
    tokenConfigured: true,
    bot: {
      id: discordClient.user.id,
      username: discordClient.user.username,
      tag: discordClient.user.tag,
      avatar: discordClient.user.displayAvatarURL({ dynamic: true }),
      status: discordClient.presence?.status || 'online',
      guildsCount: discordClient.guilds.cache.size,
      ping: discordClient.ws.ping
    }
  });
});

// Update Bot Status (Presence & Activity)
app.post('/api/bot/presence', (req, res) => {
  if (!discordClient || !discordClient.user) {
    return res.status(400).json({ error: 'Bot não está conectado.' });
  }
  const { status, activityText, activityType } = req.body;

  try {
    let actType = ActivityType.Playing;
    if (activityType === 'LISTENING') actType = ActivityType.Listening;
    if (activityType === 'WATCHING') actType = ActivityType.Watching;

    discordClient.user.setPresence({
      status: status || 'online',
      activities: activityText ? [{ name: activityText, type: actType }] : []
    });

    return res.json({ success: true });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// List Guilds & Text Channels
app.get('/api/bot/guilds', async (req, res) => {
  if (!discordClient || !discordClient.user) {
    return res.status(400).json({ error: 'Bot offline' });
  }

  try {
    const guilds = discordClient.guilds.cache.map(guild => {
      const textChannels = guild.channels.cache
        .filter(c => c.type === ChannelType.GuildText || c.type === ChannelType.GuildAnnouncement)
        .map(c => ({
          id: c.id,
          name: c.name,
          topic: c.topic
        }));

      return {
        id: guild.id,
        name: guild.name,
        icon: guild.iconURL(),
        channels: textChannels
      };
    });

    return res.json({ guilds });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Get Channel Info & Message History
app.get('/api/channels/:channelId', async (req, res) => {
  if (!discordClient || !discordClient.user) {
    return res.status(400).json({ error: 'Bot offline. Verifique o token no .env' });
  }

  const { channelId } = req.params;
  const limit = parseInt(req.query.limit) || 50;

  try {
    const channel = await discordClient.channels.fetch(channelId);
    if (!channel) {
      return res.status(404).json({ error: 'Canal não encontrado.' });
    }

    let channelInfo = {
      id: channel.id,
      name: channel.name || 'Chat Privado',
      type: channel.type,
      topic: channel.topic || '',
      guild: channel.guild ? {
        id: channel.guild.id,
        name: channel.guild.name,
        icon: channel.guild.iconURL()
      } : null
    };

    let messages = [];
    if (channel.isTextBased()) {
      const fetched = await channel.messages.fetch({ limit });
      messages = Array.from(fetched.values()).reverse().map(formatDiscordMessage);
    }

    return res.json({ channel: channelInfo, messages });
  } catch (err) {
    return res.status(400).json({ error: `Erro ao buscar canal: ${err.message}` });
  }
});

// Send Message to Channel via REST
app.post('/api/channels/:channelId/messages', async (req, res) => {
  if (!discordClient || !discordClient.user) {
    return res.status(400).json({ error: 'Bot offline' });
  }

  const { channelId } = req.params;
  const { content, replyToId } = req.body;

  if (!content) {
    return res.status(400).json({ error: 'Conteúdo da mensagem é obrigatório.' });
  }

  try {
    const channel = await discordClient.channels.fetch(channelId);
    if (!channel || !channel.isTextBased()) {
      return res.status(400).json({ error: 'Canal inválido.' });
    }

    const payload = { content };
    if (replyToId) {
      payload.reply = { messageReference: replyToId, failIfNotExists: false };
    }

    const sentMessage = await channel.send(payload);
    return res.json({ success: true, message: formatDiscordMessage(sentMessage) });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
});

// Delete a message by ID
app.delete('/api/channels/:channelId/messages/:messageId', async (req, res) => {
  if (!discordClient || !discordClient.user) {
    return res.status(400).json({ error: 'Bot offline' });
  }

  const { channelId, messageId } = req.params;

  try {
    const channel = await discordClient.channels.fetch(channelId);
    const msg = await channel.messages.fetch(messageId);
    await msg.delete();
    return res.json({ success: true });
  } catch (err) {
    return res.status(400).json({ error: err.message });
  }
});

// Socket.IO Logic
io.on('connection', (socket) => {
  if (discordClient && discordClient.user) {
    socket.emit('bot_ready', currentBotUser);
  }

  socket.on('subscribe_channel', (channelId) => {
    Array.from(socket.rooms).forEach(room => {
      if (room.startsWith('channel_')) {
        socket.leave(room);
      }
    });
    socket.join(`channel_${channelId}`);
  });

  socket.on('send_message', async (data, callback) => {
    const { channelId, content, replyToId } = data;
    if (!discordClient || !discordClient.user) {
      if (callback) callback({ success: false, error: 'Bot não está conectado.' });
      return;
    }

    try {
      const channel = await discordClient.channels.fetch(channelId);
      if (!channel || !channel.isTextBased()) {
        if (callback) callback({ success: false, error: 'Canal inválido.' });
        return;
      }

      const options = { content };
      if (replyToId) {
        options.reply = { messageReference: replyToId, failIfNotExists: false };
      }

      const sent = await channel.send(options);
      if (callback) callback({ success: true, message: formatDiscordMessage(sent) });
    } catch (err) {
      if (callback) callback({ success: false, error: err.message });
    }
  });

  socket.on('send_typing', async (channelId) => {
    if (!discordClient || !discordClient.user) return;
    try {
      const channel = await discordClient.channels.fetch(channelId);
      if (channel && channel.isTextBased()) {
        await channel.sendTyping();
      }
    } catch (e) {}
  });
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`\n❌ [ERRO] A porta ${PORT} já está sendo usada por outro processo.`);
    console.error(`👉 O servidor já está rodando! Acesse: http://localhost:${PORT}\n`);
    process.exit(1);
  } else {
    console.error('[Server Error]', err);
  }
});

server.listen(PORT, () => {
  console.log(`====================================================`);
  console.log(`🚀 Painel Web do Bot de Discord Rodando em:`);
  console.log(`👉 http://localhost:${PORT}`);
  console.log(`====================================================`);
});
