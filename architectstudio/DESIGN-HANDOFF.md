# ArchitectStudio design and workspace contract

## What changes

The owner requested a more appealing, human architectural product, full account management, a ground-floor drawing with real architectural graphite/pencil presentation, a large professional canvas, easy direct manipulation, and three genuinely different irregular designs. This package makes those interactions inspectable rather than supplying only screenshots.

ArchitectStudio is the specified name. It is distinct from BuildScope, the estimating product. Use the revised `BUILD_PROMPT.md` for the complete building-design, multi-floor, shared-entry, site, structural, soil and services requirements. This document defines the visual system and editor implementation expectations.

## Visual system

Use warm architectural paper, graphite ink, muted olive actions, editorial serif headings, precise sans-serif UI and generous space. Keep the professional canvas quiet; the plan should dominate. Do not use a colorful tile-map of rooms as the final architectural drawing.

| Token | Value |
| --- | --- |
| Graphite ink | `#292C28` |
| Secondary text | `#6E7369` |
| Olive action | `#4E6655` |
| Paper | `#FAF9F4` |
| Workspace canvas | `#F1F0E9` |
| Soft selected surface | `#EDF1E8` |
| Borders | `#DDDFD4` |
| Review warning | `#815420` |
| Error | `#A23D32` |
| Editorial type | Georgia/serif fallback, or a properly licensed equivalent |
| Product UI | Existing stack sans-serif with readable local fallback |
| Corners | 4–7 px for tools, panels and paper |
| Main controls | At least 42–44 px touch target where practical |

Use distinct lineweights for structural/partition intent, hatching, fixtures, openings, dimensions and annotations. Do not imply structural classification from an unverified thick line alone. Graphite texture is optional and should preserve legibility and crisp vector export. Labels and dimensions must remain geometry-derived, selectable and readable at useful zoom.

## Landing page

Hero: **Your ideas. Your space. Room to imagine.** Pair the message with a live geometry-backed drawing preview, not an inaccessible image masquerading as an editor. Primary action enters the workspace; secondary action opens the three-concept comparison. Explain guided and professional use without claiming unimplemented intelligence.

Present three plan directions under one fixed sample brief. Show their room program, net area and tradeoffs, and allow entering each model. A lower editorial inspiration section explains room relationships, privacy, daylight and usability. The generated residence photo is inspiration only and must not be labeled as a rendering of the active sample plan.

Keep contact, login, account entry and projects visible. Do not add invented clients, supplier relationships, engineering certifications, success statistics or testimonials.

## Full model workspace

Desktop: a viewport-height layout with compact top/project bar, view/tool controls, narrow drawing rail, dominant canvas, right assistant/inspector, floor controls and a concise status bar. Example desktop proportions: 52 px drawing rail, 303 px assistant and the entire remaining width for the model space. The workspace should fill the screen rather than sit inside a narrow landing-page card.

Support Plan, coordinated multi-floor/3D views where implemented, concept comparison, undo/redo, layers, select, pan, snap/grid, fit, zoom, scale/unit feedback, room/object inspector, dimension editing and appropriate drawing primitives. The prototype demonstrates Plan, flat current-floor massing and concept comparison; production must implement broader views honestly and consistently.

On small screens keep the drawing canvas available and make the assistant collapsible. Provide accessible property editing as an alternative to precise pointer interaction. Do not show hover-only essential controls or lose key commands when the phone keyboard opens. Test landscape as well as portrait. Concept comparison should scroll/reflow rather than shrink three drawings into illegible thumbnails.

## Model and geometry editing

Build an explicit model of levels, units, spaces, walls/assemblies, openings, fixtures, annotations and dimension references. Store canonical units and stable IDs. Floor-scoped IDs may use a stable composite namespace; copying a floor must create independent object identities in production. Shared-wall relationships must be represented deliberately.

Moves/resizes must either maintain valid relationships or produce an understandable conflict and safe rollback. Avoid gaps/overlaps, dangling openings, orphaned fixtures or unintended unit ownership changes. A room rearrangement may require constrained reflow; never force an impossible move or silently replace the user's design. Reflow, swap and move are distinct operations with clear scope. Locks and manual changes must survive later AI work.

Use transactions for model patches, undo/redo and async job revision checks. Validate the complete patch before committing and preserve source/reviewer provenance. Invalid or stale AI results cannot overwrite the active model. Display affected structural/services/code review status after consequential edits.

The prototype allows moving a room into clear space and flags a missing modeled access edge. It rejects polygon overlaps and demonstrates room swaps. It is not a production constraint solver, wall/BIM topology system, or complete circulation validator. The production agent must improve these boundaries rather than hide them.

## Graphite plan drawing

Ground floor and other plans should read like architectural working concepts: wall poche/double lines, door leaves/swings, window conventions, furniture scale, bathroom/kitchen fittings, room names, clear sizes/areas, overall and segment dimension chains, north, scale/units and sheet identification. Position text where it remains readable without obscuring fixtures.

Dimensions derive from actual model geometry. Distinguish clear/internal sizes, external spans, polygon areas and assumed wall thickness. Irregular rooms should use segment dimensions and proper area, not a rectangular size that misrepresents the shape. The sample renderer labels irregular spaces by area and provides bounding overall dimensions; production needs richer dimension chains and construction conventions.

