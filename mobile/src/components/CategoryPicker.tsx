import React from 'react';
import { View } from 'react-native';
import { CATEGORY_KEYS, CATEGORY_META, type CategoryKey } from '@/theme/colors';
import { Chip } from './ui';
export function CategoryPicker({ value, onChange }: { value: CategoryKey[]; onChange: (v: CategoryKey[]) => void }) {
  return <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{CATEGORY_KEYS.map((k) => <Chip key={k} label={CATEGORY_META[k].full} selected={value.includes(k)} color={CATEGORY_META[k].color} onPress={() => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k])} />)}</View>;
}
