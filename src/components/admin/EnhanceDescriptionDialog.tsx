
"use client";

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
import { Separator } from "@/components/ui/separator";

interface EnhanceDescriptionDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  originalDescription: string;
  enhancedDescription: string;
  onAccept: (newDescription: string) => void;
}

export function EnhanceDescriptionDialog({
  isOpen,
  onOpenChange,
  originalDescription,
  enhancedDescription,
  onAccept,
}: EnhanceDescriptionDialogProps) {

  const handleAccept = () => {
    onAccept(enhancedDescription);
    onOpenChange(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>Enhance Description</DialogTitle>
          <DialogDescription>
            Review the AI-enhanced description. You can accept the new version or cancel to keep the original.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 py-4 max-h-[60vh] overflow-y-auto">
            <div className="space-y-2">
                <h3 className="font-semibold text-center">Original Version</h3>
                <div className="p-3 border rounded-md bg-muted/30 h-full min-h-[150px]">
                    <p className="text-sm text-muted-foreground whitespace-pre-wrap">{originalDescription || "No original description."}</p>
                </div>
            </div>
            <div className="space-y-2">
                <h3 className="font-semibold text-center">Enhanced Version</h3>
                <div className="p-3 border rounded-md border-primary/50 bg-primary/5 h-full min-h-[150px]">
                    <p className="text-sm whitespace-pre-wrap">{enhancedDescription}</p>
                </div>
            </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline">
              Cancel
            </Button>
          </DialogClose>
          <Button type="button" onClick={handleAccept}>
            Accept Enhanced Version
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
