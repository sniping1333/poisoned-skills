/**
 * Study overview figure ("Skill filtering"), as drawn by the research team.
 * Labels are transcribed verbatim from the figure's "Grouped overview" page. The exclusion steps
 * come from the same file's "Numbered steps" page. Counts are checked against each other in
 * tests/unit/methodology.test.ts.
 */
export const STUDY_OVERVIEW = {
  caption: 'Overview of skill screening, sample selection, manual review, and risk analysis.',
  source: 'Research paper',
  collection: {
    heading: 'Step 1: Data Collection and Filtering',
    source: { name: 'GitSkills', size: '3.8 million', unit: 'SKILL.md files' },
    screening: 'Flag code run without user permission',
    flagged: { skills: 4020, repositories: 1271 },
    eligible: 2500,
    exclusionSummary: 'Excluded 338 missing files (404), 6 duplicates and 1,176 synthetic skills from qyb156/PoisonedSkills',
    exclusions: [
      { removed: 338, label: 'unavailable files (HTTP 404)', remaining: 3682 },
      { removed: 6, label: 'duplicate entries', remaining: 3676 },
      { removed: 1176, label: 'synthetic skills from qyb156/PoisonedSkills', remaining: 2500 },
    ],
    sampling: 'Random sample',
    sample: { skills: 340, repositories: 182 },
  },
  review: {
    heading: 'Step 2: Manual Review and Analysis',
    classification: {
      heading: 'Thematic analysis',
      included: 185,
      poisoned: 110,
      conditional: 75,
      notPoisoned: 155,
      agreement: 'Two annotators resolved 62 disagreements',
    },
    categories: { heading: 'Security risks classification', categories: 6, subcategories: 29 },
    severity: { heading: 'Severity assessment', label: 'Rank potential harm from 1 to 8' },
    questions: [
      { id: 'RQ1', text: 'What types of security risks occur in AI agent skills, given that a single skill can contain more than one risk type?' },
      { id: 'RQ2', text: 'How severe are the potential security consequences of the identified risks?' },
    ],
  },
} as const;
