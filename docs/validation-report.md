# Dataset validation report

Generated 2026-12-15T23:50:20.971Z by pipeline v1.0.0.

## Manual Investigation

- Source file: `PoisonSkills Instances- Additional 100.xlsx - First 100.csv`
- SHA-256: `c63c8d97896b94caefb7ed76dc341cea9547115c73dead3ed32cbe5e65aa9efd`
- Verified records: **100** (intended: 340)
- Unique repositories: 67
- Unique skill names: 99
- Classification (derived from Boolean indicators): poisoning 34, conditional 14, not-poisoning 52, conflicting 0, unclassified 0
- Category occurrences: Unsafe Command & Tool Execution 23; Sensitive Data Exposure & Exfiltration 21; Instruction Hijacking & Agent Deception 17; Security Control Bypass 6; Unauthorized Modification & Persistence 6; Unauthorized Resource Access & Scope Expansion 5

### Warnings

- `SUMMARY_COLUMNS_IGNORED` The "Classification" and "Total" columns hold sheet-level summary values on 3 row(s). They are not used as per-record classifications; classifications are derived from the Boolean indicators.
- `DUPLICATE_SKILL_NAME` Skill name "git-changelog" appears on rows 74, 91 with different source links. Both are kept; review whether they are distinct skills.
- `POSSIBLE_ENCODING_ARTIFACT` 3 record(s) contain character sequences that look like an encoding conversion error in the source file (for example "â€"). Text is preserved exactly as supplied.
- `MISSING_RANKING` 52 record(s) have no ranking value.
- `COUNT_DISCREPANCY` Verified 100 records; the research team's intended collection size is 340. The interface displays the verified count.

## Flagged Dataset

- Source file: `poisoned_unique_skills(in).csv`
- SHA-256: `8b18190c231b5e6742990cad7e2894d264283c8fa6a03daf4cd27b60fdf65b46`
- Verified records: **4020** (intended: 4021)
- Unique repositories: 1271
- Unique skill names: 3082
- Category occurrences: Unsafe Command & Tool Execution 1445; Sensitive Data Exposure & Exfiltration 999; Instruction Hijacking & Agent Deception 904; Security Control Bypass 672

### Warnings

- `COUNT_DISCREPANCY` Verified 4020 records; the research team's intended collection size is 4021 (difference 1). No records were generated to close the gap. The interface displays the verified count.
