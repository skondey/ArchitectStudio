# ArchitectStudio

Describe your building. Shape your vision.

ArchitectStudio turns a plain description into a room list, floor plans, elevations, a section, a 3D view, a concept foundation plan, plumbing and electrical layouts, schedules and a PDF drawing set. In Architect mode you can drag, type sizes, add and remove in the plan, the elevations and 3D, choose finishes and furniture, and compare five styles. It handles houses and larger buildings up to 40 storeys and 3 basements.

**Everything it makes is concept design. It is not for construction.** Structure, foundations, fire safety, services and local building rules need qualified professionals.

## Run it on this computer

You need Node 22 or newer and Docker Desktop.

```
npm install
npm run db:start     # the first run downloads the database
npm run setup        # writes the private settings file, .env.local
npm run dev          # then open http://localhost:3000
```

Stop the database with `npm run db:stop`. Your projects are kept.

`npm run db:reset` **erases every local account and project**.

## Accounts and admins

Anyone can create an account with a name, email and password. They then type a 6-digit code from an email. New accounts are always normal users.

To make the first admin, sign up in the app, confirm the email, then run this with your own address:

```
npm run make-admin -- person@example.com
```

An **Admin** link then appears on the projects page. Admins can search accounts, make other admins, and pause an account. A paused person is stopped at once and keeps their work. Admins cannot open other people's projects. There is always at least one admin. For a hosted project, set `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in your terminal for that one command. Never add the secret key to Vercel.

## Real email, and staying out of spam

Copy the four `SMTP_` lines from `.env.example` into a file called `.env` and fill them in. For Yahoo, `SMTP_PASS` is an app password from your account security page, not your normal password. The local database will not start until all four are set. To read emails at http://127.0.0.1:54324 instead, change `"enabled": true` to `false` under `smtp` in `supabase/config.jsonc`.

After changing `.env`, `config.jsonc` or an email in `supabase/templates`, run `npm run db:stop`, then `npm run db:start`. Your projects are kept.

The emails are short, carry a code and have no links, because links to `localhost` look suspicious to mail filters. No app can promise the inbox: the receiving mail service decides. A personal Yahoo or Gmail address is fine for a few testers. Before opening the app to the public:

1. Use a domain you own and a sending service such as Resend, Postmark, Brevo or Amazon SES.
2. Add the **SPF** and **DKIM** records the service gives you to your domain, and a **DMARC** record. Start with `v=DMARC1; p=none; rua=mailto:you@your-domain`, and make it stricter once reports look right.
3. Send from an address on that domain, such as `hello@your-domain`.
4. Send a test to Gmail, Yahoo and Outlook. In Gmail, "Show original" should say PASS for SPF, DKIM and DMARC.

## Where the Claude key goes
Open the file `.env.local` in the project folder (it is not in Git). Find the line `ANTHROPIC_API_KEY=` and paste the key straight after the equals sign, with no spaces or quotes. Save, then stop and restart `npm run dev`. Create a key at https://platform.claude.com. If `.env.local` is missing, run `npm run setup`. The app shows a "Demo mode" tag in the studio until the key is read. Never paste the key into chat, email or Git.

## Turn on Claude

Without a key, the description box runs in **demo mode**, which only picks out common words and numbers. For full understanding, create a key at https://platform.claude.com, put it after `ANTHROPIC_API_KEY=` in `.env.local`, and restart the app. Never put the key in chat, email or Git.

- Usage is billed to your Claude Console account. `AI_DAILY_LIMIT` caps requests per person per day.
- The app uses Claude Opus 5.6, which keeps requests for 30 days. If a safety filter declines a request, another Claude model may answer it.
- The text people write, the brief, and room names go to Claude. Uploaded files go to Claude only when you tick "Also let Claude read it" on the Site page for a ground report. The text of that report, or the file itself if it is a scan, is then sent. Nothing else is.

## Test it

The browser tests start their own copy of the built app on port 3100 and never send an email.

| Command | What it checks | Needs |
| --- | --- | --- |
| `npm run validate` | Code style, types, unit tests and production build | Nothing |
| `npm run test:integration` | Privacy, accounts, saving, revisions and reviews | Local database |
| `npm run test:e2e` | Main journeys in Chrome | Local database and a build |

## Architect mode

