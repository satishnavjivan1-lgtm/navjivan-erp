import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useMobileAuth } from '../../src/lib/auth-context';
import { apiFetch } from '../../src/lib/api';

interface PostItem {
  id: string;
  category: string;
  content: string;
  author: { id?: string; name: string };
  flat: { flatNumber: string } | null;
  likesCount: number;
  comments: Array<{ id: string }>;
}

export default function MobileForumScreen() {
  const { token, user, activeFlatId, societyId } = useMobileAuth();
  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const [posts, setPosts] = useState<PostItem[]>([]);
  const [content, setContent] = useState('');
  const [busyPost, setBusyPost] = useState(false);
  const [editingPost, setEditingPost] = useState<{
    id: string;
    content: string;
  } | null>(null);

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
    if (busyPost) return;
    if (!token || !societyId) return;
    if (!content.trim()) {
      Alert.alert('Empty Post', 'Please type a message before posting.');
      return;
    }
    setBusyPost(true);
    try {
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
    } catch (err) {
      Alert.alert('Post Failed', err instanceof Error ? err.message : 'Error');
    } finally {
      setBusyPost(false);
    }
  };

  const handleLike = async (postId: string) => {
    if (!token) return;
    try {
      await apiFetch(`/api/community/posts/${postId}/like`, {
        method: 'POST',
        token,
      });
      await loadPosts();
    } catch {
      // Ignore
    }
  };

  const handleSaveEdit = async () => {
    if (!token || !editingPost || !editingPost.content.trim()) return;
    try {
      await apiFetch(`/api/community/posts/${editingPost.id}`, {
        method: 'PATCH',
        token,
        body: JSON.stringify({ content: editingPost.content.trim() }),
      });
      setEditingPost(null);
      await loadPosts();
    } catch (err) {
      Alert.alert('Update Failed', err instanceof Error ? err.message : 'Error');
    }
  };

  const handleDelete = (postId: string) => {
    Alert.alert('Delete Post', 'Are you sure you want to delete this post?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          if (!token) return;
          try {
            await apiFetch(`/api/community/posts/${postId}`, {
              method: 'DELETE',
              token,
            });
            await loadPosts();
          } catch (err) {
            Alert.alert('Delete Failed', err instanceof Error ? err.message : 'Error');
          }
        },
      },
    ]);
  };

  if (!token) {
    return (
      <SafeAreaView style={styles.emptyWrap} edges={['top']}>
        <Text style={styles.emptyText}>
          Please login from the Home tab first.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Society Forum</Text>
        <View style={styles.composer}>
          <TextInput
            value={content}
            onChangeText={setContent}
            placeholder="Share something with Navjivan..."
            style={styles.input}
          />
          <Pressable
            disabled={busyPost}
            style={({ pressed }) => [
              styles.postBtn,
              (busyPost || pressed) && { opacity: 0.7 },
            ]}
            onPress={handlePost}
          >
            <Text style={styles.postBtnText}>{busyPost ? '...' : 'Post'}</Text>
          </Pressable>
        </View>

        {posts.map((p) => {
          const canModify = isAdmin || p.author.id === user?.id;
          return (
            <View key={p.id} style={styles.card}>
              <View style={styles.cardHead}>
                <Text style={styles.author}>
                  {p.author.name} {p.flat ? `(${p.flat.flatNumber})` : ''}
                </Text>
                <Text style={styles.cat}>{p.category}</Text>
              </View>
              {editingPost?.id === p.id ? (
                <View style={styles.editBox}>
                  <TextInput
                    value={editingPost.content}
                    onChangeText={(text) =>
                      setEditingPost({ ...editingPost, content: text })
                    }
                    multiline
                    style={styles.editInput}
                  />
                  <View style={styles.editBtns}>
                    <Pressable style={styles.saveBtn} onPress={handleSaveEdit}>
                      <Text style={styles.saveBtnText}>Save</Text>
                    </Pressable>
                    <Pressable
                      style={styles.cancelBtn}
                      onPress={() => setEditingPost(null)}
                    >
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </Pressable>
                  </View>
                </View>
              ) : (
                <Text style={styles.body}>{p.content}</Text>
              )}
              <View style={styles.actions}>
                <Pressable onPress={() => handleLike(p.id)}>
                  <Text style={styles.actionText}>♡ {p.likesCount}</Text>
                </Pressable>
                <Text style={styles.actionText}>
                  💬 {p.comments.length}
                </Text>
                {canModify && (
                  <>
                    <Pressable
                      onPress={() =>
                        setEditingPost({ id: p.id, content: p.content })
                      }
                    >
                      <Text style={styles.editLink}>Edit</Text>
                    </Pressable>
                    <Pressable onPress={() => handleDelete(p.id)}>
                      <Text style={styles.deleteLink}>Delete</Text>
                    </Pressable>
                  </>
                )}
              </View>
            </View>
          );
        })}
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
  editLink: { fontSize: 12, fontWeight: '700', color: '#047857' },
  deleteLink: { fontSize: 12, fontWeight: '700', color: '#e11d48' },
  editBox: { gap: 8, marginTop: 4 },
  editInput: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: '#cbd5e1',
    borderRadius: 10,
    padding: 8,
    fontSize: 13,
  },
  editBtns: { flexDirection: 'row', gap: 8 },
  saveBtn: {
    backgroundColor: '#059669',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  saveBtnText: { color: '#ffffff', fontSize: 12, fontWeight: '700' },
  cancelBtn: {
    backgroundColor: '#e2e8f0',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  cancelBtnText: { color: '#334155', fontSize: 12, fontWeight: '600' },
});
