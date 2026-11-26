import React from 'react';
import { StyleSheet, View, Text, TouchableOpacity } from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { COLORS, SPACING } from '../theme';

interface HeaderBarProps {
  onBack?: () => void;
  showBack?: boolean;
  showProfile?: boolean;
  onProfilePress?: () => void;
}

export default function HeaderBar({
  onBack,
  showBack = true,
  showProfile = true,
  onProfilePress,
}: HeaderBarProps) {
  const navigation = useNavigation<any>();

  const handleProfilePress = () => {
    if (onProfilePress) {
      onProfilePress();
      return;
    }
    navigation.navigate('Settings');
  };

  return (
    <View style={styles.headerBar}>
      <View style={styles.headerLeft}>
        {showBack && onBack && (
          <TouchableOpacity
            onPress={onBack}
            hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Ionicons name="chevron-back" size={22} color={COLORS.primary} />
          </TouchableOpacity>
        )}
        <FontAwesome5 name="shopping-basket" size={16} color={COLORS.primary} />
        <Text style={styles.logoText}>JoSync</Text>
      </View>
      {showProfile && (
        <TouchableOpacity
          style={styles.avatarContainer}
          activeOpacity={0.8}
          onPress={handleProfilePress}
          hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          accessibilityRole="button"
          accessibilityLabel="Store Settings and Backup"
        >
          <Ionicons name="person" size={17} color="#FFFFFF" />
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  headerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    backgroundColor: COLORS.background,
  },
  headerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.xs,
  },
  backButton: {
    marginRight: 2,
  },
  logoText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  avatarContainer: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
