# 📱 Miimoo Budgeting

A private, mobile-first responsive web budgeting application built with Next.js, Tailwind CSS, and Convex, crafted specifically for single-user personal finance management.

---

## 🔒 Security & Access Gate

This application is hardened for production hosting on Vercel:
- **Master Passcode / PIN Gatekeeper**: All views and data are blocked behind a full-screen numeric PIN lock screen (`PinAuthModal`).
- **Perpetual Trusted Session**: The 6-digit PIN is checked only on the Convex server (10 wrong attempts per 15 minutes). The device then keeps a random session token, never the PIN, and works offline until you lock it. Unlocking needs internet.
- **Manual Lock Anytime**: Tap **Lock App** inside the Sidebar Drawer to instantly re-lock the session. To sign out a lost device, delete the rows of the `sessions` table in the Convex dashboard; every device then asks for the PIN again.
- **Changing the PIN**: Update `MASTER_PIN` in the Convex dashboard (Settings -> Environment Variables). Never put it in a `NEXT_PUBLIC_` variable: those are shipped to every visitor's browser.
- **Search Engine Blocking**: Includes `public/robots.txt` (`Disallow: /`) and `<meta name="robots" content="noindex, nofollow">` to prevent public search engines from indexing your financial records.
- **HTTP Security Headers**: Strict `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, and `Referrer-Policy` configured in `next.config.ts`.

---

## 🚀 Getting Started

### 1. Local Development
```bash
npm install
npx convex dev                        # writes NEXT_PUBLIC_CONVEX_URL to .env.local
npx convex env set MASTER_PIN 123456  # any 6 digits, dev only
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) in your browser and unlock with the PIN you set.

### 2. Environment Variables (`.env.local`)
```env
# Convex Deployment URL (configured automatically on Vercel)
NEXT_PUBLIC_CONVEX_URL=https://<your-project>.convex.cloud
```

---

## ☁️ Deployment on Vercel

1. Push this repository to GitHub.
2. In your Vercel Dashboard, import the repository:
   - **Framework Preset**: Next.js
   - **Root Directory**: `./`
3. Under **Environment Variables**, add:
   - `NEXT_PUBLIC_CONVEX_URL`: Your Convex deployment URL.
   - In the **Convex** dashboard (not Vercel), add `MASTER_PIN`: your 6-digit PIN.
4. Deploy! Vercel will automatically build and deploy the app. Future pushes to `main` trigger automated production builds.

> **Convex deploys automatically.** Pushing to `main` triggers the Vercel build, and that build also deploys the functions and schema in `convex/` to production. Do not run `npx convex deploy` separately.
>
> Convex environment variables such as `MASTER_PIN` are not part of the deployment. Set them in the Convex dashboard **before** pushing code that needs them.

---

## 💼 Core Features

- **Mobile-First Responsive UI**: Styled after modern iOS budgeting applications with curved wave header, pastel coral (`#F46C6C`) and mint (`#58B5A7`) accents, and haptic-feel interactions.
- **Credit Card Tracker**: Track multiple cards with EMV chip preview, cycle start days, cashback perk thresholds (Min Spend Requirement), and customizable monthly limits (supports typing `$0` for unlimited spending).
- **Multi-Month Global Search**: Instant search across all months, categories, credit cards, accounts, amounts (including operators like `>100`), and dates.
- **Built-in Keypad Calculator**: Quick calculations while entering transactions.
- **Big Ticket Future Planner** (`/planner`): Works out when you can afford a BTO flat, proposal, wedding and renovation. Prices, areas and reference tables are read-only and live in `src/lib/plannerData.ts`; after editing them, run `node --experimental-strip-types scripts/check-planner.mjs` (its expected results use the original prices).
- **Data Center**: 1-click JSON backup, CSV export, restore backup, plus 1-tap "Load Demo Data" and "Clear Slate" buttons.
