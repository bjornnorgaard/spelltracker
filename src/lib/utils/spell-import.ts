import type { Spell, SpellCsvRow } from "#lib/types/spell.ts";
import { parseSpellLevel } from "#lib/utils/spell-formatter.ts";

export type SourceEntry = {
    source: string;
    fileName: string;
    url: string;
    selected: boolean;
};

export type SpellSourceLookup = Record<string, Record<string, unknown>>;

const SPELL_SOURCE_LOOKUP_PATH = "/data/generated/gendata-spell-source-lookup.json";
const SPELL_INDEX_PATH = "/data/spells/index.json";

export function sourceFileToUrl(fileName: string, indexUrl: string): string {
    try {
        return new URL(fileName, indexUrl).toString();
    } catch {
        return fileName;
    }
}

export function getSpellSourceLookupUrl(indexUrl: string): string {
    try {
        const parsed = new URL(indexUrl);

        if (parsed.pathname.endsWith("/data/spells/index.json")) {
            parsed.pathname = parsed.pathname.replace(
                /\/data\/spells\/index\.json$/,
                SPELL_SOURCE_LOOKUP_PATH,
            );
            parsed.search = "";
            parsed.hash = "";
            return parsed.toString();
        }

        return new URL("../generated/gendata-spell-source-lookup.json", parsed).toString();
    } catch {
        return SPELL_SOURCE_LOOKUP_PATH;
    }
}

export function getSpellIndexUrlFromRepositoryUrl(repositoryUrl: string): string {
    try {
        const shorthandMatch = repositoryUrl.trim().match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
        if (shorthandMatch) {
            const owner = shorthandMatch[1];
            const repo = shorthandMatch[2];
            return `https://raw.githubusercontent.com/${owner}/${repo}/refs/heads/main${SPELL_INDEX_PATH}`;
        }

        const parsed = new URL(repositoryUrl);

        if (parsed.hostname === "github.com") {
            const parts = parsed.pathname.split("/").filter(Boolean);
            if (parts.length < 2) {
                throw new Error("Repository URL must include owner and repository name.");
            }

            const owner = parts[0];
            const repo = parts[1];
            const treeIndex = parts.findIndex((part) => part === "tree");
            const branch = treeIndex >= 0 && parts[treeIndex + 1] ? parts[treeIndex + 1] : "main";

            return `https://raw.githubusercontent.com/${owner}/${repo}/refs/heads/${branch}${SPELL_INDEX_PATH}`;
        }

        if (parsed.hostname === "raw.githubusercontent.com") {
            const parts = parsed.pathname.split("/").filter(Boolean);
            if (parts.length < 2) {
                throw new Error("Raw repository URL must include owner and repository name.");
            }

            const owner = parts[0];
            const repo = parts[1];
            let branch = "main";

            const refsIndex = parts.findIndex((part) => part === "refs");
            if (refsIndex >= 0 && parts[refsIndex + 2]) {
                branch = parts[refsIndex + 2];
            }

            return `https://raw.githubusercontent.com/${owner}/${repo}/refs/heads/${branch}${SPELL_INDEX_PATH}`;
        }

        throw new Error("Please provide a GitHub repository URL.");
    } catch (error) {
        if (error instanceof Error) {
            throw error;
        }
        throw new Error("Invalid repository URL.");
    }
}

export function createSourceEntries(payload: unknown, indexUrl: string): SourceEntry[] {
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        throw new Error("The index file must be a JSON object of source-to-file mappings.");
    }

    const entries = Object.entries(payload)
        .filter((item): item is [string, string] => typeof item[0] === "string" && typeof item[1] === "string")
        .map(([source, fileName]) => ({
            source,
            fileName,
            url: sourceFileToUrl(fileName, indexUrl),
            selected: true,
        }));

    if (!entries.length) {
        throw new Error("No source files were found in this index.");
    }

    return entries;
}

export function splitCommaValues(value: string): string[] {
    return value
        .split(",")
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
}

