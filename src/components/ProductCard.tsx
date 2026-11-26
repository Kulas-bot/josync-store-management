import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity } from 'react-native';
import { MaterialCommunityIcons, Feather } from '@expo/vector-icons';
import CategoryIcon from './CategoryIcon';
import { CategoryIconId } from '../constants/categoryIcons';
import { COLORS, SPACING, ROUNDS } from '../theme';
import { Product } from '../types/db';

export interface ManagedProductItem extends Product {
  categoryName: string;
  categoryIconId: CategoryIconId;
  isInActiveShoppingList: boolean;
}

interface ProductCardProps {
  product: ManagedProductItem;
  showCategoryName?: boolean;
  onPress: (product: ManagedProductItem) => void;
  onActionPress: (product: ManagedProductItem) => void;
}

/**
 * Shared Inventory product card used across both CategoryProductsScreen
 * and filtered InventoryScreen views for visual and behavioral consistency.
 */
export default function ProductCard({
  product,
  showCategoryName = false,
  onPress,
  onActionPress,
}: ProductCardProps) {
  let pillBg = '#E2F7E6';
  let pillText = '#2D8A4E';
  let statusDotColor = '#15803D';
  let labelText = 'In Stock';

  if (product.stock_status === 'low') {
    pillBg = '#FDF0DC';
    pillText = '#B45309';
    statusDotColor = '#F59E0B';
    labelText = 'Low';
  } else if (product.stock_status === 'out') {
    pillBg = '#FCE4E4';
    pillText = '#C62828';
    statusDotColor = '#DC2626';
    labelText = 'Out';
  }

  return (
    <TouchableOpacity
      style={[
        styles.productCard,
        product.isInActiveShoppingList && styles.productCardLocked,
      ]}
      activeOpacity={0.75}
      onPress={() => onPress(product)}
      accessibilityRole="button"
      accessibilityLabel={`${product.name}, ${labelText}${
        product.isInActiveShoppingList ? ', In Shopping List' : ''
      }`}
    >
      {/* Category icon badge */}
      <View
        style={[
          styles.productIconBadge,
          product.isInActiveShoppingList && styles.productIconBadgeLocked,
        ]}
      >
        <CategoryIcon
          iconId={product.categoryIconId}
          size={22}
          color={COLORS.primary}
        />
      </View>

      {/* Product name, padlock indicator, category & status metadata */}
      <View style={styles.productDetails}>
        <View style={styles.productNameRow}>
          <Text style={styles.productName} numberOfLines={1} ellipsizeMode="tail">
            {product.name}
          </Text>
          {product.isInActiveShoppingList && (
            <MaterialCommunityIcons
              name="lock"
              size={14}
              color={COLORS.primary}
              style={styles.productLockIcon}
              accessibilityLabel="Protected: In Shopping List"
            />
          )}
        </View>

        <View style={styles.metaRow}>
          <View style={[styles.statusDot, { backgroundColor: statusDotColor }]} />
          {showCategoryName && (
            <Text style={styles.categorySubtext} numberOfLines={1} ellipsizeMode="tail">
              {product.categoryName}
            </Text>
          )}
          {showCategoryName && product.isInActiveShoppingList && (
            <Text style={styles.metaSeparator}>•</Text>
          )}
          {product.isInActiveShoppingList && (
            <Text style={styles.lockedSubtext} numberOfLines={1} ellipsizeMode="tail">
              In Shopping List
            </Text>
          )}
        </View>
      </View>

      {/* Right container: Availability status pill + three-dot manage button */}
      <View style={styles.productRight}>
        <View style={[styles.statusPill, { backgroundColor: pillBg }]}>
          <Text style={[styles.statusPillText, { color: pillText }]}>{labelText}</Text>
        </View>
        <TouchableOpacity
          onPress={() => onActionPress(product)}
          style={styles.moreButton}
          hitSlop={{ top: 8, bottom: 8, left: 6, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel={`Manage ${product.name}`}
        >
          <Feather name="more-vertical" size={18} color={COLORS.textMuted} />
        </TouchableOpacity>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  productCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    borderRadius: ROUNDS.md,
    padding: SPACING.sm,
    minHeight: 68,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  productCardLocked: {
    borderColor: '#F0D5C9',
    backgroundColor: '#FFFCFA',
  },
  productIconBadge: {
    width: 46,
    height: 46,
    borderRadius: 10,
    backgroundColor: '#FAF5EE',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: SPACING.md,
  },
  productIconBadgeLocked: {
    backgroundColor: '#FCEAE3',
  },
  productDetails: {
    flex: 1,
    justifyContent: 'center',
    marginRight: SPACING.sm,
  },
  productNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginBottom: 3,
  },
  productName: {
    fontSize: 15,
    fontWeight: '700',
    color: COLORS.text,
    flexShrink: 1,
  },
  productLockIcon: {
    flexShrink: 0,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    flexShrink: 0,
  },
  categorySubtext: {
    fontSize: 12,
    color: COLORS.textMuted,
    fontWeight: '500',
    flexShrink: 1,
  },
  metaSeparator: {
    fontSize: 11,
    color: COLORS.textMuted,
  },
  lockedSubtext: {
    fontSize: 11,
    fontWeight: '600',
    color: COLORS.primary,
    flexShrink: 1,
  },
  productRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  statusPill: {
    borderRadius: ROUNDS.full,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPillText: {
    fontSize: 11,
    fontWeight: '700',
  },
  moreButton: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
