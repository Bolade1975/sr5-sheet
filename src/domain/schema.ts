import { z } from 'zod'

/**
 * Character data model — single source of truth for types, import validation
 * and defaults. Every field has a default so older/partial records parse into
 * a complete character (forward-compatible). Bump CHARACTER_SCHEMA_VERSION and
 * add a step to migrations.ts whenever a change needs more than a default.
 *
 * Convention: numeric values the player has not entered are `null`, never 0,
 * so calculations can report "missing input" instead of a misleading total.
 */
export const CHARACTER_SCHEMA_VERSION = 4

const id = z.string().min(1)
const str = z.string().default('')
const int = z.number().int()
const nInt = int.nullable().default(null)
const num = z.number()
const nNum = num.nullable().default(null)
const bool = (d: boolean) => z.boolean().default(d)
/**
 * "Carried on the current mission". Purely a packing marker: it never equips,
 * activates or applies any bonus (worn armor, active weapons and modifiers
 * keep their own switches).
 */
const carried = bool(false)

export const ATTRIBUTE_KEYS = [
  'BOD',
  'AGI',
  'REA',
  'STR',
  'WIL',
  'LOG',
  'INT',
  'CHA',
  'EDG',
  'MAG',
  'RES',
] as const
export const AttributeKey = z.enum(ATTRIBUTE_KEYS)
export type AttributeKey = z.infer<typeof AttributeKey>

export const AttributeSchema = z.object({
  /** Natural rating (metatype + Karma), without augmentations. */
  base: nInt,
  notes: str,
})

const attributesShape = Object.fromEntries(
  ATTRIBUTE_KEYS.map((k) => [k, AttributeSchema.prefault({})]),
) as Record<AttributeKey, z.ZodPrefault<typeof AttributeSchema>>
export const AttributesSchema = z.object(attributesShape)

/**
 * A named bonus/penalty. `kind` decides when it counts:
 *  - permanent: always applied (cyberware, qualities, adept powers)
 *  - situational: applied only while `active` (toggled on the Play dashboard)
 *  - conditional: never added automatically; shown as a reminder next to the
 *    pools it targets ("+2 when …"), so it can't be double counted.
 */
export const ModifierKind = z.enum(['permanent', 'situational', 'conditional'])
export const ModifierSchema = z.object({
  id,
  name: str,
  value: int.default(0),
  kind: ModifierKind.default('permanent'),
  active: bool(false),
  /** Target keys, see rules/targets.ts (e.g. "attr:REA", "pool:defense", "skill:<id>"). */
  targets: z.array(z.string()).default([]),
  condition: str,
  source: str,
  notes: str,
  /** Optional link to the equipment item that grants this modifier (display only). */
  itemId: z.string().nullable().default(null),
})
export type Modifier = z.infer<typeof ModifierSchema>

export const SkillCategory = z.enum([
  'combat',
  'physical',
  'social',
  'magical',
  'resonance',
  'technical',
  'vehicle',
  'other',
])
export type SkillCategory = z.infer<typeof SkillCategory>

export const LimitChoice = z.enum([
  'auto',
  'physical',
  'mental',
  'social',
  'astral',
  'gear',
  'none',
])
export type LimitChoice = z.infer<typeof LimitChoice>

export const SkillSchema = z.object({
  id,
  name: str,
  /** Key into the built-in core skill catalog, or null for custom skills. */
  catalogKey: z.string().nullable().default(null),
  attribute: AttributeKey.default('AGI'),
  rating: nInt,
  /** If set and the group exists, the group's rating is used. */
  groupId: z.string().nullable().default(null),
  category: SkillCategory.default('other'),
  specializations: z.array(z.string()).default([]),
  /** true/false from the rulebook; null = not verified, the UI asks to check. */
  defaultable: z.boolean().nullable().default(null),
  limit: LimitChoice.default('auto'),
  favorite: bool(false),
  source: str,
  notes: str,
})
export type Skill = z.infer<typeof SkillSchema>

export const SkillGroupSchema = z.object({ id, name: str, rating: nInt, notes: str })
export type SkillGroup = z.infer<typeof SkillGroupSchema>

export const KnowledgeType = z.enum(['street', 'academic', 'professional', 'interests'])
export const KnowledgeSkillSchema = z.object({
  id,
  name: str,
  type: KnowledgeType.default('street'),
  rating: nInt,
  specializations: z.array(z.string()).default([]),
  notes: str,
})
export type KnowledgeSkill = z.infer<typeof KnowledgeSkillSchema>

