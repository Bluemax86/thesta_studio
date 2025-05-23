
"use client";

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
import { Button } from "@/components/ui/button"; // For styling AlertDialogAction if needed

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
  return (
    <AlertDialog open={isOpen} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Confirm Deletion</AlertDialogTitle>
          <AlertDialogDescription>
            Are you sure you want to delete the accommodation named "{accommodationName}"? This action will also remove all its associated availability data and cannot be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => onOpenChange(false)}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            onClick={() => {
              onConfirmDelete();
              onOpenChange(false); // Close dialog after confirming
            }}
            // className={buttonVariants({ variant: "destructive" })} // Use this if you want ShadCN destructive button styling
          >
            Delete
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