Press **Architect mode** in the studio. Every change is saved at once and can be undone.

- **Plan:** drag rooms, inside and outside walls, doors, windows and furniture. Click a blue size to type a new one, such as `3.6`, `3600mm` or `12'6"`.
- **Elevations:** drag openings, floor lines and the roof top. Click a wall to add a window or door.
- **3D:** click anything to select it, drag to move it, stand inside a room, or cut through the building and the ground.
- **Right panel:** sizes, finishes, colours and shape for whatever is selected. **Left panel:** things to add, and outside finishes.
- **Keys:** arrows nudge (Shift for bigger steps), R turns, Delete removes, Esc lets go, Ctrl+Z and Ctrl+Y undo and redo.
- **Suggestions** are worked out on your computer and need no Claude key. Requests typed to the assistant are always shown as a preview first.

## Front page, workspace and profile
- **Front page (`/`)** is public. It shows three designs made by the real generator from one fixed sample brief (`src/lib/sample.ts`), so it is never a picture of a plan the app cannot draw. `/notes` explains privacy and the limits of the drawings. Set `NEXT_PUBLIC_CONTACT_EMAIL` to show a Contact address. Without it the Contact link opens the notes page.
- **Three different designs:** the layouts step generates up to 180 candidates (3 layout kinds, 12 variants, 5 outline shapes), keeps those that meet the brief, and picks the three most different. It says so when fewer than three qualify.
- **Workspace:** floor tabs with a "+" to add a floor, a Graphite or Rendered drawing style, layers that switch furniture, dimensions and labels off on screen, a tool rail in Architect mode, a status bar (pointer position, snap, grid, whether every room can be reached by a door, stage), and a Download menu that saves the drawing on screen as SVG. PDF and other files stay in the Export step.
- **Phone:** the assistant is a button at the bottom edge that opens a sheet. Escape or the button closes it, and it closes by itself once a change is previewed.
- **Questions, not guesses:** if a request could mean several rooms, the assistant lists them and asks. Picking a room in the drawing or the room list answers it.
- **Vanity and makeup area** are pieces of furniture, not rooms. A vanity brings its own basin into the plumbing sheet. If you do not say which room, the assistant asks.
- **Profile (`/account`):** picture, profession, contact details, country and units, password, email change, a download of your data and account deletion. Run `npx supabase migration up` to add the profile columns. Restart the local database (`npm run db:stop`, then `npm run db:start`) to load the email-change template.
## Put it online with Supabase and Vercel

1. Create a Supabase project. Run `npx supabase login`, `npx supabase link`, then `npx supabase db push`.
2. In Supabase under Authentication, set the site address to your web address. Turn on email confirmation, set the shortest password to 10, and copy in the two email templates from `supabase/templates`.
3. Connect your own email sender (SMTP) in Supabase. Its built-in sender is only meant for testing.
4. Put the code in a private Git repository and import it in Vercel.
5. In Vercel, add the settings listed in `.env.example`, using the hosted Supabase address and publishable key. Never add the Supabase secret key.
6. Sign up on the live site and go through one project before inviting others.

## Back up and restore

- Local: `npx supabase db dump --local --data-only -f backup.sql`. This does not include uploaded files.
- Online: use Supabase backups, and copy the `project-files` storage bucket separately. Practise a restore on a test project before you rely on it.

## Verify a professional reviewer

Nobody can approve a design by choosing a job title. Invite the person as a reviewer, check their licence with the issuing body yourself, then add a row to `reviewer_credentials` in the Supabase SQL editor with their user id, discipline, licence reference, your name and an expiry date. They can then record a review for that discipline only.

## How it is built

- `prompts`: the full brief this version was built from.
- `src/model`: the brief, the building model, the layout generator and edits. The model is the only source of truth.
- `src/drawings`: plans, elevations, section, 3D shapes, schedules and PDF, all worked out from the model.
- `src/engineering`: the ground report reader, the concept foundation, plumbing and electrical layouts.
- `src/checks`: checks, code sources and the coverage list.
- `src/ai`: Claude and the demo reader. Both only propose changes.
- `src/lib`: accounts, saving and permissions. `src/app` and `src/components`: the screens.
- `supabase`: database tables, security rules and email text.

See [docs/COVERAGE.md](docs/COVERAGE.md) for coverage and known limits.
