
"use client";

import { useState, useRef } from 'react';
import { useFirebase, useUser, errorEmitter, FirestorePermissionError, setDocumentNonBlocking, updateDocumentNonBlocking } from '@/firebase';
import { collection, addDoc, serverTimestamp, doc, getDoc, increment } from 'firebase/firestore';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'firebase/storage';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Image as ImageIcon, Send, Loader2, X, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { format } from 'date-fns';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogFooter,
} from "@/components/ui/dialog"
import { Textarea } from '@/components/ui/textarea';

const MAX_IMAGES_PER_DAY = 5;

export function MessageInput() {
  const { firestore, firebaseApp } = useFirebase();
  const { user } = useUser();
  const [text, setText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [selectedImage, setSelectedImage] = useState<File | null>(null);
  const [open, setOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const storage = getStorage(firebaseApp);

  const checkAndIncrementDailyLimit = async () => {
    if (!user || !firestore) return false;
    const todayStr = format(new Date(), 'yyyy-MM-dd');
    // New path: users/{userId}/dailyLimits/{date}
    const userLimitRef = doc(firestore, 'users', user.uid, 'dailyLimits', todayStr);
    
    try {
      const docSnap = await getDoc(userLimitRef);
      if (!docSnap.exists()) {
        const data = { count: 1, date: todayStr };
        setDocumentNonBlocking(userLimitRef, data, { merge: true });
        return true;
      } else {
        const data = docSnap.data();
        if (data.count >= MAX_IMAGES_PER_DAY) {
          toast({
            variant: "destructive",
            title: "Daily limit reached",
            description: `You've already uploaded your ${MAX_IMAGES_PER_DAY} daily images.`
          });
          return false;
        }
        const updateData = { count: increment(1) };
        updateDocumentNonBlocking(userLimitRef, updateData);
        return true;
      }
    } catch (e: any) {
      errorEmitter.emit('permission-error', new FirestorePermissionError({
        path: userLimitRef.path,
        operation: 'get',
      }));
      return false;
    }
  };

  const handleSend = async () => {
    if (!user || !firestore || (!text.trim() && !selectedImage)) return;

    setUploading(true);
    let imageUrl = '';

    try {
      if (selectedImage) {
        const canUpload = await checkAndIncrementDailyLimit();
        if (!canUpload) {
          setUploading(false);
          return;
        }

        const imageRef = ref(storage, `images/${user.uid}/${Date.now()}_${selectedImage.name}`);
        const snapshot = await uploadBytes(imageRef, selectedImage);
        imageUrl = await getDownloadURL(snapshot.ref);
      }

      const messageData = {
        text: text.trim(),
        imageUrl,
        senderId: user.uid,
        senderName: user.displayName || 'Anonymous',
        timestamp: serverTimestamp()
      };

      addDoc(collection(firestore, 'messages'), messageData).catch(async () => {
        errorEmitter.emit('permission-error', new FirestorePermissionError({
          path: 'messages',
          operation: 'create',
          requestResourceData: messageData,
        }));
      });

      setText('');
      setSelectedImage(null);
      setOpen(false);
    } catch (error: any) {
      toast({
        variant: "destructive",
        title: "Update failed",
        description: error.message
      });
    } finally {
      setUploading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="h-14 w-14 rounded-full shadow-lg shadow-primary/30 flex items-center justify-center p-0 cursor-pointer">
          <Plus className="h-8 w-8" />
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px] rounded-3xl">
        <DialogHeader>
          <DialogTitle>Share an Update</DialogTitle>
        </DialogHeader>
        
        <div className="space-y-4 py-4">
          <Textarea 
            placeholder="What's happening?" 
            value={text}
            onChange={(e) => setText(e.target.value)}
            className="min-h-[120px] resize-none rounded-2xl border-muted bg-muted/30 focus-visible:ring-primary/20"
          />
          
          <input 
            type="file" 
            hidden 
            ref={fileInputRef} 
            accept="image/*"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                if (file.type.startsWith('image/')) {
                  setSelectedImage(file);
                } else {
                  toast({ variant: "destructive", title: "Invalid file", description: "Only image files are allowed." });
                }
              }
            }}
          />

          {selectedImage ? (
            <div className="relative rounded-2xl overflow-hidden aspect-video border bg-muted">
              <img 
                src={URL.createObjectURL(selectedImage)} 
                alt="Preview" 
                className="h-full w-full object-cover" 
              />
              <Button 
                variant="destructive" 
                size="icon" 
                className="absolute top-2 right-2 h-8 w-8 rounded-full cursor-pointer"
                onClick={() => setSelectedImage(null)}
              >
                <X className="h-4 w-4" />
              </Button>
            </div>
          ) : (
            <Button 
              type="button" 
              variant="outline" 
              className="w-full h-32 border-dashed rounded-2xl flex flex-col items-center justify-center gap-2 text-muted-foreground hover:text-primary hover:border-primary/50 transition-all cursor-pointer"
              onClick={() => fileInputRef.current?.click()}
            >
              <ImageIcon className="h-8 w-8" />
              <span>Add a photo</span>
            </Button>
          )}
        </div>

        <DialogFooter>
          <Button 
            className="w-full h-12 rounded-2xl font-bold cursor-pointer"
            disabled={uploading || (!text.trim() && !selectedImage)}
            onClick={handleSend}
          >
            {uploading ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              "Post Update"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
