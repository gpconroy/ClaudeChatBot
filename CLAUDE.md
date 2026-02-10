# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Matrix-themed terminal chatbot landing page for Gary Conroy. Frontend for an n8n webhook chatbot. No build tools, frameworks, package managers, or dependencies — pure HTML/CSS/JS.

## Development

### Static (no server)

Open `index.html` directly in a browser. No build or install step required. Edit files and refresh to see changes.
Without a backend the UI works standalone with placeholder responses.

### With Flask proxy server (recommended for n8n)

```bash
pip install -r requirements.txt
python server.py
```

Open `http://localhost:5000`. The server serves the frontend and proxies chat messages to n8n.

The frontend POSTs `{ "message": "text" }` to `/api/chat`. The Flask server converts this to a GET request to the n8n webhook URL and returns the response.

#### Environment variables

| Variable | Default | Description |
|---|---|---|
| `N8N_WEBHOOK_URL` | `http://localhost:5678/webhook/1d1c...` | n8n webhook GET endpoint |
| `PORT` | `5000` | Port for the Flask server |

### Connecting the n8n Chatbot

The frontend's `N8N_WEBHOOK_URL` in `script.js` is set to `/api/chat`, which routes through the Flask proxy. To change the n8n endpoint, set the `N8N_WEBHOOK_URL` environment variable when running `server.py`.

To revert to standalone mode, set `N8N_WEBHOOK_URL = ''` in `script.js`.

## Architecture

Four files at the root:

- **index.html** — Terminal chat interface with canvas background, scanline overlay, and message I/O
- **styles.css** — Matrix theme using CSS custom properties, CRT effects, responsive breakpoints
- **script.js** — Matrix rain animation, chat send/receive logic, n8n webhook integration, typing indicator
- **server.py** — Flask proxy server: serves static files and proxies POST `/api/chat` to n8n GET webhook
- **requirements.txt** — Python dependencies (flask, requests)

## Design Conventions

- **Color theme:** Matrix green (`#00FF00`) with CSS custom properties (`--matrix-green`, `--matrix-bg`, etc.)
- **Layout:** Fixed-center terminal window (flexbox column) over full-viewport canvas rain
- **Typography:** Monospace stack (`'Courier New', 'Lucida Console', 'Consolas', monospace`)
- **Effects:** CRT scanline overlay, green glow `text-shadow`/`box-shadow`, fade-in message animations
- **Responsive breakpoints:** Base styles, narrow at 600px, small mobile at 380px, tall screens at 800px height
- **Security:** Messages rendered via `textContent` (never `innerHTML`) to prevent XSS
