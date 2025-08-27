
"use client";

import { useState, type FormEvent, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Send, Loader2 } from "lucide-react";

interface ChatbotInterfaceProps {
  onSearch: (query: string) => Promise<void>;
  isLoading: boolean;
  initialQuery?: string;
}

export function ChatbotInterface({ onSearch, isLoading, initialQuery }: ChatbotInterfaceProps) {
  const [query, setQuery] = useState(initialQuery || "");

  useEffect(() => {
    if (initialQuery) {
        setQuery(initialQuery);
    }
  }, [initialQuery]);

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (query.trim()) {
      onSearch(query.trim());
    }
  };

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <Input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Sample prompt: 'Show me villas for 2 people in April for 7 days'"
        className="flex-grow text-base"
        aria-label="Accommodation search query"
      />
      <Button type="submit" disabled={isLoading || !query.trim()} className="min-w-[100px]">
        {isLoading ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <>
            <Send className="mr-2 h-4 w-4" /> Search
          </>
        )}
      </Button>
    </form>
  );
}
