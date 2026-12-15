/**
 * Original line icons for the security categories found in the datasets.
 * Keys are the exact source terminology; unknown categories fall back to a neutral mark.
 */
const PATHS: Record<string, string[]> = {
  'Sensitive Data Exposure & Exfiltration': ['M6 3h7l4 4v6', 'M13 3v4h4', 'M6 3v18h7', 'M15 18h6', 'M18.5 15.5 21 18l-2.5 2.5', 'M9 11h5', 'M9 14h3'],
  'Unsafe Command & Tool Execution': ['M3.5 5.5h17v13h-17z', 'M7 10l3 2.5L7 15', 'M12.5 15H17'],
  'Security Control Bypass': ['M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6z', 'M9.5 12.5l5-5', 'M12 7.5h2.5V10'],
  'Instruction Hijacking & Agent Deception': ['M4 5h12a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2H9l-4 3.5V14H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2z', 'M15 19.5h4a2 2 0 0 0 2-2V12', 'M19 14l2-2 2 2'],
  'Unauthorized Resource Access & Scope Expansion': ['M8.5 13.5a3.5 3.5 0 1 1 0-7 3.5 3.5 0 0 1 0 7z', 'M11.5 10H21', 'M18 10v3', 'M15 10v2', 'M3 18h7', 'M3 21h10', 'M16 17l4 4', 'M20 17v4h-4'],
  'Unauthorized Modification & Persistence': ['M14.5 4.5l5 5L9 20H4v-5z', 'M12.5 6.5l5 5', 'M3 3.5h6', 'M3 3.5v3'],
};

export function CategoryIcon({ category, size = 20, className = '' }: { category: string; size?: number; className?: string }) {
  const paths = PATHS[category] ?? ['M12 3l8 4.5v9L12 21l-8-4.5v-9z', 'M12 8v8', 'M8.5 10l7 4'];
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      {paths.map((d) => (
        <path key={d} d={d} />
      ))}
    </svg>
  );
}
