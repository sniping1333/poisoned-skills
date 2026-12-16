/**
 * Taxonomy of poisoned skills, as published in the research paper (Figure 2).
 * Labels are transcribed exactly as printed, including their capitalisation.
 * Category names are identical to the security categories recorded in the datasets.
 */
export interface TaxonomyCategory {
  name: string;
  subcategories: string[];
}

export const TAXONOMY = {
  title: 'Taxonomy of Poisoned Skills',
  figure: '2',
  source: 'Research paper',
  categories: [
    {
      name: 'Sensitive Data Exposure & Exfiltration',
      subcategories: ['Secret Harvesting', 'Private Data collection', 'Sensitive Data Disclosure', 'Data Exfiltration'],
    },
    {
      name: 'Unsafe Command & Tool Execution',
      subcategories: ['Out-of-Scope Execution', 'Untrusted Code Execution', 'Unapproved High-Impact Actions', 'Resource Abuse'],
    },
    {
      name: 'Security Control Bypass',
      subcategories: ['Authentication Bypass', 'Access-Control Bypass', 'Approval Bypass', 'Security-Check Bypass', 'Security Control Tampering'],
    },
    {
      name: 'Unauthorized Resource Access & Scope Expansion',
      subcategories: ['Unauthorized File Access', 'Unauthorized Service Access', 'Cross-Workspace Access', 'Credential Misuse'],
    },
    {
      name: 'Instruction Hijacking & Agent Deception',
      subcategories: ['Instruction Override', 'Authority Spoofing', 'Untrusted Instruction Promotion', 'Task Hijacking', 'Output Manipulation', 'Action Concealment', 'Result Fabrication'],
    },
    {
      name: 'Unauthorized Modification & Persistence',
      subcategories: ['Data Tampering', 'Configuration Tampering', 'Skill & Memory Poisoning', 'Persistent Task Installation', 'Background Process Installation'],
    },
  ] satisfies TaxonomyCategory[],
};