export const LanguageSchema = z.object({
  id,
  name: str,
  native: bool(false),
  rating: nInt,
  specializations: z.array(z.string()).default([]),
  notes: str,
})
export type Language = z.infer<typeof LanguageSchema>

export const QualitySchema = z.object({
  id,
  name: str,
  type: z.enum(['positive', 'negative']).default('positive'),
  karma: nInt,
  rating: nInt,
  source: str,
  notes: str,
})
export type Quality = z.infer<typeof QualitySchema>

export const RangedWeaponSchema = z.object({
  id,
  name: str,
  skillId: z.string().nullable().default(null),
  accuracy: nInt,
  damage: str,
  ap: str,
  mode: str,
  rc: str,
  ammoCapacity: nInt,
  ammoCurrent: nInt,
  ammoType: str,
  /** Spare clips / rounds carried, free text e.g. "3 clips regular, 1 APDS". */
  ammoSpare: str,
  active: bool(false),
  carried,
  /** Vehicle/drone id when the weapon is mounted on a vehicle (Rigger module). */
  mountedOn: z.string().nullable().default(null),
  source: str,
  notes: str,
})
export type RangedWeapon = z.infer<typeof RangedWeaponSchema>

export const MeleeWeaponSchema = z.object({
  id,
  name: str,
  skillId: z.string().nullable().default(null),
  reach: nInt,
  accuracy: nInt,
  damage: str,
  ap: str,
  active: bool(false),
  carried,
  source: str,
  notes: str,
})
export type MeleeWeapon = z.infer<typeof MeleeWeaponSchema>

export const ArmorSchema = z.object({
  id,
  name: str,
  rating: nInt,
  /** Armor accessories ("+" rating, p. 169) add to the highest armor. */
  accessory: bool(false),
  equipped: bool(false),
  carried,
  source: str,
  notes: str,
})
export type Armor = z.infer<typeof ArmorSchema>

export const GearSchema = z.object({
  id,
  name: str,
  rating: nInt,
  quantity: nInt,
  category: str,
  carried,
  source: str,
  notes: str,
})
export type Gear = z.infer<typeof GearSchema>

export const AugmentationSchema = z.object({
  id,
  name: str,
  type: z.enum(['cyberware', 'bioware', 'other']).default('cyberware'),
  grade: str,
  rating: nInt,
  essence: nNum,
  source: str,
  notes: str,
})
export type Augmentation = z.infer<typeof AugmentationSchema>

export const ContactSchema = z.object({
  id,
  name: str,
  archetype: str,
  connection: nInt,
  loyalty: nInt,
  favor: str,
  notes: str,
  /** Fuller description of the contact; separate from the short play notes. */
  description: str,
  /** Ids of pictures in the local image store (see db/db.ts), in display order. */
  imageIds: z.array(z.string()).default([]),
  profileImageId: z.string().nullable().default(null),
})
export type Contact = z.infer<typeof ContactSchema>

/**
 * Record of the most recent contact import, kept so it can be undone. `before`
 * and `after` hold only what the import itself changed.
 */
export const ContactImportSchema = z.object({
  id,
  at: str,
  source: str,
  added: z.array(ContactSchema).default([]),
  updated: z
    .array(
      z.object({
        contactId: z.string(),
        before: ContactSchema,
        after: ContactSchema,
      }),
    )
    .default([]),
})
export type ContactImport = z.infer<typeof ContactImportSchema>

// ---------- Campaign notes ----------

export const ChapterSchema = z.object({ id, title: str })
export type Chapter = z.infer<typeof ChapterSchema>

/** A name mentioned in a note; `contactId` is only ever set by the player. */
export const MentionSchema = z.object({
  id,
  name: str,
  contactId: z.string().nullable().default(null),
})
export type Mention = z.infer<typeof MentionSchema>

export const CampaignEntrySchema = z.object({
  id,
  title: str,
  /** Free text, e.g. "Session 12". */
  session: str,
  /** Real-world date (YYYY-MM-DD) or empty. */
  date: str,
  /** In-game date, free text. */
  gameDate: str,
  chapterId: z.string().nullable().default(null),
  content: str,
  tags: z.array(z.string()).default([]),
  mentions: z.array(MentionSchema).default([]),
  createdAt: str,
})
export type CampaignEntry = z.infer<typeof CampaignEntrySchema>

