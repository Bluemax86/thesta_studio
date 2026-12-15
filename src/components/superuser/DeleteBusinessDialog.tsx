
"use client";

import { useState, useEffect } from "react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { buttonVariants } from "@/components/ui/button";

interface DeleteBusinessDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  businessName: string;
  onConfirmDelete: () => void;
}

export function DeleteBusinessDialog({
  isOpen,
  onOpenChange,
  businessName,
  onConfirmDelete,
}: DeleteBusinessDialogProps) {
  const [confirmationText, setConfirmationText] = useState("");
  const isDeleteDisabled = confirmationText.toLowerCase() !== "delete";

  useEffect(() => {
    if (!isOpen) {
      setConfirmationText("");
    }
  }, [isOpen]);

  const handleConfirm = () => {
    if (!isDeleteDisabled) {
      onConfirmDelete();
    }
  };

  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the business "<strong>{businessName}</strong>" and all of its data, including images in storage.
            <br />
            To confirm, please type "<strong>delete</strong>" in the box below.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="py-2">
          <Label htmlFor="delete-confirmation-input" className="sr-only">
            Type "delete" to confirm
          </Label>
          <Input
            id="delete-confirmation-input"
            value={confirmationText}
            onChange={(e) => setConfirmationText(e.target.value)}
            placeholder='Type "delete" here'
            className="mt-1"
            autoFocus
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={isDeleteDisabled}
            className={cn(buttonVariants({ variant: "destructive" }), isDeleteDisabled && "bg-destructive/50 cursor-not-allowed")}
          >
            Delete Business
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
