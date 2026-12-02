# Discord command and dashboard access policy

Status: approved requirements for the private Go edition.

## Authority and configuration

The dashboard is the only interface for server configuration. There are no Discord command groups for configuration under `!auto-moderation`, `!security`, or `!setup`; those are dashboard sections, not command namespaces.

Dashboard configuration access requires either:
- the Discord server owner; or
- a server member with Discord's Manage Server permission.

Every request must also verify the authenticated dashboard identity, approved and installed guild, and guild-scoped authorization. A client-supplied guild ID is never authorization. Server staff roles configured by an authorized manager grant access only to the staff commands explicitly listed below. Staff cannot modify their own access policy unless they independently have Manage Server permission.

Global owner operations are separate from server-level administration.

## Discord command access

### Member programming commands

Keep the source programming tools and add/retain these explicitly:
- `pypi`
- `stackoverflow`
- `charinfo`
- `snowflake`
- `ghrepo`
- `ghissue`
- `ghpr`

Also retain the source's Python documentation/PEP lookup, syntax checking, formatting, error explanation, snippets, project inspection, code review, documentation drafting, dependency inspection, regex validation, JSON/YAML formatting, quizzes, and isolated runner where permitted.

All code execution must use the separate sandbox runner with CPU, memory, process, output, time, and storage limits. Do not execute user code in the bot or dashboard process. Keep network access disabled in execution sandboxes by default.

### Staff-only community commands

All community commands are restricted to the server owner, server managers, or staff roles configured in the dashboard. This includes polls, suggestions, suggestion management, giveaways, AFK/reminders where designated by the final command matrix, self-roles configuration, subscription-role management, tags, and welcome-message configuration.

Member-facing self-service commands may be separately enabled by a server manager in the dashboard. They are not implicitly public.

### Staff moderation command

- `!mod @user` (and its slash equivalent, if retained) is available only to the server owner, members with Manage Server permission, and staff roles configured in that guild's dashboard.
- No ordinary member may invoke moderation actions or view staff moderation controls.
- Dashboard-only moderation configuration and access policy are enforced server-side, not merely hidden in the UI.

### Dashboard-only sections

- Auto-moderation: all settings, detection categories, policy mode, thresholds, exemptions, escalation, review, appeals, and emergency disable.
- Security / anti-nuke: all security modes, thresholds, trusted users/roles, policies, raid settings, logs configuration, and simulation controls.
- Moderation: staff permissions, role mapping, action policy, case settings, review policy, and moderation configuration.
- Setup: staff-role mapping, starboard configuration, welcome configuration, self-role allowlists, and other server setup.
- Runner configuration: dashboard only; remove Discord runner configuration commands.

The dashboard must default new guilds to Conservative AutoMod. Policy is per guild and cannot bleed across guild boundaries. All changes are audited.

## Removed Discord commands

Remove these commands from the Discord command registry and help output:
- `source`
- `branding`
- `invite`
- `raw`
- runner configuration group and all its subcommands
- Discord setup/configuration commands for AutoMod, security, moderation, staff permissions, starboard, and server setup

Do not remove internal diagnostics or source documentation from the repository; only remove the corresponding user-facing Discord commands.

## Auto-moderation engineering requirements

No implementation may claim zero blind spots or zero false positives. Use defense in depth:
1. Normalize events and preserve relevant context.
2. Apply trusted-role, exempt-channel, and policy exclusions.
3. Run independent detectors with bounded CPU and memory.
4. Correlate signals without treating repeated weak signals as proof.
5. Score confidence and severity separately.
6. Apply per-guild Conservative, Balanced, or Strict policy.
7. Prefer log/review for uncertain cases; require strong evidence for automatic destructive actions.
8. Verify Discord action success before reporting it.
9. Persist evidence references, decision reasons, actor, policy version, and outcome in the audit trail.
10. Support staff review, appeals, safe rollback where possible, and an emergency disable.
11. Test false positives, false negatives, evasion variants, rate limits, missing permissions, Discord API failures, retries, and duplicate events.

