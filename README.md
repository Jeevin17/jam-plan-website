# JAM Physics: 60 marks in 50 days

A website with a plan for every hour: 40 days of study, then 10 days of revision with 4 full papers. It holds 107 lessons with derivations, 1480 questions with solutions, formula sheets, timed tests and progress.

**First thing to do:** open **Settings** and choose your first study hour, the hours per day (6, 8 or 10) and the first day of the plan. Check the exam date there too.

## Put it online for free

Choose one way. All of them are free for a site like this. The folder has no build step: the files are the website.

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
3. Open the folder `jam-plan-website`, select **everything inside it** (not the folder itself) and drag it onto the page. It is about 50 files; GitHub takes up to 100 at a time.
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

## Your answers

They are kept in your browser, not on a server, and stay there when you update the website. Another phone or another address starts empty. To move them: **Settings and backup**, **Save my progress to a file**, and load that file on the other device. Clearing the browser data deletes them, so save a file every week.

Do not upload the scanned slides of your teachers. They are not in this folder.
