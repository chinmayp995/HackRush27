# HackRush 2027

The website for HackRush 2027, IIT Gandhinagar. Plain HTML, CSS and JavaScript with no build step; data lives in Supabase.

- `js/config.js`: the project address and public key
- `js/pages/`: one file per group of pages
- `js/api.js`: everything that talks to the database
- `css/site.css`: all styling
- `data/starting-content.json`: shown if the database cannot be reached on a first visit
- `vendor/`: third-party libraries, with versions and licences in `VERSIONS.txt`

To run it locally: `python3 -m http.server` in this folder, then open http://localhost:8000.

Never commit admin passwords, the Supabase secret key or database backups here.