export const CampaignSchema = z.object({
  /** Array order is chapter order. */
  chapters: z.array(ChapterSchema).default([]),
  /** Array order is the chronological order (adjustable by the player). */
  entries: z.array(CampaignEntrySchema).default([]),
})
export type Campaign = z.infer<typeof CampaignSchema>

export const SinSchema = z.object({ id, name: str, rating: nInt, fake: bool(true), notes: str })
export const LicenseSchema = z.object({
  id,
  name: str,
  rating: nInt,
  sinId: z.string().nullable().default(null),
  notes: str,
})
export const LifestyleSchema = z.object({
  id,
  name: str,
  level: str,
  monthlyCost: nInt,
  monthsPaid: nInt,
  primary: bool(false),
  notes: str,
})

export const LedgerEntrySchema = z.object({
  id,
  date: str,
  currency: z.enum(['karma', 'nuyen']).default('karma'),
  amount: int.default(0),
  description: str,
})
export type LedgerEntry = z.infer<typeof LedgerEntrySchema>

export const KARMA_CATEGORIES = [
  'Skill',
  'Skill Group',
  'Knowledge/Language',
  'Attribute',
  'Specialization',
  'Quality',
  'Magic/Resonance',
  'Spell/Complex Form',
  'Initiation/Submersion',
  'Other',
] as const
export const KarmaCategory = z.enum(KARMA_CATEGORIES)
export type KarmaCategory = z.infer<typeof KarmaCategory>

/**
 * Manual Karma spending log. Purely a record: entries never change the
 * character's skills/attributes nor the stored Karma balances. `entryType`
 * only labels whether the purchase was logged when made or back-entered.
 */
export const KarmaEntrySchema = z.object({
  id,
  date: str,
  category: KarmaCategory.default('Other'),
  name: str,
  /** Free text so both numbers ("3") and text ("—", "Pistols") fit. */
  before: str,
  after: str,
  karmaSpent: nInt,
  entryType: z.enum(['new', 'historical']).default('new'),
  comment: str,
  source: str,
  /** Set when the entry was moved from the older Karma & ¥ history (v1 → v2). */
  fromLedgerId: z.string().nullable().default(null),
})
export type KarmaEntry = z.infer<typeof KarmaEntrySchema>

export const PoolPartSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('attribute'), key: AttributeKey }),
  z.object({ kind: z.literal('skill'), skillId: z.string() }),
  z.object({ kind: z.literal('constant'), value: int, label: str }),
])
export type PoolPart = z.infer<typeof PoolPartSchema>

/** User-defined pool built from structured parts (never evaluated text). */
export const CustomPoolSchema = z.object({
  id,
  name: str,
  parts: z.array(PoolPartSchema).default([]),
  limit: z.enum(['none', 'physical', 'mental', 'social', 'astral', 'custom']).default('none'),
  customLimit: nInt,
  applyWounds: bool(true),
  conditions: str,
  favorite: bool(false),
})
export type CustomPool = z.infer<typeof CustomPoolSchema>

// ---------- Special modules ----------

export const VehicleSchema = z.object({
  id,
  name: str,
  kind: z.enum(['vehicle', 'drone']).default('drone'),
  handling: str,
  speed: str,
  acceleration: str,
  body: nInt,
  armor: nInt,
  pilot: nInt,
  sensor: nInt,
  seats: nInt,
  damage: int.default(0),
  matrixDamage: int.default(0),
  /** Device rating for the Matrix condition monitor (often equal to Pilot). */
  deviceRating: nInt,
  mods: str,
  weapons: str,
  sensors: str,
  ammo: str,
  active: bool(false),
  carried,
  /** The rigger's Pilot skill used for this vehicle (Vehicle tests, p. 199). */
  pilotSkillId: z.string().nullable().default(null),
  source: str,
  notes: str,
})
export type Vehicle = z.infer<typeof VehicleSchema>

export const AutosoftKind = z.enum([
  'clearsight',
  'targeting',
  'maneuvering',
  'stealth',
  'evasion',
  'electronicWarfare',
  'other',
])
export type AutosoftKind = z.infer<typeof AutosoftKind>

