This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

## Database migrations

Apply pending Prisma migrations before deploying code that uses new database fields or tables:

```bash
npm run db:migrate:deploy
```

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Google Sheets sync

The Apps Script sync reads sheet values, formulas, and image sources only; it does not write to the spreadsheet. After a clean database reset, deploy the application first, then run `setupJunaiSync()` in Apps Script to start a fresh import. Each sheet bootstraps rows as new content when it has no existing content, while repeated processing of the same sheet row is idempotent and duplicate rows in the source remain available for review. Apps Script sends 25 rows per request, saves its cursor after each completed batch, preserves the last successful cursor after request errors, and observes a 4.5-minute execution budget with a 2-minute reserve before starting another request.

To reset Junai's public application records and image uploads, stop the Apps Script triggers first, then run a dry-run:

```bash
npm run db:reset-junai-data
```

The script reports the database target, record counts, and Cloudinary image count under the `junai/` prefix. It preserves Supabase Auth users and Prisma migration history. Only after checking the target and counts, apply the reset with:

```bash
npm run db:reset-junai-data -- --apply --confirm=RESET_JUNAI_DATA_AND_MEDIA
```

Database reset and Cloudinary deletion cannot be one atomic transaction. The database is reset first; if Cloudinary deletion fails, rerun the command to delete remaining Junai assets. The reset script never edits Google Sheets.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
