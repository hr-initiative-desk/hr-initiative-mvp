/// <reference types="vite/client" />
// The demo desk loader run against convex/desk.ts through convex-test: same suite as the local adapter.
import { convexTest } from "convex-test";
import { makeFunctionReference } from "convex/server";
import schema from "./schema";
import { createConvexRepo, type Transport } from "@/lib/data/convex";
import { demoSuite } from "@/lib/demo/suite";

const modules = import.meta.glob("./**/*.ts");

demoSuite("convex", async () => {
  const t = convexTest(schema, modules);
  const as = (a: string) => t.withIdentity({ subject: a, name: a });
  const transport: Transport = {
    query: (a, n, args) => as(a).query(makeFunctionReference<"query">(n), args),
    mutation: (a, n, args) => as(a).mutation(makeFunctionReference<"mutation">(n), args),
  };
  const ws = (await as("me").mutation(makeFunctionReference<"mutation">("desk:joinDemo"), {})) as { id: string };
  await as("mate").mutation(makeFunctionReference<"mutation">("desk:joinDemo"), {});
  return { repo: createConvexRepo(transport), ws: ws.id };
});
