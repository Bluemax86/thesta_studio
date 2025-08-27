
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
import { Loader2, ImageUp } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

const formSchema = z.object({
  name: z.string().min(3, { message: "Resort name must be at least 3 characters." }),
  tagline: z.string().optional(),
  numberOfUnits: z.coerce.number().int().min(1, { message: "Number of units must be at least 1." }),
  constructionDate: z.string().refine((val) => {
    if (!val || val.trim() === "") return true; 
    return /^\d{4}(?:-(?:0[1-9]|1[0-2]))?$/.test(val);
  }, { message: "Format as YYYY or YYYY-MM. Invalid month if provided." }).optional(),
});

type EditResortFormValues = z.infer<typeof formSchema>;

interface EditResortFormProps {
  currentUser: FirebaseUser | null;
  resortId: string;
  onResortUpdated: () => void;
}

export function EditResortForm({ currentUser, resortId, onResortUpdated }: EditResortFormProps) {
  const { toast } = useToast();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  
  const [logoFileToUpload, setLogoFileToUpload] = useState<File | null>(null);
  const [currentLogoUrl, setCurrentLogoUrl] = useState<string | null>(null);
  const [logoPreview, setLogoPreview] = useState<string | null>(null);

  const [bannerFileToUpload, setBannerFileToUpload] = useState<File | null>(null);
  const [currentBannerUrl, setCurrentBannerUrl] = useState<string | null>(null);
  const [bannerPreview, setBannerPreview] = useState<string | null>(null);
  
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
    if (!currentUser || !resortId) {
      setIsLoading(false);
      setInitialDataLoaded(true);
      return;
    }
    console.log("[EditResortForm] Fetching resort data for resort:", resortId);
    setIsLoading(true);
    try {
      const resortDocRef = doc(db, 'resorts', resortId);
      const resortDocSnap = await getDoc(resortDocRef);

      if (resortDocSnap.exists()) {
        const resortData = resortDocSnap.data() as Resort;
        if (resortData.ownerId !== currentUser.uid) {
            toast({ title: "Error", description: "You are not authorized to edit this resort.", variant: "destructive" });
            return;
        }
        console.log("[EditResortForm] Existing resort data found:", resortData);
        form.reset({
          name: resortData.name || "",
          tagline: resortData.tagline || "",
          numberOfUnits: resortData.numberOfUnits || 1,
          constructionDate: resortData.constructionDate || "",
        });
        setCurrentLogoUrl(resortData.logoUrl || null);
        setLogoPreview(resortData.logoUrl || null);
        setCurrentBannerUrl(resortData.bannerImageUrl || null);
        setBannerPreview(resortData.bannerImageUrl || null);
      } else {
        console.log("[EditResortForm] No existing resort data found for this ID.");
        toast({ title: "Error", description: "Resort data not found.", variant: "destructive" });
      }
    } catch (error) {
      console.error("[EditResortForm] Error fetching resort data:", error);
      toast({ title: "Error", description: "Could not load resort data.", variant: "destructive" });
    } finally {
      setIsLoading(false);
      setInitialDataLoaded(true);
    }
  }, [currentUser, resortId, form, toast]);

  useEffect(() => {
    if (currentUser && resortId && !initialDataLoaded) {
      fetchResortData();
    }
  }, [currentUser, resortId, fetchResortData, initialDataLoaded]);

  const handleImageFileChange = (
    event: React.ChangeEvent<HTMLInputElement>,
    type: 'logo' | 'banner'
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      if (file.size > (type === 'logo' ? 2 : 5) * 1024 * 1024) { // Logo 2MB, Banner 5MB limit
        toast({ title: "File Too Large", description: `${type === 'logo' ? 'Logo' : 'Banner'} image must be less than ${type === 'logo' ? 2 : 5}MB.`, variant: "destructive" });
        return;
      }
      if (!file.type.startsWith('image/')) {
        toast({ title: "Invalid File Type", description: `Please select an image file for the ${type}.`, variant: "destructive" });
        return;
      }

      if (type === 'logo') {
        setLogoFileToUpload(file);
        setLogoPreview(URL.createObjectURL(file));
      } else {
        setBannerFileToUpload(file);
        setBannerPreview(URL.createObjectURL(file));
      }
      
      if (!form.formState.isDirty) {
        form.setValue("name", form.getValues().name, { shouldDirty: true });
      }
    }
  };

  async function onSubmit(values: EditResortFormValues) {
    if (!currentUser || !resortId) {
      toast({ title: "Authentication Error", description: "You must be logged in.", variant: "destructive" });
      return;
    }
    setIsSaving(true);
    let newUploadedLogoUrl = currentLogoUrl; 
    let newUploadedBannerUrl = currentBannerUrl;

    try {
      // Handle Logo Upload
      if (logoFileToUpload) {
        if (currentLogoUrl && currentLogoUrl.includes("firebasestorage.googleapis.com")) {
          try { await deleteObject(storageRef(storage, currentLogoUrl)); } catch (e: any) { if (e.code !== 'storage/object-not-found') console.warn("Old logo delete failed", e); }
        }
        const logoPath = `resort_logos/${resortId}/logo.${logoFileToUpload.name.split('.').pop()}`;
        newUploadedLogoUrl = await getDownloadURL(await uploadBytes(storageRef(storage, logoPath), logoFileToUpload));
        setCurrentLogoUrl(newUploadedLogoUrl); 
        setLogoPreview(newUploadedLogoUrl);
      }

      // Handle Banner Upload
      if (bannerFileToUpload) {
        if (currentBannerUrl && currentBannerUrl.includes("firebasestorage.googleapis.com")) {
          try { await deleteObject(storageRef(storage, currentBannerUrl)); } catch (e: any) { if (e.code !== 'storage/object-not-found') console.warn("Old banner delete failed", e); }
        }
        const bannerPath = `resort_banners/${resortId}/banner.${bannerFileToUpload.name.split('.').pop()}`;
        newUploadedBannerUrl = await getDownloadURL(await uploadBytes(storageRef(storage, bannerPath), bannerFileToUpload));
        setCurrentBannerUrl(newUploadedBannerUrl);
        setBannerPreview(newUploadedBannerUrl);
      }

      const resortDataToSave: Partial<Resort> = {
        name: values.name,
        tagline: values.tagline || "",
        numberOfUnits: Number(values.numberOfUnits),
        constructionDate: values.constructionDate || "",
        logoUrl: newUploadedLogoUrl || "",
        bannerImageUrl: newUploadedBannerUrl || "",
        updatedAt: Timestamp.now(),
      };
      
      const resortDocRef = doc(db, "resorts", resortId);
      await setDoc(resortDocRef, resortDataToSave, { merge: true });

      toast({ title: "Resort Settings Saved", description: "Your resort information has been updated." });
      setLogoFileToUpload(null); 
      setBannerFileToUpload(null);
      form.reset(values); 
      onResortUpdated();
    } catch (error) {
      console.error("[EditResortForm] Error saving resort settings:", error);
      const errorMessage = error instanceof Error ? error.message : "An unknown error occurred.";
      toast({ title: "Save Error", description: `Failed to save resort settings: ${errorMessage}`, variant: "destructive" });
    } finally {
      setIsSaving(false);
    }
  }

  if (isLoading && !initialDataLoaded) {
    return (
      <div className="flex justify-center items-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <p className="ml-3 text-muted-foreground">Loading resort settings...</p>
      </div>
    );
  }

  return (
    <div className="p-1 max-h-[80vh] overflow-y-auto">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-8">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                <FormItem>
                  <FormLabel>Resort Logo</FormLabel>
                  <FormControl>
                    <Input 
                      type="file" 
                      accept="image/png, image/jpeg, image/webp, image/svg+xml" 
                      onChange={(e) => handleImageFileChange(e, 'logo')}
                      className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20"
                      disabled={isSaving}
                    />
                  </FormControl>
                  {logoPreview ? (
                    <div className="mt-4 relative w-40 h-20 rounded border p-1 bg-muted/20">
                      <Image src={logoPreview} alt="Logo preview" fill style={{ objectFit: 'contain' }} unoptimized={logoPreview.startsWith('blob:')} />
                    </div>
                  ) : (
                     <div className="mt-2 p-4 border-2 border-dashed border-muted-foreground/30 rounded-md flex flex-col items-center justify-center h-20 text-muted-foreground">
                        <ImageUp size={24} className="mb-1"/>
                        <span className="text-xs">Upload Logo (max 2MB)</span>
                     </div>
                  )}
                  <FormMessage />
                </FormItem>

                <FormItem>
                  <FormLabel>Resort Banner Image</FormLabel>
                  <FormControl>
                    <Input 
                      type="file" 
                      accept="image/png, image/jpeg, image/webp" 
                      onChange={(e) => handleImageFileChange(e, 'banner')}
                      className="file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-primary/10 file:text-primary hover:file:bg-primary/20"
                      disabled={isSaving}
                    />
                  </FormControl>
                  {bannerPreview ? (
                    <div className="mt-4 relative aspect-video w-full max-w-sm rounded border p-1 bg-muted/20">
                      <Image src={bannerPreview} alt="Banner preview" fill style={{ objectFit: 'contain' }} unoptimized={bannerPreview.startsWith('blob:')} />
                    </div>
                  ) : (
                    <div className="mt-2 p-4 border-2 border-dashed border-muted-foreground/30 rounded-md flex flex-col items-center justify-center aspect-video max-w-sm text-muted-foreground">
                        <ImageUp size={32} className="mb-2"/>
                        <span className="text-sm">Upload Banner (max 5MB)</span>
                    </div>
                  )}
                  <FormMessage />
                </FormItem>
            </div>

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
            
            <div className="flex justify-end pt-4">
                <Button 
                  type="submit" 
                  disabled={isSaving || (isLoading && !initialDataLoaded) || (!form.formState.isDirty && !logoFileToUpload && !bannerFileToUpload)} 
                  className="w-full sm:w-auto"
                >
                  {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  {isSaving ? "Saving..." : "Save Changes"}
                </Button>
            </div>
          </form>
        </Form>
    </div>
  );
}
