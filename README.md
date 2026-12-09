# DataGuard

DataGuard is a browser-based CSV data quality application. It lets users upload and preview CSV files, validate records, clean a working copy, and export the cleaned data or a PDF report.

## Project links

- **GitHub repository:** https://github.com/RamyaAL3362/dataguard.git (replace with your repository URL after you create it)
- **Live website:** Not deployed yet. Add the public deployment URL here when you deploy the app.

## Features

- CSV upload with drag and drop, comma/semicolon/tab delimiter support, UTF-8/BOM handling, malformed row messages, and a 10-row preview.
- Data validation for missing values, duplicate records, email, age, phone, date, numeric, and configurable custom rules.
- Cell-level quality scoring without counting a cell twice.
- Data cleaning on a working copy: remove duplicates, fill missing values, correct individual cells, preview changes, and undo recent operations. The uploaded original is preserved.
- Validation reports in PDF and original/cleaned CSV downloads.
- Supabase Auth and per-user dataset persistence with row-level security. Cleaning history is stored with each dataset snapshot.
- Local browser storage when Supabase is not configured.

## Technology stack

- React 19 and TypeScript
- Vite
- PapaParse for CSV parsing
- Supabase Auth and PostgreSQL with row-level security
- Recharts for dashboard charts
- jsPDF for PDF reports
- Lucide React icons and custom CSS
- Vitest for automated tests

## Requirements

- Node.js 20.19+ or 22.12+
- npm
- A Supabase project for account authentication and cloud persistence (optional for local-only use)

## Run locally

1. Clone this repository or download the project files.
2. Open a terminal in the project folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open the URL Vite prints, usually `http://localhost:5173`.

Do not open `index.html` directly from the file system; run the Vite server instead.

## Supabase setup

1. Create a Supabase project.
2. Copy `.env.example` to `.env.local`.
3. Set the project URL and public publishable key in `.env.local`:

   ```env
   VITE_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
   VITE_SUPABASE_PUBLISHABLE_KEY=YOUR-PUBLIC-PUBLISHABLE-KEY
   ```

4. In the Supabase SQL Editor, run [`supabase/migrations/20261209_dataset_persistence.sql`](supabase/migrations/20261209_dataset_persistence.sql). This adds the dataset snapshot column and applies ownership policies for user isolation. For a new project, you can run [`supabase/schema.sql`](supabase/schema.sql) first, then the migration.
5. Restart the development server after editing `.env.local`.
6. Register or sign in through DataGuard. Signed-in datasets are saved to that user's account; signed-out datasets remain in local browser storage.

Only use the public Supabase publishable/anon key in this frontend app. Never put a Supabase service-role key in `.env.local` or the repository.

## Run tests and production build

```bash
npm test
npm run build
```

## Sample CSV files

- `samples/dataguard_test_dataset_2.csv`: validation and cleaning regression dataset.
- `samples/dataguard_test_dataset_2-cleaned-input.csv`: previously exported cleaned data used to verify duplicate removal.
- `samples/customers_quality_issues.csv`: larger sample with varied validation problems.
- `samples/employees_clean.csv`: clean sample data.
- `samples/quoted_text_edge_cases.csv`: quoted commas, escaped quotes, Unicode, and multiline fields.
- `samples/malformed_inconsistent_columns.csv`: malformed row handling example.

## Upload this project to GitHub

1. Sign in at [GitHub](https://github.com/) and open [Create a new repository](https://github.com/new).
2. Name the repository `dataguard`. Choose **Public** if you want viewers to see it, or **Private** for personal access.
3. Since this project already has a README, leave GitHub's **Add a README** option unchecked. Create the empty repository.
4. In PowerShell, change to this project folder and run the following commands. Replace `YOUR-GITHUB-USERNAME` with your GitHub username:

   ```powershell
   git init
   git add .
   git status
   git commit -m "Initial DataGuard project"
   git branch -M main
   git remote add origin https://github.com/YOUR-GITHUB-USERNAME/dataguard.git
   git push -u origin main
   ```

5. Before committing, check `git status` and make sure `.env.local` is not listed. The `.gitignore` excludes it and other environment files. If GitHub asks you to sign in, complete the browser authentication prompt.
6. After the push, your repository URL will be `https://github.com/YOUR-GITHUB-USERNAME/dataguard`. Replace the placeholder under **Project links** above with that URL, then commit and push the README edit.

Pushing source code to GitHub does not publish a live website. To share a working website, deploy the project to a hosting service such as Vercel or Netlify, configure the two `VITE_SUPABASE_*` environment variables in its project settings, and run the Supabase migration. Then add that deployment URL under **Live website** above.
