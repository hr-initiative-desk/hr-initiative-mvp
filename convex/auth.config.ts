// Clerk issues the JWT Convex verifies. Set CLERK_JWT_ISSUER_DOMAIN in the Convex dashboard (Settings, Environment variables).
const authConfig = {
  providers: [{ domain: process.env.CLERK_JWT_ISSUER_DOMAIN!, applicationID: "convex" }],
};
export default authConfig;
