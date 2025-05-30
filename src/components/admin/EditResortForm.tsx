
"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import * as z from "zod";
import { useEffect, useState, useCallback } from "react";
import Image from "next/image";
import { doc, getDoc, setDoc, Timestamp } from "firebase/firestore";
import { ref as storageRef, uploadBytes, getDownloadURL, deleteObject } from "firebase/storage";
import { db, storage } from "@/lib/firebase";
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
import { useToast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const formSchema = z.object({
  name: z.string().min(3, { message: "Resort name must be at least 3 characters." }),
  tagline: z.string().optional(),
  numberOfUnits: z.coerce.number().int().min(1, { message: "Number of units must be at least 1." }),
  constructionDate: z.string().refine((val) => {
    if (!val || val.trim() === "") return true; // Optional field
    return /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(val); // YYYY or YYYY-MM
  }, { message: "Format as YYYY or YYYY-MM. Invalid month if provided." }).optional(),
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
  const [initialDataLoaded, setInitialDataLoaded] = useState(false);

  const form = useForm<EditResortFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      name: "",
      tagline: "",
      numberOfUnits: 1,
      constructionDate: "",
    },
  });

  const fetchResortData = useCallback(async () => {
    if (!currentUser) {
      setIsLoading(false);
      setInitialDataLoaded(true); // Mark as loaded even if no user, to prevent re-fetch
      return;
    }
    console.log("[EditResortForm] Fetching resort data for user:", currentUser.uid);
    setIsLoading(true);
    try {
      const resortDocRef = doc(db, "resorts", currentUser.uid);
      const resortDocSnap = await getDoc(resortDocRef);
      if (resortDocSnap.exists()) {
        const resortData = resortDocSnap.data() as Resort;
        console.log("[EditResortForm] Existing resort data found:", resortData);
        form.reset({
          name: resortData.name || "",
          tagline: resortData.tagline || "",
          numberOfUnits: resortData.numberOfUnits || 1,
          constructionDate: resortData.constructionDate || "",
        });
        setCurrentLogoUrl(resortData.logoUrl || null);
        setLogoPreview(resortData.logoUrl || null);
      } else {
        console.log("[EditResortForm] No existing resort data found. Resetting form to defaults.");
        form.reset({ name: "", tagline: "", numberOfUnits: 1, constructionDate: "" }); // Explicitly reset to defaults
        setCurrentLogoUrl(null);
        setLogoPreview(null);
      }
    } catch (error) {
      console.error("[EditResortForm] Error fetching resort data:", error);
      toast({ title: "Error", description: "Could not load resort data.", variant: "destructive" });
    } finally {
      setIsLoading(false);
      setInitialDataLoaded(true);
    }
  }, [currentUser, form, toast]);

  useEffect(() => {
    // Fetch data only if currentUser is available and initial data hasn't been loaded yet.
    if (currentUser && !initialDataLoaded) {
      fetchResortData();
    }
  }, [currentUser, fetchResortData, initialDataLoaded]);

  const handleLogoFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > 2 * 1024 * 1024) {
        toast({ title: "File Too Large", description: "Logo image must be less than 2MB.", variant: "destructive" });
        return;
      }
      if (!file.type.startsWith('image/')) {
        toast({ title: "Invalid File Type", description: "Please select an image file for the logo.", variant: "destructive" });
        return;
      }
      setLogoFileToUpload(file);
      setLogoPreview(URL.createObjectURL(file));
      // Mark form as dirty if a new file is selected
      if (!form.formState.isDirty) {
        form.setValue("name", form.getValues().name, { shouldDirty: true });
      }
    }
  };

  async function onSubmit(values: EditResortFormValues) {
    if (!currentUser) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
    console.log("[EditResortForm] onSubmit called. Current user UID:", currentUser.uid);
    console.log("[EditResortForm] Form values submitted:", values);

    setIsSaving(true);
    let newUploadedLogoUrl = currentLogoUrl; 

    try {
      if (logoFileToUpload) {
        console.log("[EditResortForm] New logo file selected for upload:", logoFileToUpload.name);
        if (currentLogoUrl && currentLogoUrl.includes("firebasestorage.googleapis.com")) {
          try {
            const oldLogoRef = storageRef(storage, currentLogoUrl);
            await deleteObject(oldLogoRef);
            console.log("[EditResortForm] Old logo deleted successfully from Storage.");
          } catch (deleteError: any) {
            if (deleteError.code !== 'storage/object-not-found') {
              console.warn("[EditResortForm] Could not delete old logo from Storage:", deleteError);
            } else {
              console.log("[EditResortForm] Old logo not found in Storage, perhaps already deleted.");
            }
          }
        }
        
        const logoPath = `resort_logos/${currentUser.uid}/logo.${logoFileToUpload.name.split('.').pop()}`;
        const logoUploadRef = storageRef(storage, logoPath);
        await uploadBytes(logoUploadRef, logoFileToUpload);
        newUploadedLogoUrl = await getDownloadURL(logoUploadRef);
        setCurrentLogoUrl(newUploadedLogoUrl); 
        setLogoPreview(newUploadedLogoUrl);
        console.log("[EditResortForm] New logo uploaded successfully to Storage. URL:", newUploadedLogoUrl);
      } else {
        console.log("[EditResortForm] No new logo file selected. Keeping current logo URL:", currentLogoUrl);
      }

      const resortDataToSave = {
        ownerId: currentUser.uid,
        name: values.name,
        tagline: values.tagline || "",
        numberOfUnits: Number(values.numberOfUnits),
        constructionDate: values.constructionDate || "",
        logoUrl: newUploadedLogoUrl || "",
        updatedAt: Timestamp.now(),
      };
      
      const resortDocRef = doc(db, "resorts", currentUser.uid);
      const resortDocSnap = await getDoc(resortDocRef);

      let finalData;
      if (!resortDocSnap.exists()) {
        finalData = { ...resortDataToSave, createdAt: Timestamp.now() };
        console.log("[EditResortForm] Creating new resort document with data:", finalData);
      } else {
        finalData = resortDataToSave; // For merge:true, no need to spread old data
        console.log("[EditResortForm] Updating existing resort document. New data for merge:", finalData);
      }
      
      await setDoc(resortDocRef, finalData, { merge: true });

      toast({ title: "Resort Settings Saved", description: "Your resort information has been updated." });
      setLogoFileToUpload(null); 
      form.reset(values); // Reset form with the new values, also resets dirty state
    } catch (error) {
      console.error("[EditResortForm] Error saving resort settings:", error);
      const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
      toast({ title: "Save Error", description: `Failed to save resort settings: ${errorMessage}`, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading && !initialDataLoaded) { // Show loading only on initial data fetch
    return (
      <div className="flex justify-center items-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="ml-3 text-muted-foreground">Loading resort settings...</p>
      </div>
    );
  }

  return (
    <Card className="max-w-2xl mx-auto shadow-lg">
      <CardHeader>
        <CardTitle className="text-xl">Manage Your Resort Information</CardTitle>
        <CardDescription>Keep your resort details up to date. The logo will be used in the application header.</CardDescription>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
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
                <div className="mt-4 relative w-40 h-20 rounded border p-1 bg-muted/20">
                  <Image src={logoPreview} alt="Logo preview" fill style={{ objectFit: 'contain' }} unoptimized={logoPreview.startsWith('blob:')} />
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
                      <Input type="number" placeholder="10" {...field} disabled={isSaving} onChange={(e) => field.onChange(parseInt(e.target.value,10) || 0)} />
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
                    <FormLabel>Construction Date (YYYY or YYYY-MM)</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g., 2020 or 2020-05" {...field} value={field.value ?? ""} disabled={isSaving} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            
            <Button 
              type="submit" 
              disabled={isSaving || (isLoading && !initialDataLoaded) || (!form.formState.isDirty && !logoFileToUpload)} 
              className="w-full sm:w-auto"
            >
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isSaving ? "Saving..." : "Save Resort Settings"}
            </Button>
          </form>
        </Form>
      </CardContent>
    </Card>
  );
}

    