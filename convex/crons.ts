// Scheduled jobs. Deployed with the functions by `npx convex deploy` in the Vercel build.
// The Monday brief email checks every hour and sends only where it is Monday 8 to 11 AM in the owner's time zone (convex/briefMail.ts B4).
import { cronJobs, makeFunctionReference } from "convex/server";

const crons = cronJobs();
crons.hourly("monday brief email", { minuteUTC: 2 }, makeFunctionReference<"action">("briefMail:tick"));
export default crons;
