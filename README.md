# Thesta

An island local business and activity guide built with Next.js 15 (App Router), Firebase (Firestore, Auth, Storage, Cloud Functions v2), and Genkit AI.

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   npm --prefix functions install
   ```
2. Ensure `.env` / `.env.local` (web app + `GOOGLE_API_KEY`) and `functions/.env` (SMTP settings for `sendQueuedMail`) are configured.
3. Run the local development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

## Useful Scripts

- `npm run build` — Build the Next.js production app
- `npx tsc --noEmit` — Run TypeScript typechecking
- `npm --prefix functions run build` — Build Firebase Cloud Functions
- `npm run deploy:hosting` — Deploy Next.js Hosting
- `npm run deploy:functions` — Deploy Cloud Functions v2
- `firebase deploy --only firestore:rules` — Deploy Firestore security rules
