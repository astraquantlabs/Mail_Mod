import { REST, Routes } from "discord.js";
import { env } from "../config/runtime";
import { buildRegistry } from "../core/build-registry";
const body = buildRegistry().all().map((command) => command.slash.toJSON());
const rest = new REST({ version: "10" }).setToken(env.DISCORD_TOKEN);
await rest.put(Routes.applicationCommands(env.DISCORD_APPLICATION_ID), { body });
console.log("Registered " + body.length + " slash commands.");
