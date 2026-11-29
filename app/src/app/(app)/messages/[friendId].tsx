import { useLocalSearchParams } from 'expo-router';

import { ChatThread } from '@/components/chat-thread';

export default function ThreadScreen() {
  const { friendId } = useLocalSearchParams<{ friendId: string }>();
  return <ChatThread key={friendId} target={{ kind: 'dm', id: friendId }} />;
}
