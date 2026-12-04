import React, { useCallback, useEffect, useState } from 'react';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useMobileAuth } from '../../src/lib/auth-context';
import { apiFetch } from '../../src/lib/api';

interface PostItem {
  id: string;
  category: string;
  content: string;
  author: { name: string };
  flat: { flatNumber: string } | null;
  likesCount: number;
  comments: Array<{ id: string }>;
}

export default function MobileForumScreen() {
  const { token, activeFlatId, activeMapping } = useMobileAuth();
  const societyId = activeMapping?.flat.societyId;

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [content, setContent] = useState('');

  const loadPosts = useCallback(async () => {
    if (!token || !societyId) return;
    const res = await apiFetch<{ posts: PostItem[] }>(
      `/api/community/posts?societyId=${societyId}`,
      { token },
    );
    setPosts(res.posts);
  }, [token, societyId]);

  useEffect(() => {
    loadPosts().catch(() => {});
  }, [loadPosts]);

  const handlePost = async () => {
    if (!token || !societyId || !content.trim()) return;
    await apiFetch('/api/community/posts', {
      method: 'POST',
      token,
      body: JSON.stringify({
        societyId,
        flatId: activeFlatId || undefined,
        category: 'FORUM',
        content: content.trim(),
      }),
    });
    setContent('');
    await loadPosts();
  };

  const handleLike = async (postId: string) => {
    if (!token) return;
    await apiFetch(`/api/community/posts/${postId}/like`, {
      method: 'POST',
      token,
    });
    await loadPosts();
  };

  if (!token) {
    return (
      <SafeAreaView style={styles.emptyWrap}>
        <Text style={styles.emptyText}>
          Please login from the Home tab first.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Society Forum</Text>
        <View style={styles.composer}>
          <TextInput
            value={content}
            onChangeText={setContent}
            placeholder="Share something with Navjivan..."
            style={styles.input}
          />
          <Pressable style={styles.postBtn} onPress={handlePost}>
            <Text style={styles.postBtnText}>Post</Text>
          </Pressable>
        </View>

        {posts.map((p) => (
          <View key={p.id} style={styles.card}>
            <View style={styles.cardHead}>
              <Text style={styles.author}>
                {p.author.name} {p.flat ? `(${p.flat.flatNumber})` : ''}
              </Text>
              <Text style={styles.cat}>{p.category}</Text>
            </View>
            <Text style={styles.body}>{p.content}</Text>
            <View style={styles.actions}>
              <Pressable onPress={() => handleLike(p.id)}>
                <Text style={styles.actionText}>♡ {p.likesCount}</Text>
              </Pressable>
              <Text style={styles.actionText}>
                💬 {p.comments.length}
              </Text>
            </View>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  emptyText: { color: '#64748b' },
  container: { flex: 1, backgroundColor: '#f8fafc' },
  content: { padding: 16, gap: 12 },
  title: { fontSize: 22, fontWeight: '700', color: '#0f172a' },
  composer: { flexDirection: 'row', gap: 8 },
  input: {
    flex: 1,
    backgroundColor: '#ffffff',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  postBtn: {
    backgroundColor: '#059669',
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center',
  },
  postBtnText: { color: '#ffffff', fontWeight: '700' },
  card: {
    backgroundColor: '#ffffff',
    borderRadius: 14,
    padding: 14,
    borderWidth: 1,
    borderColor: '#e2e8f0',
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  author: { fontSize: 13, fontWeight: '700', color: '#0f172a' },
  cat: { fontSize: 10, fontWeight: '700', color: '#64748b' },
  body: { fontSize: 14, color: '#334155' },
  actions: { flexDirection: 'row', gap: 16, marginTop: 10 },
  actionText: { fontSize: 12, fontWeight: '600', color: '#475569' },
});
