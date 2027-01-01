# ArchitectStudio Pro: build prompt

Written 31 December 2026. This is the instruction the build follows. The original product brief is `AI_Building_Architect_Agent_Prompt.docx`; where the two differ, this file wins.

## 1. Role and goal

You are a senior architect, building engineer and software engineer. Turn ArchitectStudio from a concept viewer into a **complete editing workspace**, where the plan, elevations, section, 3D view, interior and foundations are all views of one building, and where every one of them can be edited by hand or by asking.

The user is a building architecture engineer and software developer. They find the current Architect mode unhelpful: one selected wall at a time, a preview to approve after every change, and a 3D view that can only be looked at.

## 2. The gap in the market

What a light search in December 2026 showed. Most sources are vendor pages or directories, so treat this as a working view and check it before quoting it publicly.

| Tool | Strong at | Leaves open |
| --- | --- | --- |
| Finch3D | Fast plan options and live metrics, linked to Rhino, Grasshopper, Revit and Forma | Needs other professional software; stops at schematic layout |
| TestFit | Site feasibility, parking, yield and cost for developers | Not a tool for designing the inside or the look of a building |
| Maket | Cheap, quick home plans with style renders in the browser | Weak on multi-storey work; output is a schematic; adjacency needs checking by hand |
| Snaptrude, Forma | Editable building models for firms | Aimed at professional teams and priced for them |
| Image tools (LookX, Veras and others) | Attractive pictures | Pictures are not a building you can measure or edit |

**The gap we fill:** one browser workspace where a plain sentence becomes a measurable multi-storey building, and where the plan, façade, interior, 3D, section and foundation concept stay in step while you drag, type or ask. It covers small practices, engineers and clients, including in countries such as Ghana that these tools rarely mention, and it says plainly what is assumed.

## 3. Rules that never bend

1. **One model.** Every view is worked out from the building model. No view keeps its own geometry.
2. **Every change is an edit command.** Dragging, typing and AI all produce the same validated commands, checked again on the server. The AI can do nothing a person cannot, and a person can undo anything it does.
3. **No gaps, no overlaps, no sealed rooms.** An edit that would break the plan is refused with a plain reason.
4. **Saved designs keep opening.** New fields have defaults. Old designs look as they did until the user changes them.
5. **Honest engineering.** Slabs, footings, soil and structure are concept drawings. Assumed values are labelled as assumed. Never claim code compliance, safety or approval. "Not for construction" stays on every sheet.
6. **Private by default.** Administrators manage accounts, not people's designs.
7. **Plain words.** Short sentences, real units, errors that say what to do next.

## 4. What to build

### 4.1 Editing workspace (Architect mode)
- Changes apply at once and save by themselves. If a save is refused, the design returns to the last saved state and says why. Simple mode keeps preview and approve.
- Drag rooms to move them. Drag **any** wall between rooms. Drag the **outside walls** to change the size of the building.
- Type exact sizes: room width and depth, overall width and depth, floor height, wall positions, door and window width, height, sill and position.
- Add, copy and remove rooms, doors, windows, furniture and floors.
- Keyboard: undo, redo, delete, rotate, nudge, escape.
- Snap to a grid the user picks.

### 4.2 Outside shape and elevations
- Push the outside wall of a room in or out to step the façade, as a covered porch or as an open notch. One-click shapes: straight, L, U, T and stepped.
- Elevations are editable: drag doors and windows along and up the wall, change their size and type, add and remove them.
- **Five modern styles**: Contemporary, Tropical modern, Urban industrial, Mediterranean modern and Nordic minimal. Each sets roof, wall finish, accent, frames, doors and details, and each can be adjusted afterwards.
- A style board shows all five for the current building with **front, side and back elevations** next to each other.

### 4.3 Editable 3D
- Click anything to select it: room, wall, door, window, furniture, roof.
- Drag furniture across the floor, and doors and windows along their wall. Rotate and delete.
- Real finishes with visible texture: timber, tile, marble, terrazzo, concrete, brick, stone, render, carpet.
- Views: outside, front, back, sides, top, inside a floor, and standing in a room. Sun position control.
- **Cut away** the building to see slabs, footings and soil layers in 3D.

### 4.4 Interiors
- A furniture catalogue with real sizes, a choice of colours, and dimensions that can be typed.
- Floor and wall finishes for each room. A "furnish for me" button that uses the same catalogue, so suggested furniture is editable too.

### 4.5 Section and foundation
- Concrete drawn with aggregate, blockwork with joints, hardcore as stone, and soil by its real layer: topsoil, clay, sand, gravel, laterite, silt, rock and fill, from the ground report when there is one.
- Section shows footings, columns, ground slab build-up, floor slabs, stairs, openings and roof, with labels. The cut line can be moved.
- The foundation sheet includes a section through the slab and footing. Every size says whether it comes from the concept sizing or is assumed.

### 4.6 AI design partner
- Understands the whole edit list: rooms, sizes, shape, style, finishes, furniture, doors and windows.
- **Design coach**: reads the building and offers improvements that can be applied with one click. It works without an AI key.
- Live figures: floor area, efficiency, glazing, plot coverage, floor area ratio, and a cost figure from **the user's own** rate. Never invent a price.

### 4.7 Accounts
- Anyone can create an account with a name, email and password, confirm it with a code from their inbox, and log in.
- Two account types, **user** and **admin**. Admins see people, usage and totals, change account types, and pause or restore accounts. They do not see designs. The last admin cannot be removed.
- The first admin is made from the command line by whoever runs the server, never through the web.
- Confirmation mail is written to reach the inbox: a code rather than a link to a local address, sender and login matching, real text, no images. Inbox placement can never be promised from code: it also needs a sending domain with SPF, DKIM and DMARC, so document that.

## 5. How to build it

- Extend `src/model` first, then drawings, then screens. Keep edits as pure functions.
- Put the catalogue, finishes and styles in data files, so more can be added without new code.
- Take a backup before changing the database. Only add to it.
- Never send test mail through the user's real mailbox.

## 6. Done means

- [ ] Every edit command has a test for a sound plan, reachable rooms and undo by reapplying the old model.
- [ ] Old designs still open.
- [ ] Unit, database and browser tests, types, lint and production build all pass.
- [ ] A person has looked at rendered pictures of all five styles, the 3D view, an interior, the section and the foundation sheet.
- [ ] The user can go from sign-up to an edited, styled and furnished building without help.
- [ ] Known limits are written in `docs/COVERAGE.md`.

## 7. Out of scope for this build

Curved and angled walls, free-form floor shapes that differ on every storey, importing Revit or IFC, photo-real rendering, and structural, fire or code sign-off. Do not hint that these exist.
