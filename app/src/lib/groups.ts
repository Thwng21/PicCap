import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { api } from './api';
import { useRealtime } from './realtime';
import type { Group } from './types';

/** My groups, refreshed on focus and kept current by group events over the socket. */
export function useGroups() {
  const [groups, setGroups] = useState<Group[]>([]);

  useFocusEffect(
    useCallback(() => {
      api
        .groups()
        .then(setGroups)
        .catch(() => {});
    }, []),
  );

  useRealtime((event) => {
    if (event.type === 'group.updated') {
      const g = event.group;
      setGroups((list) =>
        (list.some((x) => x.id === g.id)
          ? list.map((x) => (x.id === g.id ? g : x))
          : [...list, g]
        ).sort((a, b) => a.name.localeCompare(b.name)),
      );
    } else if (event.type === 'group.left') {
      setGroups((list) => list.filter((x) => x.id !== event.groupId));
    }
  });

  return groups;
}

/** Emoji choices for a group's picture. */
export const GROUP_EMOJIS = [
  '👥',
  '🍕',
  '🎉',
  '🏖️',
  '🎮',
  '📚',
  '⚽',
  '🎵',
  '💼',
  '❤️',
  '🐶',
  '🌸',
  '🔥',
  '✈️',
  '🍜',
  '🎂',
];