Pencil styling must not jitter endpoints, change scale or make false measurements. Keep technical/vector export separate from photoreal or editorial imagery. References and generated renders are not ground-truth geometry or engineering evidence.

## Three different designs

The demo's garden hinge, angled threshold and interlocking wings all preserve a three-bedroom/two-bathroom program while changing physical adjacency and footprint. Their net concept room areas differ (approximately 128.4, 154.8 and 129.1 m²), so disclose area/budget tradeoffs rather than imply equal size or cost.

Production generation must respect the actual confirmed brief: plot shape, allowed envelope, orientation, occupancy, required rooms/counts, floors/units, access, accessibility, budget and other constraints. Generate genuinely different solutions, not only mirrored plans, stretched rectangles or preset compact/slim/courtyard labels. Measure geometric/topological diversity alongside program satisfaction. Never remove required rooms or give three infeasible results just to display three cards.

Think like an architect: public/private zoning, entry sequence, sensible kitchen/dining relationships, privacy from entries, usable furniture clearances, daylight intent, grouped wet areas, appropriate services/structure and short purposeful circulation. Avoid arbitrary long central hallways. Necessary protected circulation and local egress requirements still matter, especially in public/multifamily buildings. No universal numeric circulation threshold is implied by this design.

## AI assistant

Place a concise brief, three alternatives, selected-object inspector, supported suggestions, change summary and prompt composer beside the canvas. Resolve edits using project, floor, apartment and selected-object context. Clarify genuine ambiguity such as two master bedrooms. Do not require the user to name hidden object IDs.

Requests such as adding an ensuite, half bathroom or makeup area must modify the same coordinated model. Add the correct spatial/fixture object, preserve neighbors where possible, update dimensions/openings and flag or recalculate affected services. Explain tradeoffs when space is limited. Do not claim automatically engineered plumbing/electrical routing simply because a bathroom symbol appears.

The local demo recognizes a deliberately small command set and labels it. Production must connect the selected AI provider through a validated tool/model-patch adapter, with bounded retries, timeouts, cost limits, explicit tool permissions and audit history. Unsupported commands should be explained truthfully. A hardcoded command parser is not a general building designer.

## Multi-floor and earlier requirements

Every floor needs its own plan and object context. Duplicating a layout is not completing a multi-floor design: align vertical structure, stairs, shafts, services and openings, then assess relevant requirements. The earlier four-storey/eight-unit scenario remains a required production acceptance case: two units per floor, separate private doors onto shared lobby/stair circulation, with jurisdiction-specific egress and accessibility needs checked or visibly unresolved.

The sample adds an independently editable copied floor but does not generate those apartments or design inter-floor stairs. The active-floor massing uses an explicitly assumed 2.8 m height and is not a roof design, complete building model or verified elevation set. Full production elevations/sections and soil/structure/services remain required by `BUILD_PROMPT.md` and must not be claimed implemented here.

## Account and contact experience

Include real registration, login, email verification, recovery, logout, private server-backed projects and cross-device saving in production. Profile settings include picture/initials fallback, name, profession, optional organization, contact numbers, country/address details, email/password, units/currency and data controls. A profession label grants no engineering-review or admin permission.

Profile-image handling needs server-side type/content/dimension/size checks, safe storage, metadata handling, replacement/removal and access rules. Email changes need reauthentication/verification and preserve the existing address until the change completes. Password/recovery actions use an established provider and appropriate token/session controls. Do not store credentials in browser data or logs.

Profile/contact defaults must not silently change existing geometry, project location, soil evidence or currency. Data export/deletion require scoped authorization, clear consequences and truthful completion states. Contact forms need a configured delivery service and must not claim delivery before acceptance.

This prototype's profile state is in memory, project saving is browser-local, and account/contact/security actions are simulated. Exported model JSON and SVG are real files containing concept data. Production legal/privacy documents must reflect actual operations and providers rather than copying preview notices.

## Verification and delivery

Verify pointer dragging, resize handles and numeric editing against actual model coordinates; test collisions, transaction rollback, undo/redo, scoped word edits, room/fixture distinction, fixture hosting, locks and floor independence. Verify actual dimension updates, exports, unique SVG identifiers, view state and local-save truthfulness. Test account failure/verification states and production authorization independently.

For generated alternatives, test exact program satisfaction, non-overlap, connection graph, meaningful diversity and feasibility against site constraints. Architectural quality and comfort need representative human/professional review, not only rectangle/intersection tests. Benchmark engineering/code tools separately and preserve unsupported states.

Check responsive behavior at 320, 390, 768, 1024 and 1536 px, keyboard access, visible focus, labeled controls, reduced motion and appropriate contrast. The enclosed check report describes local prototype tests only; it is not accessibility certification or engineering sign-off.

Inspect the intended repository and AGENTS.md, preserve existing work, use an isolated feature branch, follow role ownership, run required validation and create/update a reviewable PR. Treat this package as design/interaction guidance. Keep production modules small and readable; do not ship a monolithic mock as the completed platform.