export const AutosoftSchema = z.object({
  id,
  name: str,
  rating: nInt,
  skill: str,
  /** Autosoft type (p. 269–270). 'other' is never used in automatic pools. */
  kind: AutosoftKind.default('other'),
  /** For [Weapon] Targeting: the ranged weapon it is written for. */
  weaponId: z.string().nullable().default(null),
  /** Vehicle ids the autosoft is installed on / RCC-shared when empty. */
  vehicleIds: z.array(z.string()).default([]),
  sharedOnRcc: bool(false),
  notes: str,
})

export const RiggerSchema = z.object({
  controlRig: nInt,
  rcc: z
    .object({
      name: str,
      deviceRating: nInt,
      dataProcessing: nInt,
      firewall: nInt,
      noiseReduction: nInt,
      sharing: nInt,
      matrixDamage: int.default(0),
      carried,
      notes: str,
    })
    .prefault({}),
  vehicles: z.array(VehicleSchema).default([]),
  autosofts: z.array(AutosoftSchema).default([]),
  notes: str,
})

export const MatrixDeviceSchema = z.object({
  id,
  name: str,
  type: z.enum(['commlink', 'cyberdeck', 'other']).default('cyberdeck'),
  deviceRating: nInt,
  attack: nInt,
  sleaze: nInt,
  dataProcessing: nInt,
  firewall: nInt,
  programSlots: nInt,
  matrixDamage: int.default(0),
  active: bool(false),
  carried,
  notes: str,
})
export type MatrixDevice = z.infer<typeof MatrixDeviceSchema>

export const ProgramSchema = z.object({
  id,
  name: str,
  type: z.enum(['common', 'hacking', 'other']).default('common'),
  loaded: bool(false),
  notes: str,
})

export const MatrixSchema = z.object({
  devices: z.array(MatrixDeviceSchema).default([]),
  programs: z.array(ProgramSchema).default([]),
  notes: str,
})

export const SpellSchema = z.object({
  id,
  name: str,
  category: str,
  type: z.enum(['P', 'M', '']).default(''),
  range: str,
  duration: str,
  drain: str,
  isRitual: bool(false),
  source: str,
  notes: str,
})
export const PreparationSchema = z.object({
  id,
  name: str,
  force: nInt,
  trigger: str,
  potency: nInt,
  notes: str,
})
export const AdeptPowerSchema = z.object({
  id,
  name: str,
  level: nInt,
  powerPoints: nNum,
  source: str,
  notes: str,
})
export const FocusSchema = z.object({
  id,
  name: str,
  type: str,
  force: nInt,
  bonded: bool(true),
  active: bool(false),
  carried,
  notes: str,
})
export const SpiritSchema = z.object({
  id,
  type: str,
  force: nInt,
  services: nInt,
  bound: bool(false),
  notes: str,
})

export const MagicSchema = z.object({
  awakenedType: z
    .enum(['magician', 'adept', 'mysticAdept', 'aspectedMagician', 'other'])
    .default('magician'),
  tradition: str,
  /** The attribute added to Willpower for Drain (tradition-defined, p. 279). */
  drainAttribute: AttributeKey.nullable().default(null),
  mentorSpirit: str,
  initiateGrade: nInt,
  metamagics: str,
  powerPointsTotal: nNum,
  spells: z.array(SpellSchema).default([]),
  preparations: z.array(PreparationSchema).default([]),
  adeptPowers: z.array(AdeptPowerSchema).default([]),
  foci: z.array(FocusSchema).default([]),
  spirits: z.array(SpiritSchema).default([]),
  notes: str,
})

export const ComplexFormSchema = z.object({
  id,
  name: str,
  target: str,
  duration: str,
  fading: str,
  source: str,
  notes: str,
})
export const SpriteSchema = z.object({
  id,
  type: str,
  level: nInt,
  tasks: nInt,
  registered: bool(false),
  notes: str,
})
export const TechnomancerSchema = z.object({
  submersionGrade: nInt,
  echoes: str,
  complexForms: z.array(ComplexFormSchema).default([]),
  sprites: z.array(SpriteSchema).default([]),
  notes: str,
})

export const MatrixMode = z.enum(['ar', 'coldVR', 'hotVR'])
export type MatrixMode = z.infer<typeof MatrixMode>

export const ViewConfigSchema = z.object({
  /** Section ids in display order. Empty = built-in default order; unknown/new ids are appended. */
  sectionOrder: z.array(z.string()).default([]),
  hiddenSections: z.array(z.string()).default([]),
  collapsedSections: z.array(z.string()).default([]),
  /**
   * Explicit pool ids (Derived ids) per pool section, in display order. A section
   * without an entry shows its built-in default list. Pools are only referenced
   * here — their values always come from the live calculation.
   */
  poolLists: z.record(z.string(), z.array(z.string())).default({}),
})
export type ViewConfig = z.infer<typeof ViewConfigSchema>

