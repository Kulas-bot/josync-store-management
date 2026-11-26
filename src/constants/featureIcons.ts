import { ComponentProps } from 'react';
import { MaterialCommunityIcons } from '@expo/vector-icons';

export type AppFeatureKey =
  | 'home'
  | 'inventory'
  | 'shoppingList'
  | 'ledger'
  | 'reports'
  | 'dailySales';

export type FeatureIconName = ComponentProps<typeof MaterialCommunityIcons>['name'];

export interface FeatureIconDefinition {
  outline: FeatureIconName;
  filled: FeatureIconName;
}

/**
 * Centralized feature icon definitions using MaterialCommunityIcons
 * for consistent stroke widths, proportions, and recognition across JoSync.
 */
export const FEATURE_ICONS: Record<AppFeatureKey, FeatureIconDefinition> = {
  home: {
    outline: 'storefront-outline',
    filled: 'storefront',
  },
  inventory: {
    outline: 'archive-outline',
    filled: 'archive',
  },
  shoppingList: {
    outline: 'shopping-outline',
    filled: 'shopping',
  },
  ledger: {
    outline: 'book-open-outline',
    filled: 'book-open',
  },
  reports: {
    outline: 'chart-bar',
    filled: 'chart-bar',
  },
  dailySales: {
    outline: 'cash-register',
    filled: 'cash-register',
  },
};