function toStringArray(value: unknown): string[] {
    if (Array.isArray(value)) {
        return value
            .map((part) => (typeof part === "string" ? part : String(part ?? "")))
            .map((part) => part.trim())
            .filter((part) => part.length > 0);
    }

    if (typeof value === "string") {
        return splitCommaValues(value);
    }

    return [];
}

export function normalizeClassName(value: string): string {
    return value.replace(/\s*\([^)]*\)\s*$/g, "").trim();
}

const SCHOOL_CODE_TO_NAME: Record<string, string> = {
    A: "Abjuration",
    C: "Conjuration",
    D: "Divination",
    E: "Enchantment",
    V: "Evocation",
    I: "Illusion",
    N: "Necromancy",
    T: "Transmutation",
};

const SCHOOL_NAME_NORMALIZATION: Record<string, string> = {
    abjuration: "Abjuration",
    conjuration: "Conjuration",
    divination: "Divination",
    enchantment: "Enchantment",
    evocation: "Evocation",
    illusion: "Illusion",
    necromancy: "Necromancy",
    transmutation: "Transmutation",
};

export function normalizeSpellSchoolName(value: string): string {
    const trimmed = String(value ?? "").trim();
    if (!trimmed) return "";

    const ritualSuffixRemoved = trimmed.replace(/\s*\(\s*ritual\s*\)\s*$/i, "").trim();
    if (ritualSuffixRemoved.length === 1) {
        return SCHOOL_CODE_TO_NAME[ritualSuffixRemoved.toUpperCase()] ?? ritualSuffixRemoved;
    }

    const lower = ritualSuffixRemoved.toLowerCase();
    return SCHOOL_NAME_NORMALIZATION[lower] ?? ritualSuffixRemoved;
}

export function parseSpellRitual(value: string, explicitRitual?: boolean): boolean {
    if (explicitRitual === true) return true;
    return /\(\s*ritual\s*\)/i.test(String(value ?? ""));
}

function parseClassesFromSubclasses(subclasses: unknown): string[] {
    if (typeof subclasses !== "string" || !subclasses.trim()) {
        return [];
    }

    return subclasses
        .split(";")
        .map((part) => part.trim())
        .filter((part) => part.length > 0)
        .map((part) => part.split(":")[0]?.trim() ?? "")
        .map(normalizeClassName)
        .filter((part) => part.length > 0);
}

export function parseSpellClasses(
    classes: unknown,
    optionalVariantClasses: unknown,
    subclasses?: unknown,
): string[] {
    const allClassValues = [
        ...toStringArray(classes),
        ...toStringArray(optionalVariantClasses),
        ...parseClassesFromSubclasses(subclasses),
    ]
        .map(normalizeClassName)
        .filter((value) => value.length > 0);

    return [...new Set(allClassValues)];
}

