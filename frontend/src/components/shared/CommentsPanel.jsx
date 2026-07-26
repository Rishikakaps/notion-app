import React, { useState, useEffect } from 'react';
import { X, MessageSquare, Trash2, Send } from 'lucide-react';
import api from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';

// Format relative time like "5m ago", "Today at 3:42 PM"
const formatTime = (iso) => {
  const date = new Date(iso);
  const now = new Date();
  const diffMin = Math.floor((now - date) / 60000);
  const timeStr = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  if (date.toDateString() === now.toDateString()) return `Today at ${timeStr}`;
  return `${date.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${timeStr}`;
};

const CommentsPanel = ({ pageId, onClose }) => {
  const { user } = useAuth();
  const { showToast } = useToast();
  const [comments, setComments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [newComment, setNewComment] = useState('');
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    if (!pageId) return;
    setLoading(true);
    api.get(`/pages/${pageId}/comments`)
      .then(res => setComments(res.data.data || []))
      .catch(() => showToast('Failed to load comments', 'error'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pageId]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const content = newComment.trim();
    if (!content || posting) return;

    setPosting(true);
    try {
      const res = await api.post(`/pages/${pageId}/comments`, { content });
      setComments(prev => [...prev, res.data.data]);
      setNewComment('');
    } catch (e) {
      showToast(e.response?.data?.error || 'Failed to add comment', 'error');
    } finally {
      setPosting(false);
    }
  };

  const handleDelete = async (commentId) => {
    const prev = comments;
    setComments(c => c.filter(x => x.id !== commentId)); // optimistic
    try {
      await api.delete(`/pages/${pageId}/comments/${commentId}`);
    } catch (e) {
      setComments(prev); // revert on failure
      showToast(e.response?.data?.error || 'Failed to delete comment', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/30 backdrop-blur-sm" onClick={onClose}>
      <div className="bg-white dark:bg-gray-900 rounded-xl shadow-2xl w-[400px] max-w-full mx-4 h-[520px] flex flex-col overflow-hidden"
        onClick={e => e.stopPropagation()}>

        <div className="flex items-center justify-between px-4 py-3 border-b border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex items-center gap-2 text-gray-700 dark:text-gray-300">
            <MessageSquare size={15} />
            <span className="font-medium text-sm">Comments</span>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 dark:hover:text-gray-300">
            <X size={15} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-3">
          {loading ? (
            <div className="flex items-center justify-center py-10">
              <div className="h-4 w-4 border-2 border-blue-400 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : comments.length === 0 ? (
            <div className="text-center py-10">
              <MessageSquare size={22} className="mx-auto text-gray-200 dark:text-gray-700 mb-2" />
              <p className="text-sm text-gray-400">No comments yet</p>
            </div>
          ) : (
            <div className="space-y-4">
              {comments.map(comment => (
                <div key={comment.id} className="flex items-start gap-2 group">
                  <div className="shrink-0 h-7 w-7 flex items-center justify-center rounded-full bg-blue-50 dark:bg-blue-900/30 text-blue-500 text-xs font-medium">
                    {comment.username ? comment.username[0].toUpperCase() : '?'}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="text-xs font-medium text-gray-700 dark:text-gray-300">{comment.username || 'Unknown'}</span>
                      <span className="text-[11px] text-gray-400">{formatTime(comment.created_at)}</span>
                    </div>
                    <p className="text-sm text-gray-700 dark:text-gray-300 mt-0.5 break-words whitespace-pre-wrap">{comment.content}</p>
                  </div>
                  {comment.user_id === user?.id && (
                    <button onClick={() => handleDelete(comment.id)} title="Delete comment"
                      className="opacity-0 group-hover:opacity-100 shrink-0 text-gray-300 hover:text-red-400 transition-opacity">
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <form onSubmit={handleSubmit} className="px-4 py-3 border-t border-gray-100 dark:border-gray-800 shrink-0">
          <div className="flex items-end gap-2">
            <textarea
              value={newComment}
              onChange={e => setNewComment(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); handleSubmit(e); }
              }}
              placeholder="Add a comment..."
              rows={1}
              disabled={posting}
              className="flex-1 resize-none text-sm bg-gray-50 dark:bg-gray-800 rounded-lg px-3 py-2 outline-none border border-transparent focus:border-blue-300 text-gray-700 dark:text-gray-300 placeholder-gray-400 disabled:opacity-50"
            />
            <button type="submit" disabled={!newComment.trim() || posting}
              className="shrink-0 p-2 rounded-lg bg-blue-500 text-white hover:bg-blue-600 disabled:opacity-40 disabled:cursor-not-allowed transition-colors">
              <Send size={14} />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default CommentsPanel;
