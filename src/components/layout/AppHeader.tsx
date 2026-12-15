"use client";

import { Palmtree, Menu, MessageSquare } from "lucide-react";
import Link from "next/link";
import { AuthButtons } from "./AuthButtons";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger, SheetClose } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useIsMobile } from "@/hooks/use-mobile";
import { CommentDialog } from "../misc/CommentDialog";

export function AppHeader() {
  const [isSheetOpen, setIsSheetOpen] = useState(false);
  const [isCommentDialogOpen, setIsCommentDialogOpen] = useState(false);
  const isMobile = useIsMobile();
  
  const handleCommentClick = () => {
    // Close mobile sheet if open before opening dialog
    if (isSheetOpen) setIsSheetOpen(false);
    setIsCommentDialogOpen(true);
  };

  return (
    <>
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <Palmtree className="h-7 w-7 text-accent" />
          <span className="hidden sm:inline-block">Thesta</span>
        </Link>
        
        {/* Desktop Navigation */}
        <div className="hidden md:flex items-center gap-4">
          <button onClick={handleCommentClick} className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">
            Comment
          </button>
          <AuthButtons />
        </div>

        {/* Mobile Navigation */}
        <div className="md:hidden">
          <Sheet open={isSheetOpen} onOpenChange={setIsSheetOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="h-6 w-6" />
                <span className="sr-only">Open menu</span>
              </Button>
            </SheetTrigger>
            <SheetContent side="right" className="w-[80vw]">
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2">
                    <Palmtree className="h-6 w-6 text-accent" />
                    <span>Thesta</span>
                </SheetTitle>
              </SheetHeader>
              <div className="flex flex-col space-y-4 pt-8">
                 <button onClick={handleCommentClick} className="flex items-center gap-3 rounded-md px-3 py-2 text-base font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
                    <MessageSquare className="h-5 w-5" />
                    Comment
                </button>
                <AuthButtons isMobile={isMobile} onNavigate={() => setIsSheetOpen(false)} />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
    <CommentDialog isOpen={isCommentDialogOpen} onOpenChange={setIsCommentDialogOpen} />
    </>
  );
}
