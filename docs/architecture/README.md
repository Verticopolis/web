# Architecture pages

Start with [ARCHITECTURE.md](../../ARCHITECTURE.md) at the repository root: the
repositories, the layers, the frame loop, input and persistence, in diagrams.
The pages here go deeper into one of the game's systems each. The engine and
the components have their own tours:
[engine](https://github.com/gumlark/verticopolis-engine/blob/main/ARCHITECTURE.md) and
[components](https://github.com/gumlark/verticopolis-components/blob/main/ARCHITECTURE.md).

## The system at a glance

```mermaid
flowchart LR
    subgraph engine["gumlark/verticopolis-engine"]
        Engine["src/<br/>Rust simulation"]
        EngTS["packages/verticopolis-engine/<br/>TypeScript host layer"]
        Conf["conformance/<br/>the lock the engine is held to"]
        DocsSite["docs/engine-site/<br/>engine docs"]
    end
    subgraph components["gumlark/verticopolis-components"]
        Comp["renderer, sprites, windows,<br/>styles, audio"]
    end
    subgraph repo["gumlark/verticopolis-web"]
        Web["src/<br/>the web game (TypeScript)"]
        Help["help-site/<br/>player manual"]
    end

    Engine -->|"engine release"| Registries["npm · crates.io<br/>@verticopolis/engine"]
    EngTS --> Registries
    Conf -.checks.-> Engine
    Comp -->|"components release"| NpmComp["npm<br/>@verticopolis/components"]
    Registries -->|"npm install"| Web
    NpmComp -->|"npm install"| Web
    Web --> Vercel["Vercel<br/>verticopolis.com · staging · previews"]
    Help --> Vercel
    Vercel --> HelpHost["help.verticopolis.com"]
    DocsSite --> Pages["GitHub Pages<br/>docs.verticopolis.com"]
    Web -->|"gameplay events"| PostHog["PostHog analytics"]
```

## Current systems

| Page | What it covers |
| --- | --- |
| [engine-host.md](./engine-host.md) | Loading and checking the engine package, boot failures and repair, the per-frame advance and view decode, commands and faults |
| [save-paths.md](./save-paths.md) | The tower as a document: the Auto-save, My Towers and previous versions, Open Recent, every load, save, import and export path and who owns it |
| [linked-folder.md](./linked-folder.md) | The folder on the player's computer beside My Towers (File System Access API) |
| [help-bar.md](./help-bar.md) | The Help bar across the game and help.verticopolis.com |
| [help-window.md](./help-window.md) | The Player's Manual in a desk window: the frame, the messages between the game and a manual page, the pause and the manual offline |
| [../ci/pipeline.md](../ci/pipeline.md) | What runs on a pull request, the required checks, and the release path |

Elsewhere:

- [gumlark/verticopolis-engine](https://github.com/gumlark/verticopolis-engine): the engine's
  module map, building it and changing it, and the conformance lock. The
  engine guides for hosts are on [docs.verticopolis.com](https://docs.verticopolis.com/).
- [docs/analytics-data-map.md](../analytics-data-map.md): every analytics
  event and what it carries.
- The sprite atlas, the design system and the audio layer:
  [gumlark/verticopolis-components](https://github.com/gumlark/verticopolis-components)
  (`docs/atlas.md`, `docs/design-system.md`, `docs/audio.md`), which holds the
  art, the stylesheet and the sounds.
- [docs/ui/](../ui/): the 1994 desk's window rules and how the game builds
  windows in code.
- [docs/performance/hot-path-review.md](../performance/hot-path-review.md):
  the complexity checklist for hot paths.
- [SOUNDS.md](../../SOUNDS.md): where the game's sounds are fired from.
- [docs/parity.md](https://github.com/gumlark/verticopolis-engine/blob/main/docs/parity.md)
  in gumlark/verticopolis-engine: how Classic mode tracks the 1994 game, with the
  dated rule audits in its `docs/canon/`.

## Historical records

Kept for the measurements and decisions in them. The code they describe is
gone.

| Page | What it records |
| --- | --- |
| [wasm-worker-host.md](./wasm-worker-host.md) | The Web Worker host experiment and the mirror host it was measured against |
| [read-model-deltas.md](./read-model-deltas.md) | Research into an incremental read model on the worker host |
| [ts-engine-retirement-map.md](./ts-engine-retirement-map.md) | Where each rule suite of the deleted TypeScript engine went in Rust (#1875) |
| [ts-engine-deletion-map.md](./ts-engine-deletion-map.md) | What each importer of the deleted TypeScript engine reads now (#1875) |
