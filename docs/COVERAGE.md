# Coverage and known limits

| Area | Status |
| --- | --- |
| Accounts, private projects, autosave, undo, revisions, comments, sharing | Implemented and tested |
| Room layouts, plans, sizes, schedules, PDF, CSV and JSON | Implemented and tested |
| Three ADA size rules for US public buildings | Implemented and tested |
| Elevations, section, roof plan, site sketch, 3D view | Concept only |
| Ghana Building Code (GS 1207:2018), US state and local codes, permits | Requires professional completion |
| Ground, foundations, structure, fire, access, water, power, cooling | Requires professional completion |
| Costs, curved walls, DWG, IFC, reading uploaded documents | Unsupported |

## Known limits

- Buildings are rectangular, with rooms along straight corridors. Curves, angles and irregular plots are not drawn.
- Room sizes are measured between wall centres. Wall and floor thicknesses are symbols.
- Stairs, lifts and exits are space allowances. Nothing about escape is checked.
- Every project stays at the Concept stage. Later stages need professional work outside this app.
- The app does not email people you add to a project.
- The description chat is not kept after you leave the page. The brief is.
- PDF text covers Western European letters only. Others print as "?".
- No code text is stored. ADA figures come from https://www.access-board.gov/ada/ and were read on 27 December 2026.
- Accessibility was built towards WCAG 2.2 AA, but has not been audited.
