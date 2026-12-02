# AutoModeration content and URL protection specification

Status: approved implementation direction for the private Go edition.

## Content protection

### Obfuscated profanity
- Maintain a per-guild configurable profanity lexicon, with language labels and source/version metadata in the dashboard data model.
- Support 500+ curated entries as an initial target, with a data format that can grow beyond that limit.
- Normalize case, Unicode letters/digits, common leetspeak substitutions, zero-width formatting characters, and punctuation/spacing obfuscation before matching.
- Detect configured terms embedded in surrounding text, including prefix/suffix variants such as a harmless-looking prefix or suffix attached to a matched term.
- Do not rely on a single English-only list. Use separately reviewed language packs and permit server managers to enable the languages relevant to their community.
- Reject or quarantine malformed lexicon imports; enforce entry-count and length limits.
- Provide allowlisted terms/phrases and channel/role exemptions to reduce false positives.
- Keep the original message available to authorized reviewers; do not expose matched lexicon terms in public bot replies.
- Do not claim universal language coverage. A language is covered only when a reviewed lexicon or a tested language-aware detector is enabled.

### Adult-content links
- Add a separately configurable adult-domain protection category.
- Match exact domains and true subdomains; do not block lookalike domains by substring.
- Inspect message URLs and Discord-provided embed/attachment metadata when the gateway adapter is implemented.
- Support curated domain feeds with source, timestamp, version, and expiry metadata.
- Provide allowlist overrides for legitimate educational/health resources, with an audit record.
- Default to delete-and-log or staff review according to the guild's policy; repeated or uncertain detections should not trigger permanent bans.

### Malicious and unsafe links
- Distinguish phishing, malware distribution, credential theft, exploit delivery, suspicious redirects, and known malicious hosting where data sources support those labels.
- Use trusted threat-intelligence feeds or a vetted reputation provider; do not treat every security, hacking, or developer resource as malicious.
- Detect URL shorteners and redirect chains through a bounded, isolated URL inspection service. Never fetch URLs from the Discord gateway process.
- Never execute downloaded content or visit links with user credentials. URL inspection must use an isolated service with strict timeouts, response-size limits, redirect limits, DNS/IP validation, and private-network blocking.
- Cache reputation results with bounded TTLs; fail safely when providers are unavailable and record the uncertainty.
- Match normalized hostnames using exact or label-boundary suffix matching, not raw substring matching.
- Keep adult and malicious URL categories independent so each guild can configure them separately.

## Decision and enforcement
- Content findings feed the existing central risk engine; detection itself never performs Discord actions.
- Store category, normalized evidence reference, source/version, confidence, severity, policy version, and final action in the guild-scoped audit trail.
- A single heuristic finding should normally produce review/logging. Destructive enforcement requires corroborating high-confidence evidence and a per-guild policy that permits it.
- Never automatically permanently ban a member based only on profanity or one URL reputation match.
- Provide per-category enable/disable, policy threshold, allowlists, exemptions, staff-review behavior, and emergency disable in the dashboard.
- All configuration changes are audited and tenant-scoped.

## Current implementation boundary
The Go AutoMod package currently includes deterministic normalization for common obfuscation, configurable lexicon matching, exact/subdomain domain matching, and adult/malicious URL finding categories. These are local deterministic detectors only. The production dashboard controls, language-pack dataset, threat-feed ingestion, redirect inspection service, Discord embed inspection, persistence, and gateway wiring remain separate implementation tasks. No 500-term dataset or live threat-intelligence feed is claimed to be included yet.
