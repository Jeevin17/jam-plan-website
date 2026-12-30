# JAM Plan

A study plan for IIT JAM Physics that doesn't fall apart when you miss a day.

**Try it: <https://jeevin17.github.io/jam-plan-website/>**

You tell it when your exam is and how much time you have. It works out what to do today, and tomorrow it does that again based on what you really finished. Skipped a day? Nothing to fix, the work just spreads over the days that are left.

If you only want the lessons and questions without a plan, there's a sister site: [JAM Physics](https://jeevin17.github.io/jam-study-website/) ([repo](https://github.com/Jeevin17/jam-study-website)). One account works on both.

## What's in it

- 107 lessons with full derivations and figures you can play with
- 1918 questions with solutions, 1062 of them from past exams (JAM, but also GATE, JEST, TIFR and others)
- all 12 JAM papers from 2015 to 2026 as timed mocks, plus full length tests with random questions
- formula sheets, your mistakes, and statistics that show where you lose marks
- works offline and on the phone once you've opened it

## Getting started

Open **My plan → Make it my plan** and pick the starting point closest to your life: full days, next to college, next to a job, second attempt, or last weeks. Then change whatever doesn't fit. The bars at the top show right away what each change does.

You can change nearly everything: hours for each weekday, days off, the order of the units, what you already know, how many days you keep for revision, how many mocks you want on one day. Not enough time? **Find more hours** has a few ideas.

## How it plans

- About a fifth of the days is kept for revision and mocks, unless you want it differently.
- Every day ends with a short test, every week with a longer one, and every finished unit with a chapter test. Those only use past exam questions.
- After a mock it looks at which units cost you the most marks and brings those back first.
- Papers it has reserved for a mock stay out of your daily work, so you see them fresh.
- Learnt lessons come back after 2, 7, 18 and 40 days. Shaky ones come back sooner.
- If there's too little time, it keeps the topics that brought the most marks in past papers and tells you what it left out.

The maths behind it is in `planCompute` at the top of `js/plan.js`. The choices and their defaults are in `js/custom.js`.

## Run it yourself

There's nothing to install:

```
git clone https://github.com/Jeevin17/jam-plan-website.git
cd jam-plan-website
python3 -m http.server 8001
```

Then open <http://localhost:8001>. For your own copy online, fork the repo and switch on **Settings → Pages** for the `master` branch.

On a phone, open the site and choose **Add to Home screen**. It then behaves like an app.

## Sync between devices

Sign in with the same email on your phone and laptop, and your plan, answers and test results follow you. Without an account everything stays in your browser.

<details>
<summary>Setting it up from scratch</summary>

1. Create a free project on [Supabase](https://supabase.com).
2. Open **SQL Editor**, paste in everything from `tools/supabase.sql` and run it.
3. Under **Authentication → Email**, switch **Confirm email** off. The free mail service won't deliver to your friends, so they'd never get in.
4. Copy the project URL and the publishable key (`sb_publishable_…`) into `js/config.js`.
5. Run `python3 tools/build.py` and push.
6. Create your account on the site under **Settings and backup**, then sign in with it on your other devices.

The publishable key is fine to have in public. Every person can only reach their own row. The secret key (`sb_secret_…` or `service_role`) and the database password must **never** end up in this repo.

Good to know if you run this for friends:

- You can see their email addresses and progress in Supabase, so tell them.
- If somebody forgets their password, run this in the SQL Editor and let them change it afterwards:
  `update auth.users set encrypted_password = extensions.crypt('NEW-PASSWORD', extensions.gen_salt('bf')) where email = 'THEIR-EMAIL';`
- Supabase pauses free projects after about a quiet week. Open the project and restore it. Nothing gets lost, the devices just sync again.

</details>

## Changing a lesson

The lessons are plain text files in `content/`: `1a.txt` and `1b.txt` are unit 1, and so on. A derivation looks like this:

```
## Mean free path [0]
say The idea in plain words.
- A step
= \lambda=\frac1{\sqrt2\,\pi d^2n}
!! 1/sqrt(2) ~ 0.707
```

The `!!` line is a number check that readers don't see. When you're done, run

```
python3 tools/build.py
```

You need Python and Node for that. The build complains if a formula has no derivation, if a number is off, or if the maths doesn't render. Run it after touching `css/` or `js/` as well, otherwise people keep the old version from their offline copy. Don't edit the lessons in `data/`, they get overwritten.

Both sites share the lessons, questions and most of the code. After a change here, copy it over:

```
cd ../jam-study-website
cp ../jam-plan-website/css/app.css css/
for f in ../jam-plan-website/js/*.js; do case $f in */plan.js|*/custom.js) ;; *) cp "$f" js/ ;; esac; done
cp -r ../jam-plan-website/{content,data,img,tools,vendor} .
python3 tools/build.py
```

Only `js/plan.js`, `js/custom.js`, `css/plan.css`, `index.html`, `manifest.webmanifest`, `icons/` and this README are different.

## If something looks wrong

- **Still the old version?** Close the page and open it twice. The first visit fetches the new files in the background.
- **Progress gone?** Without an account, your answers live in that one browser. Clearing the browser data deletes them, so either sign in or save a file now and then under **Settings and backup**.
- **Something in a lesson is wrong or confusing?** Open an [issue](https://github.com/Jeevin17/jam-plan-website/issues) and say which lesson.
