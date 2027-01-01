# ArchitectStudio — landing, accounts and editable workspace

Open `index.html` in a modern browser. No installation is required. Keep all package files together.

Select **Step into the workspace**. The plan is editable geometry, not a background image. Use **3 concepts** to compare three distinct layouts for the same sample brief. The sample brief is a three-bedroom family home with two bathrooms, kitchen, open living/dining, study and laundry.

## Try the workspace

- Select a room; its name, dimensions and position appear in the right inspector.
- Drag the kitchen slightly to the right. Dimensions update, and a disconnected access relationship is reported for review. **Undo** restores the prior model.
- Drag the bottom-right selection handle to resize, or use exact dimension inputs. Colliding moves/resizes are rejected.
- Choose **Swap two rooms**, select one room and then another. Alt-drag is also supported for swapping. Room locks prevent edits.
- Use Pan, zoom, Fit, grid and snap. Arrow keys nudge a focused room; Ctrl/Cmd+Z and Ctrl/Cmd+S support undo/local saving.
- Try **Add an ensuite in the primary bedroom**. It carves a real additional bathroom from the rectangular primary bedroom and changes its boundary; undo restores the previous plan. This is an additional third bathroom, not a promise the original brief required it.
- Try **Add a makeup vanity in the bathroom**. This adds a movable fixture/zone rather than a new room. Select a bathroom first to target it.
- Use Room, Door, Window, Wall, Dimension and Text tools. Click the canvas to place room concepts or annotations; wall and measurement tools use two points. Openings are centered on the selected nearest edge in this demo.
- Add a floor to duplicate the active plan as a separately editable level. This does not automatically design stairs or validate multi-floor engineering.
- Save a local draft, export JSON or the current floor SVG, or use browser printing to save the active view as PDF. Browser saving is not a production account service.

The **Massing** view is a geometry-derived current-floor concept with an assumed 2.8 m height. It is not a finished roof, elevation set, BIM model or structural analysis.

## Accounts

Choose the profile/initials button for profile picture, name/profession/company, contact details, email/password, recovery, preferences and account data controls. These are design-preview interactions; they do not authenticate, verify email, change passwords or send support requests. Do not enter actual credentials or confidential information.

## Real limits

The word-based assistant is an explicitly labeled, local command demonstration. It does not call Claude or another AI service, generate arbitrary projects, route services or run engineering checks. The three alternative layouts are editable examples for one shared brief. They are not independently certified architectural designs. A real production app must generate alternatives from the actual user brief and constraints, not reuse these samples as if they were AI results.

Local validation covers limited polygon overlap, very small spaces and parent-room access adjacency. It does not establish construction readiness, ergonomic/accessibility compliance, daylight adequacy, structural safety, fire/egress compliance, geotechnical adequacy or services correctness. The drawing intentionally remains a concept requiring professional review.

## Give this instruction to the coding agent

> Build **ArchitectStudio** using `BUILD_PROMPT.md` and `DESIGN-HANDOFF.md`. The name is already specified in the current request; do not ask again. Inspect the existing application and AGENTS.md first. Use this prototype as an interactive design/behavior reference, not a production shortcut. Implement a real full-canvas model editor with safe geometry operations and live AI model patches; generate three materially different feasible alternatives from each actual confirmed brief. Preserve hand edits, locks, rooms, opening relationships, dimensions, floor/unit identities and review history. Keep the graphite architectural presentation and account UX. Implement real server-backed accounts/saving and supported technical workflows with truthful limits. Do not call the demo parser, sample layouts, localStorage or flat massing a complete AI/CAD/BIM solution. Run required checks and deliver a reviewable feature-branch PR with precise validation and integration coverage.

## Files

- `index.html`, `style.css`: landing, account and viewport workspace presentation.
- `model.js`: sample schemes, editable polygon model and limited local geometry checks.
- `drawing.js`: vector plans, furniture, openings, dimensions and current-floor massing.
- `app.js`: actual local interactions, bounded command demo, accounts and local exports.
- `BUILD_PROMPT.md`: revised full building-design requirements and production scope.
- `DESIGN-HANDOFF.md`: detailed implementation contract and acceptance criteria.
- `architecture-inspiration.png`: generated editorial architecture inspiration.
- `building-design-reference.png`: earlier owner-supplied visual reference.
- `ASSETS.md`: asset provenance and image prompt.
- `screens/`: desktop and mobile references.
- `CHECKS.txt`: validation actually performed on the prototype, not engineering/authentication certification.

This handoff is isolated from the unrelated geospatial repository and its existing uncommitted changes. Integrate into the intended ArchitectStudio application rather than replacing that repository’s product implicitly.
