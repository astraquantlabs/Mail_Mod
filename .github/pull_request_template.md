## Summary

<!-- Explain the change and the problem it solves. -->

## Change type

- [ ] Bug fix
- [ ] Feature
- [ ] Documentation
- [ ] Refactor
- [ ] Security / privacy
- [ ] Database migration

## Verification

- [ ] Added or updated tests for changed behavior.
- [ ] `bun run typecheck` passes.
- [ ] `bun test` passes.
- [ ] `bun run lint` passes.
- [ ] Docker build passes when runtime/deployment files changed.
- [ ] Manually tested in a disposable Discord server when Discord behavior changed.

## Safety and compatibility

- [ ] No secrets, real user data, transcripts, or database files are included.
- [ ] Permission checks and role hierarchy remain enforced.
- [ ] Automod changes include benign-text and evasion regression cases.
- [ ] Database changes include a numbered migration and migration tests.
- [ ] Configuration and existing server data remain compatible, or migration steps are documented.
- [ ] Third-party data transfers and new environment variables are documented.
- [ ] README / docs / changelog are updated where needed.

## Notes for reviewers

<!-- Risks, trade-offs, sanitized screenshots, or follow-up work. -->