Permanent bans must never be triggered solely by low-confidence heuristic signals. All automated enforcement must have explicit per-guild controls and an auditable reason.

## Games

Add lightweight opt-in community games:
- trivia / quiz rounds;
- Wordle-style daily word puzzle;
- Tic-Tac-Toe;
- Connect Four;
- Hangman / word guessing.

Games are member-facing only if enabled by the server manager. They must be rate-limited, ephemeral or channel-configurable, and must not require a persistent high-memory process. Do not add gambling, paid-entry, or chance-based prize mechanics.

## Resource constraints

Prefer a small Go binary, bounded worker pools, bounded caches, pagination, database indexes, and lazy loading. Avoid unbounded goroutines, in-memory message history, expensive synchronous API calls, and heavyweight always-on services. Establish measured memory/CPU/storage budgets and benchmark before claiming low-RAM suitability.

## Migration and compatibility

Preserve existing useful command behavior and aliases where compatible, but do not preserve configuration commands that conflict with dashboard-only administration. Update help output, permissions, docs, tests, and slash-command registration together. Authorization must be enforced in the command handler and service layer, not just command visibility.


## Expanded AutoMod detector requirements

### Profanity and abusive language
- Ship a versioned, reviewable lexicon with at least 500 commonly used terms, grouped by language, severity, and context category. The lexicon must have documented provenance and compatible licensing; do not scrape or copy a list with unknown redistribution rights.
- Include configurable server-specific additions and exclusions. A server's custom entries must not mutate the global lexicon or another guild's configuration.
- Normalize Unicode, case, zero-width characters, punctuation, whitespace, repeated characters, and common leetspeak substitutions before matching.
- Detect terms embedded in longer strings and common single-character obfuscations (for example, attached prefixes/suffixes and punctuation inserted inside a term).
- Use bounded matching and explicit short-term safeguards. Do not use unrestricted fuzzy matching: ordinary words can be one edit away from profanity.
- Support per-language lexicons and language-aware tokenization. Unknown-language or ambiguous matches should be logged/reviewed, not automatically punished.
- Distinguish profanity, targeted harassment, threats, slurs, and sexual content; do not treat every match as the same severity. Context and quoted/educational use must be considered.

### Adult-site and malicious-link protection
- Maintain separate categories for adult-content sites, phishing, malware, credential theft, scam domains, suspicious downloads, and impersonation.
- Use trusted, updateable threat-intelligence feeds with source, timestamp, license/terms, and expiry metadata. Keep feed refresh out of the message hot path.
- Match exact domains and subdomains safely; do not use substring matching that catches lookalike or unrelated domains.
- Detect URL shorteners and redirect chains as suspicious signals. Resolve only through a hardened, isolated URL reputation service with strict timeouts, redirect limits, DNS/IP checks, and private-network blocking; never fetch arbitrary links directly from the Discord bot process.
- Check redirect destinations against the same domain intelligence. If the destination cannot be safely established, send it to review rather than claiming it is malicious.
- Add per-guild allowlists/blocklists, trusted domains, and configurable link policy. Preserve legitimate programming, cybersecurity education, package registries, and documentation links unless the server manager explicitly blocks them.
- Treat a link's category match as evidence for the decision engine, not an automatic ban. High-confidence confirmed phishing/malware may be deleted and logged; uncertain or newly observed domains should be reviewed.

### Test and release gates
- Include multilingual and obfuscation test corpora, ordinary-word false-positive tests, homoglyph/Unicode cases, URL parser edge cases, lookalike domains, redirects, shortened URLs, malformed URLs, and feed-expiry behavior.
- Benchmark worst-case messages and large lexicons. Enforce strict input, token, and processing-time bounds.
- Publish lexicon/feed provenance and update timestamps in the dashboard.
- Never describe the filter as detecting every language or every malicious site. Detection coverage depends on the maintained language packs and reputation feeds.
