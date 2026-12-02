# Historical command groups and access policy (superseded)

> **Superseded:** This document is retained as design history only. Its command
> namespaces for AutoModeration, Security, and Setup conflict with the approved
> dashboard-only configuration policy in
> [2026-12-02 command access and feature policy](2026-12-02-command-access-and-feature-policy.md).
> That newer policy is authoritative. Do not implement the command groups below.

> **Implementation status:** Prefix/slash parity is a project requirement, but
> the current Go registry is prefix-only. The only registered message-component
> interaction flow is the owner application Accept/Deny workflow. Do not claim
> slash-command parity until application commands are registered, authorized
> through the shared command catalog, and covered by integration tests.

# Command groups and access policy

This specification applies to the private Go edition. Prefix and slash registrations
must be generated from the same command catalog and call the same authorization
check. A command must never be registered through one interface with weaker
permissions than the other.

## Namespaces

| Prefix namespace | Slash namespace | Scope |
|---|---|---|
| `!auto-moderation` | `/auto-moderation` | AutoModeration operations |
| `!security` | `/security` | Security and anti-nuke operations |
| `!setup` | `/setup` | Server setup, staff permissions, starboard |
| `!game` | `/game` | Lightweight games |

Nested commands use space-separated paths, for example
`!auto-moderation word add`, `/security trusted role add`, and
`!setup starboard set`.

## Access levels

- **Member:** authenticated guild member.
- **Staff:** configured server staff, server owner, or global bot owner.
- **Server owner:** the owner of the current Discord guild, or global bot owner.
- **Bot owner:** explicitly configured global bot owner only.

Unknown commands and unauthenticated principals are rejected. Authorization
must be checked again in the service layer; hiding a command in Discord is not
an authorization boundary.

## AutoModeration

All AutoModeration commands live under the AutoModeration namespace:
- status, enable, toggle, emergency-disable
- allow and disallow trusted link domains
- word list, add, remove
- policy selection and reset
- category enable/disable and thresholds
- exempt role/channel add/remove
- review queue, approve/reject, appeals
- event history and non-punitive test simulation

The dashboard remains the canonical place for detailed per-guild configuration.
The command namespace is for authorized operations and inspection.

## Security and anti-nuke

All security commands live under `security`:
- status, mode, threshold
- trusted users and roles
- policy controls for autoban, containment, timeout, raid settings, and strikes
- logs, safe test simulation, raid mode

High-impact automated actions require strong evidence, role and permission
checks, rate limits, and audit records. A simulation command must never punish.

## Setup

The setup namespace contains:
- server setup
- staff permission view/set/add/remove/reset
- starboard view/set/disable
- global-owner-only health, load, unload, reload, sync, and shutdown operations

The server owner cannot invoke global bot-owner operations.

## Community

Community commands are staff-only, including polls, suggestions, giveaways,
AFK/reminders, self-role administration, subscriptions, tags, rules, welcome
configuration, and moderation analytics/actions. Member-facing Modmail ticket
opening is the exception and remains available to members.

## Programming

Retain the existing programming toolkit and explicitly include:
`pypi`, `stackoverflow`, `charinfo`, `snowflake`, `ghrepo`, `ghissue`,
and `ghpr`. Stack Overflow aliases `so` and `stack`, and documentation alias
`doc`, are retained.

Code execution remains separate from the bot process, resource-bounded, and
network-disabled. Runner configuration commands are not exposed in Discord;
configuration belongs in the dashboard.

## Games

Initial lightweight games:
- trivia
- hangman
- tic-tac-toe
- Connect Four
- rock-paper-scissors
- coin flip
- number guessing

Games must use per-user/per-guild cooldowns, bounded state, and interaction
timeouts. They must not require a database for ephemeral rounds.
