/**
 * Public read-only demo login, shown on /login. Not a secret: the account is
 * read_only (cannot confirm pools) and sees only "Demo FPO (sample data)".
 * Create or reset it with: npm run operator -- --demo
 */
export const DEMO_LOGIN = {
  email: "demo@example.com",
  password: "saathi-demo-77bc34",
} as const
