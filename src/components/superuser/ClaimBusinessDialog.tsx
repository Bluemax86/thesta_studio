
"use client";

import { useState, useEffect } from "react";
import type { Business, UserProfile, ClaimRequest } from "@/lib/types";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { Loader2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";

interface ClaimBusinessDialogProps {
  isOpen: boolean;
  onOpenChange: (isOpen: boolean) => void;
  onConfirmClaim: (businessId: string, adminUid: string) => void;
  business: Business;
  adminUsers: UserProfile[];
  claimRequest?: ClaimRequest | null;
}

export function ClaimBusinessDialog({
  isOpen,
  onOpenChange,
  onConfirmClaim,
  business,
  adminUsers,
  claimRequest,
}: ClaimBusinessDialogProps) {
  const [selectedAdminId, setSelectedAdminId] = useState<string>("");
  const [isClaiming, setIsClaiming] = useState(false);
  const { toast } = useToast();

  useEffect(() => {
    if (isOpen && claimRequest?.userId) {
        // Pre-select the admin who requested the claim, if they exist in the adminUsers list
        if (adminUsers.some(admin => admin.uid === claimRequest?.userId)) {
            setSelectedAdminId(claimRequest.userId);
        }
    } else if (!isOpen) {
        setSelectedAdminId(""); // Reset on close
    }
  }, [isOpen, claimRequest, adminUsers]);

  const handleConfirm = async () => {
    if (!selectedAdminId) {
      toast({ title: "No Admin Selected", description: "Please select an admin to assign the business to.", variant: "destructive" });
      return;
    }
    setIsClaiming(true);
    await onConfirmClaim(business.id, selectedAdminId);
    setIsClaiming(false);
  };
  
  const handleOpenChange = (open: boolean) => {
    if (!open) {
      setSelectedAdminId("");
    }
    onOpenChange(open);
  }

  const requestedByText = claimRequest 
    ? `Requested by: ${claimRequest.userEmail}`
    : "No admin has requested this business yet.";

  return (
    <Dialog open={isOpen} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Assign Business: {business.name}</DialogTitle>
          <DialogDescription>
            {requestedByText} Assign this business to an administrator to make them the new owner.
          </DialogDescription>
        </DialogHeader>
        <div className="py-4 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="admin-select">Assign to Admin</Label>
            <Select onValueChange={setSelectedAdminId} value={selectedAdminId}>
                <SelectTrigger id="admin-select" className="w-full">
                    <SelectValue placeholder="Select an admin user..." />
                </SelectTrigger>
                <SelectContent>
                    {adminUsers.map((admin) => (
                        <SelectItem key={admin.uid} value={admin.uid}>
                            {admin.fullName} ({admin.email})
                        </SelectItem>
                    ))}
                </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="outline" disabled={isClaiming}>
              Cancel
            </Button>
          </DialogClose>
          <Button onClick={handleConfirm} disabled={!selectedAdminId || isClaiming}>
            {isClaiming && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Confirm Assignment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