function slugifyIdPart(value: string): string {
    return value
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/['’]/g, "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "")
        .replace(/-+/g, "-");
}

export function makeSpellId(name: string, source: string): string {
    const namePart = slugifyIdPart(name) || "spell";
    const sourcePart = slugifyIdPart(source);

    return sourcePart ? `${namePart}-${sourcePart}` : namePart;
}

export function buildSpellFromCsvRow(row: SpellCsvRow): Spell {
    const ritual = parseSpellRitual(row.school, row.ritual);

    return {
        id: makeSpellId(row.name, row.source),
        name: row.name,
        source: row.source,
        page: row.page,
        level: parseSpellLevel(row.level),
        castingTime: row.castingTime,
        duration: row.duration,
        school: normalizeSpellSchoolName(row.school),
        ritual,
        range: row.range,
        components: row.components,
        classes: parseSpellClasses(row.classes, row.optionalVariantClasses, row.subclasses),
        subclasses: row.subclasses,
        text: row.text,
        atHigherLevels: row.atHigherLevels,
    };
}

/**
 * Splits subclass lines from CSV / merged import strings. Supports comma or semicolon separators.
 */
export function splitSpellSubclassLabels(value: string): string[] {
    if (typeof value !== "string" || !value.trim()) {
        return [];
    }

    return value
        .split(/[;,]/)
        .map((part) => part.trim())
        .filter((part) => part.length > 0);
}

/**
 * For "ClassName: Subclass …" labels (e.g. from lookup enrichment), returns the class name, or null if not in that form.
 */
export function subclassLabelClassPrefix(label: string): string | null {
    const trimmed = String(label ?? "").trim();
    const idx = trimmed.indexOf(":");
    if (idx === -1) return null;

    const prefix = normalizeClassName(trimmed.slice(0, idx));
    return prefix.length > 0 ? prefix : null;
}

/**
 * For "ClassName: Subclass …" labels, returns the subclass part when the prefix matches `forClass` (e.g. for UI when only one class is selected).
 */
export function subclassLabelStripClassPrefix(label: string, forClass: string): string {
    const trimmed = String(label ?? "").trim();
    const prefix = subclassLabelClassPrefix(trimmed);
    if (prefix == null) return trimmed;

    if (normalizeClassName(prefix) !== normalizeClassName(forClass)) return trimmed;

    const idx = trimmed.indexOf(":");
    const rest = trimmed.slice(idx + 1).trim();
    return rest.length > 0 ? rest : trimmed;
}

/**
 * True if any spell has at least one "ClassName: Subclass …" label (lookup-enriched subclass text).
 */
export function spellListHasLookupSubclassLabels(spellList: Spell[]): boolean {
    if (!Array.isArray(spellList)) return false;

    for (const spell of spellList) {
        for (const label of splitSpellSubclassLabels(spell.subclasses ?? "")) {
            if (subclassLabelClassPrefix(label) != null) return true;
        }
    }

    return false;
}

/**
 * True when the user has spells saved locally but none include lookup subclass labels (re-import recommended).
 */
export function spellsSuggestSubclassReimport(spellList: Spell[]): boolean {
    return Array.isArray(spellList) && spellList.length > 0 && !spellListHasLookupSubclassLabels(spellList);
}

function mergeUniqueSubclassLabels(existing: string, incoming: string[]): string {
    const seen = new Set<string>();
    const out: string[] = [];

    for (const label of splitSpellSubclassLabels(existing)) {
        const key = label.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(label);
    }

    for (const label of incoming) {
        const trimmed = label.trim();
        if (!trimmed) continue;
        const key = trimmed.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        out.push(trimmed);
    }

    return out.join("; ");
}

function collectSubclassLabelsFromTree(subclassRoot: Record<string, unknown>): string[] {
    const labels = new Set<string>();

    for (const outer of Object.values(subclassRoot)) {
        if (!outer || typeof outer !== "object") continue;

        for (const [className, classNode] of Object.entries(outer as Record<string, unknown>)) {
            if (!classNode || typeof classNode !== "object") continue;

            for (const inner of Object.values(classNode as Record<string, unknown>)) {
                if (!inner || typeof inner !== "object") continue;

                for (const subVal of Object.values(inner as Record<string, unknown>)) {
                    if (!subVal || typeof subVal !== "object") continue;

                    const name = (subVal as { name?: unknown }).name;
                    if (typeof name !== "string" || !name.trim()) continue;

                    const normalizedClass = normalizeClassName(className);
                    if (!normalizedClass) continue;

                    labels.add(`${normalizedClass}: ${name.trim()}`);
                }
            }
        }
    }

    return [...labels];
}

function getSubclassesFromLookup(lookup: SpellSourceLookup, spellSource: string, spellName: string): string[] {
    const sourceKey = spellSource.toLowerCase();
    const spellKey = spellName.toLowerCase();

    const sourceLookup = lookup[sourceKey];
    if (!sourceLookup || typeof sourceLookup !== "object") {
        return [];
    }

    const lookupEntry = sourceLookup[spellKey] as Record<string, unknown> | undefined;
    if (!lookupEntry || typeof lookupEntry !== "object") {
        return [];
    }

    const subclassRoot = lookupEntry.subclass as Record<string, unknown> | undefined;
    if (!subclassRoot || typeof subclassRoot !== "object") {
        return [];
    }

    return collectSubclassLabelsFromTree(subclassRoot);
}

function getClassesFromLookup(lookup: SpellSourceLookup, spellSource: string, spellName: string): string[] {
    const sourceKey = spellSource.toLowerCase();
    const spellKey = spellName.toLowerCase();

    const sourceLookup = lookup[sourceKey];
    if (!sourceLookup || typeof sourceLookup !== "object") {
        return [];
    }

    const lookupEntry = sourceLookup[spellKey] as Record<string, unknown> | undefined;
    if (!lookupEntry || typeof lookupEntry !== "object") {
        return [];
    }

    const classNames = new Set<string>();

    const classTrees = [
        lookupEntry.class as Record<string, unknown> | undefined,
        lookupEntry.classVariant as Record<string, unknown> | undefined,
    ];

    for (const classTree of classTrees) {
        if (!classTree || typeof classTree !== "object") continue;

        for (const sourceVersionMap of Object.values(classTree)) {
            if (!sourceVersionMap || typeof sourceVersionMap !== "object") continue;

            for (const [className, enabled] of Object.entries(sourceVersionMap as Record<string, unknown>)) {
                if (!enabled) continue;
                const normalized = normalizeClassName(className);
                if (normalized) classNames.add(normalized);
            }
        }
    }

    return [...classNames];
}

export function enrichSpellWithLookupClasses(spell: Spell, lookup: SpellSourceLookup): Spell {
    const lookupClasses = getClassesFromLookup(lookup, spell.source, spell.name);
    const lookupSubclasses = getSubclassesFromLookup(lookup, spell.source, spell.name);

    if (!lookupClasses.length && !lookupSubclasses.length) {
        return spell;
    }

    const next: Spell = {...spell};

    if (lookupClasses.length) {
        next.classes = [...new Set([...lookupClasses, ...(spell.classes ?? [])].map(normalizeClassName).filter(Boolean))];
    }

    if (lookupSubclasses.length) {
        next.subclasses = mergeUniqueSubclassLabels(spell.subclasses ?? "", lookupSubclasses);
    }

    return next;
}

/**
 * Returns whether a spell's subclass text matches at least one filter token (used for UI filtering).
 */
export function spellMatchesSubclassFilters(spellSubclasses: string | undefined, filters: string[]): boolean {
    if (!filters.length) return true;

    const raw = String(spellSubclasses ?? "").trim();
    if (!raw) return false;

    const haystack = raw.toLowerCase();
    const segments = new Set(splitSpellSubclassLabels(raw).map((s) => s.toLowerCase()));

    return filters.some((token) => {
        const t = token.trim().toLowerCase();
        if (!t) return true;
        if (segments.has(t)) return true;
        return haystack.includes(t);
    });
}

export function enrichSpellsWithLookupClasses(spellList: Spell[], lookup: SpellSourceLookup): Spell[] {
    return spellList.map((spell) => enrichSpellWithLookupClasses(spell, lookup));
}

export function upsertSpellsByNameSource(existingSpells: Spell[], incomingSpells: Spell[]): {
    spells: Spell[];
    added: number;
    updated: number;
} {
    const merged = [...existingSpells];
    let added = 0;
    let updated = 0;

    for (const incomingSpell of incomingSpells) {
        const existingIndex = merged.findIndex(
            (existingSpell) =>
                existingSpell.name === incomingSpell.name && existingSpell.source === incomingSpell.source,
        );

        if (existingIndex >= 0) {
            merged[existingIndex] = {
                ...merged[existingIndex],
                ...incomingSpell,
                id: incomingSpell.id,
            };
            updated += 1;
        } else {
            merged.push(incomingSpell);
            added += 1;
        }
    }

    return {
        spells: merged,
        added,
        updated,
    };
}

export function selectAllSources(entries: SourceEntry[], selected: boolean): SourceEntry[] {
    return entries.map((entry) => ({
        ...entry,
        selected,
    }));
}

export function selectRecommendedSources(entries: SourceEntry[]): SourceEntry[] {
    const recommended = new Set(["TCE", "XGE", "XPHB"]);

    return entries.map((entry) => ({
        ...entry,
        selected: recommended.has(entry.source.toUpperCase()),
    }));
}
