"use client";

/**
 * Discussion post composer — title + rich text content + category selector
 */

import { useState } from "react";
import { Send } from "lucide-react";
import { TiptapEditor } from "@/components/editor/tiptap-editor";
import { DISCUSSION_CATEGORIES } from "./discussion-categories";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Toggle } from "@/components/ui/toggle";

interface DiscussionComposerProps {
  onSubmit: (data: { title: string; content: string; category: string }) => void;
  isSubmitting?: boolean;
}

export function DiscussionComposer({ onSubmit, isSubmitting }: DiscussionComposerProps) {
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [category, setCategory] = useState("programming");
  const [expanded, setExpanded] = useState(false);

  const handleSubmit = () => {
    if (!title.trim() || !content.trim()) return;
    onSubmit({ title: title.trim(), content, category });
    setTitle("");
    setContent("");
    setCategory("programming");
    setExpanded(false);
  };

  return (
    <div className="bg-card rounded-2xl border border-border shadow-sm p-5 mb-6">
      <Input
        type="text"
        placeholder="Bắt đầu một cuộc thảo luận..."
        aria-label="Tiêu đề thảo luận"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onFocus={() => setExpanded(true)}
        className="h-auto border-0 bg-transparent px-0 py-0 text-sm font-medium text-foreground shadow-none placeholder:text-slate-500 focus-visible:ring-0 focus-visible:ring-offset-0"
      />

      {expanded && (
        <div className="mt-4 space-y-3">
          <TiptapEditor
            value={content}
            onChange={setContent}
            placeholder="Nội dung bài viết..."
            minHeight={120}
          />

          {/* Category selector */}
          <div className="flex flex-wrap gap-2">
            {DISCUSSION_CATEGORIES.map((cat) => (
              <Toggle
                key={cat.value}
                pressed={category === cat.value}
                onPressedChange={() => setCategory(cat.value)}
                className="h-auto min-w-0 rounded-full border border-border px-3 py-1.5 text-xs text-muted-foreground hover:border-primary-300 hover:bg-transparent hover:text-muted-foreground data-[state=on]:border-primary-500 data-[state=on]:bg-primary-500 data-[state=on]:text-white dark:hover:border-primary-500/30"
              >
                {cat.label}
              </Toggle>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setExpanded(false)} className="font-normal text-muted-foreground">
              Huỷ
            </Button>
            <Button
              onClick={handleSubmit}
              disabled={!title.trim() || !content.trim() || isSubmitting}
              className="gap-2"
            >
              <Send className="w-4 h-4" />
              {isSubmitting ? "Đang đăng..." : "Đăng bài"}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
