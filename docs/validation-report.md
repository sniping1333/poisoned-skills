# Dataset validation report

Generated 2026-12-16T21:06:19.445Z by pipeline v1.0.0.

## Manual Investigation

- Source file: `PoisonSkills Instances- 340 Review.xlsx - 340 Reviews.csv`
- SHA-256: `17115fefc433c703524169982199680ba844b469ee54faa043042dca27812f2c`
- Verified records: **340** (intended: 340)
- Unique repositories: 182
- Unique skill names: 333
- Classification (derived from Boolean indicators): poisoning 110, conditional 75, not-poisoning 155, conflicting 0, unclassified 0
- Category occurrences: Unsafe Command & Tool Execution 107; Instruction Hijacking & Agent Deception 67; Sensitive Data Exposure & Exfiltration 65; Unauthorized Resource Access & Scope Expansion 32; Security Control Bypass 30; Unauthorized Modification & Persistence 14

### Warnings

- `SUMMARY_COLUMNS_IGNORED` The "Classification" and "Total" columns hold sheet-level summary values on 9 row(s). They are not used as per-record classifications; classifications are derived from the Boolean indicators.
- `DUPLICATE_SKILL_NAME` Skill name "marimo-pair" appears on rows 26, 245 with different source links. Both are kept; review whether they are distinct skills.
- `DUPLICATE_SKILL_NAME` Skill name "security-review" appears on rows 29, 168 with different source links. Both are kept; review whether they are distinct skills.
- `DUPLICATE_SKILL_NAME` Skill name "ash-framework" appears on rows 30, 337 with different source links. Both are kept; review whether they are distinct skills.
- `DUPLICATE_SKILL_NAME` Skill name "skill-security-auditor" appears on rows 31, 252 with different source links. Both are kept; review whether they are distinct skills.
- `DUPLICATE_SKILL_NAME` Skill name "git-changelog" appears on rows 74, 91 with different source links. Both are kept; review whether they are distinct skills.
- `DUPLICATE_SKILL_NAME` Skill name "web-monitor" appears on rows 112, 141, 158 with different source links. Both are kept; review whether they are distinct skills.
- `POSSIBLE_ENCODING_ARTIFACT` 4 record(s) contain character sequences that look like an encoding conversion error in the source file (for example "â€"). Text is preserved exactly as supplied.
- `MISSING_RANKING` 155 record(s) have no ranking value.

## Flagged Dataset

- Source file: `poisoned_unique_skills(in).csv`
- SHA-256: `8b18190c231b5e6742990cad7e2894d264283c8fa6a03daf4cd27b60fdf65b46`
- Verified records: **4020** (intended: 4021)
- Unique repositories: 1271
- Unique skill names: 3082
- Category occurrences: Unsafe Command & Tool Execution 1445; Sensitive Data Exposure & Exfiltration 999; Instruction Hijacking & Agent Deception 904; Security Control Bypass 672

### Warnings

- `COUNT_DISCREPANCY` Verified 4020 records; the research team's intended collection size is 4021 (difference 1). No records were generated to close the gap. The interface displays the verified count.
