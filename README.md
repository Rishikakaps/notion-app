# Notion Clone — Self-Hosted

A personal Notion-like workspace for two users, running on Docker.

## Prerequisites
- Docker + Docker Compose installed
- An Anthropic API key (for AI features) — get one at https://console.anthropic.com

## Setup

### 1. Configure your environment
Copy the example env file and fill in your values:
```bash
cp .env.example .env
```

Edit `.env`:
```
USER1_NAME=yourname
USER1_PASS=yourpassword
USER2_NAME=partnername
USER2_PASS=partnerpassword
JWT_SECRET=any-long-random-string-here
ANTHROPIC_API_KEY=sk-ant-...
```

### 2. Start the app
```bash
docker compose up --build
```

First build takes ~2 minutes. After that, starts in seconds.

### 3. Access it
- **Your machine:** http://localhost:3000
- **Your girlfriend's device (same WiFi):** http://YOUR_LOCAL_IP:3000

To find your local IP:
- Mac: `ipconfig getifaddr en0`
- Windows: `ipconfig` → look for IPv4 Address
- Linux: `ip addr show`

---

## Features

- 📄 **Pages** — create pages with blocks (text, headings, checklists, code, images, etc.)
- 🗄️ **Databases** — table, board (kanban), and calendar views
- 🔗 **Share pages** — private, shared between both users, or public link
- 🤖 **AI** — summarize, rewrite, expand, translate, or ask questions about any page
- 🌙 **Dark mode** — toggle in the sidebar

## Sharing pages with your girlfriend

1. Open any page → click **Share** in the top bar
2. Set to **Shared** — she can now see and edit it
3. Set to **Public** — generates a link anyone can read (no login)

Public pages are accessible at: `http://localhost:3000/public/{page-id}`

## Stopping the app
```bash
docker compose down
```

Your data is saved in a Docker volume (`sqlite_data`) and persists across restarts.

## Resetting all data
```bash
docker compose down -v
```
