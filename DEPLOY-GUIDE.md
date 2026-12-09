# Putting myLRT online (GitHub + Render)

How it fits together:

```
Your computer --git push--> GitHub (stores the code + history) --auto deploy--> Render (runs the website)
                                                                                     |
                                                                       Supabase (database + photos)
```

Render can't see your computer. It copies the code from GitHub, so the project goes on GitHub first.
That also gives you the **Git history** the rubric asks for.

---

## Part A: Put the project on GitHub (about 10 minutes)

### A1. One-time setup
1. Install Git from https://git-scm.com (keep the default options). Check it works in a terminal: `git --version`
2. Make a GitHub account if you don't have one.
3. Tell Git who you are (use the name and email of your GitHub account):
   ```
   git config --global user.name "Your Name"
   git config --global user.email "the-email-on-your-github-account"
   ```

### A2. Make an empty repository on GitHub
1. GitHub: click **+** (top right), then **New repository**.
2. Name: `mylrt`. Choose **Private** (you can add your lecturer and teammates later: **Settings → Collaborators**).
3. **Do not** tick "Add a README", ".gitignore" or "license". The project already has these, and ticking them causes a conflict on the first push.
4. Click **Create repository**. Keep the page open: it shows your repository link (`https://github.com/<your-username>/mylrt.git`).

> If your team already has a shared repository, use that link instead and agree on who pushes first.

### A3. Upload the code (in the project folder, the one that has `package.json`)
```
git init
git add .
git status
```
**Stop and look at the `git status` list.** It must NOT show `.env` or `node_modules`.
(`.gitignore` hides them. If you see `.env` there, don't continue; ask first.)

```
git commit -m "myLRT: Express backend, Supabase, announcements, auth"
git branch -M main
git remote add origin https://github.com/<your-username>/mylrt.git
git push -u origin main
```
The first push opens a browser window to sign in to GitHub. Refresh the GitHub page: your files are there.

### A4. From now on: save work in small steps (good for marks)
```
git add .
git commit -m "Short description of what changed"
git push
```
Each push also updates the live site automatically (Part C).
**Tip for the rubric:** commit after each feature, not once at the end. Each teammate should push their own pages with their own GitHub account, so the history shows who did what.

---

## Part B: Create the website on Render (about 10 minutes + a few for the first build)

The project now has a file called **`render.yaml`**. It tells Render how to build and start the site, so you only need to fill in the 3 secrets.

1. Go to https://render.com and click **Get Started**. Sign up **with GitHub** (that links the two).
2. In the Render dashboard click **New +** → **Blueprint**.
3. Choose your `mylrt` repository. If it isn't listed, click **Configure account** and give Render access to it.
4. Render reads `render.yaml` and shows one service called **mylrt**. It asks for the 3 values marked as secret.
   **Copy them from your `.env` file, exactly the same:**

   | Render asks for | Paste |
   |---|---|
   | `DATABASE_URL` | the same line as in `.env` (the **Session pooler** link, `...pooler.supabase.com:5432...`) |
   | `SUPABASE_URL` | `https://<project>.supabase.co` |
   | `SUPABASE_SECRET_KEY` | the `sb_secret_...` key |

   Don't copy `SESSION_SECRET` or `NODE_ENV`. Render fills those in by itself (`render.yaml` handles them).
5. Click **Apply** / **Deploy Blueprint**.
6. Open the **mylrt** service, then **Logs**. Wait for:
   ```
   myLRT running at http://localhost:10000  (production)
   ```
   (It says "localhost" because that's inside Render's machine. That's normal.)
7. Your site's address is at the top of the service page: `https://mylrt-xxxx.onrender.com`. That's the link for your report.

### B2. Test the live site (checklist)
- [ ] The dashboard opens and the map shows tiles
- [ ] Log in as the demo member, then log out
- [ ] Register a new account, then try **Forgot password?** with it
- [ ] Log in as admin, publish an announcement **with a photo**, and check the photo shows on the public dashboard
- [ ] Open `/admin-announcement.html` while logged out: you are sent to the login page
- [ ] The padlock in the address bar shows the site is HTTPS

---

## Part C: Updating the live site
Just `git add .` → `git commit -m "..."` → `git push`.
Render notices the push, rebuilds and switches over (about 2 to 4 minutes). Watch it under **Events**/**Logs**.

To change a secret: Render → mylrt → **Environment** → edit → **Save changes**. The site restarts with the new value.

---

## Part D: Good to know (free plans)

| What | What to do |
|---|---|
| **The free Render site sleeps** after 15 minutes without visitors. The next visit takes about 1 minute to wake it. | Before a demo or marking, open the site a minute early. Logins aren't lost: sessions are kept in the database. |
| **Supabase free projects pause** after about a week without activity. | Supabase dashboard → your project → **Restore/Resume**. |
| **Render's disk is wiped** at every deploy. | That's why photos go to Supabase Storage, not the `uploads/` folder. Production refuses to start without the Supabase keys. |
| `SESSION_SECRET` on Render is different from your `.env`. | That's fine and safer. Changing it logs everyone out. |

---

## Part E: If something goes wrong (read the **Logs** tab first)

| Log says | Meaning / fix |
|---|---|
| `Settings problem: Missing environment variable ...` | That value isn't filled in on Render → **Environment**. |
| `Settings problem: SUPABASE_SECRET_KEY holds the PUBLISHABLE ...` | You pasted the public key. Use the `sb_secret_...` one. |
| `Cannot connect to the database` | Check `DATABASE_URL` is the **Session pooler** link (`pooler.supabase.com`), not the "Direct connection" (`db.xxxx.supabase.co`), which Render can't reach. Also check the Supabase project isn't paused, and that the password has no typo. |
| `[storage] Cannot use bucket ...` | Wrong `SUPABASE_URL` / key, or the bucket name isn't `announcement-images`. |
| Build failed during `npm ci` | `package-lock.json` must be pushed too. Run `npm install` locally, commit, push. |
| Deploy stuck on "health check" | The server didn't start. The reason is a few lines above in the logs. |
| A teammate's page loads but a script/style from another website is blocked | The browser console (F12) says "Content Security Policy". That website must be added in `src/middleware/security.js` (ask before changing it). |
