# Good first issues

These are scoped starter tasks for contributors. Check the current source and open issues before starting; maintainers should confirm an issue is still relevant before work begins.

1. **Add a sanitized automod test fixture guide**
   - Document how to add synthetic message fixtures without real member content.
   - Acceptance: contributors can run the focused automod tests locally.

2. **Expand benign-text regression cases**
   - Add non-abusive words that commonly trigger substring-based filters.
   - Acceptance: tests demonstrate that benign words are not punished.

3. **Document Discord permission requirements by module**
   - Map each feature to the minimum Discord permissions and gateway intents.
   - Acceptance: the table matches the current implementation and README.

4. **Add a deployment troubleshooting page**
   - Cover missing dependencies, incorrect working directory, missing intents, and persistent storage.
   - Acceptance: each symptom has a verified diagnostic and safe fix.

5. **Improve configuration reference**
   - Document every supported environment variable from the runtime schema.
   - Acceptance: defaults and optional integrations are accurate.

6. **Add modmail retention test cases**
   - Cover boundary dates, disabled retention, and database errors.
   - Acceptance: tests use temporary databases and synthetic records.

7. **Add command permission matrix**
   - Document public, staff, and administrator-only command groups.
   - Acceptance: matrix is checked against the shared command registry.

8. **Add SQLite backup and restore guide**
   - Explain safe backup/restore with WAL mode and a stopped or consistent database.
   - Acceptance: steps are tested on a disposable database and include integrity verification.

9. **Improve structured logging documentation**
   - Document log levels, redaction expectations, and troubleshooting fields.
   - Acceptance: no token, message body, or transcript content is recommended for routine logs.

10. **Add a staging-server release checklist**
    - Turn the existing final-test checklist into a concise release gate.
    - Acceptance: checklist covers commands, permissions, automod, modmail, security, and persistence without destructive production testing.
