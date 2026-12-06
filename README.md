# ThreadCraft AI

![Next.js](https://img.shields.io/badge/Next.js_14-000000?style=flat&logo=next.js&logoColor=white)
![React](https://img.shields.io/badge/React_18-20232A?style=flat&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Zustand](https://img.shields.io/badge/Zustand-443E38?style=flat)

**Design garments by chatting.** An AI design studio where the assistant edits a live canvas through validated tool calls, so everything it makes stays a real, editable design element instead of a flat AI image.

![Demo: generate art for the back, add varsity text under it, then ask for three colorways and click through them](docs/demo.gif)

<p align="center"><sub>One live session: generate back art → add text under it "in a varsity font" → "give me 3 colorways" → click through them, with the self-check reviewing each step.<br>Claude Haiku 5.5 drives the tool calls and Gemini 3.1 Flash Image draws the art, both via OpenRouter.</sub></p>

## Quickstart

```bash
npm install
npm run dev
```

Open http://localhost:3000. It runs offline with a built-in mock AI by default; add an [OpenRouter](https://openrouter.ai) key to go live (see below). Try: *"make this a black hoodie with a small left chest logo"*, *"design a forest green varsity jacket with cream raglan sleeves, snaps, and varsity double-stripe trim"*, *"make a boxy tan workwear chore shirt with a dark brown camp collar, dual flap pockets, and gold contrast stitching"*, *"generate a chrome cyberpunk logo for the back"*, *"give me 3 colorways for this garment"*.

## What it does

![Hoodie back with cut-out artwork, varsity text, a colorway applied, and a self-check message in chat](docs/hero.png)

<table>
  <tr>
    <td width="33%"><img src="docs/tool-calls.png" alt="Tool calls shown in chat"></td>
    <td width="33%"><img src="docs/print-areas.png" alt="Named print areas overlay"></td>
    <td width="33%"><img src="docs/design-sheet.png" alt="Exported design sheet"></td>
  </tr>
  <tr>
    <td><b>Transparent agent</b><br>Every reply shows the exact tool calls the model emitted, and what was applied.</td>
    <td><b>Named print areas</b><br>The AI places things by <code>left-chest</code> or <code>back-center</code>, not by guessing pixels.</td>
    <td><b>Real exports</b><br>PNG, a printable design sheet listing panels, colorways and fonts, and lossless JSON round-trip.</td>
  </tr>
</table>

- **Chat or click:** drag, resize, restyle, recolor, layer and delete by hand, or just ask. Both go through the same code path.
- **Undo/redo** across manual and AI edits; a whole AI turn undoes in one step.
- **8 garment presets + parametric construction:** T-shirt, hoodie, crewneck, long sleeve, polo, jacket, workshirt, and tank — front and back — with editable fit, sleeves, collars, closures, pockets, yokes, topstitching, trims, and custom clipped cut-and-sew parts.
- **One key to go live:** an OpenRouter key powers both chat and image generation, or plug in any OpenAI-compatible API. Without a key it runs on a built-in mock.

## Panels & colorways

The garment isn't one flat shape: it's a set of named panels (body, sleeves, cuffs, hood, waistband, pocket, drawstrings; or a tee's collar) that the AI and the editor color separately. Ask for colorways and the AI defines each one completely in a single tool call, so you can click between them.

![Asking for three colorways, then switching between them](docs/colorways.gif)

![Three AI-made colorways of the same hoodie](docs/colorways.png)

<p align="center"><sub><i>"Give me 3 colorways for this hoodie"</i>: one <code>createColorway</code> tool call each, with panel accents chosen so the white print stays readable.</sub></p>

## Parametric garment construction & garment code

Garments aren't locked to fixed silhouettes anymore. Every piece — including the classic T-shirt and hoodie — is built from a parametric construction engine: **fit** (`regular`, `boxy`, `cropped`, `oversized`, `athletic`), **sleeves & cut** (`none`, `short`, `three-quarter`, `long` × `set-in`, `raglan`, `dropped`), **collar** (`crew`, `vneck`, `mock`, `polo`, `camp`, `hood`), **closures** (`full-zip`, `half-zip`, `buttons`, `snaps`), **pockets** (`kangaroo`, `split-kangaroo`, `chest-left`, `chest-dual`, `chest-flap`, `welt`), **cut-and-sew yokes** (`horizontal`, `v-yoke`, `western`, `chest-band`, `split-vertical`), **topstitching** (`single`, `double`, `flatlock`, `piping`), and **rib/binding trim** (`single-stripe`, `varsity-double`, `contrast-binding`).

When built-in parameters aren't enough, the assistant can author **custom garment code** (`addGarmentPart`) — validated SVG panels, pockets, trims, and contrast seams clipped cleanly to the torso, sleeves, or full garment silhouette. Active colorable panels and print areas update automatically as the construction changes, and the printable design sheet includes the full construction spec.

![Four garments built from the parametric engine: Varsity Jacket, Workwear Chore Shirt, Motorsport Track Top with custom garment code, and Half-Zip V-Yoke Fleece](docs/construction.png)

<p align="center"><sub>Four garments rendered directly from the parametric engine: built-in presets, cut-and-sew yokes, contrast topstitching, varsity trim, and clipped custom garment-code panels.</sub></p>

**Sample prompts to try:**
- *"Design a forest green varsity jacket with cream raglan sleeves, snap buttons, welt pockets, and varsity double-stripe trim."*
- *"Make a boxy tan workwear chore shirt with a dark brown camp collar, dual flap pockets, horizontal yoke, and gold double-needle contrast stitching."*
- *"Turn this into a black motorsport track jacket with a diagonal cream cut-and-sew chest block and red contrast stitching along the seam."*
- *"Build an oversized slate half-zip fleece with a cream V-yoke, kangaroo pocket, and cyan flatlock stitching."*

## Fonts

Ten apparel fonts, from varsity block letters to blackletter. Describe a mood and the AI picks the font ("make it look varsity" → Graduate, "hand-drawn" → Permanent Marker), re-fitting the text to the new font's real width. Or pick one yourself from the text panel, which previews every font in its own face.

![Asking for varsity, hand-drawn, luxury and gothic looks, then picking fonts by hand](docs/fonts.gif)

![The same text in all ten fonts](docs/fonts.png)

<p align="center"><sub>Exports embed the exact font files, so the PNG and the printable design sheet match the canvas.</sub></p>

## Art that prints onto the fabric

Generated art used to land as an opaque square, like a sticker. Now the image model is told the garment, its color and where the art will print, and returns it on a flat background that the app cuts away (an edge flood fill with soft edges, so enclosed parts of the art survive). The art is trimmed, placed at its real aspect ratio, and can be tilted by asking or with a slider.

![Generating art on a navy hoodie, restoring and removing its background, then asking to tilt it](docs/blend.gif)

![Raw generation vs background removed, and art designed for a light fabric](docs/blend.png)

<p align="center"><sub>The original is kept, so any image (uploads too) can have its background removed or restored from the image panel.</sub></p>

## Embroidery

Any text or artwork can be printed or **embroidered**. Embroidered art is designed for it from the start (the image model is asked for flat, bold, few-color art), then reduced to a handful of flat thread colors and rendered stitched: satin sheen, raised edge, thread shadow, identical on the canvas and in exports. The agent knows the craft's limits (few threads, no hairline text) and the design sheet lists every element's thread colors for a digitizer.

![Asking for an embroidered crest and embroidered text, then toggling the crest between print and embroidery](docs/embroidery.gif)

![The same crest printed vs embroidered, and embroidered text](docs/embroidery.png)

## It sees the design

Every chat turn carries a render of the garment (each side with content, real fonts and colors) next to an exact text description of every element. So the assistant knows what the artwork actually *looks like*, not just its name: it can describe it, pull colors from it for panels and type, and keep text off its focal point.

![Asking it to describe the generated art, then to match the cuffs and text to it](docs/sees.gif)

![It describes the art it sees, then designs around it](docs/sees.png)

<p align="center"><sub>Image pixels stay out of the JSON it reads: names, boxes and colors come from the structured snapshot, what things look like comes from the render.</sub></p>

## Design sense + self-check

The assistant works from a short apparel design brief (ink contrast, one focal point per side, print sizes, few ink colors, alignment), so it e.g. recolors white text when you make the hoodie white. After every AI turn that changes the design, a **self-check** renders the garment to an image and shows it to a vision model along with rule-based findings (contrast, collisions, off-print, tiny text). It can return small corrective tool calls, validated like everything else, and they're rolled back if they make the checks worse.

![Generating a tiger for the front: it lands on the existing text, then the self-check spots the collision and fixes the layout](docs/selfcheck.gif)

![The design after the AI turn vs after the self-check](docs/selfcheck.png)

<p align="center"><sub>The whole turn, self-check fixes included, is a single undo step. Without an API key, the rule checks still run and apply their own safe fixes.</sub></p>

## How it works

The LLM never touches app state. It returns a list of **tool calls**, which are validated and then applied through the same store methods as manual editing:

```
 you type ──▶ agent runtime ──▶ provider (mock | remote LLM)
                                       │ reply + JSON tool calls
                                       ▼
                               validateActions()   ← drops malformed calls
                                       │
                  ┌────────────────────┴───────────────────┐
             canvas edits                           generateGraphic
                  │                              (async image pipeline)
                  ▼                                        ▼
            applyActions() ──▶  design store  ◀── placeGeneratedImage()
                                     │
                     canvas · layers panel · export
```

<details>
<summary><b>Development & technical details</b></summary>

### Tech stack

Next.js 14 (App Router) · React 18 · TypeScript · Zustand (+ zundo for undo/redo) · Tailwind CSS · lucide-react

### Agent design

- **21 tools** the model can call: `setGarmentType`, `setConstruction`, `addGarmentPart`, `removeGarmentPart`, `addText`, `setFont`, `setTechnique`, `moveElement`, `resizeElement`, `rotateElement`, `recolorElement`, `deleteElement`, `setGarmentColor`, `setPanelColor`, `createColorway`, `saveColorway`, `applyColorway`, `switchView`, `applyLayout`, `addPlaceholderGraphic`, `generateGraphic`.
- **Structured garment:** the model sees the garment's panels, their colors, the print-area rectangles and every element's box, so it edits the garment as data instead of guessing.
- **Semantic selectors:** the model can target `"logo"`, `"lastText"` or `"selected"` instead of internal ids.
- **Validation gate:** invalid actions are dropped and surfaced in chat before anything changes.
- **Split pipelines:** canvas edits apply instantly; image generation runs async so chat never blocks.
- **Multi-turn context:** follow-ups like *"make it bigger"* resolve against what the last turn touched.
- **Key safety:** API keys live only in server-side API routes; the browser never sees them.

### Going live

The quickest path is one [OpenRouter](https://openrouter.ai) key, which covers both chat and images. Put this in `.env.local`:

```bash
OPENROUTER_API_KEY=sk-or-...
NEXT_PUBLIC_AGENT_PROVIDER=remote
NEXT_PUBLIC_IMAGE_PROVIDER=remote
```

Defaults: `anthropic/claude-haiku-5.5` for chat and `google/gemini-3.1-flash-image` for images (about half a cent per image). Override with `AGENT_MODEL` / `IMAGE_MODEL`.

Any OpenAI-compatible API works too (OpenAI, DeepSeek, Qwen, local Ollama, …):

```bash
AGENT_API_KEY=sk-...
AGENT_BASE_URL=https://api.openai.com/v1
AGENT_MODEL=gpt-4o-mini
IMAGE_API_KEY=sk-...                     # OpenAI images API (gpt-image-1)
```

Restart the dev server after changing `NEXT_PUBLIC_*` vars. Keys are only read by the server-side API routes.

### Project structure

| Path | Purpose |
|---|---|
| `src/app/` | Next.js pages + server API routes (the only place keys exist) |
| `src/lib/server/providerConfig.ts` | Resolves keys, base URLs and default models (OpenRouter / OpenAI) |
| `src/lib/types.ts` | `DesignState`: the design document schema |
| `src/lib/store/` | Zustand stores: `designStore` (the document), `agentStore` (chat pipeline) |
| `src/lib/agent/actions.ts` | The tool-call contract (what the LLM may emit) |
| `src/lib/agent/printAreas.ts` | Named print areas: where artwork can go |
| `src/lib/agent/panels.ts` | Garment panels: what the garment is made of, each separately colorable |
| `src/lib/image/threadPalette.ts` + `src/lib/export/embroideryFilter.ts` | Embroidery: thread-color reduction and the shared stitched render |
| `src/lib/image/removeBackground.ts` | Client-side cut-out: edge flood fill, soft edges, trim + downscale |
| `src/lib/fonts/` | Font library (registry the AI picks from), next/font loading, real-font text fitting, export embedding |
| `src/lib/garment/construction.ts` + `src/lib/garment/geometry.ts` | Parametric garment presets, construction schema, and silhouette/detail SVG geometry |
| `src/lib/export/garmentSvg.ts` | Shared garment renderer (panels, yokes, stitching, trims, hardware, clipped custom parts) |
| `src/lib/agent/prompt.ts` | System prompt describing tools + canvas to the model |
| `src/lib/agent/validateActions.ts` | Validation gate before any mutation |
| `src/lib/agent/designCheck.ts` | Rule-based design checks (contrast, collisions, off-print, tiny text) |
| `src/lib/agent/renderForModel.ts` | Renders each garment side to PNG for the model (chat turns and self-check) |
| `src/lib/agent/review.ts` + `src/app/api/review/` | Visual self-check: render → vision model → corrective tool calls |
| `src/lib/agent/applyActions.ts` | The single mutation handler for AI edits |
| `src/lib/agent/providers/` | Mock + remote LLM providers |
| `src/lib/agent/image/` | Image generation (mock SVG / remote API) |
| `src/lib/export/` | PNG / SVG / JSON / design-sheet export |
| `src/components/` | Canvas, panels, layout UI |

### Scripts

| Command | |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` / `npm start` | Production build / serve |
| `npm run lint` | ESLint |

</details>

## Roadmap

- [x] Canvas + manual editing
- [x] Agent pipeline (tools, validation, application)
- [x] Image generation pipeline
- [x] Export / import
- [x] Tool calls shown in chat
- [x] Multi-turn context
- [x] Named print areas
- [x] Undo/redo across manual + AI edits
- [x] Demo GIF
- [x] Garment panels + colorways
- [x] Font library the AI can choose from
- [x] Art that prints onto the fabric (background removal, garment-aware prompts, rotation)
- [x] Design brief + visual self-check loop
- [x] The assistant sees a render of the design on every turn
- [x] Embroidery as a technique (thread colors, stitched render, production checks)
- [x] Garment construction as parameters (pockets, yokes, stitching, trims, custom garment code)
- [ ] Deployment
