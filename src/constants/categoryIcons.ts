import { ComponentProps } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export type CategoryIconId =
  | 'drinks'
  | 'chips'
  | 'biscuits'
  | 'toys'
  | 'school_supplies'
  | 'cupcakes'
  | 'candy';

export type MaterialCommunityIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface CategoryIconOption {
  id: CategoryIconId;
  label: string;
  /**
   * Standard MaterialCommunityIcons glyph name for library-backed icons.
   * For custom-rendered icons (such as 'chips'), CategoryIcon renders the custom outline artwork.
   */
  iconName: MaterialCommunityIconName;
  useCustomChipsBag?: boolean;
}

export const CATEGORY_ICON_OPTIONS: readonly CategoryIconOption[] = [
  { id: 'drinks', label: 'Drinks', iconName: 'cup-outline' },
  { id: 'chips', label: 'Chips', iconName: 'package-variant-closed', useCustomChipsBag: true },
  { id: 'biscuits', label: 'Biscuits', iconName: 'cookie-outline' },
  { id: 'toys', label: 'Toys', iconName: 'toy-brick-outline' },
  { id: 'school_supplies', label: 'School Supplies', iconName: 'pencil-ruler-outline' },
  { id: 'cupcakes', label: 'Cupcakes', iconName: 'cupcake' },
  { id: 'candy', label: 'Candy', iconName: 'candy-outline' },
] as const;

export const DEFAULT_CATEGORY_ICON: CategoryIconOption = CATEGORY_ICON_OPTIONS[0];

const LEGACY_ICON_NAME_MAP: Record<string, CategoryIconId> = {
  'cup-water': 'drinks',
  'cup-outline': 'drinks',
  food: 'chips',
  popcorn: 'chips',
  cookie: 'biscuits',
  'cookie-outline': 'biscuits',
  'robot-happy-outline': 'toys',
  'toy-brick-outline': 'toys',
  'format-list-bulleted': 'school_supplies',
  pencil: 'school_supplies',
  'pencil-ruler-outline': 'school_supplies',
  'cake-variant-outline': 'cupcakes',
  cupcake: 'cupcakes',
  candy: 'candy',
  'candy-outline': 'candy',
};

/**
 * Finds a CategoryIconOption by its canonical ID or a legacy icon glyph name.
 */
export function getCategoryIconById(icon?: string | null): CategoryIconOption | undefined {
  if (!icon) {
    return undefined;
  }

  const normalized = icon.trim().toLowerCase();
  const directMatch = CATEGORY_ICON_OPTIONS.find((option) => option.id === normalized);
  if (directMatch) {
    return directMatch;
  }

  const mappedId = LEGACY_ICON_NAME_MAP[normalized];
  if (mappedId) {
    return CATEGORY_ICON_OPTIONS.find((option) => option.id === mappedId);
  }

  return undefined;
}

/**
 * Backward-compatible fallback for existing category records created before
 * icons were persisted in SQLite. Never overrides an explicitly saved icon.
 */
export function inferCategoryIconFromName(categoryName?: string | null): CategoryIconOption {
  const normalized = (categoryName ?? '').toLowerCase();

  if (
    normalized.includes('school') ||
    normalized.includes('papel') ||
    normalized.includes('sulat')
  ) {
    return CATEGORY_ICON_OPTIONS[4]; // School Supplies
  }
  if (
    normalized.includes('chip') ||
    normalized.includes('chichirya') ||
    normalized.includes('snack')
  ) {
    return CATEGORY_ICON_OPTIONS[1]; // Chips
  }
  if (
    normalized.includes('biskwit') ||
    normalized.includes('biscuit') ||
    normalized.includes('cookie') ||
    normalized.includes('tinapay')
  ) {
    return CATEGORY_ICON_OPTIONS[2]; // Biscuits
  }
  if (normalized.includes('laruan') || normalized.includes('toy')) {
    return CATEGORY_ICON_OPTIONS[3]; // Toys
  }
  if (normalized.includes('cupcake') || normalized.includes('cake')) {
    return CATEGORY_ICON_OPTIONS[5]; // Cupcakes
  }
  if (
    normalized.includes('candy') ||
    normalized.includes('kendi') ||
    normalized.includes('sweet') ||
    normalized.includes('lollipop')
  ) {
    return CATEGORY_ICON_OPTIONS[6]; // Candy
  }

  return DEFAULT_CATEGORY_ICON;
}

/**
 * Resolves the icon option to display for a category.
 * Uses the persisted icon if valid; falls back to name inference for legacy records.
 */
export function resolveCategoryIcon(
  icon?: string | null,
  categoryName?: string | null
): CategoryIconOption {
  return getCategoryIconById(icon) ?? inferCategoryIconFromName(categoryName);
}
