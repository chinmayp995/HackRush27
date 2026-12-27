# Images Directory

This folder holds images committed to the repository:

- **`images/team/`** — Team member photos (e.g. `images/team/aditya.jpg`).
- **`images/statements/`** — Problem statement images and videos (e.g. `images/statements/diagram.png`, `images/statements/demo.mp4`).
  - Paste (`Ctrl+V`), drag-and-drop, or click **Insert image / video** in the Stakeholder Statement editor — it inserts the `images/statements/<filename>` path, shows an instant local preview, and downloads the file with that exact name.
  - Copy the downloaded file into **`images/statements/`** and commit + push to GitHub so everyone sees it live.
  - Optionally list filenames in `images/statements/manifest.json` so stakeholders can pick existing repo files with one click.
  > **Note:** Because this GitHub repository is public, anyone browsing GitHub can see files placed in `images/statements/`.
- **`images/memes/`** — Memes shown randomly while pages load (and optionally in the Break Room). Put image files here and add their filenames to `images/memes/manifest.json`, for example:
  ```json
  [
    "images/memes/debug-at-3am.jpg",
    "images/memes/works-on-my-machine.png"
  ]
  ```

## Team Contact Details Format

Update team members directly in **Admin → Site content → Team page** (which saves to Supabase), or use this template when collecting details:

```
Name: Full Name
Role: Organiser / Team Member / Stakeholder
Image location: images/team/fullname.jpg
Phone No: +91 XXXXX XXXXX
Email Id: name@iitgn.ac.in
LinkedIn: https://www.linkedin.com/in/your-profile
```
