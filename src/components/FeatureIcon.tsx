import React from 'react';
import { StyleProp, TextStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { AppFeatureKey, FEATURE_ICONS } from '../constants/featureIcons';

interface FeatureIconProps {
  feature: AppFeatureKey;
  size?: number;
  color: string;
  active?: boolean;
  style?: StyleProp<TextStyle>;
}

/**
 * Shared feature icon component ensuring the dashboard, bottom navigation,
 * and feature screens always render identical, visually consistent icons.
 */
export default function FeatureIcon({
  feature,
  size = 22,
  color,
  active = false,
  style,
}: FeatureIconProps) {
  const definition = FEATURE_ICONS[feature];
  const iconName = active ? definition.filled : definition.outline;

  return (
    <MaterialCommunityIcons
      name={iconName}
      size={size}
      color={color}
      style={style}
    />
  );
}
