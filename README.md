# ThreadCraft AI

![Python](https://img.shields.io/badge/Python_3.11-3776AB?style=flat&logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?style=flat&logo=fastapi&logoColor=white)
![LangGraph](https://img.shields.io/badge/LangGraph-1C3C3C?style=flat)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL_16-4169E1?style=flat&logo=postgresql&logoColor=white)
![pgvector](https://img.shields.io/badge/pgvector_RAG-336791?style=flat)
![MCP](https://img.shields.io/badge/MCP-111111?style=flat)
![Docker](https://img.shields.io/badge/Docker-2496ED?style=flat&logo=docker&logoColor=white)
![Next.js](https://img.shields.io/badge/Next.js_14-000000?style=flat&logo=next.js&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)

**Multimodal agentic clothing designer.** Turns natural language and live garment renders into structured garment JSON, applies edits via 21 validated tool calls, orchestrates multi-step workflows with **LangGraph**, retrieves apparel design constraints with **pgvector RAG**, persists sessions in **PostgreSQL**, and exposes garment design tools over **MCP**.

<img src="docs/demo.gif" alt="Loading demo: generate art for the back, add varsity text under it, then ask for three colorways and click through them" width="100%" />

<p align="center"><sub>One live session: generate back art → add text under it "in a varsity font" → "give me 3 colorways" → click through them, with the self-check reviewing each step.<br>Claude Haiku 5.5 drives the tool calls and Gemini 3.1 Flash Image draws the art, both via OpenRouter.</sub></p>

## Quickstart

### Full stack (Docker Compose: Next.js + FastAPI/LangGraph + PostgreSQL/pgvector)

```bash
cp .env.example .env
# Optional: set OPENROUTER_API_KEY in .env for live vision & image models
docker compose up --build
```

- Studio UI: `http://localhost:3000`
- FastAPI + LangGraph API & OpenAPI docs: `http://localhost:8000/docs`
- PostgreSQL + `pgvector`: `localhost:5432`

### Standalone frontend (offline mock mode)

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Try: *"design a forest green varsity jacket with cream raglan sleeves, snaps, and varsity double-stripe trim"*, *"make a boxy tan workwear chore shirt with a dark brown camp collar, dual flap pockets, and gold contrast stitching"*, *"generate a vintage tiger crest for the back"*, *"give me 3 colorways for this garment"*.

## What it does

![Hoodie back with cut-out artwork, varsity text, a colorway applied, and a self-check message in chat](docs/hero.png)

<table>
  <tr>
    <td width="33%"><img src="docs/tool-calls.png" alt="Tool calls shown in chat"></td>
    <td width="33%"><img src="docs/print-areas.png" alt="Named print areas overlay"></td>
    <td width="33%"><img src="docs/design-sheet.png" alt="Exported design sheet"></td>
  </tr>
  <tr>
    <td><b>Transparent agent</b><br>Every reply shows the exact validated tool calls the LangGraph agent emitted, and what was applied.</td>
    <td><b>Dynamic print areas</b><br>Print regions recompute from garment fit, collars, pockets, and closures so the agent places art accurately.</td>
    <td><b>Production exports</b><br>Font-embedded PNG/SVG, printable design sheet with construction & thread specs, and lossless JSON round-trip.</td>
  </tr>
</table>

- **Chat, MCP, or click:** edit by hand on the canvas, chat in the studio, or drive sessions from external agents over MCP — all against the same structured `DesignState` JSON.
- **8 garment presets + parametric construction:** T-shirt, hoodie, crewneck, long sleeve, polo, jacket, workshirt, and tank — front and back — with editable fit, sleeves, collars, closures, pockets, yokes, topstitching, trims, and custom clipped cut-and-sew parts.
- **PostgreSQL session persistence:** save, reload, and switch between multi-turn garment design sessions directly from the studio or MCP.
- **Undo/redo** across manual and AI edits; an entire AI turn undoes in a single step.

## Agent Architecture (LangGraph · pgvector RAG · PostgreSQL · MCP)

The LLM never mutates app state directly. Every turn runs through a typed **LangGraph** workflow backed by **pgvector** design-constraint retrieval, strict tool validation, and **PostgreSQL** persistence:

```mermaid
flowchart LR
  subgraph Client["Studio Frontend (Next.js 14 + Zustand)"]
    UI["Chat + Live Garment Renders"]
    Apply["applyActions() & Async Image Pipeline"]
    Check["Rule + Vision Self-Check"]
    UI --> API
    Apply --> Check
  end

  subgraph Backend["FastAPI + LangGraph Agent Backend"]
    API["POST /api/agent/turn"]
    RAG["1. retrieve_constraints"]
    Plan["2. plan_actions (Multimodal LLM)"]
    Val["3. validate_actions (21-Tool Gate)"]
    Persist["4. persist_session"]
    API --> RAG --> Plan --> Val
    Val -- "validation error (retry)" --> Plan
    Val -- "valid" --> Persist
    Persist --> Apply
  end

  subgraph Data["PostgreSQL 16 + pgvector"]
    Vec[("design_constraints\nvector(384) RAG")]
    Sess[("design_sessions\nJSONB State + Chat")]
  end

  subgraph External["External Agents"]
    MCPClients["OpenCode / Claude / Cursor"]
    MCP["FastMCP Server\n(mcp_server.py)"]
    MCPClients <--> MCP
  end

  RAG <--> Vec
  Persist --> Sess
  MCP <--> Vec
  MCP <--> Sess
```

- **pgvector RAG (`backend/app/rag.py`):** Seeds and indexes apparel design constraints (WCAG ink contrast, full-zip/pocket print clearance, embroidery thread/detail limits, and cut-and-sew construction recipes) in PostgreSQL `vector(384)` columns, retrieving the top-K constraints per turn via cosine distance.
- **PostgreSQL Sessions (`backend/app/models.py`):** Persists garment documents (`design_json`), colorways, construction specs, and chat history (`messages_json`) in JSONB tables with full CRUD endpoints (`/api/sessions`).
- **MCP Server (`backend/app/mcp_server.py`):** Exposes ThreadCraft's garment tools (`list_sessions`, `get_session`, `create_session`, `set_garment_construction`, `set_panel_color`, `create_colorway`, `add_garment_part`, `search_design_constraints`) over the Model Context Protocol (`python -m app.mcp_server`) for external clients like OpenCode, Claude Desktop, or Cursor.

## Parametric garment construction & garment code

Every garment — including the classic T-shirt and hoodie — is built from a parametric construction engine: **fit** (`regular`, `boxy`, `cropped`, `oversized`, `athletic`), **sleeves & cut** (`none`, `short`, `three-quarter`, `long` × `set-in`, `raglan`, `dropped`), **collar** (`crew`, `vneck`, `mock`, `polo`, `camp`, `hood`), **closures** (`full-zip`, `half-zip`, `buttons`, `snaps`), **pockets** (`kangaroo`, `split-kangaroo`, `chest-left`, `chest-dual`, `chest-flap`, `welt`), **cut-and-sew yokes** (`horizontal`, `v-yoke`, `western`, `chest-band`, `split-vertical`), **topstitching** (`single`, `double`, `flatlock`, `piping`), and **rib/binding trim** (`single-stripe`, `varsity-double`, `contrast-binding`).

When built-in parameters aren't enough, the assistant authors **custom garment code** (`addGarmentPart`) — validated SVG panels, pockets, trims, and contrast seams clipped cleanly to the torso, sleeves, or full garment silhouette. Active colorable panels and print areas update automatically as the construction changes, and the printable design sheet lists the full construction spec.

![Four garments built from the parametric engine: Varsity Jacket, Workwear Chore Shirt, Motorsport Track Top with custom garment code, and Half-Zip V-Yoke Fleece](docs/construction.png)

<p align="center"><sub>Four garments rendered directly from the parametric engine: built-in presets, cut-and-sew yokes, contrast topstitching, varsity trim, and clipped custom garment-code panels.</sub></p>

## Panels & colorways

The garment is a set of dynamic named panels (`body`, `sleeves`, `cuffs`, `hood`, `collar`, `yoke`, `placket`, `waistband`, `pocket`, `drawstrings`) that the AI and the editor color separately. Ask for colorways and the agent defines each one completely in a single `createColorway` tool call so you can click between them.

<img src="docs/colorways.gif" alt="Loading demo: asking for three colorways, then switching between them" loading="lazy" width="100%" />

![Three AI-made colorways of the same hoodie](docs/colorways.png)

<p align="center"><sub><i>"Give me 3 colorways for this hoodie"</i>: one <code>createColorway</code> tool call each, with panel accents chosen so the print stays readable.</sub></p>

## Fonts

Ten apparel fonts, from varsity block letters to blackletter. Describe a mood and the agent picks the font ("make it look varsity" → Graduate, "hand-drawn" → Permanent Marker), re-fitting the text to the new font's real width. Exports embed the exact font files so PNGs and printable design sheets match the canvas.

<img src="docs/fonts.gif" alt="Loading demo: asking for varsity, hand-drawn, luxury and gothic looks, then picking fonts by hand" loading="lazy" width="100%" />

![The same text in all ten fonts](docs/fonts.png)

## Art that prints onto the fabric

The image model is told the garment, fabric color, and placement, returning artwork on a flat key background that the app cuts away client-side (edge flood fill with soft edges so enclosed interior details survive). Artwork is trimmed, placed at its true aspect ratio, and can be rotated or restored from the original.

<img src="docs/blend.gif" alt="Loading demo: generating art on a navy hoodie, restoring and removing its background, then asking to tilt it" loading="lazy" width="100%" />

![Raw generation vs background removed, and art designed for a light fabric](docs/blend.png)

## Embroidery

Any text or artwork can be printed or **embroidered**. Embroidered art is designed for stitching from the start, reduced to a flat thread palette, and rendered with a stitched satin-sheen filter identical on the canvas and in exports. Production checks enforce thread count and minimum stitchable sizes, and the design sheet lists exact thread colors for a digitizer.

<img src="docs/embroidery.gif" alt="Loading demo: asking for an embroidered crest and embroidered text, then toggling the crest between print and embroidery" loading="lazy" width="100%" />

![The same crest printed vs embroidered, and embroidered text](docs/embroidery.png)

## It sees the design

Every chat turn carries a live render of the garment (each side with content, real fonts, panels, and construction) alongside the structured JSON snapshot. The multimodal model knows what artwork actually looks like — pulling matching colors for cuffs, yokes, and typography and keeping text off focal points.

<img src="docs/sees.gif" alt="Loading demo: asking it to describe the generated art, then to match the cuffs and text to it" loading="lazy" width="100%" />

![It describes the art it sees, then designs around it](docs/sees.png)

## Design sense + visual self-check

After every AI turn that changes the design, a **self-check** renders the garment and inspects it with both deterministic production checks (WCAG contrast, overlaps, zipper collisions, off-print placement, tiny text, embroidery limits) and a vision reviewer. Corrective tool calls are validated like any edit and rolled back automatically if they worsen the rule checks.

<img src="docs/selfcheck.gif" alt="Loading demo: generating a tiger for the front, then the self-check spots the collision and fixes the layout" loading="lazy" width="100%" />

![The design after the AI turn vs after the self-check](docs/selfcheck.png)

<details>
<summary><b>Technical reference & project structure</b></summary>

### Tool surface (21 validated actions)

`setGarmentType`, `setConstruction`, `addGarmentPart`, `removeGarmentPart`, `setGarmentColor`, `setPanelColor`, `createColorway`, `saveColorway`, `applyColorway`, `switchView`, `addText`, `setFont`, `setTechnique`, `recolorElement`, `moveElement`, `resizeElement`, `rotateElement`, `deleteElement`, `applyLayout`, `addPlaceholderGraphic`, `generateGraphic`.

### MCP Server configuration

Run the MCP server against your PostgreSQL database:

```bash
cd backend
pip install -r requirements.txt
DATABASE_URL=postgresql+psycopg://threadcraft:threadcraft@localhost:5432/threadcraft \
  python -m app.mcp_server
```

### Project structure

| Path | Purpose |
|---|---|
| `backend/app/main.py` | FastAPI application (`/api/agent/turn`, `/api/rag/search`, `/api/sessions`) |
| `backend/app/graph.py` | LangGraph multimodal workflow (`retrieve_constraints → plan_actions → validate_actions → persist_session`) |
| `backend/app/rag.py` + `backend/app/seed_constraints.py` | pgvector cosine-similarity RAG over seeded apparel design constraints & recipes |
| `backend/app/models.py` + `backend/app/db.py` | SQLAlchemy + PostgreSQL JSONB session & `Vector(384)` constraint models |
| `backend/app/mcp_server.py` | FastMCP server exposing garment construction, colorway, session, and RAG tools |
| `docker-compose.yml` + `Dockerfile` + `backend/Dockerfile` | Full-stack Docker deployment (`pgvector/pgvector:pg16` + FastAPI + Next.js) |
| `src/app/` | Next.js 14 App Router UI + server API routes & backend proxy |
| `src/lib/garment/construction.ts` + `src/lib/garment/geometry.ts` | Parametric garment presets, construction schema, and SVG silhouette/detail geometry |
| `src/lib/export/garmentSvg.ts` | Shared garment renderer (panels, yokes, stitching, trims, hardware, clipped custom parts) |
| `src/lib/agent/` | Tool contracts, validator, action applier, dynamic panels/print areas, design checks, visual self-check |
| `src/lib/image/` + `src/lib/fonts/` + `src/lib/export/` | Background cut-out, embroidery thread quantization, font metrics/embedding, PNG/SVG/JSON/design-sheet export |

### Configuration

One [OpenRouter](https://openrouter.ai) key powers both vision/tool-calling (`anthropic/claude-haiku-5.5`) and image generation (`google/gemini-3.1-flash-image`), or point `AGENT_BASE_URL` / `IMAGE_BASE_URL` at any OpenAI-compatible API (OpenAI, DeepSeek, Qwen, local Ollama). See `.env.example` for all environment variables.

</details>
