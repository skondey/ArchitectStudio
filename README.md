# ArchitectStudio

Describe your building. Shape your vision.

ArchitectStudio turns a plain description into a room list, floor plans, elevations, a section, a 3D view, schedules and a PDF drawing set. It handles houses and larger buildings up to 40 storeys and 3 basements.

**Everything it makes is concept design. It is not for construction.** Structure, foundations, fire safety, services and local building rules need qualified professionals.

## Run it on this computer

You need Node 22 or newer and Docker Desktop.

```
npm install
npm run db:start     # the first run downloads the database
npm run setup        # writes the private settings file, .env.local
npm run dev          # then open http://localhost:3000
```

Confirmation emails do not leave your computer. Read them at http://127.0.0.1:54324. Stop the database with `npm run db:stop`. Your projects are kept.

`npm run db:reset` **erases every local account and project**.

## Turn on Claude

Without a key, the description box runs in **demo mode**, which only picks out common words and numbers. For full understanding, create a key at https://platform.claude.com, put it after `ANTHROPIC_API_KEY=` in `.env.local`, and restart the app. Never put the key in chat, email or Git.

- Usage is billed to your Claude Console account. `AI_DAILY_LIMIT` caps requests per person per day.
- The app uses Claude Opus 5.6, which keeps requests for 30 days. If a safety filter declines a request, another Claude model may answer it.
- The text people write, the brief, and room names go to Claude. Uploaded files do not.

## Test it

| Command | What it checks | Needs |
| --- | --- | --- |
| `npm run validate` | Code style, types, unit tests and production build | Nothing |
| `npm run test:integration` | Privacy, saving, revisions and reviews | Local database |
| `npm run test:e2e` | Main journeys in Chrome | Local database and a build |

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

- `src/model`: the brief, the building model, the layout generator and edits. The model is the only source of truth.
- `src/drawings`: plans, elevations, section, 3D shapes, schedules and PDF, all worked out from the model.
- `src/checks`: checks, code sources and the coverage list.
- `src/ai`: Claude and the demo reader. Both only propose changes.
- `src/lib`: accounts, saving and permissions. `src/app` and `src/components`: the screens.
- `supabase`: database tables, security rules and email text.

See [docs/COVERAGE.md](docs/COVERAGE.md) for coverage and known limits.
