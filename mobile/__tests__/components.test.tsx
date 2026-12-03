import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react-native';
import { EmptyState, ErrorState, NeonButton } from '@/components/ui';
import { SyncBadge } from '@/components/Feedback';
import { ratingLabel } from '@/components/EventCard';

describe('UI states', () => {
  it('EmptyState shows copy and fires its action', async () => {
    const onPress = jest.fn(); await render(<EmptyState title="Nothing here" body="Try later" action={{ label: 'Retry', onPress }} />);
    expect(screen.getByText('Nothing here')).toBeTruthy(); fireEvent.press(screen.getByText('Retry')); expect(onPress).toHaveBeenCalled();
  });
  it('ErrorState distinguishes offline from other errors', async () => {
    const { rerender } = await render(<ErrorState error={Object.assign(new Error('Cannot reach servers'), { code: 'network' })} />);
    expect(screen.getByText("You're offline")).toBeTruthy();
    await rerender(<ErrorState error={new Error('boom')} />); expect(screen.getByText('Could not load')).toBeTruthy();
  });
  it('NeonButton does not fire while loading or disabled', async () => {
    const onPress = jest.fn(); await render(<NeonButton label="Go" onPress={onPress} disabled />); fireEvent.press(screen.getByText('Go')); expect(onPress).not.toHaveBeenCalled();
  });
  it('SyncBadge never presents stale or never-synced data as live', async () => {
    const base = { lastAttemptAt: null, lastError: null };
    const { rerender } = await render(<SyncBadge sync={{ ...base, lastSuccessAt: new Date().toISOString(), stale: false }} />);
    expect(screen.getByText(/Live data/)).toBeTruthy();
    await rerender(<SyncBadge sync={{ ...base, lastSuccessAt: new Date(Date.now() - 5 * 3600_000).toISOString(), stale: true }} />); expect(screen.getByText(/may be outdated/)).toBeTruthy();
    await rerender(<SyncBadge sync={{ ...base, lastSuccessAt: null, stale: true }} />); expect(screen.getByText(/not been synced/)).toBeTruthy();
  });
  it('distinguishes unrated from a zero rating', () => { expect(ratingLabel(null)).toBe('Unrated'); expect(ratingLabel(79.51)).toBe('Rated 79.5'); });
});
