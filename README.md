# personal-life-audit

An interactive personal workspace for visualising, organising and exploring the different areas of your life without the pressure of productivity.

Each area of life is a coloured circle on a map. Open one to find its goals, projects, notes, calendar, metrics, money or vision board: whichever sections you choose to give it.

## Start

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
npm install
npm run dev
```

Open the address it prints. No account or key is needed: everything is stored in your browser on this device.

For everyday use, run the finished version instead, which also works offline:

```bash
npm run build
npm run preview
```

The two commands use different addresses, and each address keeps its own data. Choose one for real use, or carry data across with a backup.

**Install it as an app.** In Chrome or Edge, use the install icon in the address bar. On iPhone, use Share > Add to Home Screen. Browsers only allow installing from `localhost` or an `https` address, so to use it on your phone, put the `dist` folder on any static host (Netlify, Vercel, Cloudflare Pages and similar). Set the host to serve `index.html` for unknown paths.

## Keep your data safe

Without Supabase, your data exists only in this browser. Clearing the browser's data erases it, and a different address (another port or domain) starts empty. Use **Settings > Save a backup** now and then. Restoring merges the backup in and keeps the newer version of anything found in both. Backup files are not encrypted.

## Sync between devices (optional)

1. Create a project at [supabase.com](https://supabase.com).
2. Create the tables, access rules and file storage:
   ```bash
   npx supabase login
   npx supabase link --project-ref YOUR_PROJECT_REF
   npx supabase db push
   ```
   Or paste the files in `supabase/migrations` into the SQL editor and run them in order.
3. Copy `.env.example` to `.env` and fill in both values from **Project settings > API keys**. Use the publishable key, never a secret key.
4. Under **Authentication > URL configuration**, set the site URL to where you open the app, so email links return to it. Add `http://localhost:5173` as a redirect URL if you also use the development server.
5. Restart `npm run dev`, or build again. Your host needs the same two variables when it builds.

Sign in, and the app offers to move what is already on the device into your account. If only you will use it, turn off new sign-ups in Supabase after creating your account.

Every table has row-level security, so an account can read and write only its own rows and files. Edits work offline and are sent when you reconnect. If two devices changed the same item, the later edit wins.

## AI assistant (optional)

The assistant turns a note or goal into suggestions. You can edit, untick or discard each one, and nothing is saved until you choose **Save selected**. It needs Supabase, because the provider key must stay on a server.

Create `supabase/functions/.env` (ignored by git):

```bash
AI_PROVIDER=anthropic
AI_API_KEY=your-key
```

Then:

```bash
npx supabase secrets set --env-file supabase/functions/.env
npx supabase functions deploy ai-assistant
```

| Secret | Meaning |
|---|---|
| `AI_PROVIDER` | `anthropic` (default) or `openai-compatible` |
| `AI_API_KEY` | The provider's key |
| `AI_MODEL` | Defaults to `claude-opus-5-6` for Anthropic. Required for other providers |
| `AI_BASE_URL` | The other provider's API address |
| `AI_ALLOWED_EMAILS` | Comma-separated list of who may use it. Recommended if sign-ups are open, since each request costs you money |
| `APP_ORIGIN` | The app's address, to refuse requests from other websites |

Each request sends the provider the text you ask about, plus the names of your universes, tags, goals and projects. The default model needs an Anthropic organisation with 30-day data retention.

## Limits

- Reminders appear only while the app is open, including in the background. A closed web app cannot notify you.
- Amounts in different currencies are shown separately, never converted.
- There is no bank connection. Transactions are entered by hand.
- Files attached on another device need a connection the first time you open them.

## Development

```bash
npm run typecheck
npm test           # logic, sync, and the real SQL and access rules in an in-process Postgres
npm run test:e2e   # the built app in your installed Chrome, desktop and phone
```

| Path | Contents |
|---|---|
| `src/data/schema.ts` | Every record type, with its validation |
| `src/data/repo.ts` | The only way records are written |
| `src/data/remote/` | Sync, and the Supabase adapter |
| `src/features/` | Screens and sections |
| `src/ui/` | Shared components |
| `supabase/` | Database migrations and the assistant function |

The interface only reads and writes the local database. To replace Supabase, implement `RemoteStore`, `AuthProvider` and `AiBackend` from `src/data/remote/types.ts` and return them from `src/data/remote/index.ts`.

Progress and what has been checked: [docs/CHECKLIST.md](docs/CHECKLIST.md).
