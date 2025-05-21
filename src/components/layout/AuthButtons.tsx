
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
import { LogIn, UserPlus, User, LogOut, Settings, ShieldCheck } from "lucide-react";
import { LoginForm } from "@/components/auth/LoginForm";
import { SignupForm } from "@/components/auth/SignupForm";
import { useEffect, useState } from "react";
import { onAuthStateChanged, signOut, type User as FirebaseUser } from "firebase/auth";
import { auth, db } from "@/lib/firebase";
import { doc, getDoc } from "firebase/firestore";
import type { UserProfile } from "@/lib/types"; // Using correct import for UserProfile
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


export function AuthButtons() {
  const [currentUser, setCurrentUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [isLoadingAuth, setIsLoadingAuth] = useState(true);
  const { toast } = useToast();
  const router = useRouter();

  // State for dialogs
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
            // This case should ideally not happen if profile is created on signup
            // but good to handle.
            setUserProfile(null);
            console.warn("User profile not found in Firestore for UID:", user.uid);
          }
        } catch (error) {
          console.error("Error fetching user profile:", error);
          setUserProfile(null);
          toast({ title: "Error", description: "Could not fetch user profile.", variant: "destructive" });
        }
      } else {
        setCurrentUser(null);
        setUserProfile(null);
      }
      setIsLoadingAuth(false);
    });
    return () => unsubscribe();
  }, [toast]);

  const handleLogout = async () => {
    try {
      await signOut(auth);
      toast({
        title: "Logged Out",
        description: "You have been successfully logged out.",
      });
      router.push('/'); // Redirect to home page after logout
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


  if (isLoadingAuth) {
    return (
      <div className="flex items-center gap-2">
        <Button variant="ghost" disabled>Loading...</Button>
      </div>
    );
  }

  if (currentUser && userProfile) {
    return (
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" className="relative h-10 w-10 rounded-full">
            <Avatar className="h-9 w-9">
              {/* Add AvatarImage if you store profile picture URLs */}
              {/* <AvatarImage src={userProfile.photoURL || undefined} alt={userProfile.fullName || "User"} /> */}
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
          <DropdownMenuItem asChild>
            <Link href="/profile" className="flex items-center cursor-pointer"> {/* Assuming a /profile page */}
              <User className="mr-2 h-4 w-4" />
              My Profile
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
             <Link href="/settings" className="flex items-center cursor-pointer"> {/* Assuming a /settings page */}
               <Settings className="mr-2 h-4 w-4" />
               Settings
             </Link>
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onClick={handleLogout} className="cursor-pointer text-destructive focus:text-destructive focus:bg-destructive/10">
            <LogOut className="mr-2 h-4 w-4" />
            Log out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }

  return (
    <div className="flex items-center gap-2">
      <Dialog open={loginDialogOpen} onOpenChange={setLoginDialogOpen}>
        <DialogTrigger asChild>
          <Button variant="ghost">
            <LogIn className="mr-2 h-4 w-4" /> Login
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Login</DialogTitle>
            <DialogDescription>
              Access your account to manage your bookings.
            </DialogDescription>
          </DialogHeader>
          <LoginForm onLoginSuccess={() => setLoginDialogOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={signupDialogOpen} onOpenChange={setSignupDialogOpen}>
        <DialogTrigger asChild>
          <Button>
            <UserPlus className="mr-2 h-4 w-4" /> Sign Up
          </Button>
        </DialogTrigger>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Sign Up</DialogTitle>
            <DialogDescription>
              Create an account to start booking your eco-friendly stay.
            </DialogDescription>
          </DialogHeader>
          {/* Assuming SignupForm can also call a success handler to close dialog */}
          <SignupForm /> 
        </DialogContent>
      </Dialog>
    </div>
  );
}
