import { useLocalSearchParams } from 'expo-router';

import { ChatThread } from '@/components/chat-thread';

export default function GroupChatScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <ChatThread key={id} target={{ kind: 'group', id }} />;
}
