# WhatsApp Autonomous AI Relationship & Conversation Agent

A full-stack 24/7 WhatsApp autonomous conversational agent with 2-layer memory, Whisper voice note transcription, real-time Socket.IO Admin Dashboard, and instant Human Takeover.

## Architecture

```text
Meta WhatsApp Cloud API
   │  (GET verification / POST webhook)
   ▼
/backend (Node.js + Express + TypeScript + Socket.IO)
   ├── Idempotent deduplication via whatsappMessageId (in-flight set + unique DB constraint)
   ├── Audio messages (.ogg) ──► Meta Media Download ──► Whisper API (Groq / OpenAI)
   ├── PostgreSQL (Neon) via Prisma ORM (Contact, Message, AgentConfig)
   ├── If isAiPaused === true ──► Stop & wait for Human Admin reply
   ├── 2-Layer AI Engine (Last 20 messages + Long-Term profileSummary + System Prompt)
   ├── Async Background Memory Updater (every 6 user messages)
   └── Socket.IO real-time events (new_message, contact_updated, config_updated)
   ▼
/frontend (Vite + React + TypeScript + Tailwind CSS)
   ├── Left Sidebar: Contact search, filter pills, unread indicator, AI Active / Human Takeover badges
   ├── Center Panel: Real-time thread, Take Over / Resume AI toggle, manual composer
   └── Right Sidebar: Editable Long-Term Memory (profileSummary) + Agent Personality Settings modal
```

## Folder Structure

```text
whatsup/
├── backend/
│   ├── prisma/schema.prisma
│   ├── src/
│   │   ├── config/env.ts
│   │   ├── lib/prisma.ts
│   │   ├── lib/socket.ts
│   │   ├── routes/admin.routes.ts
│   │   ├── routes/webhook.routes.ts
│   │   ├── services/ai.service.ts
│   │   ├── services/whatsapp.service.ts
│   │   ├── services/whisper.service.ts
│   │   └── index.ts
│   ├── .env.example
│   ├── package.json
│   └── tsconfig.json
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── ChatPanel.tsx
    │   │   ├── ContactSidebar.tsx
    │   │   ├── MemorySidebar.tsx
    │   │   └── PersonalityModal.tsx
    │   ├── services/
    │   │   ├── api.ts
    │   │   └── socket.ts
    │   ├── types/index.ts
    │   ├── App.tsx
    │   ├── index.css
    │   └── main.tsx
    ├── .env.example
    ├── index.html
    ├── package.json
    └── vite.config.ts
```

## 1. Local Setup

