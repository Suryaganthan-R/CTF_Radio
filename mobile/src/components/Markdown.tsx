import React from 'react';
import { Linking, ScrollView, Text, View } from 'react-native';
import MarkdownDisplay from 'react-native-markdown-display';
import { C } from '@/theme/colors';

const KW = new Set('def class import from return if elif else for while in not and or is None True False try except finally with as lambda yield pass break continue raise async await function const let var new this typeof null undefined true false int char void long unsigned struct static include define sizeof printf echo fi then do done case esac export local'.split(' '));
type Tok = { t: string; c: string };
const COLORS = { c: '#6B7280', s: '#39FF88', n: '#FBBF24', k: '#C084FC', p: '#38BDF8', d: '#E5E1FF' };

/** Tiny dependency-free tokenizer: comments, strings, numbers, keywords, function calls. */
export function highlight(code: string): Tok[][] {
  const re = /(\/\/.*|#.*|\/\*[\s\S]*?\*\/)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|(\b0x[0-9a-fA-F]+\b|\b\d+(?:\.\d+)?\b)|([A-Za-z_][A-Za-z0-9_]*)(\()?/g;
  return code.split('\n').map((line) => {
    const out: Tok[] = []; let last = 0; re.lastIndex = 0; let m: RegExpExecArray | null;
    while ((m = re.exec(line))) {
      if (m.index > last) out.push({ t: line.slice(last, m.index), c: COLORS.d });
      if (m[1]) out.push({ t: m[1], c: COLORS.c }); else if (m[2]) out.push({ t: m[2], c: COLORS.s }); else if (m[3]) out.push({ t: m[3], c: COLORS.n });
      else if (m[4]) { if (KW.has(m[4])) out.push({ t: m[4], c: COLORS.k }); else out.push({ t: m[4], c: m[5] ? COLORS.p : COLORS.d }); if (m[5]) out.push({ t: '(', c: COLORS.d }); }
      last = m.index + m[0].length;
    }
    if (last < line.length) out.push({ t: line.slice(last), c: COLORS.d });
    return out;
  });
}
export function CodeBlock({ code, lang }: { code: string; lang?: string }) {
  const lines = highlight(code.replace(/\n$/, ''));
  return (
    <View style={{ backgroundColor: '#0A0716', borderRadius: 12, borderWidth: 1, borderColor: C.line, marginVertical: 8, overflow: 'hidden' }}>
      {lang ? <Text style={{ color: C.mute, fontFamily: 'JetBrainsMono_500Medium', fontSize: 10, paddingHorizontal: 12, paddingTop: 8, textTransform: 'uppercase' }}>{lang}</Text> : null}
      <ScrollView horizontal showsHorizontalScrollIndicator={false}><Text selectable style={{ padding: 12, fontFamily: 'JetBrainsMono_500Medium', fontSize: 12.5, lineHeight: 19 }}>
        {lines.map((l, i) => <Text key={i}>{l.map((t, j) => <Text key={j} style={{ color: t.c }}>{t.t}</Text>)}{i < lines.length - 1 ? '\n' : ''}</Text>)}
      </Text></ScrollView>
    </View>
  );
}

const style = {
  body: { color: C.soft, fontFamily: 'Inter_400Regular', fontSize: 15, lineHeight: 23 },
  heading1: { color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 26, marginTop: 14, marginBottom: 6 },
  heading2: { color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 22, marginTop: 12, marginBottom: 4 },
  heading3: { color: C.text, fontFamily: 'Rajdhani_700Bold', fontSize: 18, marginTop: 10 },
  link: { color: C.blue, textDecorationLine: 'underline' as const },
  code_inline: { backgroundColor: '#1A1430', color: C.green, fontFamily: 'JetBrainsMono_500Medium', fontSize: 13, borderRadius: 4, paddingHorizontal: 4 },
  blockquote: { backgroundColor: 'rgba(168,85,247,0.08)', borderLeftColor: C.purple, borderLeftWidth: 3, paddingHorizontal: 10, marginVertical: 6 },
  hr: { backgroundColor: C.line }, strong: { color: C.text }, bullet_list_icon: { color: C.purple }, ordered_list_icon: { color: C.purple },
  table: { borderColor: C.line }, th: { color: C.text, padding: 6 }, td: { padding: 6 },
};

/** Renders author markdown safely: no raw HTML execution, remote images are shown as links (prevents IP tracking), links open externally with http(s) only. */
export function Markdown({ children }: { children: string }) {
  const rules = {
    fence: (n: { key: string; content: string; sourceInfo?: string }) => <CodeBlock key={n.key} code={n.content} lang={n.sourceInfo} />,
    code_block: (n: { key: string; content: string }) => <CodeBlock key={n.key} code={n.content} />,
    image: (n: { key: string; attributes: { src?: string; alt?: string } }) => <Text key={n.key} style={{ color: C.blue, textDecorationLine: 'underline' }} onPress={() => openSafe(n.attributes.src)}>🖼 {n.attributes.alt || 'image'} ↗</Text>,
    html_block: () => null, html_inline: () => null,
  };
  return <MarkdownDisplay style={style} rules={rules} onLinkPress={(u) => { openSafe(u); return false; }}>{children}</MarkdownDisplay>;
}
function openSafe(u?: string) { if (u && /^https?:\/\//i.test(u)) void Linking.openURL(u); }
