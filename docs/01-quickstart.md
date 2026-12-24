# 1. Getting it running on your machine

Follow [Local setup](../README.md#local-setup) for the current clone, Node 24,
`npm ci`, environment and `npm run dev` instructions. For a connected app,
obtain approved credentials using [Supabase access](02-supabase-setup.md).

`/api/health` reports database availability. `/api/freshness` reports sync
freshness. A local Worker pointed at shared Supabase is suitable for approved
read-only checks. Use an isolated database for write testing.