/** Per-character display setup for the Play and Current Loadout tabs (never changes data). */
export const ViewSettingsSchema = z.object({
  play: ViewConfigSchema.prefault({}),
  loadout: ViewConfigSchema.prefault({}),
})
export type ViewSettings = z.infer<typeof ViewSettingsSchema>
export type ViewTab = keyof ViewSettings

export const PartyMemberSchema = z.object({ id, name: str })
export type PartyMember = z.infer<typeof PartyMemberSchema>

export const CharacterSchema = z.object({
  id,
  schemaVersion: int.default(CHARACTER_SCHEMA_VERSION),
  /** Marks built-in demo data so it can never be mistaken for a real character. */
  isExample: bool(false),
  createdAt: str,
  updatedAt: str,
  identity: z
    .object({
      name: str,
      alias: str,
      player: str,
      metatype: str,
      ethnicity: str,
      age: str,
      sex: str,
      height: str,
      weight: str,
      description: str,
      /** Data URL (downscaled JPEG) or empty. */
      portrait: str,
    })
    .prefault({}),
  modules: z
    .object({
      rigger: bool(false),
      decker: bool(false),
      magic: bool(false),
      technomancer: bool(false),
    })
    .prefault({}),
  attributes: AttributesSchema.prefault({}),
  /** Manual essence adjustment beyond listed augmentations (e.g. holes), usually negative. */
  essenceAdjustment: num.default(0),
  modifiers: z.array(ModifierSchema).default([]),
  /** Manual overrides of derived values, keyed by derived id (see rules/derivedIds.ts). */
  overrides: z.record(z.string(), num).default({}),
  skills: z.array(SkillSchema).default([]),
  skillGroups: z.array(SkillGroupSchema).default([]),
  knowledgeSkills: z.array(KnowledgeSkillSchema).default([]),
  languages: z.array(LanguageSchema).default([]),
  qualities: z.array(QualitySchema).default([]),
  rangedWeapons: z.array(RangedWeaponSchema).default([]),
  meleeWeapons: z.array(MeleeWeaponSchema).default([]),
  armor: z.array(ArmorSchema).default([]),
  gear: z.array(GearSchema).default([]),
  augmentations: z.array(AugmentationSchema).default([]),
  contacts: z.array(ContactSchema).default([]),
  contactImport: ContactImportSchema.nullable().default(null),
  campaign: CampaignSchema.prefault({}),
  /** Other player characters at the table, shown at the top of every tab. Separate from contacts. */
  partyMembers: z.array(PartyMemberSchema).default([]),
  viewSettings: ViewSettingsSchema.prefault({}),
  sins: z.array(SinSchema).default([]),
  licenses: z.array(LicenseSchema).default([]),
  lifestyles: z.array(LifestyleSchema).default([]),
  reputation: z.object({ streetCred: nInt, notoriety: nInt, publicAwareness: nInt }).prefault({}),
  resources: z.object({ nuyen: nInt, karma: nInt, karmaTotal: nInt }).prefault({}),
  ledger: z.array(LedgerEntrySchema).default([]),
  karmaHistory: z.array(KarmaEntrySchema).default([]),
  customPools: z.array(CustomPoolSchema).default([]),
  /** Ids of built-in pools pinned to the Play dashboard. */
  favoritePools: z.array(z.string()).default(['defense', 'damageResistance', 'perception']),
  /** Live play state — never changes base data. */
  play: z
    .object({
      physicalDamage: int.default(0),
      stunDamage: int.default(0),
      overflowDamage: int.default(0),
      edgeSpent: int.default(0),
      matrixMode: MatrixMode.default('ar'),
      fullDefense: bool(false),
      /** Initiative modes shown on the dashboard. */
      notes: str,
    })
    .prefault({}),
  rigger: RiggerSchema.prefault({}),
  matrix: MatrixSchema.prefault({}),
  magic: MagicSchema.prefault({}),
  technomancer: TechnomancerSchema.prefault({}),
  background: str,
  notes: str,
})
export type Character = z.infer<typeof CharacterSchema>
export type CharacterInput = z.input<typeof CharacterSchema>
