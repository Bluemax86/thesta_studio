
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
import { Button } from "@/components/ui/button"; // For styling AlertDialogAction if needed
import { cn } from "@/lib/utils";


interface DeleteAccommodationDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  accommodationName: string;
  onConfirmDelete: () => void;
}

export function DeleteAccommodationDialog({
  isOpen,
  onOpenChange,
  accommodationName,
  onConfirmDelete,
}: DeleteAccommodationDialogProps) {
  const [confirmationText, setConfirmationText] = useState("");
  const [isDeleteDisabled, setIsDeleteDisabled] = useState(true);

  const confirmationKeyword = "delete";

  useEffect(() => {
    if (isOpen) {
      // Reset on open
      setConfirmationText("");
      setIsDeleteDisabled(true);
    }
  }, [isOpen]);

  useEffect(() => {
    setIsDeleteDisabled(confirmationText.toLowerCase() !== confirmationKeyword.toLowerCase());
  }, [confirmationText, confirmationKeyword]);

  const handleConfirm = () => {
    if (confirmationText.toLowerCase() === confirmationKeyword.toLowerCase()) {
      onConfirmDelete();
      onOpenChange(false); // Close dialog after confirming
    }
  };

  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setConfirmationText(""); // Reset on close
      setIsDeleteDisabled(true);
    }
    onOpenChange(open);
  };


  return (
    <AlertDialog open={isOpen} onOpenChange={handleOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirm Deletion</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete the accommodation named "{accommodationName}"? This action will also remove all its associated availability data and cannot be undone.
            <br />
            To confirm, please type "<strong>{confirmationKeyword}</strong>" in the box below.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="py-2">
          <Label htmlFor="delete-confirmation-input" className="sr-only">
            Type "{confirmationKeyword}" to confirm
          </Label>
          <Input
            id="delete-confirmation-input"
            value={confirmationText}
            onChange={(e) => setConfirmationText(e.target.value)}
            placeholder={`Type "${confirmationKeyword}" here`}
            className="mt-1"
            autoFocus
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => handleOpenChange(false)}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={handleConfirm}
            disabled={isDeleteDisabled}
            className={cn(isDeleteDisabled && "bg-destructive/50 cursor-not-allowed")}
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