### Prerequisites
- Node.js `>= 20` (tested on Node 22)
- A [Neon](https://neon.tech) PostgreSQL database
- A Meta Developer App with **WhatsApp Business Cloud API** enabled
- A **Google Gemini** API key from [Google AI Studio](https://aistudio.google.com/apikey) (or any OpenAI-compatible chat API key)
- A Whisper API key (Groq or OpenAI) for voice message transcription

### Backend

```bash
cd backend
npm install
cp .env.example .env
```

Fill in `backend/.env`:
- `DATABASE_URL`: your Neon connection string (keep `?sslmode=require`)
- `WHATSAPP_VERIFY_TOKEN`: any secret string you also paste into Meta Webhooks
- `WHATSAPP_ACCESS_TOKEN`: permanent or temporary Meta Graph API token
- `WHATSAPP_PHONE_NUMBER_ID`: from Meta App → WhatsApp → API Setup
- `AI_API_URL`: `https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`
- `AI_API_KEY`: your Google Gemini API key (`AIzaSy...`, or set `GEMINI_API_KEY`)
- `AI_MODEL`: `gemini-2.5-flash`
- `WHISPER_API_URL`, `WHISPER_API_KEY`, `WHISPER_MODEL`: Groq (`https://api.groq.com/openai/v1/audio/transcriptions` + `whisper-large-v3-turbo`) or OpenAI (`https://api.openai.com/v1/audio/transcriptions` + `whisper-1`)

Push the Prisma schema to Neon and start the dev server:

```bash
npx prisma generate
npx prisma db push
npm run dev
```

The backend runs on `http://localhost:4000` (health check: `GET /health`).

### Frontend

In a second terminal:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`.

### Connecting Meta Webhook Locally (ngrok)

```bash
ngrok http 4000
```

In your Meta Developer App → **WhatsApp → Configuration → Webhook**:
1. **Callback URL:** `https://<your-ngrok-domain>.ngrok-free.app/webhook`
2. **Verify Token:** exact value of `WHATSAPP_VERIFY_TOKEN`
3. Click **Verify and Save**, then subscribe to the **`messages`** webhook field.

## 2. Admin REST API Reference

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/webhook` | Meta webhook verification (`hub.mode`, `hub.verify_token`, `hub.challenge`) |
| `POST` | `/webhook` | Incoming WhatsApp text and audio webhook receiver |
| `GET` | `/api/contacts` | List contacts ordered by latest message timestamp |
| `GET` | `/api/contacts/:id/messages` | Full message history and contact memory |
| `PATCH` | `/api/contacts/:id/toggle-ai` | Toggle `isAiPaused` (optional body: `{ "isAiPaused": true }`) |
| `PATCH` | `/api/contacts/:id/memory` | Update `profileSummary` manually |
| `POST` | `/api/contacts/:id/send` | Send a manual WhatsApp message during takeover (`{ "content": "..." }`) |
| `GET` | `/api/config` | Fetch `AgentConfig` (`systemPrompt`, `aiApiUrl`, `aiModel`) |
| `PUT` | `/api/config` | Update `AgentConfig` |

## 3. Pushing Prisma Schema to Neon

From `/backend` with `DATABASE_URL` configured in `.env`:

```bash
npx prisma generate
npx prisma db push
```

To inspect your tables visually:

```bash
npx prisma studio
```

## 4. Production Deployment

### Deploy `/backend` to Render

1. Push this repository to GitHub/GitLab.
2. In Render, click **New → Web Service** and select the repository.
3. Configure the service:
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install && npm run build`
   - **Start Command:** `npm start`
   - **Health Check Path:** `/health`
4. Add all environment variables from `backend/.env.example`:
   - `DATABASE_URL`
   - `FRONTEND_URL` (your deployed Vercel URL, e.g. `https://your-app.vercel.app`)
   - `WHATSAPP_VERIFY_TOKEN`
   - `WHATSAPP_ACCESS_TOKEN`
   - `WHATSAPP_PHONE_NUMBER_ID`
   - `WHATSAPP_API_VERSION` (`v21.0`)
   - `AI_API_URL` (`https://generativelanguage.googleapis.com/v1beta/openai/chat/completions`)
   - `AI_API_KEY` (your Gemini API key from Google AI Studio — `GEMINI_API_KEY` is also accepted)
   - `AI_MODEL` (`gemini-2.5-flash`)
   - `WHISPER_API_URL`, `WHISPER_API_KEY`, `WHISPER_MODEL`
5. Deploy. Render natively supports WebSockets for Socket.IO.
6. Update your Meta WhatsApp Webhook Callback URL to `https://<your-render-service>.onrender.com/webhook`.

*(Tip: run `npx prisma db push` locally once against your Neon `DATABASE_URL` before sending live webhook traffic.)*

### Deploy `/frontend` to Vercel

1. In Vercel, click **Add New → Project** and import the same repository.
2. Configure the project:
   - **Framework Preset:** `Vite`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm run build`
   - **Output Directory:** `dist`
3. Add the environment variable:
   - `VITE_API_URL` = `https://<your-render-service>.onrender.com`
4. Click **Deploy**.
5. Make sure Render's `FRONTEND_URL` matches your final Vercel origin (no trailing slash) so CORS and Socket.IO connect cleanly.
