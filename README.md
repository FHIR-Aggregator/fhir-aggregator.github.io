This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/pages/api-reference/create-next-app).

## Getting Started

1. Install dependencies 

```bash
brew install npm 

npm install d3 

npm install @dagrejs/dagre
```

2. Run the development server:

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

You can start editing the page by modifying `pages/index.tsx`. The page auto-updates as you edit the file.

[API routes](https://nextjs.org/docs/pages/building-your-application/routing/api-routes) can be accessed on [http://localhost:3000/api/hello](http://localhost:3000/api/hello). This endpoint can be edited in `pages/api/hello.ts`.

The `pages/api` directory is mapped to `/api/*`. Files in this directory are treated as [API routes](https://nextjs.org/docs/pages/building-your-application/routing/api-routes) instead of React pages.

This project uses [`next/font`](https://nextjs.org/docs/pages/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Updating the counts

The Data and Schema pages read `src/data/site-data.json`, a static file. It is not a live query: the server's
search totals are estimates, so counts are made by retrieving every resource and counting each id once.

The **Update counts** workflow (`.github/workflows/update-counts.yml`) does this on 1 January and 1 July, and
can be started by hand from the Actions tab. It runs `scripts/count_live.py` against the live server and opens a
pull request when the numbers change. If the server cannot be read completely, nothing is changed and the run
still succeeds. To run it locally:

```bash
python3 scripts/count_live.py            # writes src/data/site-data.json only if the counts changed
python3 scripts/count_live.py --dry-run  # prints the result instead
```

`scripts/build_site_data.py` builds the same file from the release files instead of the server
(`--exclude scripts/not_in_store.tsv` lists resources in those files that were never imported).

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn-pages-router) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/pages/building-your-application/deploying) for more details.
