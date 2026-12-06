// Scheduled jobs. Deployed with the functions by `npx convex deploy` in the Vercel build.
// The Monday brief checks every hour and goes out only where it is Monday 8 to 11 AM in the owner's time zone
// (convex/briefMail.ts B4 for email, convex/briefSlack.ts K5 for Slack).
import { cronJobs, makeFunctionReference } from "convex/server";

const crons = cronJobs();
crons.hourly("monday brief email", { minuteUTC: 2 }, makeFunctionReference<"action">("briefMail:tick"));
crons.hourly("monday brief slack", { minuteUTC: 3 }, makeFunctionReference<"action">("briefSlack:tick"));
export default crons;
