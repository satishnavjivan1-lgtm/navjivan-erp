'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { BarChart3, Check, Heart, MessageCircle, Pencil, Pin, Send, Trash2, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { apiFetch } from '@/lib/api';

interface PostItem {
  id: string;
  category: string;
  content: string;
  isPinned: boolean;
  createdAt: string;
  author: { id: string; name: string };
  flat: { flatNumber: string } | null;
  likesCount: number;
  likedByMe: boolean;
  pollOptions: Array<{
    id: string;
    label: string;
    votesCount: number;
    votedByMe: boolean;
  }>;
  comments: Array<{
    id: string;
    content: string;
    user: { name: string };
  }>;
}

const FILTER_CHIPS = ['ALL', 'NOTICE', 'FORUM', 'MARKETPLACE', 'POLL'];

export default function ForumPage() {
  const { token, user, activeFlatId, activeMapping } = useAuth();
  const societyId = activeMapping?.flat.societyId;

  const [filter, setFilter] = useState('ALL');
  const [posts, setPosts] = useState<PostItem[]>([]);
  const [category, setCategory] = useState<
    'FORUM' | 'NOTICE' | 'MARKETPLACE' | 'POLL'
  >('FORUM');
  const [content, setContent] = useState('');
  const [pollOptionsText, setPollOptionsText] = useState('');
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>(
    {},
  );
  const [editingPost, setEditingPost] = useState<{
    id: string;
    content: string;
    category: string;
  } | null>(null);

  const isAdmin =
    user?.role === 'COMMITTEE_ADMIN' || user?.role === 'SUPER_ADMIN';

  const loadPosts = useCallback(async () => {
    if (!token || !societyId) return;
    const res = await apiFetch<{ posts: PostItem[] }>(
      `/api/community/posts?societyId=${societyId}&category=${filter}`,
      { token },
    );
    setPosts(res.posts);
  }, [token, societyId, filter]);

  useEffect(() => {
    loadPosts().catch(() => {});
  }, [loadPosts]);

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !societyId || !content.trim()) return;
    const pollOptions =
      category === 'POLL'
        ? pollOptionsText
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        : undefined;

    await apiFetch('/api/community/posts', {
      method: 'POST',
      token,
      body: JSON.stringify({
        societyId,
        flatId: activeFlatId || undefined,
        category,
        content: content.trim(),
        pollOptions,
      }),
    });
    setContent('');
    setPollOptionsText('');
    await loadPosts();
  };

  const handleToggleLike = async (postId: string) => {
    if (!token) return;
    await apiFetch(`/api/community/posts/${postId}/like`, {
      method: 'POST',
      token,
    });
    await loadPosts();
  };

  const handleVote = async (optionId: string) => {
    if (!token) return;
    await apiFetch(`/api/community/polls/${optionId}/vote`, {
      method: 'POST',
      token,
    });
    await loadPosts();
  };

  const handleAddComment = async (postId: string) => {
    const text = commentInputs[postId]?.trim();
    if (!token || !text) return;
    await apiFetch(`/api/community/posts/${postId}/comments`, {
      method: 'POST',
      token,
      body: JSON.stringify({ content: text }),
    });
    setCommentInputs((prev) => ({ ...prev, [postId]: '' }));
    await loadPosts();
  };

  const handleSavePostEdit = async () => {
    if (!token || !editingPost || !editingPost.content.trim()) return;
    await apiFetch(`/api/community/posts/${editingPost.id}`, {
      method: 'PATCH',
      token,
      body: JSON.stringify({
        content: editingPost.content.trim(),
        category: editingPost.category,
      }),
    });
    setEditingPost(null);
    await loadPosts();
  };

  const handleDeletePost = async (postId: string) => {
    if (!token || !window.confirm('Delete this post?')) return;
    await apiFetch(`/api/community/posts/${postId}`, {
      method: 'DELETE',
      token,
    });
    await loadPosts();
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Forum &amp; Notices</h1>
        <p className="text-sm text-slate-500">
          Discussions, society notices, polls &amp; resident updates
        </p>
      </div>

      {/* Composer */}
      <form
        onSubmit={handleCreatePost}
        className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex flex-wrap gap-2">
          {(['FORUM', 'MARKETPLACE', 'POLL'] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                category === cat
                  ? 'bg-emerald-600 text-white'
                  : 'bg-slate-100 text-slate-600'
              }`}
            >
              {cat}
            </button>
          ))}
          {isAdmin && (
            <button
              type="button"
              onClick={() => setCategory('NOTICE')}
              className={`rounded-full px-3 py-1 text-xs font-semibold ${
                category === 'NOTICE'
                  ? 'bg-rose-600 text-white'
                  : 'bg-rose-50 text-rose-700'
              }`}
            >
              Official Notice
            </button>
          )}
        </div>

        <textarea
          rows={2}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder="Share something with Navjivan Flats..."
          required
          className="w-full rounded-xl border border-slate-200 p-3 text-sm focus:border-emerald-500 focus:outline-none"
        />

        {category === 'POLL' && (
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-emerald-600" />
            <input
              type="text"
              value={pollOptionsText}
              onChange={(e) => setPollOptionsText(e.target.value)}
              placeholder="Poll options separated by comma (e.g. Yes, No)"
              required
              className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="submit"
            className="rounded-xl bg-emerald-600 px-5 py-2 text-sm font-semibold text-white hover:bg-emerald-700"
          >
            Publish
          </button>
        </div>
      </form>

      {/* Filters */}
      <div className="flex flex-wrap gap-2">
        {FILTER_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => setFilter(chip)}
            className={`rounded-full border px-3.5 py-1.5 text-xs font-semibold ${
              filter === chip
                ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                : 'border-slate-200 bg-white text-slate-600'
            }`}
          >
            {chip}
          </button>
        ))}
      </div>

      {/* Feed */}
      <div className="space-y-4">
        {posts.map((post) => {
          const totalVotes = post.pollOptions.reduce(
            (s, o) => s + o.votesCount,
            0,
          );
          const canModify = isAdmin || post.author.id === user?.id;
          return (
            <article
              key={post.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
                    {post.author.name}
                    {post.isPinned && (
                      <Pin className="h-3.5 w-3.5 text-rose-600" />
                    )}
                  </div>
                  <div className="text-xs text-slate-500">
                    {post.flat ? `${post.flat.flatNumber} • ` : ''}
                    {new Date(post.createdAt).toLocaleDateString('en-IN', {
                      day: '2-digit',
                      month: 'short',
                    })}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700">
                    {post.category}
                  </span>
                  {canModify && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingPost({
                            id: post.id,
                            content: post.content,
                            category: post.category,
                          })
                        }
                        className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 hover:text-emerald-700"
                        title="Edit Post"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePost(post.id)}
                        className="rounded-lg p-1 text-rose-500 hover:bg-rose-50"
                        title="Delete Post"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {editingPost?.id === post.id ? (
                <div className="mt-3 space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/40 p-3">
                  <textarea
                    rows={3}
                    value={editingPost.content}
                    onChange={(e) =>
                      setEditingPost({ ...editingPost, content: e.target.value })
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white p-2 text-sm"
                  />
                  <div className="flex justify-end gap-1.5">
                    <button
                      type="button"
                      onClick={handleSavePostEdit}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-3 py-1 text-xs font-semibold text-white"
                    >
                      <Check className="h-3.5 w-3.5" /> Save
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingPost(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1 text-xs text-slate-600"
                    >
                      <X className="h-3.5 w-3.5" /> Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <p className="mt-3 whitespace-pre-line text-sm text-slate-800">
                  {post.content}
                </p>
              )}

              {post.pollOptions.length > 0 && (
                <div className="mt-3 space-y-2">
                  {post.pollOptions.map((opt) => {
                    const pct =
                      totalVotes > 0
                        ? Math.round((opt.votesCount / totalVotes) * 100)
                        : 0;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => handleVote(opt.id)}
                        className={`relative w-full overflow-hidden rounded-xl border px-3.5 py-2 text-left text-xs font-semibold ${
                          opt.votedByMe
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span>{opt.label}</span>
                          <span>
                            {pct}% ({opt.votesCount})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-4 flex items-center gap-5 border-t border-slate-100 pt-3 text-xs text-slate-600">
                <button
                  type="button"
                  onClick={() => handleToggleLike(post.id)}
                  className={`inline-flex items-center gap-1.5 font-semibold ${
                    post.likedByMe ? 'text-rose-600' : 'text-slate-600'
                  }`}
                >
                  <Heart className="h-4 w-4" /> {post.likesCount}
                </button>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle className="h-4 w-4" /> {post.comments.length}
                </span>
              </div>

              {post.comments.length > 0 && (
                <div className="mt-3 space-y-1.5 rounded-xl bg-slate-50 p-3 text-xs">
                  {post.comments.map((c) => (
                    <div key={c.id}>
                      <span className="font-bold text-slate-800">
                        {c.user.name}:{' '}
                      </span>
                      <span className="text-slate-700">{c.content}</span>
                    </div>
                  ))}
                </div>
              )}

              <div className="mt-3 flex gap-2">
                <input
                  type="text"
                  value={commentInputs[post.id] || ''}
                  onChange={(e) =>
                    setCommentInputs((prev) => ({
                      ...prev,
                      [post.id]: e.target.value,
                    }))
                  }
                  placeholder="Say something..."
                  className="flex-1 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => handleAddComment(post.id)}
                  className="rounded-full bg-slate-800 p-2 text-white hover:bg-slate-900"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>
            </article>
          );
        })}
        {posts.length === 0 && (
          <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
            No posts yet. Start a discussion or post a notice!
          </div>
        )}
      </div>
    </div>
  );
}
