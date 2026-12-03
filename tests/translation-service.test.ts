import {describe,expect,test} from "bun:test";
process.env.DISCORD_TOKEN ??= "test-token";
process.env.DISCORD_APPLICATION_ID ??= "12345678901234567";
process.env.DATABASE_PATH ??= ":memory:";
await import("../src/database/migrate");
const [{translateText,TranslationError},{db}]=await Promise.all([
 import("../src/modules/translation/service"),
 import("../src/database/connection")
]);
describe("translation usage accounting",()=>{
 test("refunds reserved characters when the provider request fails",async()=>{
  const userId="translation-failure-test";
  await expect(translateText(userId,"hello world","es",async()=>{throw new Error("network failure");})).rejects.toBeInstanceOf(TranslationError);
  const row=db.query<{chars:number},[string,string]>("SELECT chars FROM translation_user_usage WHERE day=? AND user_id=?").get(new Date().toISOString().slice(0,10),userId);
  expect(row?.chars??0).toBe(0);
 });
});
