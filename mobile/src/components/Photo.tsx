import React from 'react';
import { ActivityIndicator, Image, Text, View } from 'react-native';
import { C } from '@/theme/colors';
import { Avatar, Icon, NeonButton } from './ui';

export function TeamLogo({ name, uri, size = 76 }: { name: string; uri?: string | null; size?: number }) {
  const r = size * 0.29;
  if (uri) return <Image source={{ uri }} style={{ width: size, height: size, borderRadius: r, borderWidth: 2, borderColor: C.purple, backgroundColor: C.raised }} accessibilityLabel={`${name} logo`} />;
  return <View style={{ width: size, height: size, borderRadius: r, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(168,85,247,0.2)', borderWidth: 2, borderColor: C.purple }}><Text style={{ color: C.purple, fontFamily: 'Orbitron_700Bold', fontSize: size * 0.45 }}>{name.slice(0, 1).toUpperCase()}</Text></View>;
}

/** Preview + "choose photo" / "remove" buttons. The parent does the actual pick+upload. */
export function PhotoPicker({ kind, name, uri, busy, onPick, onRemove }: { kind: 'avatar' | 'logo'; name: string; uri: string | null; busy: boolean; onPick: () => void; onRemove: () => void }) {
  return (
    <View style={{ alignItems: 'center', gap: 12 }}>
      <View>
        {kind === 'avatar' ? <Avatar name={name || '?'} uri={uri} size={104} /> : <TeamLogo name={name || '?'} uri={uri} size={104} />}
        {busy ? <View style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', borderRadius: kind === 'avatar' ? 52 : 30, backgroundColor: 'rgba(5,3,10,0.6)' }}><ActivityIndicator color={C.purple} /></View> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 10 }}>
        <NeonButton small label={uri ? 'Change photo' : 'Upload photo'} icon="image-outline" onPress={onPick} disabled={busy} />
        {uri ? <NeonButton small variant="ghost" label="Remove" icon="trash-outline" onPress={onRemove} disabled={busy} /> : null}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="information-circle-outline" size={14} color={C.mute} /><Text style={{ color: C.mute, fontFamily: 'Inter_400Regular', fontSize: 12 }}>Pick from your gallery. It is cropped square and shrunk automatically.</Text></View>
    </View>
  );
}
