/**
 * Discord Bot Web Control & Live Transmitter - Proxy Compatible Script
 */

document.addEventListener('DOMContentLoaded', () => {
  // Base Path Detection for Reverse Proxies (e.g., /proxy/3000/)
  const getBasePath = () => {
    let p = window.location.pathname;
    if (!p.endsWith('/')) p += '/';
    return p;
  };
  const basePath = getBasePath();

  // Socket.IO with dynamic proxy path support
  const socketPath = (basePath + 'socket.io').replace(/\/+/g, '/');
  const socket = typeof io !== 'undefined' ? io({ path: socketPath }) : { on: () => {}, emit: () => {} };

  // App State
  const state = {
    botConnected: false,
    botUser: null,
    activeChannelId: null,
    activeChannelInfo: null,
    messages: [],
    replyTarget: null,
    recentChannels: JSON.parse(localStorage.getItem('discord_recent_channels') || '[]'),
    typingUsers: new Map(),
    autoScroll: true
  };

  // DOM Elements - Header & Bot Profile Badge
  const botBadge = document.getElementById('botBadge');
  const botAvatar = document.getElementById('botAvatar');
  const botName = document.getElementById('botName');
  const botStatusDot = document.getElementById('botStatusDot');
  const botStatusText = document.getElementById('botStatusText');
  const botSenderName = document.getElementById('botSenderName');
  const btnOpenPresenceModal = document.getElementById('btnOpenPresenceModal');

  // DOM Elements - Sidebar
  const inputChannelId = document.getElementById('inputChannelId');
  const btnConnectChannel = document.getElementById('btnConnectChannel');
  const recentChannelsList = document.getElementById('recentChannelsList');
  const btnClearHistory = document.getElementById('btnClearHistory');
  const guildsContainer = document.getElementById('guildsContainer');
  const btnRefreshGuilds = document.getElementById('btnRefreshGuilds');

  // DOM Elements - Chat Header
  const activeChannelName = document.getElementById('activeChannelName');
  const activeChannelTopic = document.getElementById('activeChannelTopic');
  const activeChannelIcon = document.getElementById('activeChannelIcon');
  const liveStreamBadge = document.getElementById('liveStreamBadge');
  const inputSearchChat = document.getElementById('inputSearchChat');
  const btnCopyChannelId = document.getElementById('btnCopyChannelId');
  const btnClearMessages = document.getElementById('btnClearMessages');
  const btnRefreshMessages = document.getElementById('btnRefreshMessages');

  // DOM Elements - Messages Wrapper & Input
  const chatMessagesWrapper = document.getElementById('chatMessagesWrapper');
  const chatWelcomeState = document.getElementById('chatWelcomeState');
  const messagesList = document.getElementById('messagesList');
  const typingBanner = document.getElementById('typingBanner');
  const typingUsersText = document.getElementById('typingUsersText');
  const btnScrollBottom = document.getElementById('btnScrollBottom');

  // DOM Elements - Reply & Input Form
  const replyBar = document.getElementById('replyBar');
  const replyAuthor = document.getElementById('replyAuthor');
  const replyContent = document.getElementById('replyContent');
  const btnCancelReply = document.getElementById('btnCancelReply');
  const messageInput = document.getElementById('messageInput');
  const btnSendMessage = document.getElementById('btnSendMessage');

  // DOM Elements - Presence Modal
  const presenceModal = document.getElementById('presenceModal');
  const btnClosePresenceModal = document.getElementById('btnClosePresenceModal');
  const btnCancelPresence = document.getElementById('btnCancelPresence');
  const btnUpdatePresence = document.getElementById('btnUpdatePresence');
  const inputActivityText = document.getElementById('inputActivityText');
  const selectActivityType = document.getElementById('selectActivityType');

  // Initialize App
  init();

  function init() {
    setupEventListeners();
    renderRecentChannels();
    checkBotStatus();
  }

  // Check bot status from server using dynamic base path
  async function checkBotStatus() {
    try {
      const res = await fetch(`${basePath}api/bot/status`);
      const data = await res.json();

      if (data.connected && data.bot) {
        updateBotUI(data.bot);
        fetchGuilds();
      } else {
        if (!data.tokenConfigured) {
          botName.textContent = 'Token Não Configurado';
          botStatusText.textContent = 'Adicione DISCORD_TOKEN no .env';
          showNotification('Insira o DISCORD_TOKEN no arquivo .env para conectar.', 'error');
        } else {
          botName.textContent = 'Falha ao Conectar';
          botStatusText.textContent = 'Token inválido no .env';
          showNotification('Falha de login do bot. Verifique o token no .env.', 'error');
        }
      }
    } catch (err) {
      console.error('[App] Failed to check status', err);
    }
  }

  // Update Bot Profile UI
  function updateBotUI(bot) {
    state.botConnected = true;
    state.botUser = bot;

    botAvatar.src = bot.avatar || 'https://cdn.discordapp.com/embed/avatars/0.png';
    botName.textContent = bot.tag || bot.username;
    botSenderName.textContent = bot.username;
    botStatusText.textContent = `Online em ${bot.guildsCount || 0} servidor(es)`;

    botStatusDot.className = 'status-indicator ' + (bot.status || 'online');

    if (state.activeChannelId) {
      messageInput.disabled = false;
      btnSendMessage.disabled = false;
    }
  }

  // Setup Event Handlers
  function setupEventListeners() {
    btnConnectChannel.addEventListener('click', () => {
      const id = inputChannelId.value.trim();
      if (id) connectToChannel(id);
    });

    inputChannelId.addEventListener('keypress', (e) => {
      if (e.key === 'Enter') {
        const id = inputChannelId.value.trim();
        if (id) connectToChannel(id);
      }
    });

    btnClearHistory.addEventListener('click', () => {
      state.recentChannels = [];
      localStorage.removeItem('discord_recent_channels');
      renderRecentChannels();
    });

    btnRefreshGuilds.addEventListener('click', fetchGuilds);

    btnCopyChannelId.addEventListener('click', () => {
      if (state.activeChannelId) {
        navigator.clipboard.writeText(state.activeChannelId);
        showNotification('ID do canal copiado!');
      }
    });

    btnClearMessages.addEventListener('click', () => {
      messagesList.innerHTML = '';
      state.messages = [];
    });

    btnRefreshMessages.addEventListener('click', () => {
      if (state.activeChannelId) connectToChannel(state.activeChannelId);
    });

    inputSearchChat.addEventListener('input', (e) => {
      filterMessages(e.target.value.trim().toLowerCase());
    });

    messageInput.addEventListener('input', autoResizeTextarea);
    messageInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        sendMessage();
      } else {
        if (state.activeChannelId) {
          socket.emit('send_typing', state.activeChannelId);
        }
      }
    });

    btnSendMessage.addEventListener('click', sendMessage);
    btnCancelReply.addEventListener('click', clearReplyTarget);

    chatMessagesWrapper.addEventListener('scroll', handleScroll);
    btnScrollBottom.addEventListener('click', scrollToBottom);

    btnOpenPresenceModal.addEventListener('click', () => {
      if (state.botConnected) openModal(presenceModal);
      else showNotification('Bot offline. Configure o token no .env primeiro.', 'error');
    });

    botBadge.addEventListener('click', () => {
      if (state.botConnected) openModal(presenceModal);
    });

    btnClosePresenceModal.addEventListener('click', () => closeModal(presenceModal));
    btnCancelPresence.addEventListener('click', () => closeModal(presenceModal));
    btnUpdatePresence.addEventListener('click', handleUpdatePresence);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeModal(presenceModal);
    });

    socket.on('bot_ready', (bot) => {
      updateBotUI(bot);
      fetchGuilds();
    });

    socket.on('discord_message', (msg) => {
      if (msg.channelId === state.activeChannelId) {
        appendMessage(msg);
        state.typingUsers.delete(msg.author.id);
        updateTypingBanner();
      }
    });

    socket.on('discord_message_update', (msg) => {
      if (msg.channelId === state.activeChannelId) {
        updateMessageDOM(msg);
      }
    });

    socket.on('discord_message_delete', (data) => {
      if (data.channelId === state.activeChannelId) {
        removeMessageDOM(data.id);
      }
    });

    socket.on('discord_typing', (data) => {
      if (data.channelId === state.activeChannelId) {
        state.typingUsers.set(data.user.id, data.user.username);
        updateTypingBanner();

        setTimeout(() => {
          state.typingUsers.delete(data.user.id);
          updateTypingBanner();
        }, 4000);
      }
    });

    socket.on('bot_error', (data) => {
      showNotification(data.message || 'Erro do Bot', 'error');
    });
  }

  // Connect to Channel with Proxy URL support
  async function connectToChannel(channelId) {
    if (!state.botConnected) {
      showNotification('Bot não está conectado. Insira o DISCORD_TOKEN no .env', 'error');
      return;
    }

    state.activeChannelId = channelId;
    inputChannelId.value = channelId;

    // Highlight active channel in sidebar
    document.querySelectorAll('.channel-tree-item').forEach(el => {
      if (el.dataset.id === channelId) el.classList.add('active');
      else el.classList.remove('active');
    });

    activeChannelName.textContent = 'Carregando...';
    activeChannelTopic.textContent = `Buscando canal ${channelId}...`;

    try {
      const res = await fetch(`${basePath}api/channels/${channelId}`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error || 'Não foi possível carregar o canal');

      state.activeChannelInfo = data.channel;
      state.messages = data.messages || [];

      activeChannelName.textContent = data.channel.name;
      activeChannelTopic.textContent = data.channel.topic ? `Topico: ${data.channel.topic}` : (data.channel.guild ? `Servidor: ${data.channel.guild.name}` : 'Chat Privado');
      activeChannelIcon.className = data.channel.guild ? 'fa-solid fa-hashtag' : 'fa-solid fa-user';
      liveStreamBadge.classList.remove('hidden');

      btnCopyChannelId.disabled = false;
      btnClearMessages.disabled = false;
      btnRefreshMessages.disabled = false;

      messageInput.disabled = false;
      btnSendMessage.disabled = false;

      renderMessagesList(state.messages);
      socket.emit('subscribe_channel', channelId);

      saveRecentChannel({
        id: data.channel.id,
        name: data.channel.name,
        guildName: data.channel.guild?.name || 'DM'
      });

    } catch (err) {
      showNotification(err.message, 'error');
      activeChannelName.textContent = 'Erro de Conexão';
      activeChannelTopic.textContent = err.message;
      liveStreamBadge.classList.add('hidden');
    }
  }

  // Expose to window so inline onclick handlers in HTML work
  window.connectToChannel = connectToChannel;

  function renderMessagesList(msgs) {
    messagesList.innerHTML = '';
    chatWelcomeState.classList.add('hidden');
    messagesList.classList.remove('hidden');

    if (msgs.length === 0) {
      messagesList.innerHTML = `<div class="empty-recent" style="text-align:center; padding:20px;">Nenhuma mensagem neste canal ainda.</div>`;
      return;
    }

    msgs.forEach(msg => {
      const msgEl = createMessageElement(msg);
      messagesList.appendChild(msgEl);
    });

    scrollToBottom();
  }

  function appendMessage(msg) {
    state.messages.push(msg);
    chatWelcomeState.classList.add('hidden');
    messagesList.classList.remove('hidden');

    const msgEl = createMessageElement(msg);
    messagesList.appendChild(msgEl);

    if (state.autoScroll) {
      scrollToBottom();
    } else {
      btnScrollBottom.classList.remove('hidden');
    }
  }

  function formatTimestamp(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const now = new Date();
    
    const isToday = date.toDateString() === now.toDateString();
    
    const yesterday = new Date();
    yesterday.setDate(now.getDate() - 1);
    const isYesterday = date.toDateString() === yesterday.toDateString();
    
    const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
    
    if (isToday) {
      return `Hoje às ${timeStr}`;
    } else if (isYesterday) {
      return `Ontem às ${timeStr}`;
    } else {
      const dateStr = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
      return `${dateStr} às ${timeStr}`;
    }
  }

  function createMessageElement(msg) {
    const div = document.createElement('div');
    div.className = 'msg-item';
    div.dataset.id = msg.id;

    const timeStr = formatTimestamp(msg.createdTimestamp);
    const formattedContent = parseDiscordMarkdown(msg.content);

    let replyHtml = '';
    if (msg.referencedMessage) {
      replyHtml = `
        <div class="msg-reply-ref">
          <span>↳ Resposta a <strong>@${escapeHtml(msg.referencedMessage.author?.username || 'Usuário')}</strong>: ${escapeHtml(msg.referencedMessage.content || '[Mídia]')}</span>
        </div>
      `;
    }

    let attachmentsHtml = '';
    if (msg.attachments && msg.attachments.length > 0) {
      attachmentsHtml = '<div class="msg-attachments">';
      msg.attachments.forEach(att => {
        if (att.contentType && att.contentType.startsWith('image/')) {
          attachmentsHtml += `<img src="${att.url}" alt="${escapeHtml(att.name)}" class="attachment-img" onclick="window.open('${att.url}', '_blank')">`;
        } else {
          attachmentsHtml += `<a href="${att.url}" target="_blank" style="color:var(--accent); font-size:11px;">📎 ${escapeHtml(att.name)}</a>`;
        }
      });
      attachmentsHtml += '</div>';
    }

    let botBadgeHtml = msg.author.bot ? '<span class="bot-tag">BOT</span>' : '';

    div.innerHTML = `
      <img src="${msg.author.avatar}" alt="Avatar" class="msg-avatar">
      <div class="msg-content-block">
        ${replyHtml}
        <div class="msg-header">
          <span class="msg-username">${escapeHtml(msg.author.globalName || msg.author.username)}</span>
          ${botBadgeHtml}
          <span class="msg-timestamp">${timeStr}</span>
        </div>
        <div class="msg-body">${formattedContent}</div>
        ${attachmentsHtml}
      </div>

      <div class="msg-actions">
        <button class="msg-action-btn" onclick="setReplyTarget('${msg.id}', '${escapeHtml(msg.author.username)}', '${escapeHtml(msg.content.substring(0, 30))}')" title="Responder">
          <i class="fa-solid fa-reply"></i>
        </button>
        <button class="msg-action-btn" onclick="navigator.clipboard.writeText('${msg.id}')" title="Copiar ID">
          <i class="fa-solid fa-copy"></i>
        </button>
        ${(state.botUser && msg.author.id === state.botUser.id) ? `
          <button class="msg-action-btn" onclick="deleteMessage('${msg.id}')" title="Deletar">
            <i class="fa-solid fa-trash" style="color:var(--red);"></i>
          </button>
        ` : ''}
      </div>
    `;

    return div;
  }

  function updateMessageDOM(msg) {
    const existing = messagesList.querySelector(`.msg-item[data-id="${msg.id}"]`);
    if (existing) {
      const bodyEl = existing.querySelector('.msg-body');
      if (bodyEl) {
        bodyEl.innerHTML = parseDiscordMarkdown(msg.content) + ' <small style="color:var(--text-muted); font-size:9px;">(editado)</small>';
      }
    }
  }

  function removeMessageDOM(messageId) {
    const existing = messagesList.querySelector(`.msg-item[data-id="${messageId}"]`);
    if (existing) existing.remove();
  }

  async function sendMessage() {
    const content = messageInput.value.trim();
    if (!content || !state.activeChannelId) return;

    const payload = {
      channelId: state.activeChannelId,
      content: content,
      replyToId: state.replyTarget?.id || null
    };

    messageInput.value = '';
    autoResizeTextarea();
    clearReplyTarget();

    socket.emit('send_message', payload, (res) => {
      if (!res.success) {
        showNotification(`Erro ao enviar: ${res.error}`, 'error');
      }
    });
  }

  window.deleteMessage = async function(messageId) {
    if (!state.activeChannelId) return;
    try {
      const res = await fetch(`${basePath}api/channels/${state.activeChannelId}/messages/${messageId}`, { method: 'DELETE' });
      if (res.ok) {
        removeMessageDOM(messageId);
        showNotification('Mensagem deletada.');
      } else {
        const data = await res.json();
        showNotification(data.error || 'Erro ao deletar', 'error');
      }
    } catch (err) {
      showNotification(err.message, 'error');
    }
  };

  window.setReplyTarget = function(id, author, text) {
    state.replyTarget = { id, author, text };
    replyAuthor.textContent = author;
    replyContent.textContent = `"${text}"`;
    replyBar.classList.remove('hidden');
    messageInput.focus();
  };

  function clearReplyTarget() {
    state.replyTarget = null;
    replyBar.classList.add('hidden');
  }

  async function fetchGuilds() {
    if (!state.botConnected) return;

    guildsContainer.innerHTML = `<div class="loading-state">Atualizando servidores...</div>`;

    try {
      const res = await fetch(`${basePath}api/bot/guilds`);
      const data = await res.json();

      if (!res.ok) throw new Error(data.error);

      if (!data.guilds || data.guilds.length === 0) {
        guildsContainer.innerHTML = `<div class="loading-state">Nenhum servidor encontrado.</div>`;
        return;
      }

      guildsContainer.innerHTML = '';
      data.guilds.forEach(guild => {
        const item = document.createElement('div');
        item.className = 'guild-item';

        const channelsHtml = guild.channels.map(c => `
          <div class="channel-tree-item ${c.id === state.activeChannelId ? 'active' : ''}" data-id="${c.id}" onclick="connectToChannel('${c.id}')" title="Clique para conectar no canal #${escapeHtml(c.name)}">
            <i class="fa-solid fa-hashtag"></i>
            <span>${escapeHtml(c.name)}</span>
          </div>
        `).join('');

        item.innerHTML = `
          <div class="guild-header" onclick="this.nextElementSibling.classList.toggle('hidden')">
            <span>${escapeHtml(guild.name)}</span>
            <i class="fa-solid fa-chevron-down" style="font-size:10px; color:var(--text-muted);"></i>
          </div>
          <div class="guild-channels">
            ${channelsHtml || '<div style="font-size:10px; padding:4px; color:var(--text-muted);">Sem canais de texto</div>'}
          </div>
        `;
        guildsContainer.appendChild(item);
      });

    } catch (err) {
      guildsContainer.innerHTML = `<div class="loading-state" style="color:var(--red);">Erro ao carregar servidores</div>`;
    }
  }

  function saveRecentChannel(channelObj) {
    let list = state.recentChannels.filter(c => c.id !== channelObj.id);
    list.unshift(channelObj);
    if (list.length > 5) list = list.slice(0, 5);

    state.recentChannels = list;
    localStorage.setItem('discord_recent_channels', JSON.stringify(list));
    renderRecentChannels();
  }

  function renderRecentChannels() {
    recentChannelsList.innerHTML = '';
    if (state.recentChannels.length === 0) {
      recentChannelsList.innerHTML = `<div class="empty-recent">Nenhum canal selecionado</div>`;
      return;
    }

    state.recentChannels.forEach(c => {
      const div = document.createElement('div');
      div.className = 'recent-channel-item' + (c.id === state.activeChannelId ? ' active' : '');
      div.onclick = () => connectToChannel(c.id);

      div.innerHTML = `
        <span class="recent-channel-name"># ${escapeHtml(c.name)}</span>
        <span class="recent-channel-id">${c.id}</span>
      `;
      recentChannelsList.appendChild(div);
    });
  }

  function filterMessages(query) {
    const items = messagesList.querySelectorAll('.msg-item');
    items.forEach(el => {
      const text = el.textContent.toLowerCase();
      el.style.display = (!query || text.includes(query)) ? 'flex' : 'none';
    });
  }

  function updateTypingBanner() {
    if (state.typingUsers.size === 0) {
      typingBanner.classList.add('hidden');
    } else {
      const names = Array.from(state.typingUsers.values()).join(', ');
      typingUsersText.textContent = `${names} está digitando...`;
      typingBanner.classList.remove('hidden');
    }
  }

  async function handleUpdatePresence() {
    const statusRadio = document.querySelector('input[name="presenceStatus"]:checked');
    const status = statusRadio ? statusRadio.value : 'online';
    const activityText = inputActivityText.value.trim();
    const activityType = selectActivityType.value;

    try {
      const res = await fetch(`${basePath}api/bot/presence`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, activityText, activityType })
      });

      if (res.ok) {
        botStatusDot.className = 'status-indicator ' + status;
        closeModal(presenceModal);
        showNotification('Presença do bot atualizada!');
      } else {
        showNotification('Erro ao atualizar presença', 'error');
      }
    } catch (err) {
      showNotification(err.message, 'error');
    }
  }

  function autoResizeTextarea() {
    messageInput.style.height = 'auto';
    messageInput.style.height = Math.min(messageInput.scrollHeight, 120) + 'px';
  }

  function handleScroll() {
    const isAtBottom = chatMessagesWrapper.scrollHeight - chatMessagesWrapper.scrollTop - chatMessagesWrapper.clientHeight < 80;
    state.autoScroll = isAtBottom;
    if (isAtBottom) btnScrollBottom.classList.add('hidden');
  }

  function scrollToBottom() {
    chatMessagesWrapper.scrollTop = chatMessagesWrapper.scrollHeight;
    btnScrollBottom.classList.add('hidden');
    state.autoScroll = true;
  }

  function openModal(modalEl) { modalEl.classList.remove('hidden'); }
  function closeModal(modalEl) { modalEl.classList.add('hidden'); }

  function parseDiscordMarkdown(text) {
    if (!text) return '';
    let safe = escapeHtml(text);
    safe = safe.replace(/```([\s\S]*?)```/g, (m, code) => `<pre><code>${code.trim()}</code></pre>`);
    safe = safe.replace(/`([^`]+)`/g, '<code>$1</code>');
    safe = safe.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    safe = safe.replace(/\*([^*]+)\*/g, '<em>$1</em>');
    safe = safe.replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" style="color:var(--accent);">$1</a>');
    return safe;
  }

  function escapeHtml(str) {
    if (typeof str !== 'string') return '';
    return str.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }

  function showNotification(message, type = 'info') {
    const toast = document.createElement('div');
    toast.style.position = 'fixed';
    toast.style.bottom = '16px';
    toast.style.right = '16px';
    toast.style.background = type === 'error' ? 'var(--red)' : 'var(--accent)';
    toast.style.color = '#fff';
    toast.style.padding = '8px 14px';
    toast.style.borderRadius = '4px';
    toast.style.fontSize = '12px';
    toast.style.zIndex = '9999';
    toast.textContent = message;

    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
  }
});
