
"use client";

import { Share2, Copy } from "lucide-react";
import { Button, type ButtonProps } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";

interface ShareButtonProps extends Omit<ButtonProps, 'onClick'> {
  title: string;
  text: string;
  url: string;
}

export function ShareButton({ title, text, url, className, ...props }: ShareButtonProps) {
  const { toast } = useToast();
  const isWebShareSupported = typeof navigator !== 'undefined' && !!navigator.share;

  const handleShare = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation(); // Prevent card/list item click-through

    if (isWebShareSupported) {
      try {
        await navigator.share({
          title,
          text,
          url,
        });
      } catch (error) {
        // This can happen if the user cancels the share dialog.
        // We don't want to show an error toast in that case.
        if (error instanceof DOMException && error.name === 'AbortError') {
          console.log('Share was cancelled by the user.');
        } else {
            console.error('Error sharing:', error);
            toast({
                title: "Share Failed",
                description: "Could not open the share dialog.",
                variant: "destructive",
            });
        }
      }
    } else {
      // Fallback for browsers that don't support Web Share API
      try {
        await navigator.clipboard.writeText(url);
        toast({
          title: "Link Copied!",
          description: "The link has been copied to your clipboard.",
        });
      } catch (error) {
        console.error('Failed to copy link:', error);
        toast({
          title: "Copy Failed",
          description: "Could not copy the link to your clipboard.",
          variant: "destructive",
        });
      }
    }
  };

  return (
    <Button
      onClick={handleShare}
      className={cn("flex items-center gap-2", className)}
      {...props}
    >
      {isWebShareSupported ? (
        <Share2 className="h-4 w-4" />
      ) : (
        <Copy className="h-4 w-4" />
      )}
      <span className="sr-only">
        {isWebShareSupported ? 'Share' : 'Copy link'}
      </span>
    </Button>
  );
}
