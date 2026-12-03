import React from 'react';
import { TextInput, View } from 'react-native';
import { C } from '@/theme/colors';
import { Icon, Press } from './ui';

export function SearchInput({ value, onChangeText, placeholder, autoFocus, onSubmit }: { value: string; onChangeText: (t: string) => void; placeholder: string; autoFocus?: boolean; onSubmit?: () => void }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderRadius: 16, backgroundColor: 'rgba(26,20,48,0.8)', borderWidth: 1, borderColor: 'rgba(168,85,247,0.3)' }}>
      <Icon name="search" size={18} color={C.purple} />
      <TextInput value={value} onChangeText={onChangeText} placeholder={placeholder} placeholderTextColor={C.mute} autoFocus={autoFocus} autoCapitalize="none" autoCorrect={false} returnKeyType="search" onSubmitEditing={onSubmit} selectionColor={C.purple} accessibilityLabel={placeholder} style={{ flex: 1, color: C.text, fontFamily: 'Inter_400Regular', fontSize: 15, paddingVertical: 13 }} />
      {value ? <Press haptic={false} onPress={() => onChangeText('')} accessibilityLabel="Clear search"><Icon name="close-circle" size={18} color={C.mute} /></Press> : null}
    </View>
  );
}
export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = React.useState(value);
  React.useEffect(() => { const t = setTimeout(() => setV(value), ms); return () => clearTimeout(t); }, [value, ms]);
  return v;
}
