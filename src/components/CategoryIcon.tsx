import React from 'react';
import { StyleSheet, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  CategoryIconId,
  DEFAULT_CATEGORY_ICON,
  getCategoryIconById,
} from '../constants/categoryIcons';

interface ChipsBagIconProps {
  size: number;
  color: string;
}

/**
 * Minimalist monochromatic outline icon representing a sealed rectangular
 * potato chip / snack bag with top and bottom crimped seals and a tilted
 * potato chip emblem in the center.
 *
 * Uses pure React Native Views so it requires zero external SVG dependencies
 * and remains 100% Expo Go compatible while matching MaterialCommunityIcons
 * outline stroke weights.
 */
function ChipsBagIcon({ size, color }: ChipsBagIconProps) {
  const stroke = Math.max(1.5, Math.round((size / 24) * 1.75 * 10) / 10);
  const sealWidth = Math.round(size * 0.72);
  const bodyWidth = Math.round(size * 0.62);
  const sealHeight = Math.max(3.5, Math.round(size * 0.17 * 10) / 10);
  const bodyHeight = Math.round(size * 0.52);
  const chipWidth = Math.round(bodyWidth * 0.54);
  const chipHeight = Math.round(bodyWidth * 0.36);

  return (
    <View
      style={[styles.chipsContainer, { width: size, height: size }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {/* Top heat-sealed edge */}
      <View
        style={{
          width: sealWidth,
          height: sealHeight,
          borderWidth: stroke,
          borderBottomWidth: 0,
          borderColor: color,
          borderTopLeftRadius: Math.max(2, stroke),
          borderTopRightRadius: Math.max(2, stroke),
          backgroundColor: 'transparent',
        }}
      />

      {/* Main rectangular snack bag pouch with potato chip outline */}
      <View
        style={{
          width: bodyWidth,
          height: bodyHeight,
          borderWidth: stroke,
          borderColor: color,
          borderRadius: 1,
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: 'transparent',
        }}
      >
        <View
          style={{
            width: chipWidth,
            height: chipHeight,
            borderRadius: chipHeight,
            borderWidth: Math.max(1.3, stroke - 0.15),
            borderColor: color,
            transform: [{ rotate: '-20deg' }],
          }}
        />
      </View>

      {/* Bottom heat-sealed edge */}
      <View
        style={{
          width: sealWidth,
          height: sealHeight,
          borderWidth: stroke,
          borderTopWidth: 0,
          borderColor: color,
          borderBottomLeftRadius: Math.max(2, stroke),
          borderBottomRightRadius: Math.max(2, stroke),
          backgroundColor: 'transparent',
        }}
      />
    </View>
  );
}

interface CategoryIconProps {
  iconId: CategoryIconId;
  size?: number;
  color: string;
}

/**
 * Shared category icon renderer ensuring consistent monochrome outline visuals
 * across the category creation/editing screen and Inventory category cards.
 */
export default function CategoryIcon({
  iconId,
  size = 24,
  color,
}: CategoryIconProps) {
  const option = getCategoryIconById(iconId) ?? DEFAULT_CATEGORY_ICON;

  if (option.useCustomChipsBag) {
    return <ChipsBagIcon size={size} color={color} />;
  }

  return (
    <MaterialCommunityIcons
      name={option.iconName}
      size={size}
      color={color}
    />
  );
}

const styles = StyleSheet.create({
  chipsContainer: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
