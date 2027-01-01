# Junai deployment and read-only Sheets sync

## Architecture

- Supabase PostgreSQL stores content metadata and community records.
- Cloudinary stores and serves cover images. PostgreSQL stores the source image URL and Cloudinary delivery URL.
- Vercel hosts the Next.js app, server actions, and sync APIs.

Cloudinary Free currently includes 25 monthly credits shared by storage, image bandwidth, and transformations. Monitor usage in the Cloudinary console as the catalog and traffic grow.

## Configure production services

1. Set `DATABASE_URL` to the Supabase transaction-pooler URL and `DIRECT_URL` to a direct or session-pooler URL for Prisma migrations.
2. Set `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET` in Vercel and the ignored local `.env` file. Keep the API secret out of source control.
3. Set the Google read-only service account values and `CRON_SECRET` in Vercel.
4. Run `npm run db:migrate:deploy` and `npm run db:backfill-stable-keys` against the production Supabase database. The new Sheet identity and community schema changes are combined in one migration folder; earlier migration folders are kept as deployment history.

## Apps Script setup — no Sheet cell writes

`Code.gs` only reads ranges/formulas and calls Junai's API. It does not write to Sheet cells. Its cursor and secret are saved in Apps Script Properties, not in the spreadsheet.

1. Replace the old bound Apps Script source with `Code.gs`.
2. In the Apps Script editor, run `configureJunaiSync("https://your-app.vercel.app", "your-cron-secret")` once.
3. Run `setupJunaiSync()` once and approve the requested read/network permissions.

Edit/change triggers sync batches; a five-minute continuation and hourly reconciliation catch missed edits. Sort complete rows so a cover cell remains with its title.

## Identity limit while the Sheet stays read-only

The current Sheet has no immutable row ID. Junai matches by stable title/author and, when unique, source image URL. If title, author, and image URL all change while the row also moves, there is no reliable way to prove which old DB record it was. Sync creates a fresh Content row rather than assigning another story's image. An immutable ID already present in the Sheet would remove this ambiguity; adding one is deliberately not part of this read-only setup.
