# HackRush 2027

The website for HackRush 2027, IIT Gandhinagar. Plain HTML, CSS and JavaScript with no build step; data lives in Supabase.

- `js/config.js`: the project address and public key
- `js/pages/`: one file per group of pages
- `js/api.js`: everything that talks to the database
- `css/site.css`: all styling
- `data/starting-content.json`: shown if the database cannot be reached on a first visit
- `vendor/`: third-party libraries, with versions and licences in `VERSIONS.txt`

To run it locally: `python3 -m http.server` in this folder, then open http://localhost:8000.

## Organiser setup notes

1. **`js/config.js`**: Set `SUPABASE_URL` to the base project URL (e.g. `https://<ref>.supabase.co` — **no** `/rest/v1/`) and `SUPABASE_KEY` to the publishable (`anon`) key.
2. **Supabase → Authentication → URL Configuration**:
   - **Site URL**: `https://chinmayp995.github.io/HackRush27/` (dot `.`, not `@`)
   - **Redirect URLs**: add `https://chinmayp995.github.io/HackRush27`, `https://chinmayp995.github.io/HackRush27/`, `https://chinmayp995.github.io/HackRush27/**`, `http://localhost:8000`, `http://localhost:8000/`, and `http://localhost:8000/**`.
3. **Database backups (Actions → Database backup)**:
   - Add two repository secrets under **Settings → Secrets and variables → Actions**: `SUPABASE_DB_URL` (Session pooler string from Supabase → Connect) and `BACKUP_PASSPHRASE`.
   - Trigger one manual run from the **Actions** tab and confirm `hackrush-backup` appears under Artifacts.
4. **Keep SQL/schema backups private**: Keep `*.sql` in `.gitignore` and store your schema & migration SQL files in a **private** repository or private drive — never in this public repo.
5. **Images & memes**: See `images/README.md` for `images/team/`, `images/statements/`, and `images/memes/manifest.json`.

Never commit admin passwords, the Supabase secret key or database backups here.
