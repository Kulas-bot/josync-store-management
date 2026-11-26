import React from 'react';
import { StyleSheet, Text, View, TouchableOpacity, Platform } from 'react-native';
import { COLORS, ROUNDS } from '../theme';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import FeatureIcon from './FeatureIcon';
import { AppFeatureKey } from '../constants/featureIcons';
import { useKeyboardMetrics } from '../hooks/useKeyboardMetrics';

export function useBottomBarHeight() {
  const insets = useSafeAreaInsets();
  return 68 + insets.bottom;
}

interface BottomTabBarProps {
  activeTab: 'Home' | 'Inventory' | 'List' | 'Ledger' | 'Reports';
  navigation: any;
}

export default function BottomTabBar({ activeTab, navigation }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { isKeyboardVisible } = useKeyboardMetrics();
  const bottomPadding = insets.bottom;
  const barHeight = 68 + bottomPadding;

  // On Android with adjustResize, a position: 'absolute', bottom: 0 bar moves up on top
  // of the soft keyboard and covers focused inputs. Hide it while the keyboard is open.
  if (Platform.OS === 'android' && isKeyboardVisible) {
    return null;
  }
  const tabs: Array<{
    key: 'Home' | 'Inventory' | 'List' | 'Ledger' | 'Reports';
    label: string;
    route: string;
    feature: AppFeatureKey;
  }> = [
    {
      key: 'Home',
      label: 'Home',
      route: 'Dashboard',
      feature: 'home',
    },
    {
      key: 'Inventory',
      label: 'Inventory',
      route: 'Inventory',
      feature: 'inventory',
    },
    {
      key: 'List',
      label: 'Shopping List',
      route: 'ShoppingList',
      feature: 'shoppingList',
    },
    {
      key: 'Ledger',
      label: 'Ledger',
      route: 'Ledger',
      feature: 'ledger',
    },
    {
      key: 'Reports',
      label: 'Reports',
      route: 'Reports',
      feature: 'reports',
    },
  ];

  return (
    <View style={[styles.bottomTabBar, { height: barHeight, paddingBottom: bottomPadding }]}>
      {tabs.map((tab) => {
        const isActive = activeTab === tab.key;
        const iconColor = isActive ? COLORS.primary : COLORS.textMuted;

        return (
          <TouchableOpacity
            key={tab.key}
            style={styles.tabButton}
            activeOpacity={0.8}
            onPress={() => {
              if (!isActive) {
                navigation.navigate(tab.route);
              }
            }}
          >
            {isActive ? (
              <View style={styles.activeTabOutline}>
                <FeatureIcon feature={tab.feature} size={22} color={iconColor} active />
              </View>
            ) : (
              <FeatureIcon feature={tab.feature} size={22} color={iconColor} />
            )}
            <Text
              style={isActive ? styles.activeTabText : styles.inactiveTabText}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.8}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bottomTabBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 68,
    backgroundColor: COLORS.background,
    borderTopWidth: 1,
    borderColor: COLORS.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingBottom: Platform.OS === 'ios' ? 12 : 0,
  },
  tabButton: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    height: '100%',
  },
  activeTabOutline: {
    backgroundColor: COLORS.activeTabBg,
    borderRadius: ROUNDS.lg,
    paddingVertical: 6,
    paddingHorizontal: 14,
    marginBottom: 2,
  },
  activeTabText: {
    fontSize: 11,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  inactiveTabText: {
    fontSize: 11,
    fontWeight: '500',
    color: COLORS.textMuted,
    marginTop: 2,
  },
});
