# Financial Wallet

A personal debt, expense and account tracker. Works on phone and desktop.
Data is stored in Supabase; each person only sees their own data.

## Files
| File | What it is | In GitHub? |
|---|---|---|
| `index.html` | The app | yes |
| `supabase-adapter.js` | Connects the app to Supabase, shows sign-in | yes (after you add your keys) |
| `supabase-schema.sql` | Creates the database table and privacy rules | yes |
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

## 4. Allow sign-in on your new address
In Supabase: **Authentication > URL Configuration**
- **Site URL:** your new address, e.g. `https://financial-wallet.netlify.app`
- **Redirect URLs:** add the same address.

## 5. Load your data (once)
1. Open your new address, enter your email, and tap the sign-in link.
2. In Supabase **SQL Editor > New query**, paste `supabase-seed.sql`.
3. Change `YOUR-EMAIL@example.com` to the email you signed in with.
4. Click **Run**. You should see `Success`.
5. Reload the app. Your debts, payments, expenses, accounts and settings appear.

Each new user who signs in gets an empty app. The seed only goes to the email you named.

## Notes
- Sign out: **More > Sign out**.
- Changes sync live across your phone and computer.
- Your old claude.ai link keeps its own separate copy. Changes in one do not appear in the other.
