# Financial Wallet

A personal debt, expense and account tracker. Works on phone and desktop.
Data is stored in Supabase; each person only sees their own data.

## Files
| File | What it is | In GitHub? |
|---|---|---|
| `index.html` | The app | yes |
| `supabase-adapter.js` | Connects the app to Supabase, shows sign-in / create account | yes (after you add your keys) |
| `icons/`, `manifest.webmanifest` | Wallet logo, browser tab icon, home-screen icon | yes |
| `supabase-schema.sql` | Creates the database table and privacy rules | yes |
| `supabase-upgrade-v2.sql` | Makes balance changes safe (run once) | yes |
| `supabase-seed.sql` | Your personal data | **no**, keep it on your computer |
| `.gitignore` | Stops the seed file being committed | yes |

## 1. Create the Supabase project
1. Go to https://supabase.com, sign in, click **New project**. Pick a region near you (Singapore) and set a database password.
2. Open **SQL Editor > New query**, paste the contents of `supabase-schema.sql`, click **Run**.
3. Open **Project Settings > API**. Copy the **Project URL** and the **anon public** key.
4. Open `supabase-adapter.js` and replace the two values at the top:
   ```js
   const SUPABASE_URL = "https://xxxx.supabase.co";
   const SUPABASE_ANON_KEY = "eyJ...";
   ```
   Use the **anon** key only. Never put the `service_role` key in the app.

## 2. Put the code on GitHub
1. Create a new repository on GitHub (name it `financial-wallet`).
2. Upload `index.html`, `supabase-adapter.js`, `supabase-schema.sql`, `.gitignore` and this README. Do **not** upload `supabase-seed.sql`.
3. Commit the files.

## 3. Deploy
Pick one:
- **Netlify (easiest):** netlify.com > Add new site > Import from GitHub > pick the repo. Leave build settings empty. Deploy.
- **GitHub Pages:** repo **Settings > Pages > Deploy from branch > main / root**. (Private repos need a paid GitHub plan for Pages; use Netlify if your repo is private.)
- **Vercel:** vercel.com > Add New > Project > import the repo. Deploy.

You will get an address like `https://financial-wallet.netlify.app`.

## 3b. Run the v2 upgrade (once)
In Supabase **SQL Editor > New query**, paste `supabase-upgrade-v2.sql`, click **Run**. You should see `Success`.
It adds one small function so account and debt balances are changed safely, even if you save quickly or use two devices.
It doesn't touch your data and is safe to run again. (The app still works without it, but this is safer.)

## 4. Allow sign-in on your new address
In Supabase: **Authentication > URL Configuration**
- **Site URL:** your new address, e.g. `https://financial-wallet.netlify.app`
- **Redirect URLs:** add the same address.

## 4b. Email + password sign-in
In Supabase: **Authentication > Sign In / Providers > Email** — make sure **Email** is enabled.
- **Confirm email ON** (default): new accounts get a confirmation link first, then can sign in.
- **Confirm email OFF**: new accounts are signed in right away after "Create account".

Already used the app with the old email-link sign-in? Your account has no password yet.
On the sign-in screen tap **Forgot password?**, open the email, and set one.

**Remember me** (on the sign-in screen):
- Ticked: you stay signed in on that browser, even after closing it.
- Not ticked: you're signed out when you close the tab or browser.

## 5. Load your data (once)
1. Open your new address, create an account (or sign in).
2. In Supabase **SQL Editor > New query**, paste `supabase-seed.sql`.
3. Change `YOUR-EMAIL@example.com` to the email you signed in with.
4. Click **Run**. You should see `Success`.
5. Reload the app. Your debts, payments, expenses, accounts and settings appear.

Each new user who signs in gets an empty app. The seed only goes to the email you named.

## Notes
- Sign out: **More > Sign out**.
- **How to use:** More → How to use (a full guide inside the app).
- **Payday:** set it under Home → Daily expenses, or in Settings. Your pay cycle runs from payday to the day before the next one.
- **Expense reports:** Export (download button) → Expense report → pick Pay cycle / Month / Year → Excel or PDF. The report tools load from the internet the first time you use them.
- **Backup:** Export → Download backup (one .json file with everything). Restore from the same menu.
- Light / dark mode: the moon/sun button at the top, or **Settings > Appearance** (Auto follows your phone).
- Changes sync live across your phone and computer.
