# Automod candidate wordlist provenance

The built-in candidate lexicon in `src/modules/automod/wordlist.ts` is derived from the six language files in **4troDev/profanity.csv**:

- English (`English.csv`)
- Hindi (`Hindi.csv`)
- Spanish (`Spanish.csv`)
- Portuguese (`Portuguese.csv`)
- Russian (`Russian.csv`)
- French (`French.csv`)

Upstream: https://github.com/4troDev/profanity.csv
Upstream license: MIT. The upstream repository identifies copyright as Josue [4tro] A, 2024. This attribution is retained here as required by the MIT license.

## Important moderation policy

These are **community-sourced candidates, not a linguistically certified or fully vetted list**. The upstream data has no consistent severity metadata and may contain regional, reclaimed, clinical, ambiguous, or context-dependent terms. Accordingly, this integration assigns every built-in candidate a review-only finding (score 35), below the automatic deletion threshold. It does not automatically delete, timeout, or ban a member based on this list. Server administrators can continue to configure their own explicitly blocked terms separately.

Before any candidate is promoted to automatic enforcement, it needs native-speaker review, dialect/context notes, severity classification, and regression tests for benign collisions. This file should be updated whenever the upstream dataset is refreshed.

## Upstream MIT notice

Copyright (c) 2024 Josue [4tro] A

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT.
