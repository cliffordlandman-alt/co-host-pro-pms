import { db, appSettingsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { normalizeFinanceRules } from "../../../../lib/finance-rules.mjs";

/** Company finance rules (lib/finance-rules.mjs). Missing row = the defaults decided on 16 Dec 2026. */
export async function loadFinanceRules(q: Pick<typeof db, "select"> = db) {
  const [row] = await q.select().from(appSettingsTable).where(eq(appSettingsTable.key, "finance"));
  return normalizeFinanceRules(row?.value);
}
