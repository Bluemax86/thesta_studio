import { Palmtree } from "lucide-react";
import Link from "next/link";
import { AuthButtons } from "./AuthButtons";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <Palmtree className="h-7 w-7 text-accent" />
          <span>Thesta</span>
        </Link>
        <div className="flex items-center gap-4">
           <Link href="/booking" className="text-sm font-medium text-muted-foreground transition-colors hover:text-primary">
            Book a Stay
          </Link>
          <AuthButtons />
        </div>
      </div>
    </header>
  );
}
