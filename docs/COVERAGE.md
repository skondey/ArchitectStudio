# Coverage and known limits

| Area | Status |
| --- | --- |
| Accounts, private projects, autosave, undo, revisions, comments, sharing | Implemented and tested |
| User and admin accounts, pausing, email codes | Implemented and tested. Whether an email reaches the inbox depends on your sending domain |
| Editing in plan, elevations and 3D, typed sizes, furniture, finishes, five styles | Implemented and tested |
| Suggestions and live figures (usable area, glazing, plot cover, floor area ratio) | Implemented and tested. Common design guidance, not a code |
| Room layouts, plans, sizes, schedules, PDF, CSV and JSON | Implemented and tested |
| Three ADA size rules for US public buildings | Implemented and tested |
| Elevations, section, roof plan, site sketch, 3D view | Concept only |
| Foundation plan, footing schedule and soil profile | Concept only. Sized from the bearing pressure you give, or a marked low placeholder |
| Plumbing and electrical layouts, fixture and circuit schedules | Concept only |
| Structural frame, fire escape and ventilation sketches, with column, escape and ventilation schedules | Concept only. The assumptions and planning figures are printed on each sheet |
| Reading a ground report, with every value shown with its source sentence | Implemented and tested. You must confirm the values |
| Ghana Building Code (GS 1207:2018), US state and local codes, permits | Requires professional completion |
| Ground investigation, foundation design, structure, fire, access, pipe and cable sizes, power supply, cooling | Requires professional completion |
| Cost | Your own rate times the floor area, nothing more |
| Curved walls, DWG, IFC, reading uploaded documents | Unsupported |

## Known limits

- The outside can step in on the front and back (L, U, T and stepped shapes, porches and notches). A pitched roof still covers the whole outline.
- Walls in line move together on every floor, so columns and stairs stay lined up.
- Finishes and furniture are typical ones for a concept. They are not products and carry no prices.
- In the section and foundation sheets, slab layers, soil without a report and footing sizes are marked as assumed. They show the idea, not a design.
- One saved step is one undo. Thirty steps are kept.

- Rooms sit along straight corridors. Curves, angles and irregular plots are not drawn.
- Room sizes are measured between wall centres. Wall and floor thicknesses are symbols.
- Stairs, lifts and exits are space allowances. Nothing about escape is checked.
- Every project stays at the Concept stage. Later stages need professional work outside this app.
- The app does not email people you add to a project.
- The description chat is not kept after you leave the page. The brief is.
- PDF text covers Western European letters only. Others print as "?".
- No code text is stored. ADA figures come from https://www.access-board.gov/ada/ and were read on 27 December 2026.
- Accessibility was built towards WCAG 2.2 AA, but has not been audited.
- Foundation sizes use assumed loads (floors 9 or 11 kN/m², roof 4.5 kN/m², walls 3.5 to 7 kN/m) and square pads. Without a bearing pressure the app uses 75 kPa and says so on every sheet. The app never invents soil values.
- A ground report is read on the server. Text PDFs are read without sending them anywhere. Claude reads a report only when you tick the box, and every number it returns must be found in the report text or it is flagged. Scans can only be read by Claude and are always flagged for checking.
- Plumbing and electrical layouts place fixtures and points by usual practice and route straight runs. They do not size pipes, cables or breakers, check the local code or check for clashes.
- Dragging a room moves it beside the nearest room on the same floor, and a marker shows where it will land. In simple mode, dragging a blue handle on the selected room's wall resizes it. Both keep every plan whole. Rooms are still arranged in strips along corridors and fill each floor exactly, so a room cannot sit at any spot on the page. That needs a different layout model.
- Fire distances are straight runs through the doors drawn and use common planning figures (30 m walk, 15 m dead end, one stair above three floors) only to raise flags. Window opening uses a 5% planning figure. Neither is a code.
- Simple mode shows six everyday views and a "More drawings" list. Architect mode shows every drawing, size and setting.
- Every country can be chosen. Drawings use feet and inches in the United States, its territories, Liberia and Myanmar, and metres everywhere else. Schedules and CSV files stay in metres, and soil depths are always in metres.
- Starting room sizes follow the country: larger in places like the US, Canada, Australia and New Zealand, smaller in much of Europe and East Asia, and the international default elsewhere. These are typical planning sizes, not legal minimums. The app has no building code for most countries. It says so and sends you to the local building authority.
- Every room and floor size is a multiple of 0.1 m. Small rooms such as toilets keep a realistic shape with a lobby in front. Room sizes are measured between wall centres, and every plan shows each room's size and area, the area of the floor, all floors above ground and the ground floor footprint.
- Three designs differ in where rooms sit, how they connect and the outline (straight, L, U, T, stepped). They are still strip layouts, so angled, interlocking or irregular-polygon plans like the ones in the design prototype cannot be drawn. That needs a different layout model.
- Mixed-use briefs often give fewer than three designs, because the flats come out 63 to 68 m² against 72 m² asked. The layouts page says so and why. Very tall buildings take several seconds to generate.
- The front page sample runs the same generator as a project. Its photograph is illustration only, and the page says so.
- Layers and the Graphite or Rendered style change the screen only. SVG and PDF downloads always include every mark.
- The "every room is reachable" status follows the doors and openings drawn. It is not a fire or accessibility check.
- A vanity or makeup area is a piece of furniture. The assistant asks a question instead of guessing when a request could mean several rooms (for example "make the bedroom bigger" with three bedrooms), when it says "it" or "this" with no room picked, or when a door, window or vanity has no room. A room picked in the drawing answers the question. Other vague requests, such as style or size words with no clear target, still follow the older rules and may get the plain "did not understand" reply.
- The profile pages, the avatar route and the delete-account flow are covered by unit and integration tests. Their screens were checked by eye on a desktop and phone width only.
- A bedroom with an ensuite ("bedroom ensuite", "bedroom with a bathroom", "ensuite bedroom") is added as one request: the bedroom keeps the size asked for and the ensuite is carved out of it with a door between them. Like any new room, it takes space from the other rooms on that side of the floor, and the preview names the rooms that shrink. It does not widen the house.
