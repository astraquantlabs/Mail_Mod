import { describe, expect, test } from "bun:test";
import { SlashCommandBuilder, type Message } from "discord.js";
import { CommandRegistry } from "../src/core/command-registry";
import type { BotCommand, CommandContext } from "../src/core/command-types";

// The permission guard loads the SQLite-backed guild settings repository.
process.env.DISCORD_TOKEN ??= "test-token";
process.env.DISCORD_APPLICATION_ID ??= "12345678901234567";
process.env.DATABASE_PATH ??= ":memory:";
await import("../src/database/migrate");
const { CommandDispatcher, UNAUTHORIZED_SETUP_MESSAGE } = await import("../src/core/command-dispatcher");

function makeContext(member:CommandContext["member"],replies:string[]):CommandContext{
 return {
  client:{} as CommandContext["client"],guildId:"guild-1",userId:"user-1",member,args:[],channelId:"channel-1",
  reply:async(content)=>{replies.push(content);return {} as Message;},
  replyEmbed:async()=>({} as Message),
  replyFile:async()=>({} as Message),
 };
}
function command(access:BotCommand["access"],execute:BotCommand["execute"]):BotCommand{
 return {name:"setup",description:"Configure the bot.",access,slash:new SlashCommandBuilder().setName("setup").setDescription("Configure the bot."),execute};
}
describe("command permission dispatch",()=>{
 test("rejects setup when the caller has no resolved guild member",async()=>{
  const registry=new CommandRegistry(),replies:string[]=[];
  let executed=false;
  registry.register(command("admin",async()=>{executed=true;}));
  await new CommandDispatcher(registry).dispatch("setup",makeContext(null,replies));
  expect(replies).toEqual([UNAUTHORIZED_SETUP_MESSAGE]);
  expect(executed).toBe(false);
 });
 test("does not block public commands when member lookup is unavailable",async()=>{
  const registry=new CommandRegistry(),replies:string[]=[];
  let executed=false;
  registry.register(command("public",async()=>{executed=true;}));
  await new CommandDispatcher(registry).dispatch("setup",makeContext(null,replies));
  expect(executed).toBe(true);
  expect(replies).toHaveLength(0);
 });
});
