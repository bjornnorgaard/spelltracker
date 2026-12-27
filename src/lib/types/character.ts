import type { SpellSlot } from "#lib/types/spellSlot.ts";
import type { FreeCastSpell } from "#lib/types/freeCastSpell.ts";
import type { SpellNote } from "#lib/types/spellNote.ts";
import type { CustomResource } from "#lib/types/customResource.ts";
import type { SpellcastingAbility } from "#lib/utils/constants.ts";

export interface Character {
    id: string;
    name: string;
    class: string;
    spellcastingAbility: SpellcastingAbility;
    spellcastingAbilityScore: number;
    level: number;
    spellSlots: SpellSlot[];
    spellNotes: SpellNote[];
    selectedSpellIds: string[];
    preparedSpellIds: string[];
    preparedSpellsLimit: number;
    alwaysPreparedSpellIds: string[];
    concentrationSpellId: string | null;
    freePerLongRestSpells: FreeCastSpell[];
    freePerShortRestSpells: FreeCastSpell[];
    customResources: CustomResource[];
}
