# 🤖 Discord Bot Control & Live Transmitter

Sistema de **Painel Web com Transmissor de Canais do Discord em Tempo Real (Live Relay)**.

Com esta aplicação, você pode visualizar instantaneamente o chat de qualquer canal de texto do Discord e digitar pela web para **conversar no servidor como se fosse o próprio bot**.

---

## ✨ Funcionalidades

- 📡 **Transmissão ao Vivo (Live Stream)**: Atualização em tempo real de mensagens, avatares, fotos, anexos, respostas e edições via WebSockets.
- 💬 **Enviar e Responder como Bot**: Digite pela interface web para enviar mensagens e respostas (`reply`) no canal do Discord.
- ⏱️ **Formatação Inteligente de Data/Hora**: Exibe a data das mensagens no formato `Hoje às 14:30`, `Ontem às 22:15` ou `04/07/2026 às 01:46`.
- 🧭 **Lista de Servidores e Canais**: Busca automaticamente os servidores do bot e permite selecionar qualquer canal com um clique.
- 🟢 **Gerenciador de Presença**: Altere o status do bot no Discord (Online, Ausente, Ocupado, Invisível) e frases de atividade.
- 🌐 **Compatível com Proxy & Portas**: Funciona dinamicamente em portas normais (`http://localhost:3000`) e atrás de proxies reversos (DanBot Host, NsCode, Docker).

---

## 🛠️ Requisitos

- **Node.js**: v17 ou superior.
- **Conta no Discord** com permissões no [Discord Developer Portal](https://discord.com/developers/applications).

---

## 🚀 Passo a Passo de Configuração

### 1. Configurar o Bot no Discord Developer Portal

1. Acesse o [Discord Developer Portal](https://discord.com/developers/applications).
2. Crie uma aplicação, vá na aba **Bot** e clique em **Reset Token** para copiar o **Token do Bot**.
3. **MUITO IMPORTANTEMENTE:** Na aba **Bot**, ative a opção:
   - ✅ **MESSAGE CONTENT INTENT** *(Necessário para o bot conseguir ler o conteúdo das mensagens)*.
4. Adicione o bot ao seu servidor do Discord usando a URL gerada na aba **OAuth2** -> **URL Generator** (Com escopos `bot` e permissões de `Send Messages` e `Read Message History`).

---

### 2. Configurar o Arquivo `.env`

Abra o arquivo `.env` na raiz do projeto e insira o seu Token:

```env
# Token do seu Bot do Discord
DISCORD_TOKEN=seu_token_aqui

# Porta onde a aplicação irá rodar (Padrão: 3000)
PORT=3000
```

---

### 3. Iniciar a Aplicação

No terminal do projeto, execute:

```bash
# 1. Instalar as dependências (apenas na primeira vez)
npm install

# 2. Iniciar o site e a API
npm start
```

---

### 4. Acessar o Painel Web

- **Acesso Local / VPS**:  
  👉 `http://localhost:3000`

- **Acesso via Proxy (DanBot Host / NsCode / Docker)**:  
  👉 `http://dono-03.danbot.host:4167/proxy/3000/`

---

## 🌐 Como Criar um Túnel Público para Compartilhar com Amigos

Se você quiser enviar o site para outra pessoa testar na internet sem precisar abrir portas ou configurar servidores:

### 1. Ligue o site normalmente:
```bash
npm start
```

### 2. Em outro terminal, crie o túnel:
```bash
npx localtunnel --port 3000
```

O terminal exibirá um link parecido com:
`your url is: https://nomes-aleatorios.loca.lt`

### 3. Pegue a Senha do Túnel (se a página pedir):
Se a pessoa que abrir o link ver uma tela do *localtunnel* pedindo senha, obtenha a senha rodando este comando:
```bash
curl https://loca.lt/mytunnelpassword
```
Passe o número retornado (ex: `82.38.134.56`) para a pessoa digitar e liberar o acesso.

---

## 📁 Estrutura de Arquivos

```
├── server.js              # Servidor Express, WebSockets e Bot do Discord.js
├── public/                # Interface Web Frontend
│   ├── index.html         # Estrutura HTML5 Minimalista
│   ├── css/style.css      # Estilização CSS Dark Theme Minimalista
│   └── js/app.js          # Lógica do cliente e conexão WebSockets
├── package.json           # Dependências do Node.js
├── .env                   # Variáveis de ambiente (Token e Porta)
└── README.md              # Documentação do Projeto
```
