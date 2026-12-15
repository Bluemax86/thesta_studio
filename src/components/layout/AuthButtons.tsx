
"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { LogIn, UserPlus, User, LogOut, Settings, ShieldCheck, Building, UserCog } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { SignupForm } from "@/components/auth/SignupForm";
import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User as FirebaseUser } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import type { UserProfile } from "@/lib/types";
import { useToast } from "@/hooks/use-toast";
import Link from "next/link";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { useRouter } from "next/navigation";
import { SheetClose } from "@/components/ui/sheet";
import { Skeleton } from "../ui/skeleton";


interface AuthButtonsProps {
  isMobile?: boolean;
  onNavigate?: () => void;
}

export function AuthButtons({ isMobile = false, onNavigate }: AuthButtonsProps) {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const { toast } = useToast();
  const router = useRouter();

  const [loginDialogOpen, setLoginDialogOpen] = useState(false);
  const [signupDialogOpen, setSignupDialogOpen] = useState(false);

  useEffect(() => {
    setIsLoadingAuth(true);
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        setCurrentUser(user);
        try {
          const profileDocRef = doc(db, 'profiles', user.uid);
          const profileDocSnap = await getDoc(profileDocRef);
          if (profileDocSnap.exists()) {
            setUserProfile(profileDocSnap.data() as UserProfile);
          } else {
            setUserProfile(null);
            console.warn("User profile not found in Firestore for UID:", user.uid);
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
          setUserProfile(null);
        }
      } else {
        setCurrentUser(null);
        setUserProfile(null);
      }
      setIsLoadingAuth(false);
    });
    return () => unsubscribe();
  }, []);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast({
        title: "Logged Out",
        description: "You have been successfully logged out.",
      });
      onNavigate?.();
      router.push('/'); 
    } catch (error) {
      console.error("Logout error:", error);
      toast({
        title: "Logout Failed",
        description: "Could not log you out. Please try again.",
        variant: "destructive",
      });
    }
  };

  const getInitials = (name: string | null | undefined) => {
    if (!name) return "?";
    const names = name.split(' ');
    let initials = names[0].substring(0, 1).toUpperCase();
    if (names.length > 1) {
      initials += names[names.length - 1].substring(0, 1).toUpperCase();
    }
    return initials;
  };
  
  const handleLoginSuccess = () => {
    setLoginDialogOpen(false);
    onNavigate?.();
  }

  const MenuLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
    <SheetClose asChild>
      <Link href={href} onClick={onNavigate} className="flex items-center gap-3 rounded-md px-3 py-2 text-base font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
        {children}
      </Link>
    </SheetClose>
  );


  if (isLoadingAuth) {
    if (isMobile) {
        return (
            <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
            </div>
        )
    }
    return (
      <div className="flex items-center gap-2">
        <Skeleton className="h-10 w-24" />
        <Skeleton className="h-10 w-24" />
      </div>
    );
  }

  if (currentUser && userProfile) {
    if (isMobile) {
        return (
            <>
                <p className="px-3 text-sm font-medium text-muted-foreground">{userProfile.fullName}</p>
                {userProfile.role === 'admin' && (
                    <MenuLink href="/admin/dashboard"><ShieldCheck className="h-5 w-5" />Admin Dashboard</MenuLink>
                )}
                {userProfile.role === 'superuser' && (
                    <MenuLink href="/superuser/dashboard"><UserCog className="h-5 w-5" />Dashboard</MenuLink>
                )}
                 {userProfile.role === 'superuser' && (
                    <MenuLink href="/settings"><Settings className="h-5 w-5" />Settings</MenuLink>
                )}
                <SheetClose asChild>
                    <button onClick={handleLogout} className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-base font-medium text-destructive transition-colors hover:bg-destructive/10">
                        <LogOut className="h-5 w-5" />
                        Log out
                    </button>
                </SheetClose>
            </>
        )
    }
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="relative h-10 w-10 rounded-full">
            <Avatar className="h-9 w-9">
              <AvatarFallback>{getInitials(userProfile.fullName)}</AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="w-56" align="end" forceMount>
          <DropdownMenuLabel className="font-normal">
            <div className="flex flex-col space-y-1">
              <p className="text-sm font-medium leading-none">{userProfile.fullName}</p>
              <p className="text-xs leading-none text-muted-foreground">
                {currentUser.email}
              </p>
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {userProfile.role === 'admin' && (
            <DropdownMenuItem asChild>
              <Link href="/admin/dashboard" className="flex items-center cursor-pointer">
                <ShieldCheck className="mr-2 h-4 w-4" />
                Admin Dashboard
              </Link>
            </DropdownMenuItem>
          )}
          {userProfile.role === 'superuser' && (
            <DropdownMenuItem asChild>
              <Link href="/superuser/dashboard" className="flex items-center cursor-pointer">
                <UserCog className="mr-2 h-4 w-4" />
                Superuser Dashboard
              </Link>
            </DropdownMenuItem>
          )}
          {userProfile.role === 'superuser' && (
            <DropdownMenuItem asChild>
              <Link href="/settings" className="flex items-center cursor-pointer">
                <Settings className="mr-2 h-4 w-4" />
                Settings
              </Link>
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10">
            <LogOut className="mr-2 h-4 w-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  // --- Logged Out State ---
  if (isMobile) {
    return (
        <>
            <Dialog open={loginDialogOpen} onOpenChange={setLoginDialogOpen}>
                <DialogTrigger asChild>
                    <button className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-base font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
                        <LogIn className="h-5 w-5" />
                        Login
                    </button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader><DialogTitle>Login</DialogTitle><DialogDescription>Access your account to manage your business listings.</DialogDescription></DialogHeader>
                    <LoginForm onLoginSuccess={handleLoginSuccess} />
                </DialogContent>
            </Dialog>

            <Dialog open={signupDialogOpen} onOpenChange={setSignupDialogOpen}>
                 <DialogTrigger asChild>
                    <button className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-base font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground">
                        <UserPlus className="h-5 w-5" />
                        Sign Up
                    </button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader><DialogTitle>Sign Up</DialogTitle><DialogDescription>Create an account to list and manage your island business.</DialogDescription></DialogHeader>
                    <SignupForm /> 
                </DialogContent>
            </Dialog>
        </>
    )
  }

  return (
    <div className="flex items-center gap-2">
      <Dialog open={loginDialogOpen} onOpenChange={setLoginDialogOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost" className="p-2 sm:px-4">
            <LogIn className="h-5 w-5 sm:mr-2" />
            <span className="hidden sm:inline">Login</span>
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Login</DialogTitle>
            <DialogDescription>
              Access your account to manage your business listings.
            </DialogDescription>
          </DialogHeader>
          <LoginForm onLoginSuccess={() => setLoginDialogOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={signupDialogOpen} onOpenChange={setSignupDialogOpen}>
        <DialogTrigger asChild>
          <Button className="p-2 sm:px-4">
            <UserPlus className="h-5 w-5 sm:mr-2" />
            <span className="hidden sm:inline">Sign Up</span>
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Sign Up</DialogTitle>
            <DialogDescription>
              Create an account to list and manage your island business.
            </DialogDescription>
          </DialogHeader>
          <SignupForm /> 
        </DialogContent>
      </Dialog>
    </div>
  );
}
