
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useEffect, useState } from "react";
import Image from "next/image";
import { doc, getDoc, setDoc, serverTimestamp } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { db, storage, auth } from "@/lib/firebase"; // Assuming auth is needed for currentUser
import type { Resort } from "@/lib/types";
import type { User as FirebaseUser } from "firebase/auth";

import { Button } from "@/components/ui/button";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/hooks/use-toast";
import { Loader2, UploadCloud } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const formSchema = z.object({
  name: z.string().min(3, { message: "Resort name must be at least 3 characters." }),
  tagline: z.string().optional(),
  numberOfUnits: z.coerce.number().int().min(1, { message: "Number of units must be at least 1." }),
  constructionDate: z.string().optional(), // Can be YYYY or YYYY-MM-DD
  // logoUrl is handled separately via file upload, not direct form field
});

type EditResortFormValues = z.infer<typeof formSchema>;

interface EditResortFormProps {
  currentUser: FirebaseUser | null;
}

export function EditResortForm({ currentUser }: EditResortFormProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [logoFileToUpload, setLogoFileToUpload] = useState<File | null>(null);
  const [currentLogoUrl, setCurrentLogoUrl] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const form = useForm<EditResortFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      tagline: "",
      numberOfUnits: 1,
      constructionDate: "",
    },
  });

  useEffect(() => {
    if (!currentUser) {
      setIsLoading(false);
      return;
    }

    const fetchResortData = async () => {
      setIsLoading(true);
      try {
        const resortDocRef = doc(db, "resorts", currentUser.uid);
        const resortDocSnap = await getDoc(resortDocRef);
        if (resortDocSnap.exists()) {
          const resortData = resortDocSnap.data() as Resort;
          form.reset({
            name: resortData.name || "",
            tagline: resortData.tagline || "",
            numberOfUnits: resortData.numberOfUnits || 1,
            constructionDate: resortData.constructionDate || "",
          });
          setCurrentLogoUrl(resortData.logoUrl || null);
          setLogoPreview(resortData.logoUrl || null);
        } else {
          // No existing resort data, form uses defaultValues
          console.log("No existing resort data found for this admin.");
        }
      } catch (error) {
        console.error("Error fetching resort data:", error);
        toast({ title: "Error", description: "Could not load resort data.", variant: "destructive" });
      } finally {
        setIsLoading(false);
      }
    };

    fetchResortData();
  }, [currentUser, form, toast]);

  const handleLogoFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) { // Max 2MB for logo
        toast({ title: "File Too Large", description: "Logo image must be less than 2MB.", variant: "destructive" });
        return;
      }
      if (!file.type.startsWith('image/')) {
        toast({ title: "Invalid File Type", description: "Please select an image file for the logo.", variant: "destructive" });
        return;
      }
      setLogoFileToUpload(file);
      setLogoPreview(URL.createObjectURL(file));
    }
  };

  async function onSubmit(values: EditResortFormValues) {
    if (!currentUser) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    let uploadedLogoUrl = currentLogoUrl; // Keep existing logo URL by default

    try {
      if (logoFileToUpload) {
        // If there's an old logo and a new one is being uploaded, delete the old one
        if (currentLogoUrl && currentLogoUrl.includes("firebasestorage.googleapis.com")) {
          try {
            const oldLogoRef = storageRef(storage, currentLogoUrl);
            await deleteObject(oldLogoRef);
            console.log("Old logo deleted successfully");
          } catch (deleteError: any) {
            // Ignore if old logo not found, log other errors
            if (deleteError.code !== 'storage/object-not-found') {
              console.warn("Could not delete old logo:", deleteError);
            }
          }
        }
        
        const logoPath = `resort_logos/${currentUser.uid}/logo.${logoFileToUpload.name.split('.').pop()}`;
        const logoUploadRef = storageRef(storage, logoPath);
        await uploadBytes(logoUploadRef, logoFileToUpload);
        uploadedLogoUrl = await getDownloadURL(logoUploadRef);
        setCurrentLogoUrl(uploadedLogoUrl); // Update currentLogoUrl with the new one
      }

      const resortDataToSave: Partial<Resort> = {
        ownerId: currentUser.uid,
        name: values.name,
        tagline: values.tagline || "",
        numberOfUnits: values.numberOfUnits,
        constructionDate: values.constructionDate || "",
        logoUrl: uploadedLogoUrl || "",
        updatedAt: serverTimestamp(),
      };
      
      const resortDocRef = doc(db, "resorts", currentUser.uid);
      const resortDocSnap = await getDoc(resortDocRef);

      if (!resortDocSnap.exists()) {
        resortDataToSave.createdAt = serverTimestamp();
      }

      await setDoc(resortDocRef, resortDataToSave, { merge: true });

      toast({ title: "Resort Settings Saved", description: "Your resort information has been updated." });
      setLogoFileToUpload(null); // Clear the file input state
      // form.reset(values); // Reset form with new values, keeps it dirty if values are different
    } catch (error) {
      console.error("Error saving resort settings:", error);
      toast({ title: "Save Error", description: String(error), variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex justify-center items-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="ml-3 text-muted-foreground">Loading resort settings...</p>
      </div>
    );
  }

  return (
    <Card className="max-w-2xl mx-auto">
      <CardHeader>
        <CardTitle>Manage Your Resort Information</CardTitle>
        <CardDescription>Keep your resort details up to date. The logo will be used in the application header.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <FormItem>
              <FormLabel>Resort Logo</FormLabel>
              <FormControl>
                <Input 
                  type="file" 
                  accept="image/png, image/jpeg, image/webp, image/svg+xml" 
                  onChange={handleLogoFileChange} 
                  className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20"
                  disabled={isSaving}
                />
              </FormControl>
              {logoPreview && (
                <div className="mt-4 relative w-32 h-16 rounded border p-1 bg-muted/20">
                  <Image src={logoPreview} alt="Logo preview" layout="fill" objectFit="contain" />
                </div>
              )}
              {!logoPreview && <p className="text-xs text-muted-foreground mt-1">No logo uploaded. Recommended: SVG or transparent PNG, max 2MB.</p>}
              <FormMessage />
            </FormItem>

            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Resort Name</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Thesta Eco Paradise" {...field} disabled={isSaving} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="tagline"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Resort Tagline (Optional)</FormLabel>
                  <FormControl>
                    <Input placeholder="e.g., Your serene escape into nature." {...field} value={field.value ?? ""} disabled={isSaving} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <FormField
                control={form.control}
                name="numberOfUnits"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Number of Units</FormLabel>
                    <FormControl>
                      <Input type="number" placeholder="10" {...field} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="constructionDate"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Construction Date (Optional)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., 2020 or 2020-05" {...field} value={field.value ?? ""} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            
            <Button type="submit" disabled={isSaving || isLoading} className="w-full sm:w-auto">
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSaving ? "Saving..." : "Save Resort Settings"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}
