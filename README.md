# JAM Plan: a study plan that follows your exam date

The plan is made new every day from the days left until the exam, your hours, and what you have finished. It holds the same course as JAM Physics (`jam-study-website`): 107 lessons with derivations, 1480 questions with solutions, formula sheets, timed tests and progress.

**First thing to do:** open **My plan** and set the day of the exam, your hours on a normal day and a free day each week.

## How the plan is calculated

- About one day in five is kept for revision, full papers and weak topics. The last day is only light revision.
- The other days share all lessons and questions that are not done. A lesson counts 50 minutes, a question 4 or 6.
- A missed day needs no action: its work is spread over the days that are left.
- If the time is too short, the topics with the most marks in the past questions of this course stay in and the rest waits. The page says what is left out and how many hours would be enough.
- Learnt lessons come back after 2, 7, 18 and 40 days, weak ones sooner, forgotten ones the next day.
- Today's list is fixed at midnight, so it does not change while you work.

The rules are in `planCompute` at the top of `js/plan.js`.

## Put it online for free

Choose one way. All of them are free for a site like this. The files in the folder are the finished website.

| Way | Account | Good for |
|---|---|---|
| 1. Netlify Drop | needed to keep it | fastest, no git |
| 2. GitHub Pages, in the browser | yes | a lasting address, no git |
| 3. GitHub Pages, with git | yes | easy updates later |
| 4. Cloudflare Pages | yes | fast everywhere |
| 5. Vercel Drop | needed to keep it | another way without git |

### 1. Netlify Drop (about 2 minutes)

1. Open <https://app.netlify.com/drop>.
2. Drag the whole folder `jam-plan-website` onto the page.
3. You get an address at once. **Sign up and claim the site**, or it is deleted after a short time.
4. In the site settings you can change the name, for example to `my-jam-plan.netlify.app`.

To update: open the site in Netlify, then **Deploys**, and drag the new folder there.

### 2. GitHub Pages, in the browser

1. Make an account on <https://github.com>, then **New repository**. Name: `jam-plan`. Choose **Public**. Create it.
2. Click **uploading an existing file**.
3. Open the folder `jam-plan-website`, select **everything inside it** (not the folder itself) and drag it onto the page. It is about 80 files; GitHub takes up to 100 at a time.
4. Click **Commit changes**.
5. Open **Settings**, then **Pages**. Source: **Deploy from a branch**. Branch: **main**, folder **/ (root)**. **Save**.
6. Wait one or two minutes. The address is `https://YOUR-NAME.github.io/jam-plan/`.

The file `.nojekyll` is hidden, so your file manager may not show it. The site also works without it.

### 3. GitHub Pages, with git

Make the empty public repository `jam-plan` on GitHub first. Then:

```
cd ~/Documents/jam-plan-website
git init -b main
git add .
git commit -m "First version"
git remote add origin https://github.com/YOUR-NAME/jam-plan.git
git push -u origin main
```

GitHub asks for a login. Your password does not work there: use a personal access token, or run `gh auth login` first if you have the GitHub program `gh`. Then do step 5 of way 2.

To update later:

```
git add .
git commit -m "Update"
git push
```

### 4. Cloudflare Pages

1. Make an account on <https://dash.cloudflare.com>.
2. Open **Workers & Pages**, **Create application**, then the Pages way **Drag and drop your files**.
3. Name it `jam-plan` and drag the folder `jam-plan-website` in. Deploy.
4. The address is `https://jam-plan.pages.dev`, or a similar one if the name is taken.

### 5. Vercel Drop

1. Open <https://vercel.com/drop> and drag the folder `jam-plan-website` in.
2. Sign in to keep the site. Without an account it runs out.

Buttons on these websites change now and then. If one has another name, look for "Pages", "Deploy" or "Drag and drop".

### If something does not work

- **404 on GitHub:** wait two minutes. Then check that `index.html` is at the top of the repository and not inside a folder.
- **"Open it through a server":** you double-clicked `index.html`. Use the web address, or the local way below.
- **Old version after an update:** close the page and open it twice. The first time loads the new files in the background.

## On the phone

Open the address once with internet. Android (Chrome): menu ⋮, **Install app** or **Add to Home screen**. iPhone (Safari): Share, **Add to Home Screen**. After that it also works without internet.

## Only on this computer

```
cd ~/Documents/jam-plan-website
python3 -m http.server 8001
```

Then open <http://localhost:8001>. Always use the same number: your answers belong to that address.

## Sync between devices

Already set up in `js/config.js`, with the same Supabase project as JAM Physics: **sign in with the same email and password on both websites** and the answers, learnt lessons and tests are shared. The steps below are only needed for a new project.

Everybody gets an account, and the progress is the same on phone and computer. The website stays where it is (for example GitHub Pages); only the progress is stored in a free Supabase project.

1. Make an account on <https://supabase.com> and create a **new project**. Keep the database password for yourself.
2. Open **SQL Editor**, new query, paste everything from `tools/supabase.sql`, **Run**. It should say that it succeeded.
3. Open **Authentication**, then the sign-in providers, then **Email**. Switch **Confirm email** off and save. (The free mail service of Supabase does not send to your friends, so they could never confirm.)
4. Open **Connect** (or **Settings**, **API Keys**). Copy the **project URL** and the **publishable key** (`sb_publishable_…`) into `js/config.js`, between the quotes.
5. Run `python3 tools/build.py`, then upload the website again.
6. On the website: **Settings and backup**, type email and password, **Create account**. On your other devices: **Sign in**.
7. When all friends have an account, switch off new sign-ups in the Authentication settings.

**Never** put the secret key (`sb_secret_…` or `service_role`) or the database password into the website. The publishable key may be public: the rules in `supabase.sql` let each person reach only their own row.

- **You can see the progress and email addresses of your friends** in Supabase. Tell them.
- **Forgotten password:** in the SQL Editor run this with their email and a new password, then let them change it in the settings:
  `update auth.users set encrypted_password = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf')) where email = 'THEIR-EMAIL';`
- **Paused project:** Supabase pauses a free project after about a week with little use. Open it in Supabase and restore it. Nothing is lost on the devices; they sync again afterwards.

## Change a lesson

The lessons are plain text in `content/` (`1a.txt` and `1b.txt` are unit 1, and so on). Edit the text, then run:

```
python3 tools/build.py
```

A derivation starts with `## Title`. The line `say …` below it is the explanation in plain words, then come the steps (`- words`, `= maths`).

It needs Python and Node. It checks every formula, writes the files in `data/` and gives the offline copy a new version. Run it after changes in `css/` or `js/` too. Do not edit the lessons in `data/` by hand: the next run replaces them.

## Keep both websites the same

`css/app.css`, `js/` (without `js/plan.js`), `content/`, `data/`, `tools/` and `vendor/` are the same files as in `jam-study-website`. Change them there, then copy them here:

```
cd ~/Documents/jam-plan-website
cp ../jam-study-website/css/app.css css/
cp ../jam-study-website/js/*.js js/
cp -r ../jam-study-website/content ../jam-study-website/data ../jam-study-website/tools ../jam-study-website/vendor .
python3 tools/build.py
```

Only here: `js/plan.js`, `css/plan.css`, `index.html`, `manifest.webmanifest`, `icons/`, `README.md`.

## Your answers

They are kept in your browser and stay there when you update the website. Without sync they are on no server, and another phone or another address starts empty. To move them without sync: **Settings and backup**, **Save my progress to a file**, and load that file on the other device. Clearing the browser data deletes them, so save a file every week.

Do not upload the scanned slides of your teachers. They are not in this folder.
