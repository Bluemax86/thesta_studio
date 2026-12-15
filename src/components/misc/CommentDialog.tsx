
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { getFunctions, httpsCallable } from 'firebase/functions';
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from "@/components/ui/dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2 } from "lucide-react";
import { auth, db } from "@/lib/firebase";

const formSchema = z.object({
  name: z.string().min(2, { message: "Name must be at least 2 characters." }),
  comment: z.string().min(10, { message: "Comment must be at least 10 characters." }),
});

type CommentFormValues = z.infer<typeof formSchema>;

interface CommentDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
}

export function CommentDialog({ isOpen, onOpenChange }: CommentDialogProps) {
  const { toast } = useToast();
  const [isSending, setIsSending] = useState(false);

  const form = useForm<CommentFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      comment: "",
    },
  });

  async function onSubmit(values: CommentFormValues) {
    setIsSending(true);
    try {
      const functions = getFunctions(auth.app);
      const sendCommentEmail = httpsCallable(functions, 'sendCommentEmail');
      await sendCommentEmail(values);

      toast({
        title: "Comment Sent!",
        description: "Thank you for your feedback.",
      });
      form.reset();
      onOpenChange(false);
    } catch (error) {
      console.error("Error sending comment:", error);
      const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
      toast({
        title: "Submission Failed",
        description: `Could not send your comment. ${errorMessage}`,
        variant: "destructive",
      });
    } finally {
      setIsSending(false);
    }
  }
  
  const handleDialogClose = (open: boolean) => {
    if (!open) {
      form.reset();
    }
    onOpenChange(open);
  }

  return (
    <Dialog open={isOpen} onOpenChange={handleDialogClose}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <DialogTitle>Leave a Comment</DialogTitle>
          <DialogDescription>
            Leave a comment or a question.
            <br />
            Your feedback will be sent directly to the site administrator.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4 pt-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Your Name</FormLabel>
                  <FormControl>
                    <Input placeholder="John Doe" {...field} disabled={isSending} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="comment"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Comment</FormLabel>
                  <FormControl>
                    <Textarea placeholder="Tell us what you think..." {...field} disabled={isSending} rows={5} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <DialogClose asChild>
                <Button type="button" variant="secondary" disabled={isSending}>
                  Cancel
                </Button>
              </DialogClose>
              <Button type="submit" disabled={isSending}>
                {isSending && <Loader2 className="animate-spin mr-2" />}
                {isSending ? "Sending..." : "Send Comment"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}
