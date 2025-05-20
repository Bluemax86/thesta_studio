import { PalmTree } from "lucide-react";
import Link from "next/link";
import { AuthButtons } from "./AuthButtons";

export function AppHeader() {
  return (
    <header className="sticky top-0 z-40 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        <Link href="/" className="flex items-center gap-2 text-lg font-semibold">
          <PalmTree className="h-7 w-7 text-accent" />
          <span>EcoResort Booker</span>
        </Link>
        <AuthButtons />
      </div>
    </header>
  );
}
