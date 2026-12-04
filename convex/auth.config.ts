// Clerk issues the JWT Convex verifies. Set CLERK_JWT_ISSUER_DOMAIN in the Convex dashboard (Settings, Environment variables).
function issuer(): string {
  const d = process.env.CLERK_JWT_ISSUER_DOMAIN;
  if (!d) throw new Error("Set CLERK_JWT_ISSUER_DOMAIN in the Convex dashboard (your Clerk Frontend API URL).");
  return d;
}

const authConfig = {
  providers: [{ domain: issuer(), applicationID: "convex" }],
};
export default authConfig;
