export interface FabricOption {
  label: string;
  aliases?: string[];
}

const RAW_FABRIC_OPTIONS: FabricOption[] = [
  { label: "Ajrakh Print" },
  { label: "Art Silk" },
  { label: "Banarasi Silk" },
  { label: "Bandhani" },
  { label: "Brocade" },
  { label: "Chanderi Silk" },
  { label: "Chiffon" },
  { label: "Cotton" },
  { label: "Cotton Silk", aliases: ["coton silk"] },
  { label: "Crepe" },
  { label: "Dola Silk" },
  { label: "Georgette" },
  { label: "Kalamkari" },
  { label: "Kanjivaram Silk", aliases: ["kanchipuram silk"] },
  { label: "Khadi Cotton" },
  { label: "Khun", aliases: ["khan"] },
  { label: "Kora Silk" },
  { label: "Kota Doria" },
  { label: "Linen" },
  { label: "Linen Cotton" },
  { label: "Maheshwari Silk" },
  { label: "Modal Silk" },
  { label: "Mulmul Cotton" },
  { label: "Mysore Silk" },
  { label: "Net" },
  { label: "Organza" },
  { label: "Paithani Silk" },
  { label: "Patola" },
  { label: "Raw Silk" },
  { label: "Sambalpuri" },
  { label: "Satin" },
  { label: "Silk" },
  { label: "Soft Satin Silk" },
  { label: "South Cotton" },
  { label: "Tant Cotton" },
  { label: "Tissue Silk" },
  { label: "Tussar Silk" },
];

export const FABRIC_OPTIONS: FabricOption[] = [...RAW_FABRIC_OPTIONS].sort(
  (a, b) => a.label.localeCompare(b.label)
);

function getMatchScore(option: FabricOption, query: string): number | null {
  const lower = option.label.toLowerCase();
  if (lower === query) return 0;
  if (lower.startsWith(query)) return 1;

  const words = lower.split(/\s+/);
  if (words.some((word) => word.startsWith(query))) return 2;
  if (lower.includes(query)) return 3;

  const tokens = query.split(/\s+/).filter(Boolean);
  if (tokens.length > 1 && tokens.every((token) => lower.includes(token))) {
    return 4;
  }

  if (option.aliases?.some((alias) => alias.toLowerCase().includes(query))) {
    return 5;
  }

  return null;
}

export function filterFabricOptions(query: string): FabricOption[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return FABRIC_OPTIONS;
  }

  return FABRIC_OPTIONS.map((option) => ({
    option,
    score: getMatchScore(option, normalized),
  }))
    .filter(
      (entry): entry is { option: FabricOption; score: number } =>
        entry.score !== null
    )
    .sort(
      (a, b) =>
        a.score - b.score || a.option.label.localeCompare(b.option.label)
    )
    .map((entry) => entry.option);
}

export function normalizeFabricOption(value: string): string {
  const normalized = value.trim().toLowerCase();
  if (!normalized) return value;
  const match = FABRIC_OPTIONS.find(
    (option) => option.label.toLowerCase() === normalized
  );
  return match ? match.label : value;
}
